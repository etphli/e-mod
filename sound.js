import { impactProfile } from "./sound-profiles.js";

const sampleRate = 22050;
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));

// Bake each struck object's modes and contact noises once. A busy pile-up
// then needs just one sample player, gain and panner per audible collision.
function renderImpact(ctx, p) {
  const duration = p.seconds + (p.taps - 1) * p.spacing;
  const buffer = ctx.createBuffer(1, Math.ceil(duration * sampleRate) + 1, sampleRate);
  const samples = buffer.getChannelData(0);
  const noiseAlpha = 1 - Math.exp(-2 * Math.PI * p.cutoff / sampleRate);
  const frames = Math.ceil(p.seconds * sampleRate);
  for (let tap = 0; tap < p.taps; tap++) {
    const offset = Math.floor(tap * p.spacing * sampleRate);
    let noise = 0;
    let phase = 0;
    for (let i = 0; i < frames; i++) {
      const t = i / sampleRate;
      const u = t / p.seconds;
      const pitch = (1 + (p.bend - 1) * Math.exp(-6 * u))
        * (1 + p.wobble * Math.sin(2 * Math.PI * 16 * t) * Math.exp(-3 * u));
      phase += 2 * Math.PI * pitch * (1 + tap * .043) / sampleRate;
      let tone = 0;
      for (let k = 0; k < p.tones.length; k++) {
        tone += Math.sin(phase * p.tones[k]) * Math.exp(-(5 + k) * u) / (k + 1);
      }
      noise += noiseAlpha * (Math.random() * 2 - 1 - noise);
      const transient = noise * p.hiss * Math.exp(-9 * u);
      const edge = Math.min(1, t * 800, (1 - u) * 25);
      samples[offset + i] += (tone + transient) * edge * Math.pow(.66, tap);
    }
  }
  let peak = .001;
  for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
  for (let i = 0; i < samples.length; i++) samples[i] *= .9 / peak;
  return buffer;
}

export function createSound() {
  let ctx, master, wind;
  let muted = false, volume = .65, active = 0, lastThrow = -Infinity;
  const buffers = new Map();
  const recentHits = [];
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
      wind = ctx.createBuffer(1, Math.ceil(sampleRate * .22), sampleRate);
      const samples = wind.getChannelData(0);
      for (let i = 0; i < samples.length; i++) {
        samples[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * i / samples.length) ** 2;
      }
    }
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
  }
  for (const event of ["pointerdown", "keydown"])
    window.addEventListener(event, unlock, { capture: true, once: true });

  function gain() {
    if (master) master.gain.setTargetAtTime(muted ? 0 : volume, ctx.currentTime, .015);
  }
  function enabled() {
    return ctx?.state === "running" && !muted && volume > 0;
  }
  function play(buffer, rate, level, effect) {
    const source = ctx.createBufferSource();
    const amp = ctx.createGain();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    amp.gain.value = level;
    source.connect(amp).connect(effect).connect(master);
    active++;
    source.onended = () => {
      active--;
      source.disconnect();
      amp.disconnect();
      effect.disconnect();
    };
    source.start();
  }
  function hit(item, impulse, pan = 0, distance = 0) {
    if (!enabled() || active >= 16 || !Number.isFinite(impulse) || impulse < .14) return;
    const now = ctx.currentTime;
    while (recentHits.length && recentHits[0] <= now - .1) recentHits.shift();
    if (recentHits.length >= 5) return;
    recentHits.push(now);
    const profile = impactProfile(item);
    if (!buffers.has(profile)) buffers.set(profile, renderImpact(ctx, profile));
    const level = Math.min(.85, Math.sqrt(impulse) * .25) / (1 + Math.max(0, distance) * .047);
    const panner = ctx.createStereoPanner();
    panner.pan.value = clamp(pan, -1, 1);
    play(buffers.get(profile), .94 + Math.random() * .12, level, panner);
  }
  function whoosh(speed) {
    if (!enabled() || active >= 16 || !(speed > 0) || ctx.currentTime - lastThrow < .07) return;
    lastThrow = ctx.currentTime;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(Math.min(6500, 1000 + speed * 42), lastThrow);
    filter.frequency.exponentialRampToValueAtTime(410, lastThrow + .19);
    play(wind, 1, Math.min(.48, speed * .023), filter);
  }
  return {
    hit, whoosh, enabled,
    setVolume(n) {
      volume = clamp(n, 0, 1);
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
