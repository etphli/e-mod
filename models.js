import * as T from "three";
import R from "@dimforge/rapier3d-simd-compat";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
export const names = [
  "Crate",
  "Steel drum",
  "Traffic cone",
  "Tire",
  "Basketball",
  "Concrete barrier",
  "Cardboard box",
  "Toolbox",
];
const box = (x, y, z) => new T.BoxGeometry(x, y, z),
  cyl = (rt, rb, h, n = 32) => new T.CylinderGeometry(rt, rb, h, n);
function primitive(type, lowDetail) {
  const parts = [];
  function part(g, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    if (g.index) g = g.toNonIndexed();
    const c = new T.Color(color),
      a = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < a.length; i += 3) c.toArray(a, i);
    g.setAttribute("color", new T.BufferAttribute(a, 3));
    g.applyMatrix4(
      new T.Matrix4().compose(
        new T.Vector3(x, y, z),
        new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)),
        new T.Vector3(1, 1, 1),
      ),
    );
    parts.push(g);
  }
  if (type === 2) {
    part(box(1.23, 0.14, 1.23), 0x343b38, 0, -0.74);
    for (const [y, r1, r2, h, c] of [
      [-0.38, 0.355, 0.51, 0.61, 0xff692c],
      [0.06, 0.28, 0.355, 0.27, 0xfff2d6],
      [0.35, 0.2, 0.28, 0.31, 0xfd6527],
      [0.58, 0.16, 0.2, 0.15, 0xfff3d9],
      [0.74, 0.11, 0.16, 0.17, 0xf76727],
    ])
      part(cyl(r1, r2, h, lowDetail ? 8 : 32), c, 0, y);
  }
  if (type === 4) {
    part(
      new T.SphereGeometry(0.62, lowDetail ? 12 : 32, lowDetail ? 8 : 22),
      0xe69239,
    );
    for (const ry of [0, Math.PI / 2])
      part(
        new T.TorusGeometry(
          0.62,
          0.011,
          lowDetail ? 3 : 5,
          lowDetail ? 16 : 60,
        ),
        0x423c30,
        0,
        0,
        0,
        0,
        ry,
      );
    part(
      new T.TorusGeometry(0.62, 0.011, lowDetail ? 3 : 5, lowDetail ? 16 : 60),
      0x423c30,
      0,
      0,
      0,
      Math.PI / 2,
    );
  }
  const result = mergeGeometries(parts);
  parts.forEach((g) => g.dispose());
  return result;
}

const starters = [
  ["wooden_crate_01", 0.71],
  ["barrel_03", 0.88],
  [null, 0.7],
  ["old_tyre", 0.65],
  [null, 0.24],
  ["concrete_road_barrier", 1.54],
  ["cardboard_box_01", 0.52],
  ["metal_toolbox", 0.4],
];
export async function loadModel(i, lowDetail = false, referenceSize) {
  const [name, meters] = starters[i];
  let geometry, material;
  if (name) {
    const { scene } = await new GLTFLoader().loadAsync(
      (lowDetail ? "/lod/" : "/assets/") + name + ".glb",
    );
    scene.updateMatrixWorld(true);
    const parts = [];
    scene.traverse((o) => {
      if (o.isMesh) {
        parts.push(o.geometry.clone().applyMatrix4(o.matrixWorld));
        material = o.material;
      }
    });
    geometry = mergeGeometries(parts);
    parts.forEach((g) => g.dispose());
    if (i === 3) geometry.rotateX(Math.PI / 2);
  } else {
    geometry = primitive(i, lowDetail);
    material = new T.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.76,
    });
  }
  geometry.center();
  const size = geometry.boundingBox.getSize(new T.Vector3());
  const scale = meters / Math.max(size.x, size.y, size.z);
  // Simplification can trim the extrema. Fit LOD bounds to the full scan.
  geometry.scale(
    ...(referenceSize
      ? referenceSize.clone().divide(size).toArray()
      : [scale, scale, scale]),
  );
  geometry.boundingBox.getSize(size);
  material.side = T.FrontSide;
  const model = { geometry, material, size };
  if (!lowDetail) model.colliders = starterColliders(i, model);
  return model;
}

// Sample the mesh in 26 directions, accounting for elongated axes so the
// shorter sides of objects such as ships also contribute to the hull.
export function hullPoints(geometry, size) {
  const pos = geometry.attributes.position,
    hull = [];
  for (let x = -1; x <= 1; x++)
    for (let y = -1; y <= 1; y++)
      for (let z = -1; z <= 1; z++) {
        if (!(x || y || z)) continue;
        const dx = x / (size.x || 1),
          dy = y / (size.y || 1),
          dz = z / (size.z || 1);
        let best = -Infinity,
          k = 0;
        for (let i = 0; i < pos.count; i++) {
          const score = dx * pos.getX(i) + dy * pos.getY(i) + dz * pos.getZ(i);
          if (score > best) {
            best = score;
            k = i;
          }
        }
        hull.push(pos.getX(k), pos.getY(k), pos.getZ(k));
      }
  return new Float32Array(hull);
}

export function hullCollider(hull, size) {
  // Thin features are more stable as cuboids. For other shapes, test whether
  // the sampled points span a volume in normalized coordinates before creating
  // the Rapier hull in meters.
  if (Math.min(size.x, size.y, size.z) >= 0.01) {
    const points = [];
    for (let i = 0; i < hull.length; i += 3)
      points.push(new T.Vector3().fromArray(hull, i).divide(size));
    const origin = points[0];
    const edge = new T.Vector3();
    for (const p of points)
      if (p.distanceToSquared(origin) > edge.lengthSq())
        edge.subVectors(p, origin);
    const normal = new T.Vector3();
    const cross = new T.Vector3();
    for (const p of points) {
      cross.subVectors(p, origin).cross(edge);
      if (cross.lengthSq() > normal.lengthSq()) normal.copy(cross);
    }
    normal.normalize();
    const distance = normal.dot(origin);
    if (points.some((p) => Math.abs(normal.dot(p) - distance) > 0.00001))
      return R.ColliderDesc.convexHull(hull);
  }
  return R.ColliderDesc.cuboid(
    ...size.toArray().map((v) => Math.max(0.00005, v / 2)),
  );
}

function starterColliders(i, { geometry, size }) {
  const x = size.x / 2,
    y = size.y / 2,
    z = size.z / 2;
  if (i === 1) return [R.ColliderDesc.cylinder(y, Math.max(x, z))];
  if (i === 2 || i === 5)
    return [hullCollider(hullPoints(geometry, size), size)];
  if (i === 4) return [R.ColliderDesc.ball(Math.max(x, y, z))];
  if (i !== 3) return [R.ColliderDesc.cuboid(x, y, z)];
  // Contiguous wedges keep the tire's opening and its measured outer bounds.
  return Array.from({ length: 12 }, (_, k) => {
    const points = [];
    for (const a of [(k * Math.PI) / 6, ((k + 1) * Math.PI) / 6])
      for (const r of [0.5, 1])
        for (const h of [-y, y])
          points.push(r * x * Math.cos(a), h, r * z * Math.sin(a));
    return R.ColliderDesc.convexHull(new Float32Array(points));
  });
}
