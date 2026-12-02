import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import entries from "./catalog.json";
import { names } from "./models.js";

const starterMasses = [32, 21, 3.2, 9.8, 0.62, 740, 1.1, 8.4];
export const items = [
  ...names.map((name, i) => ({
    name,
    kg: starterMasses[i],
    category: "Testing ground",
    path: name.toLowerCase(),
  })),
  ...entries,
];
const material = new T.MeshStandardMaterial({
  vertexColors: true,
  flatShading: true,
  roughness: 0.76,
  side: T.DoubleSide,
});
const loader = new GLTFLoader();
export async function loadCatalogModel(item) {
  const { scene } = await loader.loadAsync(item.file),
    mesh = scene.children[0];
  const geometry = mesh.geometry;
  geometry.computeBoundingBox();
  const size = geometry.boundingBox.getSize(new T.Vector3());
  // Retain the extremities of the silhouette with at most 26 hull points.
  const pos = geometry.attributes.position,
    hull = [];
  for (let x = -1; x <= 1; x++)
    for (let y = -1; y <= 1; y++)
      for (let z = -1; z <= 1; z++) {
        if (!(x || y || z)) continue;
        let best = -Infinity,
          k = 0;
        for (let i = 0; i < pos.count; i++) {
          const score = x * pos.getX(i) + y * pos.getY(i) + z * pos.getZ(i);
          if (score > best) {
            best = score;
            k = i;
          }
        }
        hull.push(pos.getX(k), pos.getY(k), pos.getZ(k));
      }
  mesh.material.dispose();
  return { geometry, material, size, hull: new Float32Array(hull) };
}
