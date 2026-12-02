import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { test } from "node:test";
import * as T from "three";
import R from "@dimforge/rapier3d-simd-compat";
import { names, hullPoints, hullCollider } from "../models.js";

const catalog = JSON.parse(
  readFileSync(new URL("../catalog.json", import.meta.url)),
);
const assetURL = (path) => new URL("../public" + path, import.meta.url);

test("2,000 named objects, with one source model per catalog entry", () => {
  const labels = [...names, ...catalog.map((item) => item.name)].map((name) =>
    name.toLowerCase().replace(/[^a-z0-9]/g, ""),
  );
  assert.equal(labels.length, 2000);
  assert.equal(new Set(labels).size, labels.length);
  assert.equal(
    new Set(catalog.map((item) => item.source + "/" + item.path)).size,
    catalog.length,
  );
  for (const item of catalog) {
    assert.doesNotMatch(
      item.name,
      /\b(?:cogs?|cogwheels?|gearwheels?|gear wheels?|gears?)\b/i,
    );
    assert.ok(item.kg > 0 && Number.isFinite(item.kg), item.name);
    assert.ok(existsSync(assetURL(item.thumbnail)), item.thumbnail);
  }
});

test("catalog meshes and colliders use the declared dimensions and mass", async () => {
  await R.init();
  const world = new R.World({ x: 0, y: -9.81, z: 0 });
  for (const item of catalog) {
    const raw = readFileSync(assetURL(item.file));
    assert.equal(raw.toString("ascii", 0, 4), "glTF", item.name);
    const jsonLength = raw.readUInt32LE(12);
    const gltf = JSON.parse(raw.toString("utf8", 20, 20 + jsonLength));
    const scene = gltf.scenes[gltf.scene ?? 0];
    assert.equal(scene.nodes.length, 1, item.name);
    const mesh = gltf.meshes[gltf.nodes[scene.nodes[0]].mesh];
    assert.equal(mesh.primitives.length, 1, item.name);
    const prim = mesh.primitives[0];
    const pos = gltf.accessors[prim.attributes.POSITION],
      view = gltf.bufferViews[pos.bufferView];
    assert.equal(pos.componentType, 5126, item.name);
    const offset =
      28 + jsonLength + (view.byteOffset ?? 0) + (pos.byteOffset ?? 0);
    const lo = [Infinity, Infinity, Infinity],
      hi = [-Infinity, -Infinity, -Infinity];
    const coordinates = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      for (let axis = 0; axis < 3; axis++) {
        const value = raw.readFloatLE(
          offset + i * (view.byteStride ?? 12) + axis * 4,
        );
        coordinates[i * 3 + axis] = value;
        lo[axis] = Math.min(lo[axis], value);
        hi[axis] = Math.max(hi[axis], value);
      }
    }
    const geom = new T.BufferGeometry().setAttribute(
      "position",
      new T.BufferAttribute(coordinates, 3),
    );
    const size = new T.Vector3(...hi.map((max, i) => max - lo[i]));
    const body = world.createRigidBody(R.RigidBodyDesc.dynamic());
    world.createCollider(
      hullCollider(hullPoints(geom, size), size).setMass(item.kg),
      body,
    );
    assert.ok(
      Math.abs(body.mass() - item.kg) < item.kg * 0.001,
      item.name + " mass",
    );
    world.removeRigidBody(body);
    geom.dispose();
    const extent = Math.max(...hi.map((max, i) => max - lo[i]));
    assert.ok(
      Math.abs(extent - item.meters) <= item.meters * 0.001,
      item.name + " size",
    );
    for (let i = 0; i < 3; i++)
      assert.ok(
        Math.abs(hi[i] + lo[i]) <= item.meters * 0.001,
        item.name + " center",
      );
  }
  world.free();
});
