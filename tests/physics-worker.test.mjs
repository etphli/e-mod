import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import { Worker } from "node:worker_threads";
import R from "@dimforge/rapier3d-simd-compat";

test(
  "background physics preserves motion across structural edits and accepts a fling",
  { timeout: 10000 },
  async (t) => {
    await R.init();
    const world = new R.World({ x: 0, y: 0, z: 0 });
    t.after(() => world.free());
    const workerUrl = new URL("../physics.worker.js", import.meta.url).href;
    // Supply the standard Web Worker message interface for Node's test runner.
    const entry = `
    import {parentPort} from "node:worker_threads";
    globalThis.self = globalThis;
    self.postMessage = (data, transfer) => parentPort.postMessage(data, transfer);
    await import(${JSON.stringify(workerUrl)});
    parentPort.on("message", data => self.onmessage({data}));
  `;
    const worker = new Worker(
      new URL("data:text/javascript," + encodeURIComponent(entry)),
    );
    t.after(() => worker.terminate());
    const handles = [],
      metadata = [];
    function add(x) {
      const body = world.createRigidBody(
        R.RigidBodyDesc.dynamic().setTranslation(x, 1, 0),
      );
      world.createCollider(R.ColliderDesc.ball(0.1), body);
      handles.push(body.handle);
      metadata.push({ type: 0, kg: 1, home: { x, y: 1, z: 0 }, floor: -12 });
      return body;
    }
    function install(revision, paused) {
      const snapshot = world.takeSnapshot();
      worker.postMessage(
        {
          kind: "install",
          revision,
          paused,
          snapshot,
          handles,
          metadata,
          speed: 1,
          audible: false,
        },
        [snapshot.buffer],
      );
    }
    async function pose(revision) {
      while (true) {
        const [sample] = await once(worker, "message");
        if (sample.revision === revision) return sample.poses;
      }
    }
    const first = add(0);
    first.setLinvel({ x: 3, y: 0, z: 0 }, true);
    install(1, false);
    const before = await pose(1);
    assert.ok(before[0] > 0);
    worker.postMessage({ kind: "pause", value: true });
    add(20);
    install(2, true);
    worker.postMessage({ kind: "pause", value: false });
    const after = await pose(2);
    assert.equal(after.length, 14);
    assert.ok(after[0] > before[0], "preserved position and velocity");
    assert.equal(after[7], 20);
    worker.postMessage({ kind: "grab", handle: first.handle });
    worker.postMessage({
      kind: "drag",
      handle: first.handle,
      value: { x: 6, y: 1, z: 0 },
    });
    let dragged = await pose(2);
    while (dragged[0] < 5.9) dragged = await pose(2);
    worker.postMessage({
      kind: "release",
      handle: first.handle,
      value: { x: 4, y: 0, z: 0 },
    });
    let released = await pose(2);
    while (released[0] <= dragged[0]) released = await pose(2);
    assert.ok(released[0] > 6);
  },
);
