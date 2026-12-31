"""
Pixar / Korean Chibi-Miniature Character Sculptor v2 (Blender 5.2 LTS)
Directly proportion-matched against Panels 1, 2, and 5 of "A Modern Christmas Love Journey.png":
  - Slender graceful miniature proportions (~2.9 heads tall, NOT squat wide oval!)
  - Soft tall-rounded anime-Pixar head with cute cheeks, dainty upturned profile nose, warm porcelain skin,
    petite soulful dark-chocolate glossy eyes & soft rosy circular blush!
  - Girlfriend hair: Sculpted lush fluffy dark-brown wavy hair built from smooth overlapping thick rounded curls
    (using Subsurf Level 2 sculpted hair shells + graceful sweeping side bangs, ZERO jagged triangles or spiky tubes!)
  - Boyfriend hair: Soft fluffy Korean-anime parted wavy tousled bangs (asymmetric sweeping locks, NOT uniform saw-teeth!)
  - Graceful flared cream wool coat & sleek tailored charcoal overcoat, slim cozy knit scarves (not oversized tires!),
    delicate sleeves/hands, and sleek petite suede winter ankle boots!
"""

import math
import os
import sys
import bpy
import bmesh
from mathutils import Vector, Matrix

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

import texgen

ROOT_DIR = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
OUT_MODELS_DIR = os.path.join(ROOT_DIR, "public", "models")
OUT_RENDERS_DIR = os.path.join(SCRIPT_DIR, "renders")
os.makedirs(OUT_MODELS_DIR, exist_ok=True)
os.makedirs(OUT_RENDERS_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def set_smooth(mesh):
    if len(mesh.polygons) > 0:
        mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    mesh.update()


def apply_subsurf(obj, levels=1):
    mod = obj.modifiers.new(name="Subsurf", type="SUBSURF")
    mod.levels = levels
    mod.render_levels = levels
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.ops.object.modifier_apply(modifier=mod.name)
    set_smooth(obj.data)


def sweep_soft_curl(bm, points, widths, thicknesses):
    """Sweep a plush, rounded, soft-sculpted organic hair curl (Pixar clay-hair smoothness!)."""
    uv_l = bm.loops.layers.uv.active or bm.loops.layers.uv.new("UVMap")
    rings = []
    n = len(points)
    ring_segs = 12

    for i in range(n):
        p = points[i]
        if i == 0:
            tan = (points[1] - points[0]).normalized()
        elif i == n - 1:
            tan = (points[-1] - points[-2]).normalized()
        else:
            tan = (points[i + 1] - points[i - 1]).normalized()

        radial = Vector((p.x, p.y, 0.0))
        radial = radial.normalized() if radial.length > 1e-4 else Vector((0.0, 1.0, 0.0))
        side = tan.cross(radial)
        side = side.normalized() if side.length > 1e-4 else Vector((1.0, 0.0, 0.0))
        out = side.cross(tan).normalized()

        w = widths[i]
        th = thicknesses[i]
        ring = []
        for j in range(ring_segs):
            ang = j * math.tau / ring_segs
            # Plush rounded pillowy ellipse cross-section (soft sculpted Pixar hair, zero harsh knife edges!)
            offset = side * (math.cos(ang) * w) + out * (math.sin(ang) * th)
            ring.append(bm.verts.new(p + offset))
        rings.append(ring)

    for i in range(n - 1):
        v0 = i / max(1, n - 1)
        v1 = (i + 1) / max(1, n - 1)
        for j in range(ring_segs):
            jn = (j + 1) % ring_segs
            f = bm.faces.new((rings[i][j], rings[i][jn], rings[i + 1][jn], rings[i + 1][j]))
            u0 = j / ring_segs
            u1 = (j + 1) / ring_segs
            for lp, uv in zip(f.loops, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]):
                lp[uv_l].uv = uv

    tip_dir = (points[-1] - points[-2]).normalized()
    tip_v = bm.verts.new(points[-1] + tip_dir * (widths[-1] * 0.9 + 0.008))
    root_dir = (points[1] - points[0]).normalized()
    root_v = bm.verts.new(points[0] - root_dir * 0.005)
    for j in range(ring_segs):
        jn = (j + 1) % ring_segs
        f1 = bm.faces.new((rings[-1][j], rings[-1][jn], tip_v))
        for lp in f1.loops:
            lp[uv_l].uv = (0.5, 1.0)
        f2 = bm.faces.new((rings[0][jn], rings[0][j], root_v))
        for lp in f2.loops:
            lp[uv_l].uv = (0.5, 0.0)


def sph_pt(head_z, rx, ry, rz, az, phi, r_scale=1.0):
    sp = math.sin(phi)
    cp = math.cos(phi)
    return Vector((
        math.sin(az) * sp * rx * r_scale,
        -math.cos(az) * sp * ry * r_scale,
        cp * rz * r_scale + head_z,
    ))


def create_pixar_chibi_head(name, head_z, rx, ry, rz, face_mat, is_girlfriend=True):
    """
    True Pixar / Korean 3D chibi head silhouette matching Panel 1 & Panel 5:
    graceful tall-rounded oval (rx < rz!), soft dainty cheek curve, delicate upturned profile nose,
    soft tapered chin, small rounded ears tucked into hair, and slender smooth neck.
    """
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)

    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=48, v_segments=36, radius=1.0)

    for v in bm.verts:
        x, y, z = v.co.x, v.co.y, v.co.z
        # Soft gentle cheek fullness at lower third + delicate V-soft rounded chin (Panel 1 profile!)
        cheek = 1.0 + (0.065 if is_girlfriend else 0.045) * math.exp(-((z + 0.28) / 0.34) ** 2)
        if z < -0.22:
            t = (-0.22 - z) / 0.78
            cheek *= 1.0 - 0.24 * (t ** 1.45)

        sx = x * rx * cheek
        sy = y * ry * (1.0 + 0.035 * math.exp(-((z + 0.20) / 0.38) ** 2))
        sz = z * rz

        # Charming dainty Pixar button nose on front (-Y) — iconic Panel 1 3/4 silhouette!
        if y < -0.58:
            nx = sx / (rx * 0.13)
            nz = (sz + rz * 0.18) / (rz * 0.11)
            nr2 = nx * nx + nz * nz
            if nr2 < 2.2:
                bump = (0.020 if is_girlfriend else 0.021) * math.exp(-nr2 * 1.55)
                sy -= bump
                sz += bump * 0.15

        v.co = Vector((sx, sy, sz + head_z))

    uv_layer = bm.loops.layers.uv.new("UVMap")
    for face in bm.faces:
        for lp in face.loops:
            co = lp.vert.co
            dx, dy, dz = co.x, co.y, co.z - head_z
            if dy < 0.04:
                angle = math.atan2(dx, max(0.001, -dy))
                u = 0.5 + (angle / (math.pi * 0.62)) * 0.5
                vc = 0.5 + (dz / (rz * 1.08)) * 0.5
                lp[uv_layer].uv = (max(0.02, min(0.98, u)), max(0.02, min(0.98, vc)))
            else:
                lp[uv_layer].uv = (0.04, 0.94)

    bm.to_mesh(mesh)
    bm.free()
    set_smooth(mesh)
    obj.data.materials.append(face_mat)

    for side, sname in ((-1.0, "R"), (1.0, "L")):
        emesh = bpy.data.meshes.new(f"{name}_Ear_{sname}")
        eobj = bpy.data.objects.new(f"{name}_Ear_{sname}", emesh)
        bpy.context.collection.objects.link(eobj)
        ebm = bmesh.new()
        bmesh.ops.create_uvsphere(ebm, u_segments=14, v_segments=10, radius=1.0)
        for v in ebm.verts:
            v.co = Vector((v.co.x * 0.019 + side * (rx * 0.96), v.co.y * 0.026 + 0.010, v.co.z * 0.032 + head_z - 0.028))
        uv_e = ebm.loops.layers.uv.new("UVMap")
        for f in ebm.faces:
            for lp in f.loops:
                lp[uv_e].uv = (0.04, 0.94)
        ebm.to_mesh(emesh)
        ebm.free()
        set_smooth(emesh)
        eobj.data.materials.append(face_mat)

    nmesh = bpy.data.meshes.new(f"{name}_Neck")
    nobj = bpy.data.objects.new(f"{name}_Neck", nmesh)
    bpy.context.collection.objects.link(nobj)
    nbm = bmesh.new()
    bmesh.ops.create_cone(nbm, cap_ends=True, segments=16, radius1=0.042, radius2=0.036, depth=0.14, matrix=Matrix.Translation((0.0, 0.0, head_z - rz * 1.02)))
    uv_n = nbm.loops.layers.uv.new("UVMap")
    for f in nbm.faces:
        for lp in f.loops:
            lp[uv_n].uv = (0.04, 0.94)
    nbm.to_mesh(nmesh)
    nbm.free()
    set_smooth(nmesh)
    nobj.data.materials.append(face_mat)
    return obj


def create_eyelids_and_smile(prefix, head_z, rx, ry, rz, skin_mat, lash_mat, is_girlfriend=True):
    eye_dx = 0.122 if is_girlfriend else 0.118
    eye_vy = 0.455 if is_girlfriend else 0.462
    created = {}

    for side, sname in ((-1.0, "R"), (1.0, "L")):
        angle = side * (eye_dx / 0.5) * (math.pi * 0.62)
        ez = head_z + ((eye_vy - 0.5) / 0.5) * (rz * 1.08)
        ex = math.sin(angle) * (rx * 1.004)
        ey = -math.cos(angle) * (ry * 1.010)

        mesh = bpy.data.meshes.new(f"{prefix}_Eyelid_{sname}")
        obj = bpy.data.objects.new(f"{prefix}_Eyelid_{sname}", mesh)
        bpy.context.collection.objects.link(obj)
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=14, v_segments=10, radius=1.0)
        for v in bm.verts:
            # Thin contour-hugging skin lid (never protrudes like a white orb and never covers SmileCrescents!)
            v.co = Vector((v.co.x * 0.032, v.co.y * 0.0042, v.co.z * 0.037))
        bm.to_mesh(mesh)
        bm.free()
        set_smooth(mesh)
        obj.data.materials.append(skin_mat)
        obj.location = (ex, ey - 0.0018, ez + 0.002)
        obj.rotation_euler = (0.0, 0.0, angle * 0.72)
        created[f"Eyelid_{sname}"] = obj

    smesh = bpy.data.meshes.new(f"{prefix}_SmileCrescents")
    sobj = bpy.data.objects.new(f"{prefix}_SmileCrescents", smesh)
    bpy.context.collection.objects.link(sobj)
    bm = bmesh.new()
    ez_base = head_z + ((eye_vy - 0.5) / 0.5) * (rz * 1.08)
    sobj.location = (0.0, 0.0, ez_base)
    for side in (-1.0, 1.0):
        angle = side * (eye_dx / 0.5) * (math.pi * 0.62)
        segs = 14
        rings = []
        for i in range(segs + 1):
            t = (i / segs) * 2.0 - 1.0
            a = angle + t * 0.19
            cz = (1.0 - t * t) * 0.017 - 0.004
            # Sit cleanly IN FRONT of the skin eyelid so joyful '^ ^' arcs always read crisp and sweet!
            cx = math.sin(a) * (rx * 1.046)
            cy = -math.cos(a) * (ry * 1.056)
            center = Vector((cx, cy, cz))
            normal = Vector((math.sin(a), -math.cos(a), 0.0)).normalized()
            up = Vector((0.0, 0.0, 1.0))
            rad = 0.0074 * (1.0 - 0.30 * t * t)
            rings.append([bm.verts.new(center + normal * (math.cos(j * math.tau / 6.0) * rad * 0.55) + up * (math.sin(j * math.tau / 6.0) * rad)) for j in range(6)])
        for i in range(segs):
            for j in range(6):
                jn = (j + 1) % 6
                bm.faces.new((rings[i][j], rings[i][jn], rings[i + 1][jn], rings[i + 1][j]))
    bm.to_mesh(smesh)
    bm.free()
    set_smooth(smesh)
    sobj.data.materials.append(lash_mat)
    created["SmileCrescents"] = sobj
    return created


def create_girlfriend_hair(head_z, rx, ry, rz, hair_mat, snow_mat):
    """
    Fluffy, sculpted dark espresso-chocolate wavy curls directly matching Panels 1, 2, 5:
    - Plush smooth rounded crown dome + soft sweeping side-parted curtain bangs curving naturally around her temple!
    - Thick, bouncy, organically overlapping Pixar-style wavy curls flowing past her shoulders with soft curled tips
      (ZERO jagged flat sheets, ZERO sharp horizontal step seams!)
    """
    cap_mesh = bpy.data.meshes.new("GF_HairCap")
    cap_obj = bpy.data.objects.new("GF_HairCap", cap_mesh)
    bpy.context.collection.objects.link(cap_obj)
    bm = bmesh.new()
    uv_l = bm.loops.layers.uv.new("UVMap")

    # Smooth plush crown dome hugging skull cleanly behind sweeping bangs
    bmesh.ops.create_uvsphere(bm, u_segments=40, v_segments=28, radius=1.0)
    to_del = []
    for v in bm.verts:
        x, y, z = v.co.x, v.co.y, v.co.z
        # Soft gentle arched forehead hairline tucked behind curtain bangs
        if (y < 0.08 and z < 0.46 - 0.30 * x * x) or z < -0.58:
            to_del.append(v)
        else:
            vol = 1.115 + 0.055 * max(0.0, z) + 0.035 * max(0.0, y)
            v.co = Vector((x * rx * vol, y * ry * vol + 0.012, z * rz * vol + head_z + 0.014))
    bmesh.ops.delete(bm, geom=to_del, context="VERTS")
    bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=0.014)
    for f in bm.faces:
        for lp in f.loops:
            c = lp.vert.co
            lp[uv_l].uv = ((math.atan2(c.y, c.x) + math.pi) / math.tau, max(0.0, min(1.0, (head_z + rz - c.z) / (rz * 2.0))))

    # Soft sweeping curtain bangs (asymmetric gentle part like Panel 1 — right side fuller sweep across brow,
    # both sides curving gently around cheekbones & curling softly inward past chin!)
    curtain_specs = [
        # (side, az0, az1, phi_end, drop, w_max, t_ratio)
        (1.0, -0.06, 0.72, 1.40, 0.055, 0.066, 0.52),   # Soft forehead sweep curving cleanly above brow!
        (1.0, 0.14, 1.10, 1.62, 0.150, 0.064, 0.54),    # Soft temple wave hugging cheek
        (1.0, 0.38, 1.40, 1.74, 0.235, 0.062, 0.54),    # Cheekbone framing curl
        (-1.0, 0.10, 0.80, 1.40, 0.055, 0.064, 0.52),   # Left curtain swoop
        (-1.0, 0.22, 1.14, 1.62, 0.150, 0.062, 0.54),   # Left temple wave hugging cheek
        (-1.0, 0.42, 1.44, 1.74, 0.235, 0.062, 0.54),   # Left cheek curl
    ]
    for side, az0, az1, phi1, drop, wmax, tr in curtain_specs:
        pts, ws, ths = [], [], []
        steps = 18
        for s in range(steps):
            t = s / (steps - 1.0)
            phi = 0.05 + (phi1 - 0.05) * (t ** 0.88)
            az = side * (az0 + (az1 - az0) * (t ** 0.74))
            r_s = 1.07 + 0.080 * math.sin(t * math.pi * 0.86) + (0.03 * t if drop > 0.08 else 0.0)
            p = sph_pt(head_z + 0.014, rx, ry, rz, az, min(math.pi * 0.62, phi), r_s)
            if t > 0.40:
                dt = (t - 0.40) / 0.60
                p.z -= drop * (dt ** 1.25)
                p.x += side * (0.022 * math.sin(dt * math.pi * 1.3) - 0.015 * dt)
                p.y += 0.025 * dt
            pts.append(p)
            w = wmax * (0.28 + 0.78 * math.sin(t * math.pi * 0.82)) * (1.0 - 0.72 * (t ** 2.3))
            ws.append(max(0.006, w))
            ths.append(max(0.005, w * tr))
        sweep_soft_curl(bm, pts, ws, ths)

    bm.to_mesh(cap_mesh)
    bm.free()
    set_smooth(cap_mesh)
    cap_obj.data.materials.append(hair_mat)

    # Lush, fluffy, thick overlapping wavy Pixar curls cascading down back & sides (NO rigid step seam, NO jagged hem!)
    back_objs = {}
    back_curl_groups = {
        "HairBack_L": [
            (1.38, 0.36, 0.068, 0.35), (1.72, 0.40, 0.072, 1.15),
            (2.06, 0.43, 0.074, 0.55), (2.42, 0.44, 0.074, 1.65),
        ],
        "HairBack_C": [
            (2.76, 0.45, 0.076, 0.40), (3.14, 0.46, 0.078, 1.30), (-2.76, 0.45, 0.076, 0.85),
        ],
        "HairBack_R": [
            (-1.38, 0.36, 0.068, 0.75), (-1.72, 0.40, 0.072, 1.55),
            (-2.06, 0.43, 0.074, 0.95), (-2.42, 0.44, 0.074, 0.25),
        ],
    }
    for gname, curls in back_curl_groups.items():
        hmesh = bpy.data.meshes.new(f"GF_{gname}")
        hobj = bpy.data.objects.new(f"GF_{gname}", hmesh)
        bpy.context.collection.objects.link(hobj)
        hbm = bmesh.new()
        for az_base, length, wmax, phase in curls:
            pts, ws, ths = [], [], []
            steps = 20
            for s in range(steps):
                t = s / (steps - 1.0)
                if t < 0.34:
                    u = t / 0.34
                    phi = 0.14 + u * 1.24
                    r_s = 1.00 + 0.10 * (u * u * (3.0 - 2.0 * u))
                    p = sph_pt(head_z + 0.014, rx, ry, rz, az_base, phi, r_s)
                else:
                    u = (t - 0.34) / 0.66
                    p_eq = sph_pt(head_z + 0.014, rx, ry, rz, az_base, 1.38, 1.10)
                    out_dir = Vector((math.sin(az_base), -math.cos(az_base), 0.0)).normalized()
                    side_dir = Vector((-out_dir.y, out_dir.x, 0.0))
                    # Graceful natural loose wavy drape hugging shoulders (no wide pigtail puff!)
                    wave_r = 0.020 * math.sin(u * math.pi * 2.0 + phase)
                    wave_s = 0.014 * math.cos(u * math.pi * 1.7 + phase)
                    flare = 0.030 * math.sin(u * math.pi * 0.78) + 0.016 * (u ** 1.4)
                    p = p_eq + Vector((0, 0, -length * (u ** 1.04))) + out_dir * (flare + wave_r) + side_dir * wave_s
                pts.append(p)
                # Full plush pillowy curl volume tapering smoothly to soft rounded curl tip!
                w = wmax * (0.34 + 0.78 * math.sin(t * math.pi * 0.85)) * (1.0 - 0.74 * (t ** 2.6))
                ws.append(max(0.008, w))
                ths.append(max(0.007, w * 0.72))
            sweep_soft_curl(hbm, pts, ws, ths)
        hbm.to_mesh(hmesh)
        hbm.free()
        set_smooth(hmesh)
        hobj.data.materials.append(hair_mat)
        back_objs[gname] = hobj

    # Scattered delicate snow specks on her dark crown waves (exact Panel 1!)
    smesh = bpy.data.meshes.new("GF_HairSnow")
    sobj = bpy.data.objects.new("GF_HairSnow", smesh)
    bpy.context.collection.objects.link(sobj)
    sbm = bmesh.new()
    for az, phi, rad in [
        (0.28, 0.22, 0.0075), (-0.38, 0.26, 0.0068), (0.82, 0.34, 0.0065),
        (-0.90, 0.32, 0.0062), (0.04, 0.14, 0.0068), (1.72, 0.36, 0.0072),
        (-1.78, 0.38, 0.0065), (2.42, 0.30, 0.0070),
    ]:
        pt = sph_pt(head_z + 0.014, rx, ry, rz, az, phi, 1.185)
        bmesh.ops.create_icosphere(sbm, subdivisions=2, radius=1.0, matrix=Matrix.Translation(pt) @ Matrix.Diagonal((rad, rad, rad * 0.52, 1.0)))
    sbm.to_mesh(smesh)
    sbm.free()
    set_smooth(smesh)
    sobj.data.materials.append(snow_mat)
    return cap_obj, back_objs, sobj


def create_boyfriend_hair(head_z, rx, ry, rz, hair_mat, snow_mat):
    """
    Soft fluffy Korean-anime parted wavy hair directly matching Panel 5's boyfriend:
    - Plush rounded crown dome extending cleanly to nape
    - Asymmetric softly parted wavy bangs curving naturally to left & right across brow
      (soft overlapping curved locks — ZERO uniform sawtooth spikes!)
    """
    mesh = bpy.data.meshes.new("BF_Hair")
    obj = bpy.data.objects.new("BF_Hair", mesh)
    bpy.context.collection.objects.link(obj)
    bm = bmesh.new()
    uv_l = bm.loops.layers.uv.new("UVMap")

    bmesh.ops.create_uvsphere(bm, u_segments=42, v_segments=30, radius=1.0)
    to_del = []
    for v in bm.verts:
        x, y, z = v.co.x, v.co.y, v.co.z
        if (y < 0.06 and z < 0.44 - 0.24 * x * x) or z < -0.78:
            to_del.append(v)
        else:
            vol = 1.12 + 0.065 * max(0.0, z) + 0.03 * max(0.0, y)
            if y > 0.0 and z < -0.35:
                t_nape = (-0.35 - z) / 0.43
                vol *= 1.0 - 0.14 * (t_nape ** 1.4)
            v.co = Vector((x * rx * vol, y * ry * vol + 0.012, z * rz * vol + head_z + 0.015))
    bmesh.ops.delete(bm, geom=to_del, context="VERTS")
    bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=0.014)
    for f in bm.faces:
        for lp in f.loops:
            c = lp.vert.co
            lp[uv_l].uv = ((math.atan2(c.y, c.x) + math.pi) / math.tau, max(0.0, min(1.0, (head_z + rz - c.z) / (rz * 2.0))))

    # Soft asymmetric Korean-anime comma/curtain parted waves (matching Panel 5's adorable tousled bangs!)
    fringe_waves = [
        # Right-sweeping longer wavy locks from subtle left-of-center part
        (-0.22, 0.22, 1.30, 0.062, 0.088),   # Soft sweeping front comma wave across brow!
        (-0.08, 0.56, 1.36, 0.062, 0.086),
        (0.18, 0.88, 1.46, 0.060, 0.080),
        (0.48, 1.24, 1.62, 0.058, 0.072),
        # Left-sweeping soft locks framing his left brow & temple
        (-0.26, -0.58, 1.34, 0.058, 0.084),
        (-0.46, -0.94, 1.48, 0.058, 0.078),
        (-0.72, -1.26, 1.64, 0.056, 0.070),
        # Fluffy crown volume layer on top!
        (-0.25, 0.32, 1.05, 0.064, 0.112),
        (-0.55, -0.15, 1.06, 0.058, 0.106),
    ]
    for a0, a1, phi_end, wmax, puff in fringe_waves:
        pts, ws, ths = [], [], []
        steps = 16
        for s in range(steps):
            t = s / (steps - 1.0)
            phi = 0.06 + (phi_end - 0.06) * (t ** 0.88)
            az = a0 + (a1 - a0) * (t ** 0.82)
            r_s = 1.07 + puff * math.sin(t * math.pi * 0.86)
            pts.append(sph_pt(head_z + 0.015, rx, ry, rz, az, phi, r_s))
            w = wmax * (0.30 + 0.76 * math.sin(t * math.pi * 0.82)) * (1.0 - 0.74 * (t ** 2.3))
            ws.append(max(0.005, w))
            ths.append(max(0.0045, w * 0.62))
        sweep_soft_curl(bm, pts, ws, ths)

    # Soft layered back & nape locks hugging his neck naturally
    for i in range(11):
        az = -1.35 - i * ((math.tau - 2.70) / 10.0)
        pts, ws, ths = [], [], []
        steps = 14
        stagger = 0.08 * ((i % 3) - 1)
        phi_end = 2.26 + 0.10 * math.cos(az - math.pi) + stagger
        for s in range(steps):
            t = s / (steps - 1.0)
            phi = 0.18 + (phi_end - 0.18) * (t ** 0.94)
            r_s = 1.09 + 0.082 * math.sin(t * math.pi * 0.74) - 0.14 * (t ** 2.4)
            pts.append(sph_pt(head_z + 0.015, rx, ry, rz, az, phi, r_s))
            w = 0.068 * (0.34 + 0.72 * math.sin(t * math.pi * 0.80)) * (1.0 - 0.72 * (t ** 2.3))
            ws.append(max(0.006, w))
            ths.append(max(0.005, w * 0.56))
        sweep_soft_curl(bm, pts, ws, ths)

    bm.to_mesh(mesh)
    bm.free()
    set_smooth(mesh)
    obj.data.materials.append(hair_mat)

    smesh = bpy.data.meshes.new("BF_HairSnow")
    sobj = bpy.data.objects.new("BF_HairSnow", smesh)
    bpy.context.collection.objects.link(sobj)
    sbm = bmesh.new()
    for az, phi, rad in [(-0.32, 0.24, 0.0068), (0.55, 0.28, 0.0065), (1.80, 0.30, 0.0062)]:
        pt = sph_pt(head_z + 0.015, rx, ry, rz, az, phi, 1.20)
        bmesh.ops.create_icosphere(sbm, subdivisions=2, radius=1.0, matrix=Matrix.Translation(pt) @ Matrix.Diagonal((rad, rad, rad * 0.52, 1.0)))
    sbm.to_mesh(smesh)
    sbm.free()
    set_smooth(smesh)
    sobj.data.materials.append(snow_mat)
    return obj, sobj


def create_graceful_coat(name, z_hem, z_shoulder, r_hem_x, r_hem_y, r_sh_x, r_sh_y, coat_mat, button_mat, is_girlfriend=True):
    """Graceful slender A-line wool coat (girlfriend) & sleek tailored trench overcoat (boyfriend) matching Panels 1, 2, 5!"""
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    bm = bmesh.new()

    segs = 40
    rings_z = 22
    rings = []
    for iz in range(rings_z + 1):
        t = iz / rings_z
        z = z_hem + (z_shoulder - z_hem) * t
        if is_girlfriend:
            # Graceful romantic bell/A-line flare (exact Panel 1 & Panel 5!)
            rx = r_hem_x * ((1.0 - t) ** 1.25) + r_sh_x * (t ** 0.82) + 0.010 * math.sin(t * math.pi)
            ry = r_hem_y * ((1.0 - t) ** 1.25) + r_sh_y * (t ** 0.82) + 0.009 * math.sin(t * math.pi)
        else:
            # Sleek tailored long wool overcoat reaching mid-calf (exact Panel 5!)
            rx = r_hem_x * (1.0 - t) + r_sh_x * t + 0.006 * math.sin(t * math.pi)
            ry = r_hem_y * (1.0 - t) + r_sh_y * t + 0.006 * math.sin(t * math.pi)
        if t < 0.06:
            lip = math.sin((t / 0.06) * math.pi * 0.5)
            rx *= 0.94 + 0.06 * lip
            ry *= 0.94 + 0.06 * lip
        if t > 0.88:
            nt = (t - 0.88) / 0.12
            rx *= 1.0 - 0.50 * (nt ** 1.5)
            ry *= 1.0 - 0.46 * (nt ** 1.5)

        ring = []
        for j in range(segs):
            ang = j * math.tau / segs
            pleat = 1.0 + (0.024 if is_girlfriend else 0.010) * math.cos(ang * 5.0 + 0.4) * ((1.0 - t) ** 1.6)
            ring.append(bm.verts.new(Vector((math.cos(ang) * rx * pleat, math.sin(ang) * ry * pleat, z))))
        rings.append(ring)

    for iz in range(rings_z):
        for j in range(segs):
            jn = (j + 1) % segs
            bm.faces.new((rings[iz][j], rings[iz][jn], rings[iz + 1][jn], rings[iz + 1][j]))

    bot_c = bm.verts.new(Vector((0.0, 0.0, z_hem + 0.020)))
    top_c = bm.verts.new(Vector((0.0, 0.0, z_shoulder + 0.012)))
    for j in range(segs):
        jn = (j + 1) % segs
        bm.faces.new((rings[0][jn], rings[0][j], bot_c))
        bm.faces.new((rings[-1][j], rings[-1][jn], top_c))

    # Subtle tailored lapel collars
    for side in (-1.0, 1.0):
        lpts = [
            Vector((side * 0.010, -r_sh_y * 1.01, z_shoulder - 0.108)),
            Vector((side * 0.040, -r_sh_y * 1.02, z_shoulder - 0.064)),
            Vector((side * 0.052, -r_sh_y * 0.88, z_shoulder - 0.016)),
        ]
        sweep_soft_curl(bm, lpts, [0.011, 0.019, 0.020], [0.008, 0.010, 0.010])

    uv_l = bm.loops.layers.uv.active or bm.loops.layers.uv.new("UVMap")
    for f in bm.faces:
        for lp in f.loops:
            c = lp.vert.co
            lp[uv_l].uv = ((math.atan2(c.y, c.x) + math.pi) / math.tau * 2.5, (c.z - z_hem) * 3.5)

    bm.to_mesh(mesh)
    bm.free()
    set_smooth(mesh)
    obj.data.materials.append(coat_mat)

    bmesh_btn = bpy.data.meshes.new(f"{name}_Buttons")
    bobj = bpy.data.objects.new(f"{name}_Buttons", bmesh_btn)
    bpy.context.collection.objects.link(bobj)
    bbm = bmesh.new()
    btn_zs = [z_shoulder - 0.115, z_shoulder - 0.185, z_shoulder - 0.255] if is_girlfriend else [z_shoulder - 0.125, z_shoulder - 0.205, z_shoulder - 0.285]
    for bz in btn_zs:
        t = (bz - z_hem) / (z_shoulder - z_hem)
        ry = (r_hem_y * ((1.0 - t) ** 1.25) + r_sh_y * (t ** 0.82) + 0.009 * math.sin(t * math.pi)) if is_girlfriend else (r_hem_y * (1.0 - t) + r_sh_y * t + 0.006 * math.sin(t * math.pi))
        m = Matrix.Translation((0.016, -(ry + 0.005), bz)) @ Matrix.Diagonal((0.010, 0.0055, 0.010, 1.0))
        bmesh.ops.create_uvsphere(bbm, u_segments=12, v_segments=8, radius=1.0, matrix=m)
    bbm.to_mesh(bmesh_btn)
    bbm.free()
    set_smooth(bmesh_btn)
    bobj.data.materials.append(button_mat)
    return obj, bobj


def create_cozy_scarf(name, neck_z, radius_x, radius_y, scarf_mat, with_trailing_tail=True):
    """Snug, proportioned cozy wrapped knit scarf (matching Panel 1, 2, 5 — slim & elegant, never bulky!)."""
    cmesh = bpy.data.meshes.new(f"{name}_Collar")
    cobj = bpy.data.objects.new(f"{name}_Collar", cmesh)
    bpy.context.collection.objects.link(cobj)
    bm = bmesh.new()
    uv_l = bm.loops.layers.uv.new("UVMap")

    for layer_i, (dz, r_mul, tube_r) in enumerate([(-0.014, 1.04, 0.029), (0.018, 0.96, 0.028)]):
        segs_u, segs_v = 36, 16
        rings = []
        for iu in range(segs_u):
            ang = iu * math.tau / segs_u
            cx = math.cos(ang) * radius_x * r_mul
            cy = math.sin(ang) * radius_y * r_mul
            cz = neck_z + dz + 0.008 * math.sin(ang * 2.0 + layer_i * 1.6)
            fold = 1.0 + 0.055 * math.sin(ang * 12.0 + layer_i)
            center = Vector((cx, cy, cz))
            rad_dir = Vector((math.cos(ang), math.sin(ang), 0.0))
            up_dir = Vector((0.0, 0.0, 1.0))
            rings.append([
                bm.verts.new(center + rad_dir * (math.cos(iv * math.tau / segs_v) * tube_r * fold) + up_dir * (math.sin(iv * math.tau / segs_v) * tube_r * 0.88 * fold))
                for iv in range(segs_v)
            ])
        for iu in range(segs_u):
            iun = (iu + 1) % segs_u
            for iv in range(segs_v):
                ivn = (iv + 1) % segs_v
                f = bm.faces.new((rings[iu][iv], rings[iun][iv], rings[iun][ivn], rings[iu][ivn]))
                for lp in f.loops:
                    c = lp.vert.co
                    lp[uv_l].uv = ((math.atan2(c.y, c.x) + math.pi) / math.tau * 3.0, (c.z - neck_z) * 7.0)
    bm.to_mesh(cmesh)
    bm.free()
    set_smooth(cmesh)
    cobj.data.materials.append(scarf_mat)

    tail_obj = None
    if with_trailing_tail:
        tmesh = bpy.data.meshes.new(f"{name}_Tail")
        tail_obj = bpy.data.objects.new(f"{name}_Tail", tmesh)
        bpy.context.collection.objects.link(tail_obj)
        tbm = bmesh.new()
        pts, ws, ths = [], [], []
        steps = 18
        for i in range(steps):
            t = i / (steps - 1.0)
            x = 0.072 + 0.205 * (t ** 1.05) + 0.022 * math.sin(t * math.pi * 1.45)
            y = 0.042 + 0.205 * (t ** 1.15)
            z = neck_z - 0.012 - 0.138 * (t ** 1.25) + 0.015 * math.sin(t * math.pi * 2.0)
            pts.append(Vector((x, y, z)))
            ws.append(0.032 + 0.013 * t)
            ths.append(0.010 * (1.0 - 0.20 * t))
        sweep_soft_curl(tbm, pts, ws, ths)

        end_p = pts[-1]
        end_dir = (pts[-1] - pts[-2]).normalized()
        for fi in range(-2, 4):
            off_x = (fi - 0.5) * 0.011
            f_start = end_p + Vector((off_x, 0.0, 0.0))
            sweep_soft_curl(tbm, [
                f_start,
                f_start + end_dir * 0.020 + Vector((0, 0.008, -0.012)),
                f_start + end_dir * 0.042 + Vector((off_x * 0.16, 0.012, -0.026)),
            ], [0.0040, 0.0034, 0.0022], [0.0040, 0.0034, 0.0022])
        tbm.to_mesh(tmesh)
        tbm.free()
        set_smooth(tmesh)
        tail_obj.data.materials.append(scarf_mat)
    return cobj, tail_obj


def create_slim_limbs_and_boots(prefix, sh_x, sh_z, arm_len, hip_x, hip_z, coat_mat, skin_mat, tights_mat, boot_mat, sole_mat):
    """Graceful slender sleeves, delicate hands, and petite sleek winter boots (matching Panel 1 & 5!)."""
    objs = {}
    for side, sname in ((-1.0, "R"), (1.0, "L")):
        amesh = bpy.data.meshes.new(f"{prefix}_Arm_{sname}")
        aobj = bpy.data.objects.new(f"{prefix}_Arm_{sname}", amesh)
        bpy.context.collection.objects.link(aobj)
        bm = bmesh.new()

        p_sh = Vector((side * sh_x, 0.0, sh_z))
        p_el = Vector((side * (sh_x + arm_len * 0.10), 0.004, sh_z - arm_len * 0.50))
        p_wr = Vector((side * (sh_x + arm_len * 0.16), -0.008, sh_z - arm_len * 0.92))

        sleeve_pts, sleeve_r = [], []
        steps = 14
        for i in range(steps):
            t = i / (steps - 1.0)
            p = p_sh.lerp(p_el, t * 2.0) if t < 0.5 else p_el.lerp(p_wr, (t - 0.5) * 2.0)
            sleeve_pts.append(p)
            sleeve_r.append(0.036 * (1.0 - 0.16 * t) * (1.10 if t > 0.85 else 1.0))

        rings = []
        for i, p in enumerate(sleeve_pts):
            tan = (sleeve_pts[min(steps - 1, i + 1)] - sleeve_pts[max(0, i - 1)]).normalized()
            n1 = tan.cross(Vector((0.0, 1.0, 0.0))).normalized()
            n2 = tan.cross(n1).normalized()
            r = sleeve_r[i]
            rings.append([bm.verts.new(p + n1 * (math.cos(j * math.tau / 16.0) * r) + n2 * (math.sin(j * math.tau / 16.0) * r)) for j in range(16)])
        for i in range(steps - 1):
            for j in range(16):
                jn = (j + 1) % 16
                bm.faces.new((rings[i][j], rings[i][jn], rings[i + 1][jn], rings[i + 1][j]))
        c0 = bm.verts.new(sleeve_pts[0] + Vector((0, 0, 0.014)))
        c1 = bm.verts.new(sleeve_pts[-1] - Vector((0, 0, 0.007)))
        for j in range(16):
            jn = (j + 1) % 16
            bm.faces.new((rings[0][jn], rings[0][j], c0))
            bm.faces.new((rings[-1][j], rings[-1][jn], c1))
        uv_a = bm.loops.layers.uv.new("UVMap")
        for f in bm.faces:
            for lp in f.loops:
                lp[uv_a].uv = (lp.vert.co.x * 5.0, lp.vert.co.z * 5.0)
        bm.to_mesh(amesh)
        bm.free()
        set_smooth(amesh)
        aobj.data.materials.append(coat_mat)
        objs[f"Arm_{sname}"] = aobj

        hmesh = bpy.data.meshes.new(f"{prefix}_Hand_{sname}")
        hobj = bpy.data.objects.new(f"{prefix}_Hand_{sname}", hmesh)
        bpy.context.collection.objects.link(hobj)
        hbm = bmesh.new()
        hand_c = p_wr + Vector((side * 0.005, -0.006, -0.028))
        bmesh.ops.create_uvsphere(hbm, u_segments=14, v_segments=10, radius=1.0, matrix=Matrix.Translation(hand_c) @ Matrix.Diagonal((0.021, 0.018, 0.026, 1.0)))
        bmesh.ops.create_uvsphere(hbm, u_segments=10, v_segments=8, radius=1.0, matrix=Matrix.Translation(hand_c + Vector((-side * 0.014, -0.010, 0.004))) @ Matrix.Diagonal((0.009, 0.010, 0.014, 1.0)))
        hbm.to_mesh(hmesh)
        hbm.free()
        set_smooth(hmesh)
        hobj.data.materials.append(skin_mat)
        objs[f"Hand_{sname}"] = hobj

        lmesh = bpy.data.meshes.new(f"{prefix}_Leg_{sname}")
        lobj = bpy.data.objects.new(f"{prefix}_Leg_{sname}", lmesh)
        bpy.context.collection.objects.link(lobj)
        lbm = bmesh.new()
        bmesh.ops.create_cone(lbm, cap_ends=True, segments=16, radius1=0.025, radius2=0.032, depth=hip_z - 0.07, matrix=Matrix.Translation((side * hip_x, 0.0, (hip_z + 0.07) * 0.5)))
        lbm.to_mesh(lmesh)
        lbm.free()
        set_smooth(lmesh)
        lobj.data.materials.append(tights_mat)
        objs[f"Leg_{sname}"] = lobj

        # Petite sleek suede ankle winter boots (NO oversized protruding top saucer rings!)
        btmesh = bpy.data.meshes.new(f"{prefix}_Boot_{sname}")
        btobj = bpy.data.objects.new(f"{prefix}_Boot_{sname}", btmesh)
        bpy.context.collection.objects.link(btobj)
        bbm = bmesh.new()
        bmesh.ops.create_cone(bbm, cap_ends=True, segments=18, radius1=0.030, radius2=0.031, depth=0.090, matrix=Matrix.Translation((side * hip_x, 0.004, 0.068)))
        bmesh.ops.create_uvsphere(bbm, u_segments=18, v_segments=12, radius=1.0, matrix=Matrix.Translation((side * hip_x, -0.022, 0.028)) @ Matrix.Diagonal((0.032, 0.050, 0.026, 1.0)))
        for v in bbm.verts:
            if v.co.z < 0.007:
                v.co.z = 0.007
        bbm.to_mesh(btmesh)
        bbm.free()
        set_smooth(btmesh)
        btobj.data.materials.append(boot_mat)
        objs[f"Boot_{sname}"] = btobj

        slmesh = bpy.data.meshes.new(f"{prefix}_BootSole_{sname}")
        slobj = bpy.data.objects.new(f"{prefix}_BootSole_{sname}", slmesh)
        bpy.context.collection.objects.link(slobj)
        sbm = bmesh.new()
        bmesh.ops.create_uvsphere(sbm, u_segments=18, v_segments=8, radius=1.0, matrix=Matrix.Translation((side * hip_x, -0.017, 0.005)) @ Matrix.Diagonal((0.034, 0.054, 0.008, 1.0)))
        for v in sbm.verts:
            if v.co.z < 0.0:
                v.co.z = 0.0
        sbm.to_mesh(slmesh)
        sbm.free()
        set_smooth(slmesh)
        slobj.data.materials.append(sole_mat)
        objs[f"BootSole_{sname}"] = slobj
    return objs


def create_gift_box():
    box_mat = texgen.make_cotton_paper_material("GiftPaper", (0.91, 0.84, 0.75))
    rib_mat = texgen.make_pbr_mat("GiftRibbon", (0.38, 0.055, 0.12), roughness=0.30, sheen=0.45, coat=0.25)

    root = bpy.data.objects.new("GF_GiftBox", None)
    bpy.context.collection.objects.link(root)

    mesh = bpy.data.meshes.new("GiftBoxBody")
    obj = bpy.data.objects.new("GiftBoxBody", mesh)
    bpy.context.collection.objects.link(obj)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Translation((0, 0, -0.006)) @ Matrix.Diagonal((0.120, 0.102, 0.095, 1.0)))
    bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Translation((0, 0, 0.044)) @ Matrix.Diagonal((0.128, 0.110, 0.026, 1.0)))
    bmesh.ops.bevel(bm, geom=bm.edges[:], offset=0.006, segments=2, affect="EDGES")
    bm.to_mesh(mesh)
    bm.free()
    set_smooth(mesh)
    obj.data.materials.append(box_mat)
    obj.parent = root

    rmesh = bpy.data.meshes.new("GiftRibbonMesh")
    robj = bpy.data.objects.new("GiftRibbonMesh", rmesh)
    bpy.context.collection.objects.link(robj)
    rbm = bmesh.new()
    bmesh.ops.create_cube(rbm, size=1.0, matrix=Matrix.Translation((0, 0, 0.003)) @ Matrix.Diagonal((0.132, 0.022, 0.118, 1.0)))
    bmesh.ops.create_cube(rbm, size=1.0, matrix=Matrix.Translation((0, 0, 0.003)) @ Matrix.Diagonal((0.022, 0.114, 0.118, 1.0)))
    bmesh.ops.create_uvsphere(rbm, u_segments=12, v_segments=8, radius=1.0, matrix=Matrix.Translation((0, 0, 0.064)) @ Matrix.Diagonal((0.015, 0.015, 0.013, 1.0)))
    for ang, sc in [(0.25, 1.0), (math.pi - 0.25, 1.0), (-0.45, 0.78), (math.pi + 0.45, 0.78)]:
        m = Matrix.Translation((math.cos(ang) * 0.026 * sc, math.sin(ang) * 0.022 * sc, 0.072)) @ Matrix.Rotation(ang, 4, "Z") @ Matrix.Rotation(0.35, 4, "Y") @ Matrix.Diagonal((0.028 * sc, 0.014 * sc, 0.016 * sc, 1.0))
        bmesh.ops.create_uvsphere(rbm, u_segments=12, v_segments=8, radius=1.0, matrix=m)
    rbm.to_mesh(rmesh)
    rbm.free()
    set_smooth(rmesh)
    robj.data.materials.append(rib_mat)
    robj.parent = root
    return root


def build_armature_and_skin(prefix, parts, spec):
    arm_data = bpy.data.armatures.new(f"{prefix}_Armature")
    arm_obj = bpy.data.objects.new(f"{prefix}_Armature", arm_data)
    bpy.context.collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="EDIT")
    eb = arm_data.edit_bones

    def add_bone(bname, head, tail, parent_name=None):
        b = eb.new(bname)
        b.head = Vector(head)
        b.tail = Vector(tail)
        if parent_name:
            b.parent = eb[parent_name]
        return b

    hip_z, sh_z, neck_z, head_z = spec["hip_z"], spec["sh_z"], spec["neck_z"], spec["head_z"]
    sh_x, arm_len, hip_x = spec["sh_x"], spec["arm_len"], spec["hip_x"]

    add_bone("Root", (0, 0, 0), (0, 0, 0.12))
    add_bone("Hips", (0, 0, hip_z), (0, 0, hip_z + 0.09), "Root")
    add_bone("Spine", (0, 0, hip_z + 0.09), (0, 0, (hip_z + sh_z) * 0.55), "Hips")
    add_bone("Chest", (0, 0, (hip_z + sh_z) * 0.55), (0, 0, neck_z - 0.02), "Spine")
    add_bone("Neck", (0, 0, neck_z - 0.02), (0, 0, neck_z + 0.05), "Chest")
    add_bone("Head", (0, 0, neck_z + 0.05), (0, 0, head_z + 0.18), "Neck")

    for side, sname in ((-1.0, "R"), (1.0, "L")):
        p_sh = Vector((side * sh_x, 0.0, sh_z))
        p_el = Vector((side * (sh_x + arm_len * 0.10), 0.004, sh_z - arm_len * 0.50))
        p_wr = Vector((side * (sh_x + arm_len * 0.16), -0.008, sh_z - arm_len * 0.92))
        p_hn = p_wr + Vector((side * 0.008, -0.006, -0.050))
        add_bone(f"Shoulder_{sname}", (side * 0.035, 0.0, sh_z), p_sh, "Chest")
        add_bone(f"UpperArm_{sname}", p_sh, p_el, f"Shoulder_{sname}")
        add_bone(f"Forearm_{sname}", p_el, p_wr, f"UpperArm_{sname}")
        add_bone(f"Hand_{sname}", p_wr, p_hn, f"Forearm_{sname}")

        add_bone(f"Thigh_{sname}", (side * hip_x, 0, hip_z), (side * hip_x, -0.004, hip_z * 0.52), "Hips")
        add_bone(f"Shin_{sname}", (side * hip_x, -0.004, hip_z * 0.52), (side * hip_x, 0, 0.06), f"Thigh_{sname}")
        add_bone(f"Foot_{sname}", (side * hip_x, 0, 0.06), (side * hip_x, -0.050, 0.02), f"Shin_{sname}")

    if spec["is_girlfriend"]:
        add_bone("Scarf_1", (0.072, 0.042, neck_z - 0.012), (0.140, 0.112, neck_z - 0.055), "Chest")
        add_bone("Scarf_2", (0.140, 0.112, neck_z - 0.055), (0.210, 0.185, neck_z - 0.102), "Scarf_1")
        add_bone("Scarf_3", (0.210, 0.185, neck_z - 0.102), (0.280, 0.258, neck_z - 0.150), "Scarf_2")
        add_bone("HairBack_L", (0.09, 0.08, head_z + 0.02), (0.12, 0.13, head_z - 0.26), "Head")
        add_bone("HairBack_C", (0.0, 0.12, head_z + 0.02), (0.0, 0.16, head_z - 0.28), "Head")
        add_bone("HairBack_R", (-0.09, 0.08, head_z + 0.02), (-0.12, 0.13, head_z - 0.26), "Head")

    for expr_key in ("Eyelid_L", "Eyelid_R", "SmileCrescents"):
        eobj = parts.get(expr_key)
        if eobj is not None:
            loc = eobj.location.copy()
            add_bone(f"Expr_{expr_key}", loc, loc + Vector((0, 0, 0.03)), "Head")

    bpy.ops.object.mode_set(mode="OBJECT")

    def bind_rigid(obj, bone_name):
        if obj is None:
            return
        vg = obj.vertex_groups.new(name=bone_name)
        vg.add([v.index for v in obj.data.vertices], 1.0, "REPLACE")
        mod = obj.modifiers.new(name="Armature", type="ARMATURE")
        mod.object = arm_obj
        obj.parent = arm_obj

    def bind_smooth_z(obj, z0, z1, b_low, b_high):
        if obj is None:
            return
        vg0 = obj.vertex_groups.new(name=b_low)
        vg1 = obj.vertex_groups.new(name=b_high)
        for v in obj.data.vertices:
            t = max(0.0, min(1.0, (v.co.z - z0) / max(1e-5, z1 - z0)))
            t = t * t * (3.0 - 2.0 * t)
            if 1.0 - t > 0.001:
                vg0.add([v.index], 1.0 - t, "REPLACE")
            if t > 0.001:
                vg1.add([v.index], t, "REPLACE")
        mod = obj.modifiers.new(name="Armature", type="ARMATURE")
        mod.object = arm_obj
        obj.parent = arm_obj

    for key in ("head", "neck", "ear_L", "ear_R", "hair_cap", "hair_snow"):
        bind_rigid(parts.get(key), "Head")

    for node_key in ("Eyelid_L", "Eyelid_R", "SmileCrescents"):
        nobj = parts.get(node_key)
        if nobj is not None:
            bpy.context.view_layer.objects.active = nobj
            bpy.ops.object.select_all(action="DESELECT")
            nobj.select_set(True)
            bpy.ops.object.transform_apply(location=True, rotation=True, scale=False)
            nobj.scale = (1.0, 1.0, 1.0)
            bind_rigid(nobj, f"Expr_{node_key}")

    coat = parts["coat"]
    vg_h = coat.vertex_groups.new(name="Hips")
    vg_s = coat.vertex_groups.new(name="Spine")
    vg_c = coat.vertex_groups.new(name="Chest")
    for v in coat.data.vertices:
        t = max(0.0, min(1.0, (v.co.z - spec["z_hem"]) / (sh_z - spec["z_hem"])))
        if t < 0.45:
            u = t / 0.45
            w_h, w_s, w_c = 1.0 - 0.5 * u, 0.5 * u, 0.0
        else:
            u = (t - 0.45) / 0.55
            w_h = max(0.0, 0.5 * (1.0 - u * 1.4))
            w_c = u * u * (3.0 - 2.0 * u)
            w_s = max(0.0, 1.0 - w_h - w_c)
        tot = w_h + w_s + w_c
        if w_h > 0.001:
            vg_h.add([v.index], w_h / tot, "REPLACE")
        if w_s > 0.001:
            vg_s.add([v.index], w_s / tot, "REPLACE")
        if w_c > 0.001:
            vg_c.add([v.index], w_c / tot, "REPLACE")
    mod_c = coat.modifiers.new(name="Armature", type="ARMATURE")
    mod_c.object = arm_obj
    coat.parent = arm_obj

    bind_smooth_z(parts["buttons"], spec["z_hem"] + 0.08, sh_z - 0.08, "Spine", "Chest")
    bind_rigid(parts["scarf_collar"], "Chest")

    if spec["is_girlfriend"]:
        tail = parts["scarf_tail"]
        vg1 = tail.vertex_groups.new(name="Scarf_1")
        vg2 = tail.vertex_groups.new(name="Scarf_2")
        vg3 = tail.vertex_groups.new(name="Scarf_3")
        for v in tail.data.vertices:
            t = max(0.0, min(1.0, (v.co.x - 0.072) / 0.22))
            if t < 0.5:
                u = t * 2.0
                vg1.add([v.index], 1.0 - u, "REPLACE")
                vg2.add([v.index], u, "REPLACE")
            else:
                u = (t - 0.5) * 2.0
                vg2.add([v.index], 1.0 - u, "REPLACE")
                vg3.add([v.index], u, "REPLACE")
        mod_t = tail.modifiers.new(name="Armature", type="ARMATURE")
        mod_t.object = arm_obj
        tail.parent = arm_obj

        for hk in ("HairBack_L", "HairBack_C", "HairBack_R"):
            hobj = parts[hk]
            vgh = hobj.vertex_groups.new(name="Head")
            vgb = hobj.vertex_groups.new(name=hk)
            for v in hobj.data.vertices:
                t = max(0.0, min(1.0, (head_z + 0.04 - v.co.z) / 0.36))
                t = t * t
                vgh.add([v.index], 1.0 - t * 0.85, "REPLACE")
                if t > 0.01:
                    vgb.add([v.index], t * 0.85, "REPLACE")
            mh = hobj.modifiers.new(name="Armature", type="ARMATURE")
            mh.object = arm_obj
            hobj.parent = arm_obj

    for side, sname in ((-1.0, "R"), (1.0, "L")):
        aobj = parts[f"Arm_{sname}"]
        z_el = sh_z - arm_len * 0.50
        vg_u = aobj.vertex_groups.new(name=f"UpperArm_{sname}")
        vg_f = aobj.vertex_groups.new(name=f"Forearm_{sname}")
        for v in aobj.data.vertices:
            t = max(0.0, min(1.0, (z_el + 0.035 - v.co.z) / 0.070))
            if 1.0 - t > 0.001:
                vg_u.add([v.index], 1.0 - t, "REPLACE")
            if t > 0.001:
                vg_f.add([v.index], t, "REPLACE")
        ma = aobj.modifiers.new(name="Armature", type="ARMATURE")
        ma.object = arm_obj
        aobj.parent = arm_obj

        bind_rigid(parts[f"Hand_{sname}"], f"Hand_{sname}")
        bind_smooth_z(parts[f"Leg_{sname}"], 0.10, hip_z - 0.02, f"Shin_{sname}", f"Thigh_{sname}")
        bind_smooth_z(parts[f"Boot_{sname}"], 0.04, 0.10, f"Foot_{sname}", f"Shin_{sname}")
        bind_rigid(parts[f"BootSole_{sname}"], f"Foot_{sname}")

    return arm_obj


def build_character(is_girlfriend=True):
    clear_scene()
    prefix = "GF" if is_girlfriend else "BF"

    if is_girlfriend:
        # True slender chibi-Pixar golden proportions matching Panel 1 & Panel 5 (tall soft oval head!)
        spec = {
            "is_girlfriend": True,
            "z_hem": 0.195, "hip_z": 0.29, "sh_z": 0.545, "neck_z": 0.585, "head_z": 0.775,
            "rx": 0.144, "ry": 0.140, "rz": 0.158, "sh_x": 0.088, "arm_len": 0.240, "hip_x": 0.046,
        }
        coat_mat = texgen.make_cashmere_coat_material("GF_CreamCoat", (0.89, 0.81, 0.72), roughness=0.84, sheen=0.48)
        scarf_mat = texgen.make_knit_scarf_material("GF_BurgundyScarf", (0.40, 0.070, 0.140), roughness=0.90, sheen=0.55)
        hair_mat = texgen.make_silky_hair_material("GF_DarkHair", (0.046, 0.028, 0.032), (0.082, 0.052, 0.054), roughness=0.68)
        tights_mat = texgen.make_pbr_mat("GF_Tights", (0.080, 0.058, 0.064), roughness=0.85)
        boot_mat = texgen.make_pbr_mat("GF_Boots", (0.14, 0.085, 0.072), roughness=0.66, sheen=0.22)
        sole_mat = texgen.make_pbr_mat("GF_Sole", (0.052, 0.034, 0.032), roughness=0.72)
        btn_mat = texgen.make_pbr_mat("GF_Buttons", (0.16, 0.10, 0.085), roughness=0.38, coat=0.20)
        # Convert sRGB (0.995, 0.855, 0.775) to exact linear RGB so hands & eyelids match GF_FaceMat_BaseColor seamlessly!
        skin_mat = texgen.make_pbr_mat("GF_Skin", (0.989, 0.701, 0.565), roughness=0.72)
    else:
        spec = {
            "is_girlfriend": False,
            "z_hem": 0.210, "hip_z": 0.32, "sh_z": 0.610, "neck_z": 0.648, "head_z": 0.842,
            "rx": 0.146, "ry": 0.142, "rz": 0.160, "sh_x": 0.098, "arm_len": 0.262, "hip_x": 0.050,
        }
        coat_mat = texgen.make_cashmere_coat_material("BF_CharcoalCoat", (0.125, 0.118, 0.142), roughness=0.86, sheen=0.38)
        scarf_mat = texgen.make_knit_scarf_material("BF_SlateScarf", (0.19, 0.175, 0.215), roughness=0.90, sheen=0.46)
        hair_mat = texgen.make_silky_hair_material("BF_DarkHair", (0.035, 0.028, 0.036), (0.060, 0.050, 0.062), roughness=0.70)
        tights_mat = texgen.make_pbr_mat("BF_Trousers", (0.072, 0.068, 0.082), roughness=0.84)
        boot_mat = texgen.make_pbr_mat("BF_Boots", (0.078, 0.068, 0.078), roughness=0.60, sheen=0.14)
        sole_mat = texgen.make_pbr_mat("BF_Sole", (0.04, 0.035, 0.042), roughness=0.72)
        btn_mat = texgen.make_pbr_mat("BF_Buttons", (0.06, 0.055, 0.068), roughness=0.38, coat=0.2)
        # Convert sRGB (0.975, 0.825, 0.745) to exact linear RGB so hands & eyelids match BF_FaceMat_BaseColor seamlessly!
        skin_mat = texgen.make_pbr_mat("BF_Skin", (0.944, 0.644, 0.515), roughness=0.72)

    snow_mat = texgen.make_pbr_mat("SnowFleck", (0.96, 0.95, 0.98), roughness=0.72, sheen=0.25)
    lash_mat = texgen.make_pbr_mat("LashDark", (0.042, 0.025, 0.032), roughness=0.48)
    face_mat = texgen.make_anime_face_material(f"{prefix}_FaceMat", is_girlfriend=is_girlfriend)

    head_obj = create_pixar_chibi_head(f"{prefix}_Head", spec["head_z"], spec["rx"], spec["ry"], spec["rz"], face_mat, is_girlfriend)
    expr_objs = create_eyelids_and_smile(prefix, spec["head_z"], spec["rx"], spec["ry"], spec["rz"], skin_mat, lash_mat, is_girlfriend)

    parts = {
        "head": head_obj,
        "neck": bpy.data.objects.get(f"{prefix}_Head_Neck"),
        "ear_L": bpy.data.objects.get(f"{prefix}_Head_Ear_L"),
        "ear_R": bpy.data.objects.get(f"{prefix}_Head_Ear_R"),
        **expr_objs,
    }

    if is_girlfriend:
        hair_cap, hair_back, hair_snow = create_girlfriend_hair(spec["head_z"], spec["rx"], spec["ry"], spec["rz"], hair_mat, snow_mat)
        parts["hair_cap"] = hair_cap
        parts["hair_snow"] = hair_snow
        parts.update(hair_back)
        coat_obj, btn_obj = create_graceful_coat("GF_Coat", spec["z_hem"], spec["sh_z"] + 0.02, 0.162, 0.148, 0.092, 0.080, coat_mat, btn_mat, True)
        sc_collar, sc_tail = create_cozy_scarf("GF_Scarf", spec["neck_z"], 0.082, 0.076, scarf_mat, True)
        parts["scarf_tail"] = sc_tail
    else:
        hair_cap, hair_snow = create_boyfriend_hair(spec["head_z"], spec["rx"], spec["ry"], spec["rz"], hair_mat, snow_mat)
        parts["hair_cap"] = hair_cap
        parts["hair_snow"] = hair_snow
        coat_obj, btn_obj = create_graceful_coat("BF_Coat", spec["z_hem"], spec["sh_z"] + 0.02, 0.118, 0.106, 0.102, 0.086, coat_mat, btn_mat, False)
        sc_collar, _ = create_cozy_scarf("BF_Scarf", spec["neck_z"], 0.088, 0.080, scarf_mat, False)

    parts["coat"] = coat_obj
    parts["buttons"] = btn_obj
    parts["scarf_collar"] = sc_collar
    parts.update(create_slim_limbs_and_boots(prefix, spec["sh_x"], spec["sh_z"], spec["arm_len"], spec["hip_x"], spec["hip_z"], coat_mat, skin_mat, tights_mat, boot_mat, sole_mat))

    build_armature_and_skin(prefix, parts, spec)

    bpy.ops.object.select_all(action="SELECT")
    out_path = os.path.join(OUT_MODELS_DIR, "girlfriend.glb" if is_girlfriend else "boyfriend.glb")
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_skins=True,
        export_materials="EXPORT",
        export_texcoords=True,
        export_normals=True,
        export_image_format="WEBP",
        export_image_quality=90,
    )
    print(f"EXPORTED: {out_path}")


if __name__ == "__main__":
    build_character(is_girlfriend=True)
    build_character(is_girlfriend=False)

    clear_scene()
    create_gift_box()
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(
        filepath=os.path.join(OUT_MODELS_DIR, "gift_box.glb"),
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_materials="EXPORT",
        export_image_format="WEBP",
        export_image_quality=90,
    )
    print("V2 CHARACTERS + GIFT BOX COMPLETE")
