import { BufferAttribute, BufferGeometry } from "three";
import { MeshoptSimplifier } from "three/addons/libs/meshopt_simplifier.module.js";

// Simplify the index buffer. Selected vertices retain their authored colors,
// and physics continues using the original geometry and dimensions.
export async function crowdedModel(geometry) {
  const positions = geometry.attributes.position;
  const triangles = (geometry.index?.count ?? positions.count) / 3;
  if (triangles <= 420 || !MeshoptSimplifier.supported) return geometry;
  await MeshoptSimplifier.ready;
  const indices =
    geometry.index?.array ??
    Uint32Array.from({ length: positions.count }, (_, i) => i);
  const coords = new Float32Array(positions.count * 3);
  for (let i = 0; i < positions.count; i++) {
    coords[i * 3] = positions.getX(i);
    coords[i * 3 + 1] = positions.getY(i);
    coords[i * 3 + 2] = positions.getZ(i);
  }
  const [reduced] = MeshoptSimplifier.simplify(
    indices,
    coords,
    3,
    360 * 3,
    0.045,
    ["Permissive"],
  );
  if (reduced.length >= indices.length || reduced.length < 3) return geometry;
  const lod = new BufferGeometry();
  for (const [name, attr] of Object.entries(geometry.attributes))
    lod.setAttribute(name, attr);
  lod.setIndex(new BufferAttribute(reduced, 1));
  lod.boundingBox = geometry.boundingBox.clone();
  return lod;
}
