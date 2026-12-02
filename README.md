# E Mod

A Three.js and Rapier physics sandbox with 2,000 searchable object types, eight environments and up to 5,000 placed objects. One simulation unit is one meter. The library shows the longest dimension and approximate mass of each object. For example, the basketball measures 24 cm across.

[Play E Mod](https://e-mod.vercel.app)

## Run locally

Install Node.js 22.12 or later, then run:

```sh
npm ci
npm run dev
```

Use `npm test` to check the catalog and its mesh dimensions, `npm run build` for a production build and `npm run preview` to serve it locally.

## Controls

- **/** — open the object library and focus the search bar. Search by name or category and select a result to spawn it.
- **1 · Orbit** — drag to rotate, scroll or pinch to zoom.
- **2 · Place** — select a model and click a surface to drop it. Change quantity to place a group.
- **3 · Throw** — click a surface to launch toward it, or drag an existing object and release to fling it.
- **Space** — pause or resume. Adjust gravity, time scale and friction in the inspector.
- **Switch environment** — change the surrounding geometry while keeping your objects and physics settings.
- **Sound** — 50 synthesized impact sounds respond to material, impulse and position. Fast throws produce a short rush of air. Use the right rail to mute and the Physics drawer to adjust volume. Audio starts after your first interaction.
- **Clear all** — empty the scene while keeping the environment and physics settings.
- **Reset** — restore the starting object layout and camera.

At 450 objects, a Web Worker runs Rapier independently of the camera. The renderer interpolates positions and rotations between physics updates. Repeated models share draw calls and use lower-detail meshes in crowded scenes. Large tire batches use a cylindrical collision shape with the original rolling radius, width, and mass. The simulation uses WebGL 2 and SIMD-enabled WebAssembly. Performance at maximum capacity depends on the device and the number of simultaneous contacts. Models and materials are served with the app.

## Asset credits

Each entry in `catalog.json` records its source collection and original model path. Models and thumbnails are bundled locally and load on demand.

- Kenney models are licensed under CC0. [Source collection](https://github.com/shorepine/kenney/tree/3694c6879e487c108f55677be7dd2ca75b07cc3b/3d)
- The Base Mesh models are licensed under CC0. [GLB collection](https://github.com/M3-org/base-meshes/tree/2b944200d24c8a7caf698257a3047619d3ab9268) · [USD collection](https://github.com/chibifire-stages/thebasemesh-stage/tree/00266396a3c75d2e03ef4badc75e14d45c8f90a3)
- Quaternius models use CC0. [Pack licenses and original sources](https://github.com/trebeljahr/quaternius-showcase/blob/0128ca510d653bb04d6d1e4885bd8890b5050b4f/LICENSES.md)
- Veloren artwork and its converted meshes and thumbnails are licensed under GPL-3.0-or-later. [Attribution and conversion notes](public/credits/veloren/ATTRIBUTION.md) · [License](public/credits/veloren/LICENSE) · [Corresponding source](public/credits/veloren/veloren-corresponding-source.tar.gz)

Additional Veloren models are credited in the [reserve attribution](public/credits/veloren/reserve/ATTRIBUTION.md) and have a separate [corresponding source archive](public/credits/veloren/reserve/veloren-reserve-corresponding-source.tar.gz).

The Khronos sample collection includes individually licensed works. [Credits, licenses, and transformation notes](public/credits/sample-assets.md)

NASA models are adapted from the NASA 3D Resources collection for real-time rendering. [Per-model author credits and original NASA pages](public/credits/nasa-models.json) · [NASA media usage guidelines](https://www.nasa.gov/nasa-brand-center/images-and-media/)

The crate, steel barrel, tire, road barrier, cardboard box, and toolbox use existing Poly Haven models, optimized for instanced rendering. The concrete surface and industrial lighting are also from Poly Haven. All models from Poly Haven are distributed under CC0. Search the original slug from `catalog.json` in the [Poly Haven model library](https://polyhaven.com/models).

- [Wooden Crate 01](https://polyhaven.com/a/wooden_crate_01)
- [Barrel 03](https://polyhaven.com/a/barrel_03)
- [Old Tyre](https://polyhaven.com/a/old_tyre)
- [Concrete Road Barrier](https://polyhaven.com/a/concrete_road_barrier)
- [Cardboard Box 01](https://polyhaven.com/a/cardboard_box_01)
- [Metal Toolbox](https://polyhaven.com/a/metal_toolbox)
- [Concrete Floor 02](https://polyhaven.com/a/concrete_floor_02)
- [Factory Yard](https://polyhaven.com/a/factory_yard)
