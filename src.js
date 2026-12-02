import "./style.css";
import { createSound } from "./sound.js";
import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import R from "@dimforge/rapier3d-compat";
import { names, loadModel } from "./models.js";
import { environments, buildEnvironment } from "./world.js";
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
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  $("scene").append(renderer.domElement);
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(48, 1, 0.12, 300),
    world = new R.World({ x: 0, y: -9.81, z: 0 });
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
  Object.assign(sun.shadow.camera, {
    left: -24,
    right: 24,
    top: 24,
    bottom: -24,
    far: 80,
  });
  sun.shadow.normalBias = 0.025;
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.maxPolarAngle = Math.PI * 0.48;
  controls.minDistance = 2;
  controls.maxDistance = 33;
  controls.maxZoom = 5;
  controls.target.set(0, 1.4, -0.8);
  camera.position.set(9.5, 5.3, 12.8);
  controls.update();
  controls.saveState();
  const bodies = names.map(() => []),
    meshes = assets.map(({ geometry, material }) => {
      const mesh = new T.InstancedMesh(geometry, material, 2000);
      mesh.count = 0;
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      scene.add(mesh);
      return mesh;
    });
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
    pointer = new T.Vector2();
  const previews = new T.Scene();
  illuminate(previews);
  previews.environment = sky;
  const cam = new T.OrthographicCamera(-1.48, 1.48, 1.38, -1.38, 0.1, 20);
  cam.position.set(3, 2.4, 4);
  cam.lookAt(0, 0, 0);
  renderer.setSize(134, 124, false);
  names.forEach((n, i) => {
    const obj = new T.Mesh(assets[i].geometry, assets[i].material);
    previews.add(obj);
    renderer.render(previews, cam);
    const b = document.createElement("button");
    b.innerHTML =
      '<img alt="" src="' +
      renderer.domElement.toDataURL() +
      '"><span>' +
      n +
      "</span>";
    b.onclick = () => {
      selected = i;
      [...$("library").children].forEach((el, j) => {
        el.classList.toggle("active", i === j);
        el.setAttribute("aria-pressed", i === j);
      });
    };
    $("library").append(b);
    previews.remove(obj);
  });
  $("library").firstChild.click();
  function resize() {
    const { width: w, height: h } = $("scene").getBoundingClientRect();
    camera.aspect = w / h;
    camera.fov = w < h ? 66 : 46;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  }
  new ResizeObserver(resize).observe($("scene"));
  resize();
  function add(t, x, y, z, angle = 0, velocity) {
    if (total >= 2000) return;
    const desc = R.RigidBodyDesc.dynamic()
      .setTranslation(x, y, z)
      .setRotation(
        new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), angle),
      )
      .setCcdEnabled(!!velocity);
    const rb = world.createRigidBody(desc);
    rb.userData = t;
    const shapes = [
      () => R.ColliderDesc.cuboid(1.15, 0.56, 0.66),
      () => R.ColliderDesc.cylinder(0.945, 0.654),
      () => R.ColliderDesc.cone(0.82, 0.59),
      () => R.ColliderDesc.cylinder(0.24, 0.79),
      () => R.ColliderDesc.ball(0.62),
      () => R.ColliderDesc.cuboid(1.4, 0.75, 0.58),
      () => R.ColliderDesc.cuboid(0.6, 0.55, 0.8),
      () => R.ColliderDesc.cuboid(0.7, 0.41, 0.38),
    ];
    const colliders =
      t === 3
        ? Array.from({ length: 10 }, (_, k) => {
            const a = (k * Math.PI) / 5;
            return R.ColliderDesc.roundCuboid(0.17, 0.17, 0.15, 0.072)
              .setTranslation(0.55 * Math.sin(a), 0, 0.55 * Math.cos(a))
              .setRotation(
                new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), a),
              );
          })
        : [shapes[t]()];
    for (const collider of colliders)
      world.createCollider(
        collider
          .setActiveEvents(R.ActiveEvents.COLLISION_EVENTS)
          .setDensity([1.7, 2.2, 0.8, 1.5, 0.55, 4, 0.32, 2.6][t])
          .setFriction(friction)
          .setRestitution([0.09, 0.18, 0.2, 0.48, 0.77, 0.04, 0.04, 0.12][t]),
        rb,
      );
    if (velocity) rb.setLinvel(velocity, true);
    bodies[t].push(rb);
    meshes[t].count = bodies[t].length;
    $("count").textContent = (++total).toLocaleString();
  }
  function seed() {
    for (const a of bodies) {
      a.forEach((b) => world.removeRigidBody(b));
      a.length = 0;
    }
    meshes.forEach((m) => (m.count = 0));
    total = 0;
    for (let j = 0; j < 2; j++)
      for (let k = 0; k < 3; k++)
        add(0, -3.5 + k * 2.32, 0.57, -1.7 + j * 1.35);
    for (let k = 0; k < 2; k++) add(0, -3.5 + k * 2.32, 1.7, -1.7);
    add(0, -3.5, 2.84, -1.7);
    for (const [x, z] of [
      [2.8, -3.6],
      [4.3, -3.4],
      [3.3, -2.2],
    ])
      add(1, x, 0.96, z);
    add(1, 2.8, 2.87, -3.6);
    for (const [x, z] of [
      [-4, 2.5],
      [4.9, -0.35],
      [4.8, 2.4],
    ])
      add(2, x, 0.84, z);
    for (let j = 0; j < 3; j++) add(3, -0.7, 0.25 + j * 0.5, 3.1, 0.3);
    add(3, 0.95, 0.25, 3.6);
    add(4, 3.05, 0.63, 2.85);
    add(5, 4, 0.77, -5.6, -0.1);
    add(6, -2.7, 0.56, 2.2, 0.1);
    add(7, 1.5, 0.42, 1.5, -0.4);
  }
  environments.forEach((v, i) => $("environment").add(new Option(v, i)));
  function setEnv(i) {
    cleanup?.();
    env = i;
    cleanup = buildEnvironment(i, scene, world, assets[5]);
    document.querySelector("h1").textContent = environments[i];
    $("number").textContent = String(i + 1).padStart(2, "0") + " / 08";
    bodies.flat().forEach((b) => b.wakeUp());
  }
  setEnv(0);
  seed();
  $("environment").onchange = (e) => setEnv(Number(e.target.value));
  $("reset").onclick = () => {
    seed();
    controls.reset();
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
  const quantity = () => clip(parseInt($("quantity").value) || 1, 1, 2000);
  $("quantity").onchange = () => ($("quantity").value = quantity());
  $("minus").onclick = () =>
    ($("quantity").value = Math.max(1, quantity() - 1));
  $("plus").onclick = () =>
    ($("quantity").value = Math.min(2000, quantity() + 1));
  function batch(pos, velocity) {
    const n = Math.min(quantity(), 2000 - total);
    if (!n) {
      notify("2,000 object limit reached");
      return;
    }
    if (velocity) audio.whoosh(velocity.length());
    const pitch = [2.55, 1.5, 1.45, 1.7, 1.35, 3.05, 1.85, 1.7][selected];
    const side = Math.min(14, Math.ceil(Math.cbrt(n))),
      rows = Math.min(side, Math.ceil(n / side));
    for (let i = 0; i < n; i++)
      add(
        selected,
        clip(
          pos.x,
          -30 + ((side - 1) * pitch) / 2,
          30 - ((side - 1) * pitch) / 2,
        ) +
          ((i % side) - (side - 1) / 2) * pitch,
        pos.y + 1 + Math.floor(i / (side * rows)) * 1.95,
        clip(
          pos.z,
          -30 + ((rows - 1) * pitch) / 2,
          30 - ((rows - 1) * pitch) / 2,
        ) +
          ((Math.floor(i / side) % rows) - (rows - 1) / 2) * pitch,
        Math.random() * 0.15,
        velocity,
      );
  }
  $("spawn").onclick = () =>
    batch(new T.Vector3(Math.random() * 3, 4, Math.random() * 2));
  const direction = new T.Vector3(),
    plane = new T.Plane(),
    anchor = new T.Vector3(),
    last = new T.Vector3(),
    v = new T.Vector3();
  let held = null,
    stamp = 0,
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
    const hit = ray
      .intersectObjects(scene.children, true)
      .find((h) => h.object.isMesh);
    if (mode === 1) {
      if (hit) batch(hit.point);
      return;
    }
    const idx = meshes.indexOf(hit?.object);
    if (idx >= 0) {
      held = bodies[idx][hit.instanceId];
      plane.setFromNormalAndCoplanarPoint(
        camera.getWorldDirection(direction),
        hit.point,
      );
      offset.copy(held.translation()).sub(hit.point);
      last.copy(held.translation());
      v.setScalar(0);
      stamp = performance.now();
      held.setBodyType(R.RigidBodyType.KinematicPositionBased, true);
      renderer.domElement.setPointerCapture(e.pointerId);
    } else {
      const p = ray.ray.at(2.4, new T.Vector3());
      batch(p, ray.ray.direction.clone().multiplyScalar(17));
    }
  });
  renderer.domElement.addEventListener("pointermove", (e) => {
    if (!held) return;
    aim(e);
    if (ray.ray.intersectPlane(plane, anchor)) {
      anchor.add(offset);
      anchor.y = Math.max(0.8, anchor.y);
      const now = performance.now();
      v.copy(anchor)
        .sub(last)
        .multiplyScalar(1000 / Math.max(8, now - stamp))
        .clampLength(0, 24);
      last.copy(anchor);
      stamp = now;
      held.setNextKinematicTranslation(anchor);
    }
  });
  function release() {
    if (held) {
      held.setBodyType(R.RigidBodyType.Dynamic, true);
      held.setLinvel(
        performance.now() - stamp < 130 ? v : { x: 0, y: 0, z: 0 },
        true,
      );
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
    world.gravity = { x: 0, y: -n, z: 0 };
    bodies.flat().forEach((b) => b.wakeUp());
  });
  slider("Time scale", 0.1, 2, 0.05, speed, "×", (n) => (speed = n));
  slider("Friction", 0, 2, 0.05, friction, "", (n) => {
    friction = n;
    bodies.flat().forEach((b) => {
      for (let j = 0; j < b.numColliders(); j++) b.collider(j).setFriction(n);
    });
  });
  slider("Sound volume", 0, 100, 1, 65, "%", (n) => audio.setVolume(n / 100));
  function pause() {
    paused = !paused;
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
    if (!paused) {
      acc += dt * speed;
      while (acc >= 1 / 60) {
        world.step(events);
        events.drainCollisionEvents((a, b, started) => {
          if (!started || !audio.enabled()) return;
          const c1 = world.getCollider(a),
            c2 = world.getCollider(b);
          if (!c1 || !c2) return;
          const one = c1.parent(),
            two = c2.parent();
          const moving =
            one.isDynamic() &&
            (!two.isDynamic() || one.linvel().y < two.linvel().y)
              ? one
              : two;
          if (moving.userData == null) return;
          let impulse = 0;
          world.contactPair(c1, c2, (manifold) => {
            for (let j = 0; j < manifold.numContacts(); j++)
              impulse += manifold.contactImpulse(j);
          });
          if (impulse < 0.14) return;
          const position = direction.copy(moving.translation()),
            distance = position.distanceTo(camera.position);
          audio.hit(
            moving.userData,
            impulse,
            position.project(camera).x,
            distance,
          );
        });
        acc -= 1 / 60;
      }
    }
    bodies.forEach((arr, i) => {
      arr.forEach((rb, j) => {
        if (rb.translation().y < -12) {
          rb.setTranslation({ x: 0, y: 4, z: 0 }, true);
          rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
        }
        proxy.position.copy(rb.translation());
        proxy.quaternion.copy(rb.rotation());
        proxy.updateMatrix();
        meshes[i].setMatrixAt(j, proxy.matrix);
      });
      meshes[i].instanceMatrix.needsUpdate = true;
      meshes[i].boundingSphere = null;
    });
    controls.update();
    renderer.render(scene, camera);
    frames++;
    if (now - since >= 800) {
      $("fps").textContent = Math.round((frames * 1000) / (now - since));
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
