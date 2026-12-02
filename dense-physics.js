import * as T from "three";

// Rapier handles are float64 bit patterns. Keep them as JS numbers across
// the worker boundary. Only the seven display coordinates use float32.
export function createDensePhysics(
  world,
  buckets,
  assets,
  dirty,
  playImpact,
  onFailure,
) {
  const worker = new Worker(new URL("./physics.worker.js", import.meta.url), {
    type: "module",
  });
  const transform = new T.Object3D(),
    to = new T.Quaternion(),
    end = new T.Vector3();
  const matrix = new T.Matrix4();
  let revision = 0,
    groups = [],
    fixed = [];
  let previous,
    latest,
    arrival,
    interval,
    finished = false;

  worker.onmessage = ({ data }) => {
    if (data.revision !== revision) return;
    if (previous) {
      const buffer = previous.buffer;
      worker.postMessage({ kind: "recycle", revision, buffer }, [buffer]);
    }
    previous = latest;
    latest = data.poses;
    const now = performance.now();
    interval = Math.max(8, Math.min(250, now - (arrival ?? now)));
    arrival = now;
    finished = false;
    for (const args of data.impacts) playImpact(...args);
  };
  worker.onerror = onFailure;
  function install(settings) {
    revision++;
    groups = [...buckets].map(([type, { bodies }]) => ({
      type,
      bodies: bodies.slice(),
    }));
    const handles = [],
      metadata = [];
    for (const { bodies } of groups)
      for (const body of bodies) {
        handles.push(body.handle);
        metadata.push(body.userData);
      }
    fixed = [];
    world.forEachCollider((c) => {
      if (c.parent().isFixed()) fixed.push(c);
    });
    previous = latest = arrival = undefined;
    const snapshot = world.takeSnapshot();
    worker.postMessage(
      { kind: "install", revision, snapshot, handles, metadata, ...settings },
      [snapshot.buffer],
    );
  }
  function render(now) {
    if (!latest || finished) return;
    const alpha = previous
      ? Math.max(0, Math.min(1, (now - arrival) / interval))
      : 1;
    finished = alpha === 1;
    let k = 0;
    for (const { type, bodies } of groups) {
      const mesh = buckets.get(type).mesh;
      for (let slot = 0; slot < bodies.length; slot++, k += 7) {
        transform.position.fromArray(latest, k);
        transform.quaternion.fromArray(latest, k + 3);
        if (previous && alpha < 1) {
          transform.position.lerp(end.fromArray(previous, k), 1 - alpha);
          transform.quaternion.slerp(to.fromArray(previous, k + 3), 1 - alpha);
        }
        transform.updateMatrix();
        mesh.setMatrixAt(slot, transform.matrix);
      }
      dirty.add(mesh);
    }
  }

  // Pick the pose actually visible under the cursor. A sphere test rules
  // out distant instances before testing their original collision shapes.
  function pick(ray, limit, RapierRay) {
    let hit = null;
    const r = new RapierRay(ray.origin, ray.direction);
    function consider(distance, body) {
      if (distance >= 0 && distance < limit) {
        limit = distance;
        hit = { body, distance };
      }
    }
    for (const collider of fixed)
      consider(collider.castRay(r, limit, true), collider.parent());
    for (const [type, { mesh, bodies }] of buckets) {
      const asset = assets[type],
        radiusSq = asset.size.lengthSq() * 0.25;
      for (let slot = 0; slot < bodies.length; slot++) {
        mesh.getMatrixAt(slot, matrix);
        end.setFromMatrixPosition(matrix);
        if (ray.distanceSqToPoint(end) > radiusSq) continue;
        to.setFromRotationMatrix(matrix);
        const body = bodies[slot];
        for (let j = 0; j < body.numColliders(); j++)
          consider(
            body.collider(j).shape.castRay(r, end, to, limit, true),
            body,
          );
      }
    }
    if (hit?.body.userData) {
      const { type, slot } = hit.body.userData;
      buckets.get(type).mesh.getMatrixAt(slot, matrix);
      hit.position = new T.Vector3().setFromMatrixPosition(matrix);
      hit.rotation = new T.Quaternion().setFromRotationMatrix(matrix);
    }
    return hit;
  }

  function intersects(volume, center, rotation) {
    if (fixed.some((c) => c.intersectsShape(volume, center, rotation)))
      return true;
    const half = volume.halfExtents;
    for (const [type, { mesh, bodies }] of buckets) {
      const asset = assets[type],
        radius = asset.size.length() / 2;
      for (let slot = 0; slot < bodies.length; slot++) {
        mesh.getMatrixAt(slot, matrix);
        end.setFromMatrixPosition(matrix);
        if (
          Math.abs(center.x - end.x) > half.x + radius ||
          Math.abs(center.y - end.y) > half.y + radius ||
          Math.abs(center.z - end.z) > half.z + radius
        )
          continue;
        to.setFromRotationMatrix(matrix);
        const body = bodies[slot];
        for (let j = 0; j < body.numColliders(); j++)
          if (
            body
              .collider(j)
              .shape.intersectsShape(end, to, volume, center, rotation)
          )
            return true;
      }
    }
    return false;
  }

  return {
    install,
    render,
    pick,
    intersects,
    send(kind, value, handle) {
      worker.postMessage({ kind, value, handle });
    },
    stop() {
      worker.terminate();
    },
  };
}
