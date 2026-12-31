# External 3D Assets Drop-In Directory

Place your binary glTF 2.0 (`.glb`) assets in this folder and enable them in `manifest.json`:

1. Set `"autoLoadAll": true` in `public/models/manifest.json` once all 6 `.glb` files are placed here, **or** add each filename individually to `"available": ["girlfriend.glb", ...]`.
2. See `ASSETS_SPEC.md` in the repository root (and `src/config/assetManifest.ts`) for exact bone names, proportions, orientation, pivot conventions, and poly budgets.

Expected files:
- `girlfriend.glb`
- `boyfriend.glb`
- `rose_bloom.glb`
- `bouquet_wrap.glb`
- `props_world.glb`
- `gift_box.glb`
