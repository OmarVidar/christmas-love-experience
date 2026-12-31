# 3D Assets Specification & Drop-In Guide

The interactive 11-chapter engine is fully implemented and modularly wired to load external **binary glTF 2.0 (`.glb`)** models from `public/models/`. Until you drop in your production 3D assets, lightweight articulated stand-ins keep the entire journey playable and testable.

---

## How to Install Your 3D Assets (2 Steps)

1. Place your exported `.glb` files in `public/models/`.
2. Open `public/models/manifest.json` and either:
   - Set `"autoLoadAll": true` once all 6 files are present, **or**
   - List each ready filename inside `"available": ["girlfriend.glb", "rose_bloom.glb"]` as you finish them one by one.

No source code edits are required.

---

## Global Technical Conventions (Apply to Every `.glb`)

- **Format:** Binary glTF 2.0 (`.glb`), Y-up, meters scale (`1 unit = 1 meter`).
- **Facing Direction:** Front of characters, mailbox door, bench seat, and envelope faces **`+Z`** in glTF (which corresponds to `-Y` in Blender when exporting with `+Y Up`).
- **Pivot / Grounding:** Bottom of boots, stem bases, lantern/mailbox posts, and bench legs rest cleanly on **`Y = 0`** at `(0, 0, 0)`.
- **Materials:** Standard glTF PBR (`MeshStandardMaterial` / Principled BSDF). Embed textures (WebP/PNG, max `1024×1024` for characters, `512×512` for props/petals) to minimize HTTP requests on mobile.
- **Visual Direction (from `A Modern Christmas Love Journey.png`):** Matte-velvet porcelain/felt miniature figurine finish (`roughness 0.58–0.85`), deep espresso hair, cream wool coat (`#E3D4C2`), burgundy knit scarf (`#6F1C30`), dark charcoal overcoat (`#312F36`), velvety burgundy & warm ivory roses.

---

## Required 3D Assets (`public/models/`)

### 1. `girlfriend.glb` *(Critical — Chapter 1 onward)*
- **Look:** Miniature 3D anime-inspired adult woman (~2.7 heads tall), soft warm facial features, glossy expressive eyes, rosy blush, flowing dark wavy hair with delicate snow flecks on crown, tailored A-line cream wool winter coat with buttons, chunky burgundy knit scarf with flowing trailing tail, dark tights, and espresso winter boots.
- **Height:** `~1.06 m` (soles at `Y = 0`).
- **Poly Budget:** `8,000 – 18,000` triangles; 1K embedded PBR textures.
- **Required Skeleton Bones** *(Mixamo names are also automatically mapped via `src/config/characterSpec.ts`)*:
  - Core: `Root`, `Hips`, `Spine`, `Chest`, `Neck`, `Head`
  - Arms: `Shoulder_L`, `UpperArm_L`, `Forearm_L`, `Hand_L`, `Shoulder_R`, `UpperArm_R`, `Forearm_R`, `Hand_R`
  - Legs: `Thigh_L`, `Shin_L`, `Foot_L`, `Thigh_R`, `Shin_R`, `Foot_R`
- **Optional Expressive / Physics Bones & Nodes (automatically animated when present):**
  - `Scarf_1` → `Scarf_2` → `Scarf_3` (parented to `Chest`, drives trailing scarf motion when walking)
  - `HairBack_L`, `HairBack_C`, `HairBack_R` (parented to `Head`, gentle hair sway)
  - `Eyelid_L`, `Eyelid_R` (parented to `Head`, scaled in Z for smooth natural blinking)
  - `SmileCrescents` (parented to `Head`, joyful closed-eye `^ ^` smile shown when offering bouquet & hugging)

### 2. `boyfriend.glb` *(Secondary — background-loaded before Chapter 1 hand-connect)*
- **Look:** Matching miniature 3D anime-inspired adult man, slightly taller than girlfriend, layered tousled dark hair with subtle snow flecks, tailored dark charcoal wool overcoat with lapels & buttons, charcoal-slate knit scarf, dark trousers, and dark winter boots.
- **Height:** `~1.15 m` (soles at `Y = 0`).
- **Poly Budget:** `8,000 – 18,000` triangles; 1K embedded PBR textures.
- **Required Skeleton Bones:** Identical core/arm/leg bone list as `girlfriend.glb` (`Hand_L` automatically aligns to `girlfriend.glb`'s `Hand_R` during live hand-holding; `Hand_R` receives the bouquet socket in Chapters 6–11!).
- **Optional Expressive Nodes:** `Eyelid_L`, `Eyelid_R`, `SmileCrescents`.

### 3. `rose_bloom.glb` *(Critical — Hero Garden Roses, Archway, Path Blossoms & Viewport Edge Roses)*
- **Look:** Sculpted multi-layered 3D rose with curved woody green stem, two curved snow-dusted sage leaves, green calyx & 5 pointed sepals, and 4 concentric rings of doubly-curved velvety petals.
- **Material Tip:** Author the petals in **neutral white/light-grey with soft velvet shading** (darker near petal base, brighter near curled tip) so the engine can dynamically tint instances into Deep Burgundy, Warm Ivory, Dusty Pink, and Winter Frost Blossom!
- **Dimensions:** Stem base at `(0, 0, 0)`, blossom head attached at `(0, 0.42, 0)`.
- **Poly Budget:** `2,000 – 5,000` triangles.
- **Required Node Hierarchy:**
  - `BlossomHead` — empty/group at top of stem containing the calyx, sepals, and petals *(detached cleanly in Chapter 6 to fly into the bouquet!)*
  - `Petal_00_R0` … `Petal_17_R3` — individual petal meshes pivoted at their attachment base (`_R0` innermost core → `_R3` outer guard ring; engine animates `rotation.x` smoothly from tight bud to full bloom!)
  - `Sepal_0` … `Sepal_4` — pivoted at calyx base
  - `Leaf_0`, `Leaf_1` — pivoted along stem (with optional child snow caps)

### 4. `bouquet_wrap.glb` *(Secondary — Chapter 6 Signature Bouquet Transformation)*
- **Look:** 4 layered origami-folded cream parchment/kraft wrapping panels, satin burgundy ribbon band with puffy double bow & flowing tails, collar foliage leaves, and delicate white baby's-breath pearl sprigs (matching Panel 4 of the reference!).
- **Dimensions:** Ribbon waist centered at `(0, 0, 0)`, paper cone opening upward (`+Y`, height `~0.34 m`).
- **Poly Budget:** `2,500 – 6,000` triangles.
- **Required Nodes:**
  - `WrapPivot_0`, `WrapPivot_1`, `WrapPivot_2`, `WrapPivot_3` (pivoted at tie waist so panels smoothly fold inward during assembly)
  - `RibbonGroup` (waist band + bow + tails)
  - `BabysBreath` (pearl sprig cluster)
  - `BqLeaf_0` … `BqLeaf_7` (collar leaves)

### 5. `props_world.glb` *(Critical — Shared Miniature Environmental Props Bundle)*
Export all 5 top-level named groups inside a single `.glb` (each resting at local `(0, 0, 0)`):
- **`Prop_LanternPost`** *(height `~1.55 m`)* — rustic wooden/wrought-iron lamppost with snow cap and child mesh named `LanternGlass` hanging around `(-0.34, 1.18, 0)` so the glowing halo & snow pool align automatically.
- **`Prop_Mailbox`** *(height `~1.20 m`, facing `+Z`)* — vintage burgundy romantic mailbox on dark iron post with snow-capped arched roof, hinged child pivot **`Prop_MailboxDoorPivot`** along bottom-front edge of door (`rotation.x` opens smoothly outward), and child mesh **`MailboxHeart`** for the pulsing latch heart.
- **`Prop_Bench`** *(width `~1.36 m`, seat `Y ≈ 0.34 m`, facing `+Z`)* — snow-dusted wooden park bench with wrought-iron legs/armrests and optional child mesh **`Prop_BenchSecretHeart`** tucked beneath the front seat rail.
- **`Prop_Archway`** *(inner width `~2.56 m`, arch apex `~2.57 m`)* — graceful wrought-iron trellis archway for the secret rose garden entrance.
- **`Prop_Envelope`** *(width `~0.68 m`, height `~0.44 m`, facing `+Z`)* — tactile cream cotton envelope for Chapter 9 close-up with:
  - `Env_TopFlapPivot` (pivoted cleanly along the top fold edge `Y = +0.22`)
  - `Env_WaxLeft` and `Env_WaxRight` (split embossed crimson wax heart seal halves that crack apart on tap/swipe)
  - `Env_LetterCard` (stationery card nestled inside that slides smoothly upward)
- **Combined Poly Budget:** `4,000 – 12,000` triangles.

### 6. `gift_box.glb` *(Critical — Chapter 1 Hidden Surprise Behind Girlfriend's Back)*
- **Look:** Miniature cream paper cube (`~0.12 m`) tied with burgundy satin ribbon and small bow (Panel 1 detail).
- **Poly Budget:** `300 – 1,000` triangles.

---

## Optional Audio & Photography Assets

- **Optional Music:** Drop an MP3/OGG file into `public/audio/` and set `optionalMusicUrl` in `src/config/personalization.ts` (otherwise the built-in original Web Audio API winter soundscape runs automatically).
- **Optional Photos for Letter:** Drop optimized WebP/JPEG photos into `public/photos/` and list them under `letter.photos` in `src/config/personalization.ts`.
