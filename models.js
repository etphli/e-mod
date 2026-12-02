import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
export const names = [
  "Crate",
  "Drum",
  "Cone",
  "Tire",
  "Ball",
  "Barrier",
  "Box",
  "Toolbox",
];
const box = (x, y, z) => new T.BoxGeometry(x, y, z),
  cyl = (rt, rb, h, n = 32) => new T.CylinderGeometry(rt, rb, h, n);
function primitive(type) {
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
      part(cyl(r1, r2, h), c, 0, y);
  }
  if (type === 4) {
    part(new T.SphereGeometry(0.62, 32, 22), 0xe69239);
    for (const ry of [0, Math.PI / 2])
      part(new T.TorusGeometry(0.62, 0.011, 5, 60), 0x423c30, 0, 0, 0, 0, ry);
    part(
      new T.TorusGeometry(0.62, 0.011, 5, 60),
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

const scans = [
  ["wooden_crate_01", 2.3, 1.12, 1.32],
  ["barrel_03", 1.31, 1.89, 1.31],
  null,
  ["old_tyre", 1.58, 0.48, 1.58],
  null,
  ["concrete_road_barrier", 2.8, 1.5, 1.16],
  ["cardboard_box_01", 1.2, 1.1, 1.6],
  ["metal_toolbox", 1.4, 0.82, 0.76],
];
export async function loadModel(i, lowDetail = false) {
  const spec = scans[i];
  if (!spec)
    return {
      geometry: primitive(i),
      material: new T.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.76,
      }),
    };
  const [name, w, h, d] = spec;
  const { scene } = await new GLTFLoader().loadAsync(
    (lowDetail ? "/lod/" : "/assets/") + name + ".glb",
  );
  scene.updateMatrixWorld(true);
  const parts = [];
  let material;
  scene.traverse((o) => {
    if (o.isMesh) {
      parts.push(o.geometry.clone().applyMatrix4(o.matrixWorld));
      material = o.material;
    }
  });
  const geometry = mergeGeometries(parts);
  parts.forEach((g) => g.dispose());
  if (i === 3) geometry.rotateX(Math.PI / 2);
  geometry.center();
  geometry.computeBoundingBox();
  const size = geometry.boundingBox.getSize(new T.Vector3());
  geometry.scale(w / size.x, h / size.y, d / size.z);
  material.side = T.FrontSide;
  return { geometry, material };
}
