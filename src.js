import "./style.css";
import { createDensePhysics } from "./dense-physics.js";
import { readImpacts } from "./impacts.js";
import { createSound } from "./sound.js";
import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import R from "@dimforge/rapier3d-simd-compat";
import { setupLibrary } from "./library.js";
import { items, loadCatalogModel } from "./catalog-models.js";
import { names, loadModel } from "./models.js";
import {
  buildEnvironment,
  environments,
  FIELD_HALF_SIZE,
  ROOM_HALF_SIZE,
  ROOM_HEIGHT,
} from "./world.js";
const LIMIT = 5000;
const $ = (id) => document.getElementById(id);
const icon = (id) =>
  '<i class="ico" aria-hidden="true" style="--icon:url(/icons/' +
  id +
  '.svg)"></i>';
document
  .querySelectorAll("[data-i]")
  .forEach((el) => (el.outerHTML = icon(el.dataset.i)));
const clip = (v, min, max) => Math.max(min, Math.min(max, v));
let noticeTimer;
function notify(msg) {
  $("notice").textContent = msg;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => ($("notice").textContent = ""), 3200);
}
async function start() {
  $("notice").textContent = "Loading scene…";
  const [assets, sky] = await Promise.all([
    Promise.all(names.map((_, i) => loadModel(i))),
    new HDRLoader().loadAsync("/assets/factory_yard.hdr"),
    R.init(),
  ]);
  $("notice").textContent = "";

  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  $("scene").append(renderer.domElement);
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(46, 1, 0.02, 140),
    world = new R.World({ x: 0, y: -9.81, z: 0 });
  world.integrationParameters.normalizedAllowedLinearError = 0.00015;
  world.integrationParameters.normalizedPredictionDistance = 0.002;
  sky.mapping = T.EquirectangularReflectionMapping;
  scene.environment = sky;
  scene.environmentIntensity = 0.85;
  function illuminate(s) {
    s.add(new T.HemisphereLight(0xe2ecff, 0x977d67, 0.55));
    const light = new T.DirectionalLight(0xffdfb4, 2.3);
    light.position.set(-10, 20, 9);
    s.add(light);
    return light;
  }
  const audio = createSound(),
    events = new R.EventQueue(true);
  $("audio").onclick = () => {
    const muted = audio.toggle(),
      button = $("audio");
    button.innerHTML =
      icon(muted ? "volume-x" : "volume-2") +
      "<span>" +
      (muted ? "Muted" : "Sound") +
      "</span>";
    button.setAttribute("aria-pressed", muted);
    button.setAttribute("aria-label", muted ? "Unmute sound" : "Mute sound");
  };
  const sun = illuminate(scene);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sunDirection = sun.position.clone().normalize();
  scene.add(sun.target);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.maxPolarAngle = Math.PI * 0.48;
  controls.minDistance = 0.006;
  controls.maxDistance = FIELD_HALF_SIZE * 2;
  controls.zoomToCursor = true;
  const homeTarget = new T.Vector3(0, 0.45, -0.48);
  const homeOffset = new T.Vector3(3.45, 2.45, 4.8).sub(homeTarget);
  function resetView() {
    controls.target.copy(homeTarget);
    camera.position
      .copy(homeTarget)
      .addScaledVector(homeOffset, Math.max(1, 0.78 / camera.aspect));
    controls.update();
  }
  const buckets = new Map(),
    pending = new Map(),
    dirty = new Set();
  let held = null;
  let generation = 0,
    loadedScene = false;
  function createBucket(t, capacity) {
    const { geometry, material } = assets[t],
      old = buckets.get(t);
    const mesh = new T.InstancedMesh(
      loadedScene && assets[t].lod ? assets[t].lod : geometry,
      material,
      capacity,
    );
    mesh.frustumCulled = false;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.count = old?.mesh.count ?? 0;
    if (old) {
      mesh.instanceMatrix.array.set(old.mesh.instanceMatrix.array);
      scene.remove(old.mesh);
      dirty.delete(old.mesh);
      old.mesh.dispose();
    }
    const bucket = { mesh, capacity, bodies: old?.bodies ?? [] };
    buckets.set(t, bucket);
    scene.add(mesh);
    dirty.add(mesh);
    return bucket;
  }
  async function ensureAsset(t) {
    if (assets[t]) return;
    if (!pending.has(t))
      pending.set(
        t,
        loadCatalogModel(items[t])
          .then((asset) => (assets[t] = asset))
          .finally(() => pending.delete(t)),
      );
    await pending.get(t);
  }
  let densePhysics,
    workerFailed = false,
    audible = false;
  function playImpact(type, impulse, position) {
    if (paused || !audio.enabled()) return;
    const p = proxy.position.copy(position);
    const distance = p.distanceTo(camera.position);
    audio.hit(items[type], impulse, p.project(camera).x, distance);
  }
  function updatePhysics(wake = false) {
    if (total < 450 || workerFailed) return;
    if (!densePhysics) {
      densePhysics = createDensePhysics(
        world,
        buckets,
        assets,
        dirty,
        playImpact,
        (event) => {
          console.error("Background physics failed", event.message);
          densePhysics?.stop();
          densePhysics = undefined;
          workerFailed = true;
          // Resume the local solver from the poses currently shown.
          for (const { mesh, bodies } of buckets.values())
            bodies.forEach((body, i) => {
              mesh.getMatrixAt(i, proxy.matrix);
              proxy.matrix.decompose(
                proxy.position,
                proxy.quaternion,
                proxy.scale,
              );
              body.setTranslation(proxy.position, true);
              body.setRotation(proxy.quaternion, true);
            });
        },
      );
    }
    audible = !!audio.enabled();
    densePhysics.install({
      wake,
      paused: paused || document.hidden,
      speed,
      audible,
    });
  }
  const baseSolverIterations = world.numSolverIterations;
  function selectGeometry(t, bucket) {
    const asset = assets[t];
    // Keep individual catalog pieces at full detail even inside a busy scene.
    const crowded =
      loadedScene &&
      (t < names.length || bucket.bodies.length >= (total >= 2000 ? 24 : 96));
    bucket.mesh.geometry = (crowded && asset.lod) || asset.geometry;
    if (crowded && !asset.lod && t >= names.length && !asset.loadingLod) {
      asset.loadingLod = import("./catalog-lod.js")
        .then(async ({ crowdedModel }) => {
          asset.lod = await crowdedModel(asset.geometry);
          if (buckets.has(t)) selectGeometry(t, buckets.get(t));
        })
        .catch(console.warn);
    }
  }
  let densePixelRatio = 1,
    fastWindows = 0;
  function adjustResolution(frameMs) {
    if (!loadedScene) return;
    let next = densePixelRatio;
    if (frameMs > 21) {
      fastWindows = 0;
      next = Math.max(0.6, next - 0.1);
    } else if (frameMs < 17.6 && ++fastWindows >= 5) {
      fastWindows = 0;
      next = Math.min(1, next + 0.1);
    } else if (frameMs >= 17.6) fastWindows = 0;
    if (next !== densePixelRatio) {
      densePixelRatio = next;
      renderer.setPixelRatio(Math.min(devicePixelRatio, next));
    }
  }
  function quality() {
    world.numSolverIterations =
      total > 2000 ? Math.min(3, baseSolverIterations) : baseSolverIterations;
    const dense = total >= 450;
    if (dense !== loadedScene) {
      loadedScene = dense;
      densePixelRatio = 1;
      fastWindows = 0;
      renderer.setPixelRatio(
        dense
          ? Math.min(devicePixelRatio, 1)
          : Math.min(devicePixelRatio, 1.75),
      );
      sun.castShadow = !dense;
    }
    for (const [t, bucket] of buckets) selectGeometry(t, bucket);
  }
  Promise.all(
    names.map(async (_, t) => {
      const lod = await loadModel(t, true, assets[t].size);
      assets[t].lod = lod.geometry;
      lod.material.dispose();
      if (loadedScene && buckets.has(t))
        buckets.get(t).mesh.geometry = lod.geometry;
    }),
  ).catch(console.warn);
  let selected = 0,
    mode = 0,
    total = 0,
    env = 0,
    paused = false,
    speed = 1,
    friction = 0.65,
    gravity = 9.81,
    cleanup;
  const proxy = new T.Object3D(),
    ray = new T.Raycaster(),
    pointer = new T.Vector2(),
    zeroVelocity = new T.Vector3();
  const previews = new T.Scene();
  illuminate(previews);
  previews.environment = sky;
  const cam = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 20);
  cam.position.set(3, 2.4, 4);
  cam.lookAt(0, 0, 0);
  cam.updateMatrixWorld();
  renderer.setSize(134, 124, false);
  names.forEach((_, i) => {
    const obj = new T.Mesh(assets[i].geometry, assets[i].material);
    const bounds = obj.geometry.boundingBox
      .clone()
      .applyMatrix4(cam.matrixWorldInverse);
    const size = bounds.getSize(new T.Vector3());
    const halfHeight = Math.max(size.y, (size.x * 124) / 134) * 0.58;
    cam.top = halfHeight;
    cam.bottom = -halfHeight;
    cam.right = (halfHeight * 134) / 124;
    cam.left = -cam.right;
    cam.updateProjectionMatrix();
    previews.add(obj);
    renderer.render(previews, cam);
    items[i].meters = Math.max(...assets[i].size.toArray());
    items[i].thumbnail = renderer.domElement.toDataURL();
    previews.remove(obj);
  });
  setupLibrary(items, (i) => {
    selected = i;
    ensureAsset(i).catch(() => notify("Model could not load. Spawn to retry."));
  });
  function resize() {
    const { width: w, height: h } = $("scene").getBoundingClientRect();
    camera.aspect = w / h;
    camera.fov = w < h ? 66 : 46;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  }
  new ResizeObserver(resize).observe($("scene"));
  resize();
  resetView();
  function add(
    t,
    x,
    y,
    z,
    angle = 0,
    velocity,
    colliders = assets[t].colliders,
  ) {
    if (total >= LIMIT) return;
    const { size } = assets[t];
    const desc = R.RigidBodyDesc.dynamic()
      .setTranslation(x, y, z)
      .setRotation(
        new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), angle),
      )
      .setCcdEnabled(!!velocity || Math.min(size.x, size.y, size.z) < 0.08);
    const rb = world.createRigidBody(desc);
    let bucket = buckets.get(t);
    if (!bucket || bucket.bodies.length === bucket.capacity)
      bucket = createBucket(t, Math.min(LIMIT, (bucket?.capacity ?? 8) * 2));
    const slot = bucket.bodies.length;
    rb.userData = {
      type: t,
      slot,
      kg: items[t].kg,
      floor: -Math.max(12, size.length()),
      home: { x, y, z },
    };
    for (const collider of colliders)
      world.createCollider(
        collider
          .setActiveEvents(R.ActiveEvents.COLLISION_EVENTS)
          .setMass(items[t].kg / colliders.length)
          .setFriction(friction)
          .setRestitution(
            [0.09, 0.18, 0.2, 0.48, 0.77, 0.04, 0.04, 0.12][t] ?? 0.18,
          ),
        rb,
      );
    if (velocity) rb.setLinvel(velocity, true);
    bucket.bodies.push(rb);
    bucket.mesh.count++;
    total++;
    syncBody(rb);
  }
  function syncBody(rb) {
    if (!rb.userData) return;
    const { type, slot, home } = rb.userData;
    proxy.position.copy(rb.translation());
    if (
      proxy.position.y < -12 &&
      proxy.position.y < -assets[type].size.length()
    ) {
      proxy.position.copy(home);
      rb.setTranslation(proxy.position, true);
      rb.setLinvel(zeroVelocity, true);
      rb.setAngvel(zeroVelocity, true);
    }
    const mesh = buckets.get(type).mesh;
    proxy.quaternion.copy(rb.rotation());
    proxy.updateMatrix();
    mesh.setMatrixAt(slot, proxy.matrix);
    dirty.add(mesh);
  }
  function tally() {
    $("count").textContent = total.toLocaleString();
    quality();
  }
  function clear() {
    densePhysics?.stop();
    densePhysics = undefined;
    generation++;
    held = null;
    for (const { mesh, bodies } of buckets.values()) {
      for (const body of bodies) world.removeRigidBody(body);
      scene.remove(mesh);
      mesh.dispose();
    }
    buckets.clear();
    dirty.clear();
    events.clear();
    total = 0;
    tally();
  }
  $("clear-all").onclick = () => {
    clear();
    notify("Scene cleared");
  };
  function seed() {
    clear();
    const place = (t, x, z, level = 0, angle = 0) => {
      const h = assets[t].size.y;
      add(t, x, (h + 0.002) * (level + 0.5), z, angle);
    };
    const crate = assets[0].size;
    for (let j = 0; j < 2; j++)
      for (let k = 0; k < 3; k++)
        place(0, -1.58 + k * (crate.x + 0.025), -0.7 + j * (crate.z + 0.025));
    for (let k = 0; k < 2; k++)
      place(0, -1.58 + k * (crate.x + 0.025), -0.7, 1);
    place(0, -1.58, -0.7, 2);
    for (const [x, z] of [
      [0.92, -1.48],
      [1.62, -1.43],
      [1.16, -0.79],
    ])
      place(1, x, z);
    place(1, 0.92, -1.48, 1);
    for (const [x, z] of [
      [-1.77, 1.22],
      [2.15, -0.24],
      [1.89, 1.07],
    ])
      place(2, x, z);
    for (let j = 0; j < 3; j++) place(3, -0.28, 1.16, j, 0.3);
    place(3, 0.46, 1.43);
    place(4, 1.06, 1.1);
    place(5, 1.18, -2.59, 0, -0.1);
    place(6, -1.04, 0.76, 0, 0.1);
    place(7, 0.67, 0.58, 0, -0.4);
    tally();
  }
  environments.forEach((v, i) => $("environment").add(new Option(v, i)));
  function setEnv(i) {
    if (
      i === 1 &&
      [...buckets.keys()].some((t) => {
        const { x, y, z } = assets[t].size;
        return y >= ROOM_HEIGHT || Math.max(x, z) >= 2 * (ROOM_HALF_SIZE - 0.5);
      })
    ) {
      $("environment").value = env;
      $("environment").dispatchEvent(new Event("input"));
      notify("An object in this scene is too large for Plain room");
      return;
    }
    cleanup?.();
    env = i;
    cleanup = buildEnvironment(i, scene, world, assets[5]);
    $("environment").value = i;
    $("environment").dispatchEvent(new Event("input"));
    document.querySelector("h1").textContent = environments[i];
    $("number").textContent = String(i + 1).padStart(2, "0") + " / 08";
    world.forEachRigidBody((b) => {
      if (b.isDynamic()) b.wakeUp();
    });
    updatePhysics(true);
  }
  setEnv(0);
  seed();
  $("environment").onchange = (e) => setEnv(Number(e.target.value));
  $("reset").onclick = () => {
    seed();
    resetView();
    notify("Object layout restored");
  };
  function setMode(i) {
    mode = i;
    controls.enableRotate = i === 0;
    controls.enablePan = i === 0;
    [...$("modes").children].forEach((b, j) => {
      b.classList.toggle("active", i === j);
      b.setAttribute("aria-pressed", i === j);
    });
    $("hint").textContent = [
      "Drag to orbit · Scroll to zoom",
      "Click a surface to place objects",
      "Click to throw · Drag an object to fling",
    ][i];
    renderer.domElement.style.cursor = i ? "crosshair" : "grab";
  }
  ["Orbit", "Place", "Throw"].forEach((s, i) => {
    const b = document.createElement("button");
    b.innerHTML = icon(["orbit", "box", "move-up-right"][i]) + s;
    b.onclick = () => setMode(i);
    $("modes").append(b);
  });
  setMode(0);
  const quantity = () => clip(parseInt($("quantity").value) || 1, 1, LIMIT);
  $("quantity").onchange = () => ($("quantity").value = quantity());
  $("minus").onclick = () =>
    ($("quantity").value = Math.max(1, quantity() - 1));
  $("plus").onclick = () =>
    ($("quantity").value = Math.min(LIMIT, quantity() + 1));
  function updateCameraRange() {
    const distance = controls.getDistance();
    const near = Math.max(0.0003, distance / 360);
    const far = Math.max(140, distance * 5);
    if (camera.near !== near || camera.far !== far) {
      camera.near = near;
      camera.far = far;
      camera.updateProjectionMatrix();
    }
    scene.fog.density = 0.009 * Math.min(1, 15 / distance);
    if (sun.castShadow) {
      const radius = Math.max(0.025, distance * 1.65);
      const shadow = sun.shadow.camera;
      if (shadow.right !== radius) {
        Object.assign(shadow, {
          left: -radius,
          right: radius,
          top: radius,
          bottom: -radius,
          near: radius * 0.4,
          far: radius * 5,
        });
        shadow.updateProjectionMatrix();
        sun.shadow.normalBias = radius / 6000;
      }
      sun.target.position.copy(controls.target);
      sun.position
        .copy(controls.target)
        .addScaledVector(sunDirection, radius * 2.5);
    }
  }
  function frameObjects(center, halfSize) {
    const vertical = Math.tan(T.MathUtils.degToRad(camera.fov / 2)) / 1.18;
    const horizontal = vertical * camera.aspect;
    const view = camera.position.clone().sub(controls.target).normalize();
    const right = new T.Vector3().crossVectors(camera.up, view).normalize();
    const up = new T.Vector3().crossVectors(view, right);
    const corner = new T.Vector3();
    let distance = controls.minDistance;
    for (const x of [-halfSize.x, halfSize.x])
      for (const y of [-halfSize.y, halfSize.y])
        for (const z of [-halfSize.z, halfSize.z]) {
          corner.set(x, y, z);
          const clearance = Math.max(
            Math.abs(corner.dot(right)) / horizontal,
            Math.abs(corner.dot(up)) / vertical,
          );
          distance = Math.max(distance, corner.dot(view) + clearance);
        }
    controls.target.copy(center);
    camera.position.copy(center).addScaledVector(view, distance);
    controls.update();
    updateCameraRange();
  }
  let spawnQueue = Promise.resolve();
  let assembling = false;
  function batch(pos, velocity) {
    const t = selected,
      amount = quantity(),
      version = generation;
    const position = pos?.clone();
    spawnQueue = spawnQueue
      .then(() => spawnBatch(t, amount, version, position, velocity))
      .catch((error) => {
        assembling = false;
        console.error(error);
        notify("Could not finish spawning this group");
      });
  }
  async function spawnBatch(t, amount, version, pos, velocity) {
    if (version !== generation) return;
    if (!assets[t]) {
      try {
        await ensureAsset(t);
      } catch {
        notify("Model could not load. Please retry.");
        return;
      }
    }
    if (version !== generation) return;
    const n = Math.min(amount, LIMIT - total);
    if (!n) {
      notify("5,000 object limit reached");
      return;
    }
    const size = assets[t].size;
    const longest = Math.max(size.x, size.y, size.z);
    const gap = clip(Math.min(size.x, size.y, size.z) * 0.04, 0.0001, 0.08);
    const pitch = size.clone().addScalar(gap);
    const large = longest > 10;
    const fromButton = !pos;
    const drop = fromButton ? clip(longest * 0.4, 0.002, 2.4) : 0;
    const spread = fromButton && !large ? Math.min(3, longest * 2.5) : 0;
    pos =
      pos?.clone() ??
      new T.Vector3(
        controls.target.x + (Math.random() - 0.5) * spread,
        drop,
        controls.target.z + (Math.random() - 0.5) * spread,
      );
    if (velocity) {
      // Throw from just beyond the camera, accounting for the object's extent.
      pos.addScaledVector(
        velocity.clone().normalize(),
        Math.max(2.4, size.length()),
      );
      pos.y -= size.y / 2;
    }
    pos.y = Math.max(0, pos.y);

    let halfField = env === 1 ? ROOM_HALF_SIZE - 0.5 : FIELD_HALF_SIZE - 1;
    // Large bulk drops form shallow pallets instead of intersecting tall towers.
    // A bounded room still uses all available height when floor space runs out.
    let side = n >= 450 ? Math.ceil(Math.sqrt(n / 3)) : Math.ceil(Math.cbrt(n));
    if (env === 1) {
      const layers = Math.floor(ROOM_HEIGHT / pitch.y);
      const maxColumns = Math.floor((halfField * 2) / pitch.x);
      const maxRows = Math.floor((halfField * 2) / pitch.z);
      if (layers * maxColumns * maxRows < n) {
        setEnv(0);
        halfField = FIELD_HALF_SIZE - 1;
        pos.y = drop;
        notify("Moved to Testing ground to fit this spawn");
      } else {
        const perLayer = Math.ceil(n / layers);
        side = Math.max(side, Math.ceil(Math.sqrt(perLayer)));
        if (maxColumns < side || maxRows < side)
          side = Math.max(
            side,
            Math.ceil(perLayer / Math.min(maxColumns, maxRows)),
          );
      }
    }
    const columns = Math.min(n, side, Math.floor((halfField * 2) / pitch.x));
    const rows = Math.min(
      Math.ceil(n / columns),
      side,
      Math.floor((halfField * 2) / pitch.z),
    );
    const layers = Math.ceil(n / (columns * rows));
    const span = new T.Vector3(
      columns * pitch.x,
      layers * pitch.y,
      rows * pitch.z,
    );
    const half = span.clone().multiplyScalar(0.5);
    if (env === 1) pos.y = Math.min(pos.y, ROOM_HEIGHT - span.y);
    pos.x = clip(pos.x, -halfField + half.x, halfField - half.x);
    pos.z = clip(pos.z, -halfField + half.z, halfField - half.z);
    const center = pos.clone().add(new T.Vector3(0, half.y, 0));

    if ((env !== 1 && large) || (fromButton && n >= 450)) {
      const rotation = new T.Quaternion();
      const volume = new R.Cuboid(half.x, half.y, half.z);
      const occupied = () => {
        const at = { x: center.x, y: center.y + gap, z: center.z };
        return densePhysics
          ? densePhysics.intersects(volume, at, rotation)
          : world.intersectionWithShape(at, rotation, volume);
      };
      // Start bulk drops in open space. Spawning thousands of interpenetrating
      // bodies creates both a solver spike and an artificial explosion.
      const openZ = large
        ? Math.min(20 + half.z, halfField - half.z)
        : center.z;
      if (large && fromButton) center.z = Math.max(center.z, openZ);
      if (occupied()) {
        const { x, z } = center;
        for (const [nextX, nextZ] of [
          [x, Math.max(z, openZ)],
          [x, Math.max(z, openZ) + span.z + 1],
          [x + span.x + 1, Math.max(z, openZ)],
          [x - span.x - 1, Math.max(z, openZ)],
          [x, z - span.z - 1],
          [x + span.x + 1, z + span.z + 1],
          [x - span.x - 1, z - span.z - 1],
          [x, -openZ],
        ]) {
          center.x = clip(nextX, -halfField + half.x, halfField - half.x);
          center.z = clip(nextZ, -halfField + half.z, halfField - half.z);
          if (!occupied()) break;
        }
        if (occupied()) {
          if (large) {
            notify("This spawn needs more open ground");
            return;
          }
          center.x = x;
          center.z = z;
        }
      }
    }
    if (velocity) audio.whoosh(velocity.length());
    // A tire normally has twelve wedge colliders around its opening. At high
    // repetition a cylinder retains tread, rolling radius, width and mass.
    const manyTires =
      t === 3 && n + (buckets.get(t)?.bodies.length ?? 0) >= 256;
    const colliders = manyTires
      ? [R.ColliderDesc.cylinder(size.y / 2, Math.max(size.x, size.z) / 2)]
      : assets[t].colliders;
    let sliceStart = performance.now();
    assembling = n >= 450;
    for (let i = 0; i < n; i++) {
      const x = center.x + ((i % columns) - (columns - 1) / 2) * pitch.x;
      const y = pos.y + (Math.floor(i / (columns * rows)) + 0.5) * pitch.y;
      const z =
        center.z +
        ((Math.floor(i / columns) % rows) - (rows - 1) / 2) * pitch.z;
      add(t, x, y, z, 0, velocity, colliders);
      if (
        assembling &&
        (i & 31) === 31 &&
        performance.now() - sliceStart >= 7
      ) {
        tally();
        await new Promise((resolve) => requestAnimationFrame(resolve));
        if (version !== generation) {
          assembling = false;
          return;
        }
        sliceStart = performance.now();
      }
    }
    assembling = false;
    const bounds = new T.Box3().setFromCenterAndSize(center, span);
    if (
      large ||
      n >= 450 ||
      bounds.containsPoint(camera.position) ||
      (fromButton && longest < 0.08)
    ) {
      if (fromButton && !large) {
        center.y -= drop * 0.5;
        half.y += drop * 0.5;
      }
      frameObjects(center, half);
    }
    tally();
    updatePhysics();
  }
  $("spawn").onclick = () => batch();
  const direction = new T.Vector3(),
    plane = new T.Plane(),
    anchor = new T.Vector3(),
    last = new T.Vector3(),
    v = new T.Vector3();
  let stamp = 0,
    heldHeight = 0,
    offset = new T.Vector3();
  function aim(e) {
    const r = renderer.domElement.getBoundingClientRect();
    pointer.set(
      ((e.clientX - r.left) / r.width) * 2 - 1,
      1 - ((e.clientY - r.top) / r.height) * 2,
    );
    ray.setFromCamera(pointer, camera);
  }
  renderer.domElement.addEventListener("pointerdown", (e) => {
    if (!mode || e.button !== 0) return;
    aim(e);
    let picked, distance, position, rotation;
    if (densePhysics) {
      const hit = densePhysics.pick(ray.ray, camera.far, R.Ray);
      if (hit) ({ body: picked, distance, position, rotation } = hit);
    } else {
      const hit = world.castRay(
        new R.Ray(ray.ray.origin, ray.ray.direction),
        camera.far,
        true,
      );
      picked = hit?.collider.parent();
      distance = hit?.timeOfImpact;
    }
    const point = picked ? ray.ray.at(distance, new T.Vector3()) : null;
    if (mode === 1) {
      if (point) batch(point);
      return;
    }
    if (picked?.isDynamic()) {
      held = picked;
      position ??= held.translation();
      rotation ??= held.rotation();
      densePhysics?.send("grab", null, held.handle);
      plane.setFromNormalAndCoplanarPoint(
        camera.getWorldDirection(direction),
        point,
      );
      offset.copy(position).sub(point);
      last.copy(position);
      heldHeight = -assets[held.userData.type].geometry.boundingBox
        .clone()
        .applyMatrix4(new T.Matrix4().makeRotationFromQuaternion(rotation)).min
        .y;
      v.setScalar(0);
      stamp = performance.now();
      held.setBodyType(R.RigidBodyType.KinematicPositionBased, true);
      renderer.domElement.setPointerCapture(e.pointerId);
    } else {
      batch(ray.ray.origin, ray.ray.direction.clone().multiplyScalar(17));
    }
  });
  renderer.domElement.addEventListener("pointermove", (e) => {
    if (!held) return;
    aim(e);
    if (ray.ray.intersectPlane(plane, anchor)) {
      anchor.add(offset);
      anchor.y = Math.max(heldHeight, anchor.y);
      const now = performance.now();
      v.copy(anchor)
        .sub(last)
        .multiplyScalar(1000 / Math.max(8, now - stamp))
        .clampLength(0, 24);
      last.copy(anchor);
      stamp = now;
      held.setNextKinematicTranslation(anchor);
      densePhysics?.send("drag", anchor, held.handle);
    }
  });
  function release() {
    if (held) {
      held.setBodyType(R.RigidBodyType.Dynamic, true);
      if (v.lengthSq() > 1) held.enableCcd(true);
      const velocity = performance.now() - stamp < 130 ? v : zeroVelocity;
      held.setLinvel(velocity, true);
      densePhysics?.send("release", velocity, held.handle);
      if (performance.now() - stamp < 130 && v.length() > 1)
        audio.whoosh(v.length());
      held = null;
    }
  }
  renderer.domElement.addEventListener("pointerup", release);
  renderer.domElement.addEventListener("pointercancel", release);
  function slider(label, min, max, step, val, unit, change) {
    const el = document.createElement("label");
    el.innerHTML =
      '<span class="slider-label">' +
      label +
      '<output></output></span><input type="range" min="' +
      min +
      '" max="' +
      max +
      '" step="' +
      step +
      '" value="' +
      val +
      '">';
    const input = el.querySelector("input"),
      out = el.querySelector("output");
    function update() {
      out.textContent = Number(input.value).toFixed(2) + unit;
      change(+input.value);
    }
    input.setAttribute("aria-label", label);
    input.oninput = update;
    update();
    $("sliders").append(el);
  }
  slider("Gravity", 0, 24, 0.01, gravity, " m/s²", (n) => {
    gravity = n;
    densePhysics?.send("gravity", n);
    world.gravity = { x: 0, y: -n, z: 0 };
    world.forEachRigidBody((b) => {
      if (b.isDynamic()) b.wakeUp();
    });
  });
  slider("Time scale", 0.1, 2, 0.05, speed, "×", (n) => {
    speed = n;
    densePhysics?.send("speed", n);
  });
  slider("Friction", 0, 2, 0.05, friction, "", (n) => {
    friction = n;
    densePhysics?.send("friction", n);
    world.forEachRigidBody((b) => {
      if (!b.isDynamic()) return;
      for (let j = 0; j < b.numColliders(); j++) b.collider(j).setFriction(n);
    });
  });
  slider("Sound volume", 0, 100, 1, 65, "%", (n) => audio.setVolume(n / 100));
  function syncPause() {
    densePhysics?.send("pause", paused || document.hidden);
  }
  document.addEventListener("visibilitychange", syncPause);
  function pause() {
    paused = !paused;
    syncPause();
    $("pause").innerHTML =
      icon(paused ? "play" : "pause") + (paused ? "Resume" : "Pause");
    $("state").textContent = paused ? "PAUSED" : "LIVE";
  }
  $("pause").onclick = pause;
  window.addEventListener("keydown", (e) => {
    if (e.code === "Space" && e.target === document.body) {
      e.preventDefault();
      pause();
    }
  });
  $("help").onclick = () => document.querySelector("dialog").showModal();
  $("close").onclick = () => document.querySelector("dialog").close();
  let prev = performance.now(),
    acc = 0,
    frames = 0,
    since = prev;
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.08, (now - prev) / 1000);
    prev = now;
    if (densePhysics) {
      const enabled = !!audio.enabled();
      if (audible !== enabled) densePhysics.send("audio", enabled);
      audible = enabled;
      if (!paused) densePhysics.render(now);
      acc = 0;
    } else if (!paused && !assembling) {
      // A long frame should not trigger a chain of expensive catch-up steps.
      // Keep fixed timesteps and let simulation time slow down under pressure.
      const frameBudget = total > 2000 ? Math.ceil(speed) : 5;
      acc = Math.min(acc + dt * speed, frameBudget / 60);
      while (acc >= 1 / 60) {
        world.step(events);
        readImpacts(world, events, audio.enabled(), playImpact);
        acc -= 1 / 60;
      }
    }
    if (!paused && !densePhysics) world.forEachActiveRigidBody(syncBody);
    for (const mesh of dirty) {
      mesh.instanceMatrix.clearUpdateRanges();
      mesh.instanceMatrix.addUpdateRange(0, mesh.count * 16);
      mesh.instanceMatrix.needsUpdate = true;
    }
    dirty.clear();
    controls.update();
    updateCameraRange();
    renderer.render(scene, camera);
    frames++;
    if (now - since >= 800) {
      const frameMs = (now - since) / frames;
      $("fps").textContent = Math.round(1000 / frameMs);
      adjustResolution(frameMs);
      since = now;
      frames = 0;
    }
  }
  requestAnimationFrame(frame);
}
start().catch((err) => {
  console.error(err);
  $("notice").textContent =
    "The simulator needs WebGL 2. Enable hardware acceleration and reload.";
});
