import R from "@dimforge/rapier3d-simd-compat";
import { readImpacts } from "./impacts.js";

const ready = R.init();
const zero = { x: 0, y: 0, z: 0 };
let world,
  events,
  bodies = [],
  revision,
  timer,
  lastStep;
let paused = false,
  speed = 1,
  audible = false,
  wasActive = true;
const buffers = [];

function install(message) {
  const previous = world;
  world = R.World.restoreSnapshot(message.snapshot);
  revision = message.revision;
  // The main thread authors the structure. Existing motion belongs to this worker.
  bodies = message.handles.map((handle, i) => {
    const body = world.getRigidBody(handle);
    body.userData = message.metadata[i];
    const old = previous?.getRigidBody(handle);
    if (old?.userData) {
      body.setTranslation(old.translation(), false);
      body.setRotation(old.rotation(), false);
      body.setLinvel(old.linvel(), false);
      body.setAngvel(old.angvel(), false);
      if (old.isSleeping() && !message.wake) body.sleep();
    }
    return body;
  });
  previous?.free();
  events?.free();
  events = new R.EventQueue(true);
  world.numSolverIterations = bodies.length >= 2000 ? 2 : 4;
  world.integrationParameters.normalizedAllowedLinearError = 0.0005;
  buffers.length = 0;
  wasActive = true;
}

function step() {
  if (paused || !world) return;
  const start = performance.now();
  const interval = 1000 / 60;
  // Track wall time even when the solver misses its target. Limit large steps
  // to preserve contact stability, especially for small objects.
  world.timestep = Math.min(
    1 / 20,
    (Math.max(interval, start - lastStep) * speed) / 1000,
  );
  lastStep = start;
  world.step(audible ? events : undefined);
  const impacts = [];
  if (audible)
    readImpacts(world, events, true, (...args) => impacts.push(args));
  let active = false;
  world.forEachActiveRigidBody(() => {
    active = true;
  });
  // Send one final pose when an island settles. Once the whole world sleeps,
  // wait for input instead of repeatedly shipping identical transforms.
  if (!active && !wasActive) {
    timer = setTimeout(step, 32);
    return;
  }
  wasActive = active;
  const length = bodies.length * 7;
  const poses = new Float32Array(buffers.pop() ?? new ArrayBuffer(length * 4));
  for (let i = 0; i < bodies.length; i++) {
    const body = bodies[i],
      data = body.userData;
    let p = body.translation();
    if (p.y < data.floor) {
      p = data.home;
      body.setTranslation(p, true);
      body.setLinvel(zero, true);
      body.setAngvel(zero, true);
    }
    const q = body.rotation(),
      k = i * 7;
    poses[k] = p.x;
    poses[k + 1] = p.y;
    poses[k + 2] = p.z;
    poses[k + 3] = q.x;
    poses[k + 4] = q.y;
    poses[k + 5] = q.z;
    poses[k + 6] = q.w;
  }
  self.postMessage({ revision, poses, impacts }, [poses.buffer]);
  timer = setTimeout(step, Math.max(0, interval - (performance.now() - start)));
}

self.onmessage = async ({ data }) => {
  await ready;
  switch (data.kind) {
    case "install":
      clearTimeout(timer);
      install(data);
      paused = data.paused;
      speed = data.speed;
      audible = data.audible;
      lastStep = performance.now();
      if (!paused) step();
      break;
    case "pause":
      paused = data.value;
      clearTimeout(timer);
      lastStep = performance.now();
      if (!paused) step();
      break;
    case "speed":
      speed = data.value;
      break;
    case "audio":
      audible = data.value;
      break;
    case "gravity":
      world.gravity = { x: 0, y: -data.value, z: 0 };
      bodies.forEach((body) => body.wakeUp());
      break;
    case "friction":
      for (const body of bodies)
        for (let i = 0; i < body.numColliders(); i++)
          body.collider(i).setFriction(data.value);
      break;
    case "recycle":
      if (data.revision === revision && buffers.length < 3)
        buffers.push(data.buffer);
      break;
    case "grab":
      world
        .getRigidBody(data.handle)
        ?.setBodyType(R.RigidBodyType.KinematicPositionBased, true);
      break;
    case "drag":
      world.getRigidBody(data.handle)?.setNextKinematicTranslation(data.value);
      break;
    case "release": {
      const body = world.getRigidBody(data.handle);
      if (!body) break;
      body.setBodyType(R.RigidBodyType.Dynamic, true);
      body.enableCcd(true);
      body.setLinvel(data.value, true);
      break;
    }
  }
};
