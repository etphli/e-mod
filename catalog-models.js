import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import entries from "./catalog.json";
import { hullCollider, hullPoints, names } from "./models.js";

const starterMasses = [10, 21, 2.2, 9.8, 0.62, 740, 1.1, 8.4];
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
  const hull = hullPoints(geometry, size);
  mesh.material.dispose();
  return {
    geometry,
    material,
    size,
    hull,
    colliders: [hullCollider(hull, size)],
  };
}
