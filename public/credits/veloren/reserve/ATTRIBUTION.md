# Veloren voxel reserve

The meshes and thumbnails are modified copies of voxel artwork by Project Veloren and its contributors, distributed under the GNU General Public License, version 3 or later (GPL-3.0-or-later). Copyright (C) 2018–2023 Project Veloren, as stated in the upstream notice. The accompanying LICENSE contains the full license and warranty notice. The original credits are included in credits.ron.

- [Pinned Veloren source commit](https://github.com/veloren/veloren/commit/131d1193387861d35c74655662148f303c22c5b4)
- [Upstream license](https://github.com/veloren/veloren/blob/131d1193387861d35c74655662148f303c22c5b4/LICENSE)
- [Upstream credits and asset-specific licenses](https://github.com/veloren/veloren/blob/131d1193387861d35c74655662148f303c22c5b4/assets/credits.ron)

The pack uses the 131d1193387861d35c74655662148f303c22c5b4 source snapshot. The models listed under separate terms in the original credits are excluded. upstream-models.json lists each mesh's original VOX files, model indices, Git blob identifiers, and derivative checksums.

Modifications dated 2026-12-02 include static assembly of character and vehicle segments, omission of editor or in-game sprite markers, frozen colors for procedurally colored scenery, removal of interior voxel faces, merging of coplanar faces, conversion to linear vertex colors, recentering, and scaling in metres. Camera placement and shading for thumbnails are part of the recipe. The longest mesh dimension is the catalog's metre value. Those values are estimated physical sizes and the masses use estimated material densities or a vehicle-specific estimate.

When redistributing the artwork, keep this notice and LICENSE and make the corresponding source available with it. The archive veloren-reserve-corresponding-source.tar.gz includes the editable VOX binaries, consulted rig and palette data, frozen recipe, and converter scripts. Extract the archive and run `python3 build_reserve.py` inside its top-level directory with NumPy and Pillow installed. The build writes GLB files, transparent WebP thumbnails, and the catalog and provenance JSON.
