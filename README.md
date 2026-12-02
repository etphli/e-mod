# E Mod

A Three.js and Rapier physics sandbox with 1,000 searchable object types, eight environments and up to 5,000 placed objects. Try throwing a 15 kg penguin into a 160 kg anvil. Catalog weights are approximate masses in kilograms and are applied to the rigid bodies. Small and oversized models use sandbox-friendly visual scales.

[Play E Mod](https://e-mod.vercel.app)

## Run locally

Install Node.js 22.12 or later, then run:

```sh
npm ci
npm run dev
```

Use `npm run build` for a production build and `npm run preview` to serve it locally.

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

The simulation uses WebGL 2 and WebAssembly. Performance at maximum capacity depends on the device and the number of simultaneous contacts. Models and materials are served with the app.

## Asset credits

The 992 additional models are by [Kenney](https://kenney.nl), distributed under CC0. The source paths in `catalog.json` refer to the [pinned asset collection](https://github.com/shorepine/kenney/tree/3694c6879e487c108f55677be7dd2ca75b07cc3b/3d). Bundled models and thumbnails use baked vertex colors and load on demand.

The crate, steel barrel, tire, road barrier, cardboard box, and toolbox use existing Poly Haven models, optimized for instanced rendering. The concrete surface and industrial lighting are also from Poly Haven. The assets are distributed under CC0.

- [Wooden Crate 01](https://polyhaven.com/a/wooden_crate_01)
- [Barrel 03](https://polyhaven.com/a/barrel_03)
- [Old Tyre](https://polyhaven.com/a/old_tyre)
- [Concrete Road Barrier](https://polyhaven.com/a/concrete_road_barrier)
- [Cardboard Box 01](https://polyhaven.com/a/cardboard_box_01)
- [Metal Toolbox](https://polyhaven.com/a/metal_toolbox)
- [Concrete Floor 02](https://polyhaven.com/a/concrete_floor_02)
- [Factory Yard](https://polyhaven.com/a/factory_yard)
