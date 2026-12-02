import * as T from "three";
import R from "@dimforge/rapier3d-simd-compat";
export const FIELD_HALF_SIZE = 1024;
export const ROOM_HALF_SIZE = 32;
export const ROOM_HEIGHT = 7.85;
export const environments = [
  "Testing ground",
  "Plain room",
  "Loading dock",
  "Skate park",
  "Desert basin",
  "Warehouse",
  "Lunar outpost",
  "Ice rink",
];
const palettes = [
  [0xcbd3cd, 0xc0c7bf, 0xf5c54c],
  [0xe1ded5, 0xd6d4cc, 0x92998f],
  [0xbfcbd0, 0xa5aeb1, 0xefbc46],
  [0xb9cdd1, 0xc9bbb3, 0x897d78],
  [0xe4c9a5, 0xd4ad7e, 0xb68e65],
  [0xc6c7bf, 0xa2a598, 0xffc146],
  [0x959cae, 0x858791, 0xdab671],
  [0xd6e3eb, 0xc0dbe1, 0x648cac],
];
const loader = new T.TextureLoader();
const concreteMaps = Object.fromEntries(
  [
    ["map", "color"],
    ["normalMap", "normal"],
    ["roughnessMap", "rough"],
  ].map(([slot, file]) => {
    const tex = loader.load("/assets/concrete_floor_02/" + file + ".jpg");
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.anisotropy = 8;
    if (slot === "map") tex.colorSpace = T.SRGBColorSpace;
    return [slot, tex];
  }),
);
export function buildEnvironment(id, scene, world, barrier) {
  const group = new T.Group();
  scene.add(group);
  const body = world.createRigidBody(R.RigidBodyDesc.fixed()),
    [sky, floor, trim] = palettes[id];
  scene.background = [0, 2, 3].includes(id)
    ? scene.environment
    : new T.Color(id === 6 ? 0x121620 : sky);
  scene.backgroundIntensity = 0.78;
  scene.fog = new T.FogExp2(sky, 0.009);
  const add = (w, h, d, x, y, z, color, rot = 0, solid = true) => {
    const m = new T.Mesh(
      new T.BoxGeometry(w, h, d),
      new T.MeshStandardMaterial({ color, roughness: 0.86 }),
    );
    m.position.set(x, y, z);
    m.rotation.z = rot;
    m.receiveShadow = true;
    m.castShadow = h > 0.1;
    group.add(m);
    if (solid)
      world.createCollider(
        R.ColliderDesc.cuboid(w / 2, h / 2, d / 2)
          .setTranslation(x, y, z)
          .setRotation(m.quaternion)
          .setFriction(id === 7 ? 0.045 : 0.8),
        body,
      );
    return m;
  };
  const halfSize = id === 1 ? ROOM_HALF_SIZE : FIELD_HALF_SIZE;
  const ground = add(halfSize * 2, 0.5, halfSize * 2, 0, -0.25, 0, floor);
  if (![4, 6, 7].includes(id)) {
    Object.assign(ground.material, concreteMaps);
    ground.material.color.set(0xddddda);
    const uv = ground.geometry.attributes.uv;
    for (let j = 0; j < uv.count; j++)
      uv.setXY(j, uv.getX(j) * halfSize, uv.getY(j) * halfSize);
  }
  if (id === 1) {
    add(64, 0.3, 64, 0, ROOM_HEIGHT + 0.15, 0, 0xd9d7cf);
    for (const s of [-1, 1]) {
      add(64, 8, 0.45, 0, 4, s * ROOM_HALF_SIZE, floor);
      add(0.45, 8, 64, s * ROOM_HALF_SIZE, 4, 0, floor);
    }
  }
  if ([0, 2, 5].includes(id)) {
    for (const z of [-5.4, 5.5])
      add(16, 0.012, 0.09, 0, 0.014, z, trim, 0, false);
    for (const x of [-8, 8]) add(0.09, 0.012, 11, x, 0.014, 0, trim, 0, false);
    for (let k = 0; k < 4; k++)
      add(2.7, 0.42 * (k + 1), 1.05, -6, 0.21 * (k + 1), -1 - k, floor);
    for (const x of [-4.6, -2.8, -1]) {
      const m = new T.Mesh(barrier.geometry, barrier.material);
      m.position.set(x, barrier.size.y / 2, -4.1);
      m.castShadow = m.receiveShadow = true;
      m.userData.shared = true;
      group.add(m);
      world.createCollider(
        new R.ColliderDesc(barrier.colliders[0].shape).setTranslation(
          ...m.position.toArray(),
        ),
        body,
      );
    }
  }
  if (id === 2 || id === 5) {
    for (let k = 0; k < 4; k++) {
      add(5, 3, 2, -12 + k * 5.3, 1.5, -10, k % 2 ? 0x4e7184 : 0xa85f3e);
      for (let j = 0; j < 10; j++)
        add(
          0.09,
          2.8,
          0.07,
          -14.3 + k * 5.3 + j * 0.5,
          1.5,
          -8.98,
          0x59686a,
          0,
          false,
        );
    }
    if (id === 5)
      for (const x of [-14, 14])
        for (const z of [-14, 0, 14]) add(0.7, 9, 0.7, x, 4.5, z, 0x646c63);
  }
  if (id === 3) {
    for (const s of [-1, 1]) {
      add(6, 0.55, 7, s * 7, 1.15, -2, 0xaaa7a1, s * 0.32);
      add(3, 2.3, 7, s * 11.1, 1.15, -2, floor);
    }
    add(5, 0.6, 1, 0, 0.3, -6, trim);
  }
  if (id === 4 || id === 6) {
    for (let k = 0; k < 26; k++) {
      const a = k * 2.4,
        r = 10 + (k % 8),
        g = new T.IcosahedronGeometry(1, 0),
        m = new T.Mesh(
          g,
          new T.MeshStandardMaterial({
            color: k % 2 ? floor : trim,
            flatShading: true,
          }),
        );
      m.scale.set(1.5 + (k % 3), 1 + (k % 4), 1.7);
      m.position.set(Math.cos(a) * r, 0.1, Math.sin(a) * r);
      m.castShadow = true;
      group.add(m);
      g.scale(...m.scale.toArray());
      m.scale.setScalar(1);
      world.createCollider(
        R.ColliderDesc.convexHull(g.attributes.position.array).setTranslation(
          ...m.position.toArray(),
        ),
        body,
      );
    }
  }
  if (id === 6) {
    const dome = new T.Mesh(
      new T.IcosahedronGeometry(4.2, 1),
      new T.MeshStandardMaterial({ color: 0xd3d1bd, flatShading: true }),
    );
    dome.position.set(-6, -0.5, -9);
    dome.castShadow = true;
    group.add(dome);
    world.createCollider(
      R.ColliderDesc.ball(4.2).setTranslation(-6, -0.5, -9),
      body,
    );
    for (const x of [1, 5, 9]) {
      add(0.25, 2, 0.25, x, 1, -8, 0x606475);
      add(3.4, 0.15, 2.8, x, 2, -8, 0x334d72, 0.18);
      for (let j = 0; j < 5; j++)
        add(
          0.025,
          0.02,
          2.7,
          x + (j - 2) * 0.56,
          2.09 + (j - 2) * 0.1,
          -8,
          0x91a9af,
          0,
          false,
        );
    }
  }
  if (id === 7) {
    for (const x of [-7, 7])
      for (const z of [-6, 6]) {
        const ring = new T.Mesh(
          new T.RingGeometry(2.9, 3, 64),
          new T.MeshBasicMaterial({ color: 0xb47778 }),
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(x, 0.016, z);
        group.add(ring);
      }
  }
  if (id === 7) {
    for (const x of [-11, 0, 11])
      add(0.12, 0.02, 34, x, 0.01, 0, trim, 0, false);
    for (const s of [-1, 1]) add(40, 1.2, 0.35, 0, 0.6, s * 17, 0xf7f6f1);
  }
  return () => {
    world.removeRigidBody(body);
    scene.remove(group);
    group.traverse((o) => {
      if (o.userData.shared) return;
      o.geometry?.dispose();
      o.material?.dispose();
    });
  };
}
