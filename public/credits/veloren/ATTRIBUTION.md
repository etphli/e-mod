# Veloren voxel supplement

The models and thumbnails in this supplement are modified copies of voxel artwork by Project Veloren and its contributors. They are distributed under the GNU General Public License, version 3 or later (GPL-3.0-or-later). Copyright (C) 2018–2023 Project Veloren, as stated in the upstream license notice. See the accompanying LICENSE for the full original license and warranty notice.

- [Pinned Veloren source commit](https://github.com/veloren/veloren/commit/131d1193387861d35c74655662148f303c22c5b4)
- [Original voxel artwork directory](https://github.com/veloren/veloren/tree/131d1193387861d35c74655662148f303c22c5b4/assets/voxygen/voxel)
- [Upstream license](https://raw.githubusercontent.com/veloren/veloren/131d1193387861d35c74655662148f303c22c5b4/LICENSE)
- [Upstream credits and asset-specific licenses](https://raw.githubusercontent.com/veloren/veloren/131d1193387861d35c74655662148f303c22c5b4/assets/credits.ron)

The source commit is 131d1193387861d35c74655662148f303c22c5b4. The selected models exclude the separately licensed glider, ingots, and wood log listed under Models in the upstream credits. See upstream-models.json for the original filenames, model indices, Git blob hashes, and output checksums for each pair.

Conversion changes dated 2026-12-02 include static assembly of creature segments, omission of editing markers, extraction and merging of exposed voxel faces, recentering and scaling in metres, conversion of the palette to normalized linear vertex colors, and transparent thumbnail rendering. Creature poses are static approximations using the original rig offsets and idle-animation data. Catalog sizes and masses are estimates for the simulator.

When distributing the converted meshes or thumbnails, keep this notice, LICENSE, and the accompanying corresponding source available with the artwork. The corresponding source archive includes the editable upstream VOX files, the rig data and original load code consulted for multipart creatures, the frozen conversion recipe, and the scripts to regenerate the GLB and WebP files. To regenerate after extracting, run `python3 rebuild.py` with NumPy and Pillow installed.

E Mod applies additional per-model mass and dimension estimates on 2026-12-02. The file meter-and-mass-adjustments.json records [kilograms, meters] by upstream path. Use resize.py on the rebuilt GLBs to reproduce the final dimension for each changed model.
