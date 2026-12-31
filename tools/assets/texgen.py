"""
NumPy-accelerated Studio PBR Texture Generator for Blender 5.2 LTS
Synthesizes crisp anti-aliased BaseColor + Normal Maps for:
  - Porcelain-peach anime figurine faces (glossy multi-layered irises, twin catchlights, soft blush)
  - Fine brushed cashmere wool coats
  - Chunky 3D rib-knit wool scarves (with real chevron knit normal map!)
  - Silky dark espresso anime hair (with anisotropic strand normal map!)
  - Velvety botanical rose petals & serrated rose leaves (with vein normal maps!)
  - Handmade cotton-rag stationery paper
"""

import math
import numpy as np
import bpy


def _pack_rgba_image(name: str, rgba: np.ndarray, colorspace: str = "sRGB") -> bpy.types.Image:
    """rgba shape: (H, W, 4), float32 in [0, 1], row 0 = bottom (Blender UV v=0)."""
    H, W, _ = rgba.shape
    img = bpy.data.images.new(name, width=W, height=H, alpha=True)
    img.colorspace_settings.name = colorspace
    img.pixels.foreach_set(np.clip(rgba, 0.0, 1.0).astype(np.float32).ravel())
    img.pack()
    return img


def _height_to_normal(height: np.ndarray, strength: float = 2.0) -> np.ndarray:
    """Convert 2D height field (H, W) into tangent-space OpenGL normal map RGBA in [0, 1]."""
    dy = np.roll(height, -1, axis=0) - np.roll(height, 1, axis=0)
    dx = np.roll(height, -1, axis=1) - np.roll(height, 1, axis=1)
    nx = -dx * strength
    ny = -dy * strength
    nz = np.ones_like(height)
    inv_len = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz + 1e-8)
    rgba = np.empty((*height.shape, 4), dtype=np.float32)
    rgba[..., 0] = nx * inv_len * 0.5 + 0.5
    rgba[..., 1] = ny * inv_len * 0.5 + 0.5
    rgba[..., 2] = nz * inv_len * 0.5 + 0.5
    rgba[..., 3] = 1.0
    return rgba


def _smoothstep(e0: float, e1: float, x: np.ndarray) -> np.ndarray:
    t = np.clip((x - e0) / (e1 - e0 + 1e-8), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def _blend(dst: np.ndarray, color_rgb: tuple, alpha: np.ndarray) -> np.ndarray:
    a = np.clip(alpha, 0.0, 1.0)[..., None]
    col = np.array(color_rgb, dtype=np.float32)[None, None, :]
    return dst * (1.0 - a) + col * a


def make_pbr_mat(
    name: str,
    color: tuple,
    roughness: float = 0.72,
    metallic: float = 0.0,
    sheen: float = 0.0,
    coat: float = 0.0,
    emission: tuple | None = None,
    emission_strength: float = 0.0,
):
    mat = bpy.data.materials.new(name=name)
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Sheen Weight" in bsdf.inputs:
        bsdf.inputs["Sheen Weight"].default_value = sheen
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def _connect_textures(mat, base_img=None, normal_img=None, normal_strength=0.45, rough_img=None):
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    if base_img is not None:
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = base_img
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    if rough_img is not None:
        rtex = nt.nodes.new("ShaderNodeTexImage")
        rtex.image = rough_img
        nt.links.new(rtex.outputs["Color"], bsdf.inputs["Roughness"])
    if normal_img is not None:
        ntex = nt.nodes.new("ShaderNodeTexImage")
        ntex.image = normal_img
        nmap = nt.nodes.new("ShaderNodeNormalMap")
        nmap.inputs["Strength"].default_value = normal_strength
        nt.links.new(ntex.outputs["Color"], nmap.inputs["Color"])
        nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def make_anime_face_material(name: str, is_girlfriend: bool = True):
    """
    1024x1024 high-craft anime figurine face shader:
    - Radiant warm porcelain-peach skin with soft painted hairline & chin AO
    - Airbrushed soft peach-berry rosy cheek blush (Panel 1 & 5!)
    - Big luminous glossy anime eyes: deep plum-espresso upper iris grading into
      warm glowing honey-chestnut lower crescent, dark upper lash line with subtle
      outer flick, soft lower lid tint, glossy large oval catchlight + pinpoint sparkle
    - Matching roughness map (matte soft skin 0.58, ultra-glossy glassy eyes 0.08!)
    """
    W = H = 1024
    u = np.linspace(0.0, 1.0, W, dtype=np.float32)[None, :]
    v = np.linspace(0.0, 1.0, H, dtype=np.float32)[:, None]

    skin = (0.985, 0.835, 0.765) if is_girlfriend else (0.960, 0.805, 0.735)
    blush = (0.955, 0.50, 0.545) if is_girlfriend else (0.91, 0.56, 0.58)
    lash = (0.085, 0.052, 0.068)
    iris_top = (0.10, 0.060, 0.080) if is_girlfriend else (0.095, 0.075, 0.095)
    iris_bot = (0.56, 0.30, 0.22) if is_girlfriend else (0.35, 0.25, 0.26)
    brow_col = (0.14, 0.09, 0.11)
    mouth_col = (0.72, 0.35, 0.38) if is_girlfriend else (0.60, 0.36, 0.36)

    rgb = np.empty((H, W, 3), dtype=np.float32)
    rgb[..., 0], rgb[..., 1], rgb[..., 2] = skin
    rough = np.full((H, W), 0.58, dtype=np.float32)

    # Soft painted warm ambient occlusion under chin & beneath bangs hairline
    chin_ao = _smoothstep(0.27, 0.09, v) * 0.11
    rgb = _blend(rgb, (0.85, 0.63, 0.58), chin_ao)
    brow_ao = _smoothstep(0.65, 0.86, v) * 0.09
    rgb = _blend(rgb, (0.84, 0.63, 0.59), brow_ao)

    # Eye centers (classic endearing figurine lower-mid placement!)
    eye_dx = 0.145 if is_girlfriend else 0.142
    eye_vy = 0.445 if is_girlfriend else 0.455
    eye_rx = 0.074 if is_girlfriend else 0.063
    eye_ry = 0.088 if is_girlfriend else 0.070

    # Soft airbrushed rosy cheek blush ovals right under outer eyes
    for side in (-1.0, 1.0):
        cx = 0.5 + side * (eye_dx + 0.036)
        cy = eye_vy - 0.102
        d = np.hypot((u - cx) / 0.105, (v - cy) / 0.056)
        blush_a = (1.0 - _smoothstep(0.0, 1.12, d)) * (0.46 if is_girlfriend else 0.24)
        rgb = _blend(rgb, blush, blush_a)
        # Tiny adorable porcelain sheen highlight dot on upper cheek!
        d_hl = np.hypot((u - (cx + side * 0.015)) / 0.022, (v - (cy + 0.012)) / 0.012)
        rgb = _blend(rgb, (1.0, 0.94, 0.92), (1.0 - _smoothstep(0.0, 1.0, d_hl)) * (0.28 if is_girlfriend else 0.12))

    # Subtle cute warm nose highlight & tiny underside shadow
    dn_sh = np.hypot((u - 0.5) / 0.016, (v - (eye_vy - 0.076)) / 0.011)
    rgb = _blend(rgb, (0.86, 0.63, 0.58), (1.0 - _smoothstep(0.0, 1.0, dn_sh)) * 0.24)

    # Expressive glossy multi-layered anime eyes!
    for side in (-1.0, 1.0):
        ex = 0.5 + side * eye_dx
        ey = eye_vy
        lx = (u - ex) / eye_rx
        ly = (v - ey) / eye_ry

        # Soft sclera white with subtle upper-lid shadow tint
        sclera_d = np.hypot(lx * 0.90, ly * 0.98)
        sclera_a = 1.0 - _smoothstep(0.92, 1.04, sclera_d)
        sclera_col = np.empty((H, W, 3), dtype=np.float32)
        lid_shadow = _smoothstep(0.25, 0.85, ly)[..., None] * 0.12
        sclera_col[..., 0] = 0.99 - lid_shadow[..., 0] * 0.9
        sclera_col[..., 1] = 0.97 - lid_shadow[..., 0] * 1.1
        sclera_col[..., 2] = 0.97 - lid_shadow[..., 0] * 0.7
        rgb = rgb * (1.0 - sclera_a[..., None] * 0.94) + sclera_col * (sclera_a[..., None] * 0.94)
        rough = rough * (1.0 - sclera_a * 0.12) + 0.52 * (sclera_a * 0.12)

        # Deep glossy anime iris with dark ring + honey-chestnut radiant crescent
        iris_d = np.hypot(lx * 1.02, (ly + 0.03) * 1.00)
        ia = 1.0 - _smoothstep(0.84, 0.92, iris_d)
        grad_t = _smoothstep(0.45, -0.78, ly)
        iris_rgb = np.empty((H, W, 3), dtype=np.float32)
        for ch in range(3):
            iris_rgb[..., ch] = iris_top[ch] * (1.0 - grad_t * 0.85) + iris_bot[ch] * (grad_t * 0.85)

        # Dark outer iris limbal ring for rich anime depth
        rim_ring = _smoothstep(0.68, 0.86, iris_d) * 0.55
        iris_rgb = _blend(iris_rgb, (0.05, 0.03, 0.05), rim_ring)

        # Deep glossy central pupil
        pupil_d = np.hypot(lx * 1.9, (ly + 0.02) * 1.7)
        iris_rgb = _blend(iris_rgb, (0.04, 0.025, 0.04), (1.0 - _smoothstep(0.46, 0.92, pupil_d)) * 0.82)

        # Luminous warm amber-rose crescent reflection along bottom of iris
        cres_d = np.hypot(lx * 1.35, (ly + 0.48) * 2.75)
        cres_a = (1.0 - _smoothstep(0.0, 1.0, cres_d)) * (0.65 if is_girlfriend else 0.40)
        iris_rgb = _blend(iris_rgb, (0.88, 0.58, 0.44), cres_a)

        rgb = rgb * (1.0 - ia[..., None]) + iris_rgb * ia[..., None]
        rough = rough * (1.0 - ia) + 0.50 * ia  # Soft matte-satin figurine finish so painted catchlights gleam crisply!

        # Big crisp upper-left glossy catchlight + soft lower-right sparkle dot
        h1 = np.hypot((lx + 0.34) / 0.31, (ly - 0.36) / 0.27)
        h1_a = (1.0 - _smoothstep(0.55, 0.92, h1)) * ia
        rgb = _blend(rgb, (1.0, 0.995, 0.985), h1_a)

        h2 = np.hypot((lx - 0.32) / 0.16, (ly + 0.34) / 0.15)
        h2_a = (1.0 - _smoothstep(0.40, 0.90, h2)) * ia * 0.90
        rgb = _blend(rgb, (1.0, 0.99, 0.97), h2_a)

        # Delicate soft lower eyelid curve
        low_mask = (np.abs(lx) < 0.88).astype(np.float32)
        low_y = -0.92 + 0.26 * (lx * lx)
        low_d = np.abs(ly - low_y)
        low_a = (1.0 - _smoothstep(0.03, 0.10, low_d)) * low_mask * (1.0 - lx * lx * 0.7) * 0.38
        rgb = _blend(rgb, (0.48, 0.28, 0.30), low_a)

        # Rich expressive upper eyelash curve with cute outer corner wing flick!
        lash_mask = (np.abs(lx) < 1.24).astype(np.float32)
        arch_y = 0.86 - 0.50 * (lx * lx)
        if is_girlfriend:
            wing = np.maximum(0.0, side * lx - 0.52)
            arch_y = arch_y + 0.22 * wing
        thick = (0.20 if is_girlfriend else 0.16) * (1.0 - 0.26 * np.minimum(1.0, np.abs(lx)))
        dist_lash = np.abs(ly - arch_y)
        lash_a = (1.0 - _smoothstep(thick * 0.45, thick * 1.32, dist_lash)) * lash_mask
        rgb = _blend(rgb, lash, lash_a)

        # Subtle double-eyelid crease line delicately above upper lash
        crease_mask = (np.abs(lx) < 0.95).astype(np.float32)
        crease_y = 1.15 - 0.36 * (lx * lx)
        crease_a = (1.0 - _smoothstep(0.025, 0.085, np.abs(ly - crease_y))) * crease_mask * 0.24
        rgb = _blend(rgb, (0.58, 0.38, 0.36), crease_a)

        # Soft natural curved eyebrow
        bx = (u - ex) / (eye_rx * 1.04)
        bmask = (np.abs(bx) < 1.0).astype(np.float32)
        brow_y = eye_vy + eye_ry * (1.38 if is_girlfriend else 1.40) - (0.015 if is_girlfriend else 0.008) * (bx * bx)
        bthick = 0.0068 if is_girlfriend else 0.0095
        ba = (1.0 - _smoothstep(bthick * 0.4, bthick * 1.6, np.abs(v - brow_y))) * bmask * (1.0 - bx * bx * 0.6) * 0.82
        rgb = _blend(rgb, brow_col, ba)

    # Warm gentle curved smile mouth + subtle warm lower lip tint
    mx = (u - 0.5) / (0.044 if is_girlfriend else 0.040)
    mmask = (np.abs(mx) < 1.0).astype(np.float32)
    smile_v = (eye_vy - 0.145) + 0.018 * (mx * mx)
    ma = (1.0 - _smoothstep(0.0022, 0.0082, np.abs(v - smile_v))) * mmask * (1.0 - mx * mx * 0.55) * 0.88
    rgb = _blend(rgb, mouth_col, ma)
    lip_d = np.hypot((u - 0.5) / 0.036, (v - (eye_vy - 0.156)) / 0.016)
    rgb = _blend(rgb, (0.94, 0.62, 0.64), (1.0 - _smoothstep(0.0, 1.0, lip_d)) * (0.24 if is_girlfriend else 0.10))

    rgba = np.concatenate([rgb, np.ones((H, W, 1), dtype=np.float32)], axis=-1)
    r_rgba = np.stack([rough, rough, rough, np.ones_like(rough)], axis=-1)

    base_img = _pack_rgba_image(f"{name}_BaseColor", rgba, "sRGB")
    rough_img = _pack_rgba_image(f"{name}_Roughness", r_rgba, "Non-Color")

    mat = make_pbr_mat(name, skin, roughness=0.58, sheen=0.14)
    return _connect_textures(mat, base_img=base_img, rough_img=rough_img)


def make_cashmere_coat_material(name: str, base_rgb: tuple, roughness: float = 0.84, sheen: float = 0.45):
    """512x512 luxury brushed cashmere wool with micro-fiber normal map & subtle warmth."""
    S = 256
    rng = np.random.default_rng(42 if base_rgb[0] > 0.5 else 99)
    noise = rng.normal(0.0, 1.0, (S, S)).astype(np.float32)
    # Softly blur noise into natural brushed wool felt texture
    h = (
        noise
        + np.roll(noise, 1, 0) + np.roll(noise, -1, 0)
        + np.roll(noise, 1, 1) + np.roll(noise, -1, 1)
    ) / 5.0
    yy, xx = np.mgrid[0:S, 0:S].astype(np.float32)
    weave = np.sin(xx * 0.9) * 0.15 + np.sin(yy * 0.9) * 0.15
    height = h * 0.55 + weave * 0.25

    rgb = np.empty((S, S, 3), dtype=np.float32)
    for c in range(3):
        rgb[..., c] = base_rgb[c] + height * 0.016
    rgba = np.concatenate([rgb, np.ones((S, S, 1), dtype=np.float32)], axis=-1)
    norm = _height_to_normal(height, strength=0.65)

    base_img = _pack_rgba_image(f"{name}_BaseColor", rgba, "sRGB")
    norm_img = _pack_rgba_image(f"{name}_Normal", norm, "Non-Color")

    mat = make_pbr_mat(name, base_rgb, roughness=roughness, sheen=sheen)
    return _connect_textures(mat, base_img=base_img, normal_img=norm_img, normal_strength=0.35)


def make_knit_scarf_material(name: str, base_rgb: tuple, roughness: float = 0.88, sheen: float = 0.52):
    """256x256 genuine chunky knit chevron-rib scarf BaseColor + Normal Map (cozy hand-knitted wool!)."""
    S = 256
    u = np.linspace(0.0, 1.0, S, dtype=np.float32)[None, :]
    v = np.linspace(0.0, 1.0, S, dtype=np.float32)[:, None]

    # Realistic knit V-stitch ribs
    rib_cols = 24.0
    row_cnt = 18.0
    col_phase = (u * rib_cols) % 1.0
    chev = np.abs(col_phase - 0.5) * 2.0  # V-shape per knit column
    stitch = np.sin((v * row_cnt + chev * 0.48) * math.tau) * 0.5 + 0.5
    rib_groove = np.sin(u * rib_cols * math.tau) * 0.5 + 0.5
    rng = np.random.default_rng(7)
    fuzz = rng.normal(0.0, 0.08, (S, S)).astype(np.float32)

    height = rib_groove * 0.55 + stitch * 0.40 + fuzz
    ao = 0.72 + 0.34 * np.clip(height, 0.0, 1.0)

    rgb = np.empty((S, S, 3), dtype=np.float32)
    for c in range(3):
        rgb[..., c] = base_rgb[c] * ao
    rgba = np.concatenate([rgb, np.ones((S, S, 1), dtype=np.float32)], axis=-1)
    norm = _height_to_normal(height, strength=1.85)

    base_img = _pack_rgba_image(f"{name}_BaseColor", rgba, "sRGB")
    norm_img = _pack_rgba_image(f"{name}_Normal", norm, "Non-Color")
    mat = make_pbr_mat(name, base_rgb, roughness=roughness, sheen=sheen)
    return _connect_textures(mat, base_img=base_img, normal_img=norm_img, normal_strength=0.65)


def make_silky_hair_material(name: str, root_rgb: tuple, tip_rgb: tuple, roughness: float = 0.54):
    """256x256 silky dark espresso anime hair with fine strand normal map & soft warm crown sheen."""
    S = 256
    u = np.linspace(0.0, 1.0, S, dtype=np.float32)[None, :]
    v = np.linspace(0.0, 1.0, S, dtype=np.float32)[:, None]  # v=0 root -> v=1 tip

    # Longitudinal silky hair strand grooves
    strands = (
        np.sin(u * 42.0 * math.tau) * 0.35
        + np.sin(u * 89.0 * math.tau + 1.1) * 0.25
        + np.sin(u * 155.0 * math.tau + 2.3) * 0.15
    )
    # Soft glossy anime angel-ring sheen band around upper third!
    halo = np.exp(-((v - 0.26) / 0.11) ** 2) * (0.65 + 0.35 * np.sin(u * 28.0 * math.tau))

    rgb = np.empty((S, S, 3), dtype=np.float32)
    for c in range(3):
        grad = root_rgb[c] * (1.0 - v) + tip_rgb[c] * v
        rgb[..., c] = grad + strands * 0.008 + halo * 0.032
    rgba = np.concatenate([rgb, np.ones((S, S, 1), dtype=np.float32)], axis=-1)
    norm = _height_to_normal(strands, strength=0.95)

    base_img = _pack_rgba_image(f"{name}_BaseColor", rgba, "sRGB")
    norm_img = _pack_rgba_image(f"{name}_Normal", norm, "Non-Color")
    mat = make_pbr_mat(name, root_rgb, roughness=max(0.68, roughness), sheen=0.28, coat=0.0)
    return _connect_textures(mat, base_img=base_img, normal_img=norm_img, normal_strength=0.08)


def make_velvet_petal_material(name: str):
    """256x256 neutral velvet rose petal gradient + fine radial vein normal map (tinted cleanly in Three.js!)."""
    S = 256
    u = np.linspace(0.0, 1.0, S, dtype=np.float32)[None, :]
    v = np.linspace(0.0, 1.0, S, dtype=np.float32)[:, None]  # v=0 base -> v=1 outer curled rim

    # Fanning radial botanical petal veins
    fan = (u - 0.5) / (0.35 + 0.75 * v)
    veins = (
        np.sin(fan * 26.0 * math.pi) * 0.45
        + np.sin(fan * 58.0 * math.pi + 0.8) * 0.25
    ) * np.sin(v * math.pi)

    # Rich velvety shadow deep in petal heart, luminous highlight along curled lip!
    lum = 0.48 + 0.48 * (v ** 0.72) + 0.09 * np.maximum(0.0, (v - 0.78) / 0.22) + veins * 0.028
    rgb = np.stack([lum, lum * 0.96, lum * 0.97], axis=-1)
    rgba = np.concatenate([rgb, np.ones((S, S, 1), dtype=np.float32)], axis=-1)
    norm = _height_to_normal(veins, strength=0.75)

    base_img = _pack_rgba_image(f"{name}_BaseColor", rgba, "sRGB")
    norm_img = _pack_rgba_image(f"{name}_Normal", norm, "Non-Color")
    mat = make_pbr_mat(name, (1.0, 1.0, 1.0), roughness=0.66, sheen=0.62)
    return _connect_textures(mat, base_img=base_img, normal_img=norm_img, normal_strength=0.32)


def make_botanical_leaf_material(name: str, base_rgb: tuple = (0.14, 0.22, 0.13)):
    """256x256 dark winter-sage rose leaf with crisp midrib & herringbone veins."""
    S = 256
    u = np.linspace(-1.0, 1.0, S, dtype=np.float32)[None, :]
    v = np.linspace(0.0, 1.0, S, dtype=np.float32)[:, None]

    midrib = np.exp(-((u / 0.055) ** 2)) * (1.0 - 0.5 * v)
    side_veins = np.exp(-(((np.sin((v * 8.5 - np.abs(u) * 3.8) * math.pi)) / 0.22) ** 2)) * 0.32 * (1.0 - np.abs(u) * 0.6)
    height = midrib * 0.8 + side_veins

    shade = 0.84 + 0.24 * v - 0.14 * np.abs(u) + height * 0.14
    rgb = np.empty((S, S, 3), dtype=np.float32)
    for c in range(3):
        rgb[..., c] = base_rgb[c] * shade
    rgba = np.concatenate([rgb, np.ones((S, S, 1), dtype=np.float32)], axis=-1)
    norm = _height_to_normal(height, strength=1.2)

    base_img = _pack_rgba_image(f"{name}_BaseColor", rgba, "sRGB")
    norm_img = _pack_rgba_image(f"{name}_Normal", norm, "Non-Color")
    mat = make_pbr_mat(name, base_rgb, roughness=0.62, sheen=0.25)
    return _connect_textures(mat, base_img=base_img, normal_img=norm_img, normal_strength=0.45)


def make_cotton_paper_material(name: str, base_rgb: tuple = (0.93, 0.87, 0.80)):
    """256x256 warm textured cotton-rag stationery & bouquet parchment paper."""
    S = 256
    rng = np.random.default_rng(123)
    n1 = rng.normal(0.0, 1.0, (S, S)).astype(np.float32)
    h = (n1 + np.roll(n1, 1, 0) + np.roll(n1, 1, 1)) / 3.0
    rgb = np.empty((S, S, 3), dtype=np.float32)
    for c in range(3):
        rgb[..., c] = base_rgb[c] + h * 0.012
    rgba = np.concatenate([rgb, np.ones((S, S, 1), dtype=np.float32)], axis=-1)
    norm = _height_to_normal(h, strength=0.45)

    base_img = _pack_rgba_image(f"{name}_BaseColor", rgba, "sRGB")
    norm_img = _pack_rgba_image(f"{name}_Normal", norm, "Non-Color")
    mat = make_pbr_mat(name, base_rgb, roughness=0.72, sheen=0.14)
    return _connect_textures(mat, base_img=base_img, normal_img=norm_img, normal_strength=0.06)
