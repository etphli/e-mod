// Damped resonances and a filtered noise transient model the struck material.
const materials = [
  { modes: [155, 384, 622], decay: 0.14, cutoff: 1900 },
  { modes: [106, 294, 579, 1044], decay: 0.64, cutoff: 3800 },
  { modes: [196, 357], decay: 0.1, cutoff: 1430 },
  { modes: [66, 97], decay: 0.095, cutoff: 710 },
  { modes: [91, 177, 229], decay: 0.17, cutoff: 1200 },
  { modes: [72, 207, 460], decay: 0.09, cutoff: 2500 },
  { modes: [105, 261], decay: 0.065, cutoff: 1750 },
  { modes: [265, 619, 981, 1559], decay: 0.38, cutoff: 4100 },
];

export function createSound() {
  let ctx,
    master,
    noise,
    muted = false,
    volume = 0.65;
  const recent = [];
  function unlock() {
    if (!ctx) {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return;
      ctx = new Audio();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : volume;
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -15;
      compressor.ratio.value = 7;
      master.connect(compressor).connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const samples = noise.getChannelData(0);
      for (let j = 0; j < samples.length; j++)
        samples[j] = Math.random() * 2 - 1;
    }
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
  }
  for (const event of ["pointerdown", "keydown"])
    window.addEventListener(event, unlock, { capture: true, once: true });
  function gain() {
    if (master)
      master.gain.setTargetAtTime(muted ? 0 : volume, ctx.currentTime, 0.015);
  }
  function envelope(source, dest, level, length) {
    const amp = ctx.createGain(),
      now = ctx.currentTime;
    amp.gain.setValueAtTime(0.00001, now);
    amp.gain.exponentialRampToValueAtTime(Math.max(0.0001, level), now + 0.003);
    amp.gain.exponentialRampToValueAtTime(0.00001, now + length);
    source.connect(amp).connect(dest);
    source.start(now);
    source.stop(now + length + 0.01);
    source.onended = () => {
      source.disconnect();
      amp.disconnect();
    };
  }
  function burst(out, frequency, strength, duration, filterType = "lowpass") {
    const source = ctx.createBufferSource(),
      filter = ctx.createBiquadFilter();
    source.buffer = noise;
    filter.type = filterType;
    filter.frequency.value = frequency;
    filter.connect(out);
    envelope(source, filter, strength, duration);
  }
  function enabled() {
    return ctx?.state === "running" && !muted && volume > 0;
  }
  function hit(type, impulse, pan, distance) {
    if (!enabled() || impulse < 0.14) return;
    const now = ctx.currentTime;
    while (recent.length && recent[0] < now - 0.1) recent.shift();
    if (recent.length >= 5) return;
    recent.push(now);
    const profile = materials[type],
      level = Math.min(0.8, Math.sqrt(impulse) * 0.18) / (1 + distance * 0.047);
    const out = ctx.createStereoPanner();
    out.pan.value = Math.max(-1, Math.min(1, pan));
    out.connect(master);
    const variation = 0.93 + Math.random() * 0.14;
    profile.modes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      osc.frequency.setValueAtTime(
        freq * variation * (i === 0 ? 1.13 : 1),
        now,
      );
      osc.frequency.exponentialRampToValueAtTime(freq * variation, now + 0.032);
      envelope(osc, out, level / (i + 1), profile.decay / (1 + i * 0.13));
    });
    burst(out, profile.cutoff, level * 1.6, 0.045 + profile.decay * 0.12);
    setTimeout(() => out.disconnect(), (profile.decay + 0.2) * 1000);
  }
  function whoosh(speed) {
    if (enabled())
      burst(
        master,
        1000 + speed * 42,
        Math.min(0.29, speed * 0.014),
        0.19,
        "bandpass",
      );
  }
  return {
    hit,
    whoosh,
    enabled,
    setVolume(n) {
      volume = n;
      gain();
    },
    toggle() {
      unlock();
      muted = !muted;
      gain();
      return muted;
    },
  };
}
