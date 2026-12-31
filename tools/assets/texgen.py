"""
Studio PBR Texture Generator v2 — Faithfully calibrated to "A Modern Christmas Love Journey.png"
Warm porcelain chibi-Pixar skin, endearing petite glossy dark-chocolate eyes with crisp catchlight,
soft watercolor peach-rose cheek blush, plush fine brushed wool, cozy knit scarf, velvet rose petals.
"""

import math
import numpy as np
import bpy


def _pack_rgba_image(name: str, rgba: np.ndarray, colorspace: str = "sRGB") -> bpy.types.Image:
    H, W, _ = rgba.shape
    img = bpy.data.images.new(name, width=W, height=H, alpha=True)
    img.colorspace_settings.name = colorspace
    img.pixels.foreach_set(np.clip(rgba, 0.0, 1.0).astype(np.float32).ravel())
    img.pack()
    return img


def _height_to_normal(height: np.ndarray, strength: float = 1.5) -> np.ndarray:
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


def _connect_textures(mat, base_img=None, normal_img=None, normal_strength=0.30, rough_img=None):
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
    1024x1024 Pixar/chibi miniature face texture faithfully matching Panel 1 & Panel 5:
    - Warm creamy peach-blossom porcelain skin (NEVER grey/pale!)
    - Petite endearing dark-espresso oval eyes (matching reference scale & placement!)
      with crisp bright catchlight dot, soft amber lower glow, subtle gentle lash arch
    - Soft circular peach-rose blush cheeks directly below eyes
    - Sweet delicate tiny smile
    """
    W = H = 1024
    u = np.linspace(0.0, 1.0, W, dtype=np.float32)[None, :]
    v = np.linspace(0.0, 1.0, H, dtype=np.float32)[:, None]

    # Warm radiant storybook peach-ivory skin (matching Panel 1 & Panel 5!)
    skin = (0.995, 0.855, 0.775) if is_girlfriend else (0.975, 0.825, 0.745)
    blush = (0.97, 0.56, 0.58) if is_girlfriend else (0.93, 0.62, 0.62)
    lash = (0.09, 0.055, 0.068)
    iris_top = (0.095, 0.058, 0.068)
    iris_bot = (0.42, 0.23, 0.18) if is_girlfriend else (0.28, 0.19, 0.19)
    brow_col = (0.16, 0.10, 0.11)
    mouth_col = (0.68, 0.36, 0.38) if is_girlfriend else (0.58, 0.36, 0.36)

    rgb = np.empty((H, W, 3), dtype=np.float32)
    rgb[..., 0], rgb[..., 1], rgb[..., 2] = skin

    # Soft warm ambient glow under forehead hair & chin
    rgb = _blend(rgb, (0.90, 0.68, 0.60), _smoothstep(0.24, 0.07, v) * 0.10)
    rgb = _blend(rgb, (0.91, 0.70, 0.62), _smoothstep(0.68, 0.88, v) * 0.08)

    # Endearing petite chibi eye geometry matching Panel 1 & Panel 5!
    eye_dx = 0.122 if is_girlfriend else 0.118
    eye_vy = 0.455 if is_girlfriend else 0.462
    eye_rx = 0.044 if is_girlfriend else 0.042
    eye_ry = 0.060 if is_girlfriend else 0.050

    # Soft rosy circular blush pillows right below outer eyes (Panel 1 & 5 signature!)
    for side in (-1.0, 1.0):
        cx = 0.5 + side * (eye_dx + 0.030)
        cy = eye_vy - 0.078
        d = np.hypot((u - cx) / 0.078, (v - cy) / 0.046)
        blush_a = (1.0 - _smoothstep(0.0, 1.15, d)) * (0.48 if is_girlfriend else 0.26)
        rgb = _blend(rgb, blush, blush_a)

    # Subtle cute warm nose highlight & soft tiny shadow beneath nose tip
    dn_sh = np.hypot((u - 0.5) / 0.015, (v - (eye_vy - 0.056)) / 0.010)
    rgb = _blend(rgb, (0.89, 0.67, 0.60), (1.0 - _smoothstep(0.0, 1.0, dn_sh)) * 0.20)

    # Adorable glossy miniature figurine eyes (compact, soulful, zero stretched anime bug-eye look!)
    for side in (-1.0, 1.0):
        ex = 0.5 + side * eye_dx
        ey = eye_vy
        lx = (u - ex) / eye_rx
        ly = (v - ey) / eye_ry

        # Soft narrow sclera crescent only at outer sides (keeps dark glossy bead-eye charm of Panel 1 & 5!)
        scl_d = np.hypot(lx * 0.88, ly * 0.96)
        scl_a = 1.0 - _smoothstep(0.92, 1.04, scl_d)
        rgb = _blend(rgb, (0.99, 0.97, 0.96), scl_a * 0.85)

        # Deep warm chocolate glossy iris filling ~88% of eye (exact Pixar-chibi charm!)
        iris_d = np.hypot(lx * 0.98, (ly + 0.02) * 0.96)
        ia = 1.0 - _smoothstep(0.84, 0.94, iris_d)
        grad_t = _smoothstep(0.45, -0.78, ly)
        iris_rgb = np.empty((H, W, 3), dtype=np.float32)
        for ch in range(3):
            iris_rgb[..., ch] = iris_top[ch] * (1.0 - grad_t * 0.82) + iris_bot[ch] * (grad_t * 0.82)

        # Rich dark pupil heart
        pupil_d = np.hypot(lx * 1.75, (ly + 0.02) * 1.65)
        iris_rgb = _blend(iris_rgb, (0.04, 0.025, 0.035), (1.0 - _smoothstep(0.45, 0.92, pupil_d)) * 0.78)

        # Soft warm honey lower crescent reflection
        cres_d = np.hypot(lx * 1.4, (ly + 0.50) * 2.8)
        iris_rgb = _blend(iris_rgb, (0.78, 0.48, 0.36), (1.0 - _smoothstep(0.0, 1.0, cres_d)) * (0.55 if is_girlfriend else 0.32))

        rgb = rgb * (1.0 - ia[..., None]) + iris_rgb * ia[..., None]

        # Crisp iconic white figurine catchlight (upper-left oval + tiny lower-right sparkle)
        h1 = np.hypot((lx + 0.30) / 0.30, (ly - 0.36) / 0.28)
        rgb = _blend(rgb, (1.0, 0.995, 0.985), (1.0 - _smoothstep(0.50, 0.92, h1)) * ia)
        h2 = np.hypot((lx - 0.30) / 0.14, (ly + 0.36) / 0.14)
        rgb = _blend(rgb, (1.0, 0.99, 0.97), (1.0 - _smoothstep(0.35, 0.92, h2)) * ia * 0.85)

        # Delicate soft upper eyelash arch hugging the eye cleanly
        lmask = (np.abs(lx) < 1.18).astype(np.float32)
        arch_y = 0.88 - 0.48 * (lx * lx)
        if is_girlfriend:
            arch_y = arch_y + 0.14 * np.maximum(0.0, side * lx - 0.58)
        thick = (0.18 if is_girlfriend else 0.14) * (1.0 - 0.30 * np.minimum(1.0, np.abs(lx)))
        la = (1.0 - _smoothstep(thick * 0.45, thick * 1.32, np.abs(ly - arch_y))) * lmask
        rgb = _blend(rgb, lash, la)

        # Soft delicate eyebrow
        bx = (u - ex) / (eye_rx * 1.15)
        bmask = (np.abs(bx) < 1.0).astype(np.float32)
        brow_y = eye_vy + eye_ry * 1.48 - (0.012 if is_girlfriend else 0.006) * (bx * bx)
        bthick = 0.0058 if is_girlfriend else 0.0078
        ba = (1.0 - _smoothstep(bthick * 0.4, bthick * 1.6, np.abs(v - brow_y))) * bmask * (1.0 - bx * bx * 0.6) * 0.72
        rgb = _blend(rgb, brow_col, ba)

    # Sweet petite curved smile mouth (matching Panel 1 & Panel 5!)
    mx = (u - 0.5) / (0.036 if is_girlfriend else 0.034)
    mmask = (np.abs(mx) < 1.0).astype(np.float32)
    smile_v = (eye_vy - 0.118) + 0.015 * (mx * mx)
    ma = (1.0 - _smoothstep(0.0020, 0.0072, np.abs(v - smile_v))) * mmask * (1.0 - mx * mx * 0.55) * 0.85
    rgb = _blend(rgb, mouth_col, ma)

    # Rich warm espresso eyes & clean matte porcelain finish (sheen=0 prevents milky Safari/WebGL eye washout!)
    rgba = np.concatenate([rgb, np.ones((H, W, 1), dtype=np.float32)], axis=-1)
    base_img = _pack_rgba_image(f"{name}_BaseColor", rgba, "sRGB")

    mat = make_pbr_mat(name, skin, roughness=0.72, sheen=0.0)
    return _connect_textures(mat, base_img=base_img)


def make_cashmere_coat_material(name: str, base_rgb: tuple, roughness: float = 0.86, sheen: float = 0.48):
    """Fine velvety cashmere felt wool (ultra-subtle grain, warm storybook texture)."""
    S = 256
    rng = np.random.default_rng(42 if base_rgb[0] > 0.5 else 99)
    n = rng.normal(0.0, 1.0, (S, S)).astype(np.float32)
    h = (n + np.roll(n, 1, 0) + np.roll(n, -1, 0) + np.roll(n, 1, 1) + np.roll(n, -1, 1)) / 5.0
    rgb = np.empty((S, S, 3), dtype=np.float32)
    for c in range(3):
        rgb[..., c] = base_rgb[c] + h * 0.010
    rgba = np.concatenate([rgb, np.ones((S, S, 1), dtype=np.float32)], axis=-1)
    norm = _height_to_normal(h, strength=0.35)

    base_img = _pack_rgba_image(f"{name}_BaseColor", rgba, "sRGB")
    norm_img = _pack_rgba_image(f"{name}_Normal", norm, "Non-Color")
    mat = make_pbr_mat(name, base_rgb, roughness=roughness, sheen=sheen)
    return _connect_textures(mat, base_img=base_img, normal_img=norm_img, normal_strength=0.18)


def make_knit_scarf_material(name: str, base_rgb: tuple, roughness: float = 0.90, sheen: float = 0.55):
    """Soft cozy hand-knitted wool scarf texture (rich subtle knit rib without noisy harsh stripes)."""
    S = 256
    u = np.linspace(0.0, 1.0, S, dtype=np.float32)[None, :]
    v = np.linspace(0.0, 1.0, S, dtype=np.float32)[:, None]

    rib_cols = 28.0
    row_cnt = 20.0
    chev = np.abs((u * rib_cols) % 1.0 - 0.5) * 2.0
    stitch = np.sin((v * row_cnt + chev * 0.48) * math.tau) * 0.5 + 0.5
    rib_groove = np.sin(u * rib_cols * math.tau) * 0.5 + 0.5
    height = rib_groove * 0.52 + stitch * 0.42
    ao = 0.78 + 0.26 * np.clip(height, 0.0, 1.0)

    rgb = np.empty((S, S, 3), dtype=np.float32)
    for c in range(3):
        rgb[..., c] = base_rgb[c] * ao
    rgba = np.concatenate([rgb, np.ones((S, S, 1), dtype=np.float32)], axis=-1)
    norm = _height_to_normal(height, strength=1.15)

    base_img = _pack_rgba_image(f"{name}_BaseColor", rgba, "sRGB")
    norm_img = _pack_rgba_image(f"{name}_Normal", norm, "Non-Color")
    mat = make_pbr_mat(name, base_rgb, roughness=roughness, sheen=sheen)
    return _connect_textures(mat, base_img=base_img, normal_img=norm_img, normal_strength=0.40)


def make_silky_hair_material(name: str, root_rgb: tuple, tip_rgb: tuple, roughness: float = 0.68):
    """Velvety dark-espresso sculpted figurine hair with ultra-soft warm sheen & fine strand flow."""
    S = 256
    u = np.linspace(0.0, 1.0, S, dtype=np.float32)[None, :]
    v = np.linspace(0.0, 1.0, S, dtype=np.float32)[:, None]

    strands = np.sin(u * 38.0 * math.tau) * 0.35 + np.sin(u * 82.0 * math.tau + 1.1) * 0.20
    halo = np.exp(-((v - 0.25) / 0.14) ** 2) * (0.7 + 0.3 * np.sin(u * 22.0 * math.tau))

    rgb = np.empty((S, S, 3), dtype=np.float32)
    for c in range(3):
        grad = root_rgb[c] * (1.0 - v) + tip_rgb[c] * v
        rgb[..., c] = grad + strands * 0.005 + halo * 0.022
    rgba = np.concatenate([rgb, np.ones((S, S, 1), dtype=np.float32)], axis=-1)
    norm = _height_to_normal(strands, strength=0.45)

    base_img = _pack_rgba_image(f"{name}_BaseColor", rgba, "sRGB")
    norm_img = _pack_rgba_image(f"{name}_Normal", norm, "Non-Color")
    mat = make_pbr_mat(name, root_rgb, roughness=roughness, sheen=0.30, coat=0.0)
    return _connect_textures(mat, base_img=base_img, normal_img=norm_img, normal_strength=0.07)


def make_velvet_petal_material(name: str):
    """Velvet botanical rose petal luminance gradient + subtle radial veins (tinted cleanly in Three.js)."""
    S = 256
    u = np.linspace(0.0, 1.0, S, dtype=np.float32)[None, :]
    v = np.linspace(0.0, 1.0, S, dtype=np.float32)[:, None]

    fan = (u - 0.5) / (0.35 + 0.75 * v)
    veins = (np.sin(fan * 26.0 * math.pi) * 0.45 + np.sin(fan * 58.0 * math.pi + 0.8) * 0.25) * np.sin(v * math.pi)
    lum = 0.46 + 0.50 * (v ** 0.72) + 0.08 * np.maximum(0.0, (v - 0.78) / 0.22) + veins * 0.024
    rgb = np.stack([lum, lum * 0.96, lum * 0.97], axis=-1)
    rgba = np.concatenate([rgb, np.ones((S, S, 1), dtype=np.float32)], axis=-1)
    norm = _height_to_normal(veins, strength=0.65)

    base_img = _pack_rgba_image(f"{name}_BaseColor", rgba, "sRGB")
    norm_img = _pack_rgba_image(f"{name}_Normal", norm, "Non-Color")
    mat = make_pbr_mat(name, (1.0, 1.0, 1.0), roughness=0.68, sheen=0.65)
    return _connect_textures(mat, base_img=base_img, normal_img=norm_img, normal_strength=0.25)


def make_botanical_leaf_material(name: str, base_rgb: tuple = (0.14, 0.22, 0.13)):
    S = 256
    u = np.linspace(-1.0, 1.0, S, dtype=np.float32)[None, :]
    v = np.linspace(0.0, 1.0, S, dtype=np.float32)[:, None]

    midrib = np.exp(-((u / 0.055) ** 2)) * (1.0 - 0.5 * v)
    side_veins = np.exp(-(((np.sin((v * 8.5 - np.abs(u) * 3.8) * math.pi)) / 0.22) ** 2)) * 0.30 * (1.0 - np.abs(u) * 0.6)
    height = midrib * 0.8 + side_veins
    shade = 0.84 + 0.24 * v - 0.14 * np.abs(u) + height * 0.14

    rgb = np.empty((S, S, 3), dtype=np.float32)
    for c in range(3):
        rgb[..., c] = base_rgb[c] * shade
    rgba = np.concatenate([rgb, np.ones((S, S, 1), dtype=np.float32)], axis=-1)
    norm = _height_to_normal(height, strength=1.1)

    base_img = _pack_rgba_image(f"{name}_BaseColor", rgba, "sRGB")
    norm_img = _pack_rgba_image(f"{name}_Normal", norm, "Non-Color")
    mat = make_pbr_mat(name, base_rgb, roughness=0.64, sheen=0.25)
    return _connect_textures(mat, base_img=base_img, normal_img=norm_img, normal_strength=0.38)


def make_cotton_paper_material(name: str, base_rgb: tuple = (0.94, 0.88, 0.81)):
    S = 256
    rng = np.random.default_rng(123)
    n1 = rng.normal(0.0, 1.0, (S, S)).astype(np.float32)
    h = (n1 + np.roll(n1, 1, 0) + np.roll(n1, 1, 1)) / 3.0
    rgb = np.empty((S, S, 3), dtype=np.float32)
    for c in range(3):
        rgb[..., c] = base_rgb[c] + h * 0.008
    rgba = np.concatenate([rgb, np.ones((S, S, 1), dtype=np.float32)], axis=-1)
    norm = _height_to_normal(h, strength=0.35)

    base_img = _pack_rgba_image(f"{name}_BaseColor", rgba, "sRGB")
    norm_img = _pack_rgba_image(f"{name}_Normal", norm, "Non-Color")
    mat = make_pbr_mat(name, base_rgb, roughness=0.74, sheen=0.14)
    return _connect_textures(mat, base_img=base_img, normal_img=norm_img, normal_strength=0.05)
