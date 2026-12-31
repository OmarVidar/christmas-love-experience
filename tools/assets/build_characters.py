"""
Studio-Grade Miniature 3D Character Builder (Blender 5.2 LTS)
Faithfully crafts miniature 3D anime figurines matching "A Modern Christmas Love Journey.png":
  - public/models/girlfriend.glb
  - public/models/boyfriend.glb
  - public/models/gift_box.glb

Key sculpting craft upgrades:
  - True sculpted anime head profile (soft cheek puff, dainty ski-slope button nose, gentle chin, concha ears)
  - 1024x1024 glossy-eyed porcelain anime face texture + matched roughness map (matte skin / glassy eyes)
  - Almond-profile ridged sculpted hair locks flowing cleanly from embedded crown part line (ZERO swim-cap hairline!)
  - Multi-layered wavy hair curtain + silky strand normal maps + snow crown specks
  - Cashmere wool coats with double-breasted overlapping placket, sculpted shawl/notched lapels, pocket welts & cuffs
  - Genuine 3D chevron rib-knit scarves with twisted cloth trailing tail & individual fringe tassels
  - Suede winter ankle boots with stitched welt soles & folded collars
  - Full canonical skeletal rig + smooth analytical skinning + multi-angle studio turntable renders for QA!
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


def sweep_almond_hair_lock(bm, points, widths, thicknesses, ridge_sharp=0.22):
    """
    Sweep an anime-figurine sculpted almond/lens cross-section along 3D curve points.
    Gives crisp silky highlights along the center ridge and feathered tapering at tips!
    Also writes clean (u, v) along the lock length for silky strand normal mapping.
    """
    uv_l = bm.loops.layers.uv.active or bm.loops.layers.uv.new("UVMap")
    rings = []
    n = len(points)
    ring_segs = 10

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
            ca = math.cos(ang)
            sa = math.sin(ang)
            # Almond lens profile: softly pinched side edges + sculpted outward central ridge!
            edge_pinch = 1.0 - 0.18 * (ca * ca)
            ridge = ridge_sharp * max(0.0, sa) ** 2.2
            offset = side * (ca * w) + out * ((sa * edge_pinch + ridge) * th)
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
            uvs = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
            for lp, uv in zip(f.loops, uvs):
                lp[uv_l].uv = uv

    # Tapered silky tip & rounded root cap
    tip_dir = (points[-1] - points[-2]).normalized()
    tip_v = bm.verts.new(points[-1] + tip_dir * (widths[-1] * 1.15 + 0.008))
    root_dir = (points[1] - points[0]).normalized()
    root_v = bm.verts.new(points[0] - root_dir * 0.006)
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


def create_sculpted_anime_head(name, head_z, rx, ry, rz, face_mat, is_girlfriend=True):
    """
    Sculpted anime collectible head with soft full cheeks, dainty ski-slope button nose
    (matching Panel 1's iconic 3/4 profile!), soft tapered chin, sculpted ears & smooth neck.
    """
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)

    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=48, v_segments=36, radius=1.0)

    for v in bm.verts:
        x, y, z = v.co.x, v.co.y, v.co.z
        # Adorable soft anime chibi cheek silhouette (plump lower cheeks, delicate tapered chin)
        cheek_bulge = 1.0 + (0.115 if is_girlfriend else 0.085) * math.exp(-((z + 0.30) / 0.34) ** 2)
        if z < -0.26:
            t = (-0.26 - z) / 0.74
            cheek_bulge *= 1.0 - 0.18 * (t ** 1.4)
            z *= 1.0 - 0.055 * t

        # Slightly fuller cute upper cheeks under eyes on front (-Y)
        front_cheek = 0.048 * math.exp(-((z + 0.24) / 0.26) ** 2) * math.exp(-((abs(x) - 0.38) / 0.32) ** 2) if y < 0 else 0.0

        sx = x * rx * cheek_bulge
        sy = y * ry * (1.0 + front_cheek)
        sz = z * rz

        # Dainty sculpted anime upturned nose (crisp & charming in 3/4 profile like Panel 1!)
        if y < -0.55:
            nx = sx / (rx * 0.115)
            nz = (sz + rz * 0.23) / (rz * 0.105)
            nr2 = nx * nx + nz * nz
            if nr2 < 2.2:
                nose_bump = (0.022 if is_girlfriend else 0.024) * math.exp(-nr2 * 1.45)
                sy -= nose_bump
                sz += nose_bump * 0.18

            # Subtle gentle indentation at mouth/philtrum below nose
            mz = (sz + rz * 0.42) / (rz * 0.11)
            mx = sx / (rx * 0.24)
            if mx * mx + mz * mz < 1.6:
                sy += 0.005 * math.exp(-(mx * mx + mz * mz) * 1.6)

        v.co = Vector((sx, sy, sz + head_z))

    uv_layer = bm.loops.layers.uv.new("UVMap")
    for face in bm.faces:
        for lp in face.loops:
            co = lp.vert.co
            dx, dy, dz = co.x, co.y, co.z - head_z
            if dy < 0.04:
                angle = math.atan2(dx, max(0.001, -dy))
                u = 0.5 + (angle / (math.pi * 0.66)) * 0.5
                vc = 0.5 + (dz / (rz * 1.12)) * 0.5
                lp[uv_layer].uv = (max(0.02, min(0.98, u)), max(0.02, min(0.98, vc)))
            else:
                lp[uv_layer].uv = (0.04, 0.94)

    bm.to_mesh(mesh)
    bm.free()
    set_smooth(mesh)
    obj.data.materials.append(face_mat)

    # Sculpted rounded ears with slight inward concha indent
    for side, sname in ((-1.0, "R"), (1.0, "L")):
        emesh = bpy.data.meshes.new(f"{name}_Ear_{sname}")
        eobj = bpy.data.objects.new(f"{name}_Ear_{sname}", emesh)
        bpy.context.collection.objects.link(eobj)
        ebm = bmesh.new()
        bmesh.ops.create_uvsphere(ebm, u_segments=14, v_segments=10, radius=1.0)
        for v in ebm.verts:
            v.co = Vector((
                v.co.x * 0.022 + side * (rx * 0.96),
                v.co.y * 0.028 + 0.014,
                v.co.z * 0.036 + head_z - 0.034,
            ))
        uv_e = ebm.loops.layers.uv.new("UVMap")
        for f in ebm.faces:
            for lp in f.loops:
                lp[uv_e].uv = (0.04, 0.94)
        ebm.to_mesh(emesh)
        ebm.free()
        set_smooth(emesh)
        eobj.data.materials.append(face_mat)

    # Smooth porcelain neck connecting head cleanly inside scarf collar
    nmesh = bpy.data.meshes.new(f"{name}_Neck")
    nobj = bpy.data.objects.new(f"{name}_Neck", nmesh)
    bpy.context.collection.objects.link(nobj)
    nbm = bmesh.new()
    bmesh.ops.create_cone(
        nbm, cap_ends=True, segments=16, radius1=0.052, radius2=0.044, depth=0.15,
        matrix=Matrix.Translation((0.0, 0.0, head_z - rz * 1.04)),
    )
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
    eye_dx = 0.145 if is_girlfriend else 0.142
    eye_vy = 0.445 if is_girlfriend else 0.455
    created = {}

    for side, sname in ((-1.0, "R"), (1.0, "L")):
        angle = side * (eye_dx / 0.5) * (math.pi * 0.66)
        ez = head_z + ((eye_vy - 0.5) / 0.5) * (rz * 1.12)
        ex = math.sin(angle) * (rx * 1.002)
        ey = -math.cos(angle) * (ry * 1.018)

        mesh = bpy.data.meshes.new(f"{prefix}_Eyelid_{sname}")
        obj = bpy.data.objects.new(f"{prefix}_Eyelid_{sname}", mesh)
        bpy.context.collection.objects.link(obj)
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=14, v_segments=10, radius=1.0)
        for v in bm.verts:
            v.co = Vector((v.co.x * 0.056, v.co.y * 0.015, v.co.z * 0.056))
        bm.to_mesh(mesh)
        bm.free()
        set_smooth(mesh)
        obj.data.materials.append(skin_mat)
        obj.location = (ex, ey - 0.004, ez + 0.004)
        obj.rotation_euler = (0.0, 0.0, angle * 0.72)
        obj.scale = (1.0, 1.0, 0.001)
        created[f"Eyelid_{sname}"] = obj

    smesh = bpy.data.meshes.new(f"{prefix}_SmileCrescents")
    sobj = bpy.data.objects.new(f"{prefix}_SmileCrescents", smesh)
    bpy.context.collection.objects.link(sobj)
    bm = bmesh.new()
    ez_base = head_z + ((eye_vy - 0.5) / 0.5) * (rz * 1.12)
    sobj.location = (0.0, 0.0, ez_base)
    for side in (-1.0, 1.0):
        angle = side * (eye_dx / 0.5) * (math.pi * 0.66)
        segs = 14
        rings = []
        for i in range(segs + 1):
            t = (i / segs) * 2.0 - 1.0
            a = angle + t * 0.25
            cz = (1.0 - t * t) * 0.023 - 0.004
            cx = math.sin(a) * (rx * 1.032)
            cy = -math.cos(a) * (ry * 1.038)
            center = Vector((cx, cy, cz))
            normal = Vector((math.sin(a), -math.cos(a), 0.0)).normalized()
            up = Vector((0.0, 0.0, 1.0))
            rad = 0.0072 * (1.0 - 0.38 * t * t)
            rings.append([bm.verts.new(center + normal * (math.cos(j * math.tau / 6.0) * rad * 0.55) + up * (math.sin(j * math.tau / 6.0) * rad)) for j in range(6)])
        for i in range(segs):
            for j in range(6):
                jn = (j + 1) % 6
                bm.faces.new((rings[i][j], rings[i][jn], rings[i + 1][jn], rings[i + 1][j]))
    bm.to_mesh(smesh)
    bm.free()
    set_smooth(smesh)
    sobj.data.materials.append(lash_mat)
    sobj.scale = (0.001, 0.001, 0.001)
    created["SmileCrescents"] = sobj
    return created


def create_girlfriend_hair(head_z, rx, ry, rz, hair_mat, snow_mat):
    """
    Studio-grade unified silky wavy dark hair faithfully matching Panels 1, 2, 5:
    - ONE lush continuous sculpted crown + wavy bell-silhouette hair mass (zero spiky tentacles!)
    - Two broad graceful parted curtain-bang swoops arching smoothly over her brow & framing her cheeks
    - Soft sculpted S-wave accent locks flowing cleanly over her shoulders with curled tips
    - Scattered snow flecks perched delicately across the dark hair crown (Panel 1!)
    """
    # 1. Lush continuous sculpted crown dome + broad sweeping curtain bangs (follows Head bone)
    cap_mesh = bpy.data.meshes.new("GF_HairCap")
    cap_obj = bpy.data.objects.new("GF_HairCap", cap_mesh)
    bpy.context.collection.objects.link(cap_obj)
    bm = bmesh.new()
    uv_l = bm.loops.layers.uv.new("UVMap")

    # Continuous smooth sculpted hair dome covering upper crown, temples, and flowing down sides
    bmesh.ops.create_uvsphere(bm, u_segments=44, v_segments=30, radius=1.0)
    to_del = []
    for v in bm.verts:
        x, y, z = v.co.x, v.co.y, v.co.z
        # Cut an organic rounded-arch hairline window across the front face (clean soft M/arch curve!)
        arch_cut_z = 0.44 - 0.32 * (x * x)
        if (y < 0.04 and z < arch_cut_z) or z < -0.52:
            to_del.append(v)
        else:
            # Plush full rounded silhouette matching Panel 1's voluminous dark wavy hair!
            vol = 1.13 + 0.065 * max(0.0, z) + 0.045 * max(0.0, y)
            # Soft subtle sculptural hair wave undulation along sides/crown
            wave = 0.018 * math.sin(math.atan2(y, x) * 6.0 + z * 3.0)
            v.co = Vector((x * rx * (vol + wave), y * ry * (vol + wave) + 0.015, z * rz * vol + head_z + 0.018))
    bmesh.ops.delete(bm, geom=to_del, context="VERTS")
    # Give crown dome subtle plush thickness along hairline rim
    bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=0.014)
    for f in bm.faces:
        for lp in f.loops:
            c = lp.vert.co
            lp[uv_l].uv = ((math.atan2(c.y, c.x) + math.pi) / math.tau, max(0.0, min(1.0, (head_z + rz - c.z) / (rz * 2.0))))

    # Broad lush sculpted curtain bangs framing her forehead & cheeks smoothly (NO thin spiky fingers!)
    curtain_locks = [
        # (side, az0, az1, phi_end, extra_drop, wmax, tr)
        (1.0, 0.04, 0.88, 1.38, 0.045, 0.082, 0.48),   # Broad silky right forehead swoop
        (1.0, 0.24, 1.28, 1.66, 0.165, 0.078, 0.54),   # Soft cheek-hugging wave lock
        (1.0, 0.54, 1.56, 1.76, 0.260, 0.074, 0.56),   # Outer temple flowing curl
        (-1.0, 0.04, 0.90, 1.36, 0.042, 0.080, 0.48),  # Broad silky left forehead swoop
        (-1.0, 0.26, 1.30, 1.66, 0.165, 0.078, 0.54),  # Soft cheek-hugging wave lock
        (-1.0, 0.56, 1.58, 1.76, 0.260, 0.074, 0.56),  # Outer temple flowing curl
    ]
    for side, az0, az1, phi1, drop, wmax, tr in curtain_locks:
        pts, ws, ths = [], [], []
        steps = 18
        for s in range(steps):
            t = s / (steps - 1.0)
            phi = 0.05 + (phi1 - 0.05) * (t ** 0.88)
            az = side * (az0 + (az1 - az0) * (t ** 0.72))
            bounce = 0.088 * math.sin(t * math.pi * 0.86)
            r_s = 1.07 + bounce + (0.04 * t if drop > 0.1 else 0.01)
            p = sph_pt(head_z + 0.018, rx, ry, rz, az, min(math.pi * 0.62, phi), r_s)
            if t > 0.40 and drop > 0.001:
                dt = (t - 0.40) / 0.60
                p.z -= drop * (dt ** 1.25)
                # Soft gentle inward cheek hug + delicate outward wave flip near tip
                p.x += side * (0.024 * math.sin(dt * math.pi * 1.35) - 0.012 * dt)
                p.y += 0.030 * (dt ** 1.1)
            pts.append(p)
            w = wmax * (0.30 + 0.80 * math.sin(t * math.pi * 0.84)) * (1.0 - 0.72 * (t ** 2.4))
            ws.append(max(0.006, w))
            ths.append(max(0.005, w * tr))
        sweep_almond_hair_lock(bm, pts, ws, ths, ridge_sharp=0.14)

    bm.to_mesh(cap_mesh)
    bm.free()
    set_smooth(cap_mesh)
    cap_obj.data.materials.append(hair_mat)

    # 2. CONTINUOUS SCULPTED WAVY BACK HAIR CURTAIN (exact Panel 1 & Panel 2 lush cloud-like wavy flow!)
    # Sculpted as 3 overlapping continuous billowing silky curved hair panels (L, C, R) instead of spiky tubes!
    back_objs = {}
    panel_specs = {
        "HairBack_L": (1.28, 2.52),
        "HairBack_C": (2.28, 4.00),  # Wraps cleanly across back center (az=pi)
        "HairBack_R": (-2.52, -1.28),
    }
    for gname, (az_start, az_end) in panel_specs.items():
        hmesh = bpy.data.meshes.new(f"GF_{gname}")
        hobj = bpy.data.objects.new(f"GF_{gname}", hmesh)
        bpy.context.collection.objects.link(hobj)
        hbm = bmesh.new()

        nu, nv = 16, 18
        grid = []
        for iv in range(nv):
            v = iv / (nv - 1.0)  # 0 at upper crown -> 1 at scalloped flowing bottom tips
            row = []
            for iu in range(nu):
                u = iu / (nu - 1.0)
                az = az_start + (az_end - az_start) * u
                # Gentle scalloped wavy bottom hemline (like Panel 2's soft layered curls, never harsh flat cut!)
                scallop = 0.048 * math.sin(az * 4.5 + 0.6) + 0.025 * math.cos(az * 8.0)
                edge_taper = math.sin(u * math.pi) ** 0.45
                length = (0.37 + 0.04 * math.cos(az - math.pi) + scallop) * (0.82 + 0.18 * edge_taper)

                if v < 0.36:
                    t = v / 0.36
                    phi = 0.20 + t * 1.22
                    # Seamlessly emerge from inside crown dome (0.98) to plush wave volume (1.18)!
                    st = t * t * (3.0 - 2.0 * t)
                    r_s = 0.99 + 0.19 * st
                    p = sph_pt(head_z + 0.018, rx, ry, rz, az, phi, r_s)
                else:
                    t = (v - 0.36) / 0.64
                    p_eq = sph_pt(head_z + 0.018, rx, ry, rz, az, 1.42, 1.18)
                    out_dir = Vector((math.sin(az), -math.cos(az), 0.0)).normalized()
                    # Graceful S-wave flow billowing smoothly outward over coat shoulders & curling softly at tips!
                    s_wave = 0.036 * math.sin(t * math.pi * 1.9 + math.cos(az * 3.0) * 0.4)
                    # Sculpted gentle longitudinal wave ridges across the continuous curtain
                    flute = 0.020 * math.sin(az * 9.0 + t * 2.2) * math.sin(t * math.pi * 0.9)
                    flare = 0.072 * (t ** 1.05) + 0.022 * max(0.0, t - 0.68)
                    p = p_eq + Vector((0, 0, -length * (t ** 1.04))) + out_dir * (flare + s_wave + flute)
                row.append(hbm.verts.new(p))
            grid.append(row)

        for iv in range(nv - 1):
            for iu in range(nu - 1):
                hbm.faces.new((grid[iv][iu], grid[iv][iu + 1], grid[iv + 1][iu + 1], grid[iv + 1][iu]))

        # Give the wavy hair curtain real plush sculptural volume!
        bmesh.ops.solidify(hbm, geom=hbm.faces[:], thickness=0.042)
        uv_h = hbm.loops.layers.uv.new("UVMap")
        for f in hbm.faces:
            for lp in f.loops:
                c = lp.vert.co
                lp[uv_h].uv = ((math.atan2(c.y, c.x) + math.pi) / math.tau * 2.0, max(0.0, min(1.0, (head_z + rz - c.z) / 0.62)))

        hbm.to_mesh(hmesh)
        hbm.free()
        set_smooth(hmesh)
        hobj.data.materials.append(hair_mat)
        back_objs[gname] = hobj

    # 3. Delicate scattered snow flecks nestled on top of her dark crown waves (Panel 1!)
    smesh = bpy.data.meshes.new("GF_HairSnow")
    sobj = bpy.data.objects.new("GF_HairSnow", smesh)
    bpy.context.collection.objects.link(sobj)
    sbm = bmesh.new()
    for az, phi, rad in [
        (0.32, 0.22, 0.0085), (-0.42, 0.28, 0.0075), (0.88, 0.36, 0.0072),
        (-0.96, 0.34, 0.0068), (0.05, 0.14, 0.0070), (1.75, 0.38, 0.0080),
        (-1.82, 0.42, 0.0072), (2.45, 0.30, 0.0078), (-2.35, 0.35, 0.0065),
    ]:
        pt = sph_pt(head_z + 0.018, rx, ry, rz, az, phi, 1.21)
        bmesh.ops.create_icosphere(sbm, subdivisions=2, radius=1.0, matrix=Matrix.Translation(pt) @ Matrix.Diagonal((rad, rad, rad * 0.52, 1.0)))
    sbm.to_mesh(smesh)
    sbm.free()
    set_smooth(smesh)
    sobj.data.materials.append(snow_mat)

    return cap_obj, back_objs, sobj


def create_boyfriend_hair(head_z, rx, ry, rz, hair_mat, snow_mat):
    """
    Studio-grade layered dark tousled anime hair matching Panel 5's boyfriend:
    - Continuous plush rounded crown + smoothly tapered natural nape (ZERO bowl-cut edge!)
    - Broad feathered asymmetric bangs sweeping gracefully across his brow above his eyes
    - Soft sculpted temple & layered nape locks hugging his collar cleanly!
    """
    mesh = bpy.data.meshes.new("BF_Hair")
    obj = bpy.data.objects.new("BF_Hair", mesh)
    bpy.context.collection.objects.link(obj)
    bm = bmesh.new()
    uv_l = bm.loops.layers.uv.new("UVMap")

    # Continuous full rounded crown dome extending smoothly down the back nape to collar!
    bmesh.ops.create_uvsphere(bm, u_segments=42, v_segments=30, radius=1.0)
    to_del = []
    for v in bm.verts:
        x, y, z = v.co.x, v.co.y, v.co.z
        # Keep back of skull covered all the way down to nape (z >= -0.78 on back +Y), open clean face window on front -Y!
        if (y < 0.06 and z < 0.44 - 0.25 * (x * x)) or z < -0.78:
            to_del.append(v)
        else:
            vol = 1.12 + 0.06 * max(0.0, z) + 0.03 * max(0.0, y)
            # Soft inward taper right at nape bottom so it hugs his neck naturally (no flat shelf!)
            if y > 0.0 and z < -0.35:
                t_nape = (-0.35 - z) / 0.43
                vol *= 1.0 - 0.14 * (t_nape ** 1.4)
            v.co = Vector((x * rx * vol, y * ry * vol + 0.012, z * rz * vol + head_z + 0.018))
    bmesh.ops.delete(bm, geom=to_del, context="VERTS")
    bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=0.014)
    for f in bm.faces:
        for lp in f.loops:
            c = lp.vert.co
            lp[uv_l].uv = ((math.atan2(c.y, c.x) + math.pi) / math.tau, max(0.0, min(1.0, (head_z + rz - c.z) / (rz * 2.0))))

    # Broad sweeping layered anime bangs (originating cleanly at crown phi=0.06, sweeping diagonally across brow!)
    fringe_locks = [
        (-1.12, -1.36, 1.62, 0.064, 0.068),
        (-0.76, -0.96, 1.44, 0.066, 0.074),
        (-0.44, -0.52, 1.32, 0.066, 0.080),
        (-0.16, 0.02, 1.28, 0.068, 0.085),   # Broad hero diagonal swept bang!
        (0.12, 0.36, 1.32, 0.068, 0.084),
        (0.42, 0.68, 1.38, 0.066, 0.078),
        (0.72, 1.02, 1.48, 0.064, 0.072),
        (1.02, 1.32, 1.64, 0.062, 0.066),
    ]
    for a0, a1, phi_end, wmax, puff in fringe_locks:
        pts, ws, ths = [], [], []
        steps = 15
        for s in range(steps):
            t = s / (steps - 1.0)
            phi = 0.06 + (phi_end - 0.06) * (t ** 0.88)
            az = a0 + (a1 - a0) * (t ** 0.76)
            r_s = 1.08 + puff * math.sin(t * math.pi * 0.86)
            pts.append(sph_pt(head_z + 0.018, rx, ry, rz, az, phi, r_s))
            w = wmax * (0.28 + 0.80 * math.sin(t * math.pi * 0.82)) * (1.0 - 0.74 * (t ** 2.1))
            ws.append(max(0.005, w))
            ths.append(max(0.0045, w * 0.52))
        sweep_almond_hair_lock(bm, pts, ws, ths, ridge_sharp=0.16)

    # Soft staggered feathered nape locks hugging the back of his neck smoothly all the way to the scarf!
    for i in range(13):
        az = -1.35 - i * ((math.tau - 2.70) / 12.0)
        pts, ws, ths = [], [], []
        steps = 14
        stagger = 0.10 * ((i % 3) - 1)
        phi_end = 2.28 + 0.12 * math.cos(az - math.pi) + stagger
        for s in range(steps):
            t = s / (steps - 1.0)
            phi = 0.20 + (phi_end - 0.20) * (t ** 0.94)
            # Hug smoothly inward around lower nape!
            r_s = 1.09 + 0.085 * math.sin(t * math.pi * 0.75) - 0.14 * (t ** 2.4)
            pts.append(sph_pt(head_z + 0.018, rx, ry, rz, az, phi, r_s))
            w = 0.066 * (0.34 + 0.72 * math.sin(t * math.pi * 0.80)) * (1.0 - 0.72 * (t ** 2.2))
            ws.append(max(0.006, w))
            ths.append(max(0.005, w * 0.50))
        sweep_almond_hair_lock(bm, pts, ws, ths, ridge_sharp=0.14)

    bm.to_mesh(mesh)
    bm.free()
    set_smooth(mesh)
    obj.data.materials.append(hair_mat)

    smesh = bpy.data.meshes.new("BF_HairSnow")
    sobj = bpy.data.objects.new("BF_HairSnow", smesh)
    bpy.context.collection.objects.link(sobj)
    sbm = bmesh.new()
    for az, phi, rad in [(-0.35, 0.24, 0.0075), (0.58, 0.28, 0.0072), (1.85, 0.30, 0.0068), (-1.45, 0.34, 0.0065)]:
        pt = sph_pt(head_z + 0.018, rx, ry, rz, az, phi, 1.20)
        bmesh.ops.create_icosphere(sbm, subdivisions=2, radius=1.0, matrix=Matrix.Translation(pt) @ Matrix.Diagonal((rad, rad, rad * 0.52, 1.0)))
    sbm.to_mesh(smesh)
    sbm.free()
    set_smooth(smesh)
    sobj.data.materials.append(snow_mat)
    return obj, sobj


def create_tailored_coat(name, z_hem, z_shoulder, r_hem_x, r_hem_y, r_sh_x, r_sh_y, coat_mat, button_mat, is_girlfriend=True):
    """Tailored cashmere winter coat with sculpted vertical drape pleats, notched collar lapels, pocket welts, & tortoiseshell buttons."""
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    bm = bmesh.new()

    segs = 40
    rings_z = 20
    rings = []
    for iz in range(rings_z + 1):
        t = iz / rings_z
        z = z_hem + (z_shoulder - z_hem) * t
        if is_girlfriend:
            rx = r_hem_x * ((1.0 - t) ** 1.16) + r_sh_x * (t ** 0.86) + 0.014 * math.sin(t * math.pi)
            ry = r_hem_y * ((1.0 - t) ** 1.16) + r_sh_y * (t ** 0.86) + 0.012 * math.sin(t * math.pi)
            if t < 0.07:
                lip = math.sin((t / 0.07) * math.pi * 0.5)
                rx *= 0.93 + 0.07 * lip
                ry *= 0.93 + 0.07 * lip
        else:
            rx = r_hem_x * (1.0 - t) + r_sh_x * t + 0.008 * math.sin(t * math.pi)
            ry = r_hem_y * (1.0 - t) + r_sh_y * t + 0.008 * math.sin(t * math.pi)
            if t < 0.06:
                lip = math.sin((t / 0.06) * math.pi * 0.5)
                rx *= 0.95 + 0.05 * lip
                ry *= 0.95 + 0.05 * lip
        if t > 0.88:
            nt = (t - 0.88) / 0.12
            rx *= 1.0 - 0.50 * (nt ** 1.5)
            ry *= 1.0 - 0.46 * (nt ** 1.5)

        ring = []
        for j in range(segs):
            ang = j * math.tau / segs
            # Soft natural wool drape folds near hem + subtle front double-breasted overlap step!
            pleat = 1.0 + (0.028 if is_girlfriend else 0.012) * math.cos(ang * 5.0 + 0.4) * ((1.0 - t) ** 1.65)
            # Subtle front lapel overlap seam along -Y (ang ~ 3*pi/2 = -pi/2)
            diff_front = abs(((ang + math.pi * 0.5 + math.pi) % math.tau) - math.pi)
            placket = 0.006 * math.exp(-((diff_front - 0.18) / 0.12) ** 2) * (1.0 - 0.3 * t)
            ring.append(bm.verts.new(Vector((math.cos(ang) * (rx * pleat + placket), math.sin(ang) * (ry * pleat + placket), z))))
        rings.append(ring)

    for iz in range(rings_z):
        for j in range(segs):
            jn = (j + 1) % segs
            bm.faces.new((rings[iz][j], rings[iz][jn], rings[iz + 1][jn], rings[iz + 1][j]))

    bot_c = bm.verts.new(Vector((0.0, 0.0, z_hem + 0.022)))
    top_c = bm.verts.new(Vector((0.0, 0.0, z_shoulder + 0.012)))
    for j in range(segs):
        jn = (j + 1) % segs
        bm.faces.new((rings[0][jn], rings[0][j], bot_c))
        bm.faces.new((rings[-1][j], rings[-1][jn], top_c))

    # Sculpted folded wool lapels & hip pocket welts!
    for side in (-1.0, 1.0):
        lpts = [
            Vector((side * 0.014, -r_sh_y * 1.02, z_shoulder - 0.120)),
            Vector((side * 0.048, -r_sh_y * 1.04, z_shoulder - 0.072)),
            Vector((side * 0.064, -r_sh_y * 0.90, z_shoulder - 0.018)),
        ]
        sweep_almond_hair_lock(bm, lpts, [0.014, 0.024, 0.026], [0.010, 0.012, 0.012], ridge_sharp=0.10)

        # Neat diagonal coat pocket welt on hip
        pz = z_hem + (z_shoulder - z_hem) * 0.36
        pt_t = 0.36
        prx = (r_hem_x * ((1.0 - pt_t) ** 1.16) + r_sh_x * (pt_t ** 0.86)) if is_girlfriend else (r_hem_x * (1.0 - pt_t) + r_sh_x * pt_t)
        pry = (r_hem_y * ((1.0 - pt_t) ** 1.16) + r_sh_y * (pt_t ** 0.86)) if is_girlfriend else (r_hem_y * (1.0 - pt_t) + r_sh_y * pt_t)
        p_pts = [
            Vector((side * prx * 0.62, -pry * 0.82, pz + 0.018)),
            Vector((side * prx * 0.84, -pry * 0.56, pz)),
            Vector((side * prx * 0.94, -pry * 0.30, pz - 0.014)),
        ]
        sweep_almond_hair_lock(bm, p_pts, [0.010, 0.012, 0.010], [0.008, 0.009, 0.008], ridge_sharp=0.05)

    uv_l = bm.loops.layers.uv.active or bm.loops.layers.uv.new("UVMap")
    for f in bm.faces:
        for lp in f.loops:
            c = lp.vert.co
            lp[uv_l].uv = ((math.atan2(c.y, c.x) + math.pi) / math.tau * 2.5, (c.z - z_hem) * 3.5)

    bm.to_mesh(mesh)
    bm.free()
    set_smooth(mesh)
    obj.data.materials.append(coat_mat)

    # Neat dark tortoiseshell/horn coat buttons
    bmesh_btn = bpy.data.meshes.new(f"{name}_Buttons")
    bobj = bpy.data.objects.new(f"{name}_Buttons", bmesh_btn)
    bpy.context.collection.objects.link(bobj)
    bbm = bmesh.new()
    btn_zs = [z_shoulder - 0.115, z_shoulder - 0.175, z_shoulder - 0.235, z_shoulder - 0.295] if is_girlfriend else [z_shoulder - 0.125, z_shoulder - 0.198, z_shoulder - 0.272]
    for bz in btn_zs:
        t = (bz - z_hem) / (z_shoulder - z_hem)
        ry = (r_hem_y * ((1.0 - t) ** 1.16) + r_sh_y * (t ** 0.86) + 0.012 * math.sin(t * math.pi)) if is_girlfriend else (r_hem_y * (1.0 - t) + r_sh_y * t + 0.008 * math.sin(t * math.pi))
        m = Matrix.Translation((0.020, -(ry + 0.007), bz)) @ Matrix.Diagonal((0.0125, 0.0065, 0.0125, 1.0))
        bmesh.ops.create_uvsphere(bbm, u_segments=12, v_segments=8, radius=1.0, matrix=m)
    bbm.to_mesh(bmesh_btn)
    bbm.free()
    set_smooth(bmesh_btn)
    bobj.data.materials.append(button_mat)
    return obj, bobj


def create_chunky_scarf(name, neck_z, radius_x, radius_y, scarf_mat, with_trailing_tail=True):
    """Chunky hand-knitted overlapping wool scarf collar + dynamic billowing fringed tail (exact Panel 1 & 2!)."""
    cmesh = bpy.data.meshes.new(f"{name}_Collar")
    cobj = bpy.data.objects.new(f"{name}_Collar", cmesh)
    bpy.context.collection.objects.link(cobj)
    bm = bmesh.new()
    uv_l = bm.loops.layers.uv.new("UVMap")

    # 2 plush organically folded knit scarf coils hugging the neck snugly
    for layer_i, (dz, r_mul, tube_r) in enumerate([(-0.018, 1.06, 0.038), (0.024, 0.96, 0.036)]):
        segs_u, segs_v = 36, 16
        rings = []
        for iu in range(segs_u):
            ang = iu * math.tau / segs_u
            cx = math.cos(ang) * radius_x * r_mul
            cy = math.sin(ang) * radius_y * r_mul
            cz = neck_z + dz + 0.010 * math.sin(ang * 2.0 + layer_i * 1.6)
            fold = 1.0 + 0.065 * math.sin(ang * 14.0 + layer_i)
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
            # Sweeps playfully out to the left-back side (iconic Panel 2 silhouette visible past hair!)
            x = 0.088 + 0.215 * (t ** 1.05) + 0.025 * math.sin(t * math.pi * 1.45)
            y = 0.048 + 0.225 * (t ** 1.15)
            z = neck_z - 0.012 - 0.145 * (t ** 1.25) + 0.018 * math.sin(t * math.pi * 2.0)
            pts.append(Vector((x, y, z)))
            ws.append(0.038 + 0.015 * t)
            ths.append(0.012 * (1.0 - 0.22 * t))
        sweep_almond_hair_lock(tbm, pts, ws, ths, ridge_sharp=0.06)

        # 6 sculpted wool fringe tassels at scarf end (exact Panel 2!)
        end_p = pts[-1]
        end_dir = (pts[-1] - pts[-2]).normalized()
        for fi in range(-2, 4):
            off_x = (fi - 0.5) * 0.012
            f_start = end_p + Vector((off_x, 0.0, 0.0))
            f_pts = [
                f_start,
                f_start + end_dir * 0.022 + Vector((0, 0.008, -0.014)),
                f_start + end_dir * 0.046 + Vector((off_x * 0.18, 0.014, -0.030)),
            ]
            sweep_almond_hair_lock(tbm, f_pts, [0.0045, 0.0038, 0.0024], [0.0045, 0.0038, 0.0024], ridge_sharp=0.0)

        tbm.to_mesh(tmesh)
        tbm.free()
        set_smooth(tmesh)
        tail_obj.data.materials.append(scarf_mat)

    return cobj, tail_obj


def create_limbs_and_boots(prefix, sh_x, sh_z, arm_len, hip_x, hip_z, coat_mat, skin_mat, tights_mat, boot_mat, sole_mat):
    objs = {}
    for side, sname in ((-1.0, "R"), (1.0, "L")):
        # Tailored coat sleeve with rolled cuff
        amesh = bpy.data.meshes.new(f"{prefix}_Arm_{sname}")
        aobj = bpy.data.objects.new(f"{prefix}_Arm_{sname}", amesh)
        bpy.context.collection.objects.link(aobj)
        bm = bmesh.new()

        p_sh = Vector((side * sh_x, 0.0, sh_z))
        p_el = Vector((side * (sh_x + arm_len * 0.14), 0.005, sh_z - arm_len * 0.50))
        p_wr = Vector((side * (sh_x + arm_len * 0.22), -0.008, sh_z - arm_len * 0.92))

        sleeve_pts, sleeve_r = [], []
        steps = 14
        for i in range(steps):
            t = i / (steps - 1.0)
            p = p_sh.lerp(p_el, t * 2.0) if t < 0.5 else p_el.lerp(p_wr, (t - 0.5) * 2.0)
            sleeve_pts.append(p)
            rad = 0.045 * (1.0 - 0.18 * t) * (1.14 if t > 0.84 else 1.0)
            sleeve_r.append(rad)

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
        c0 = bm.verts.new(sleeve_pts[0] + Vector((0, 0, 0.016)))
        c1 = bm.verts.new(sleeve_pts[-1] - Vector((0, 0, 0.008)))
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

        # Cute sculpted hand with rounded palm, curled mitten fingers & delicate thumb
        hmesh = bpy.data.meshes.new(f"{prefix}_Hand_{sname}")
        hobj = bpy.data.objects.new(f"{prefix}_Hand_{sname}", hmesh)
        bpy.context.collection.objects.link(hobj)
        hbm = bmesh.new()
        hand_c = p_wr + Vector((side * 0.006, -0.006, -0.032))
        bmesh.ops.create_uvsphere(hbm, u_segments=14, v_segments=10, radius=1.0, matrix=Matrix.Translation(hand_c) @ Matrix.Diagonal((0.025, 0.021, 0.032, 1.0)))
        bmesh.ops.create_uvsphere(hbm, u_segments=10, v_segments=8, radius=1.0, matrix=Matrix.Translation(hand_c + Vector((-side * 0.017, -0.012, 0.004))) @ Matrix.Diagonal((0.011, 0.012, 0.017, 1.0)))
        hbm.to_mesh(hmesh)
        hbm.free()
        set_smooth(hmesh)
        hobj.data.materials.append(skin_mat)
        objs[f"Hand_{sname}"] = hobj

        # Tights / trousers leg
        lmesh = bpy.data.meshes.new(f"{prefix}_Leg_{sname}")
        lobj = bpy.data.objects.new(f"{prefix}_Leg_{sname}", lmesh)
        bpy.context.collection.objects.link(lobj)
        lbm = bmesh.new()
        bmesh.ops.create_cone(lbm, cap_ends=True, segments=16, radius1=0.030, radius2=0.038, depth=hip_z - 0.07, matrix=Matrix.Translation((side * hip_x, 0.0, (hip_z + 0.07) * 0.5)))
        lbm.to_mesh(lmesh)
        lbm.free()
        set_smooth(lmesh)
        lobj.data.materials.append(tights_mat)
        objs[f"Leg_{sname}"] = lobj

        # Detailed suede winter ankle boot with folded ankle cuff & stitched welt sole rim at Z=0!
        btmesh = bpy.data.meshes.new(f"{prefix}_Boot_{sname}")
        btobj = bpy.data.objects.new(f"{prefix}_Boot_{sname}", btmesh)
        bpy.context.collection.objects.link(btobj)
        bbm = bmesh.new()
        bmesh.ops.create_cone(bbm, cap_ends=True, segments=18, radius1=0.037, radius2=0.040, depth=0.092, matrix=Matrix.Translation((side * hip_x, 0.004, 0.070)))
        # Softly folded boot ankle collar cuff
        bmesh.ops.create_uvsphere(bbm, u_segments=16, v_segments=10, radius=1.0, matrix=Matrix.Translation((side * hip_x, 0.004, 0.112)) @ Matrix.Diagonal((0.044, 0.044, 0.015, 1.0)))
        # Cute rounded boot toe box
        bmesh.ops.create_uvsphere(bbm, u_segments=18, v_segments=12, radius=1.0, matrix=Matrix.Translation((side * hip_x, -0.025, 0.034)) @ Matrix.Diagonal((0.040, 0.058, 0.031, 1.0)))
        for v in bbm.verts:
            if v.co.z < 0.008:
                v.co.z = 0.008
        bbm.to_mesh(btmesh)
        bbm.free()
        set_smooth(btmesh)
        btobj.data.materials.append(boot_mat)
        objs[f"Boot_{sname}"] = btobj

        # Dark boot welt sole resting strictly at Z=0
        slmesh = bpy.data.meshes.new(f"{prefix}_BootSole_{sname}")
        slobj = bpy.data.objects.new(f"{prefix}_BootSole_{sname}", slmesh)
        bpy.context.collection.objects.link(slobj)
        sbm = bmesh.new()
        bmesh.ops.create_uvsphere(sbm, u_segments=18, v_segments=8, radius=1.0, matrix=Matrix.Translation((side * hip_x, -0.018, 0.006)) @ Matrix.Diagonal((0.042, 0.064, 0.010, 1.0)))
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
    """Panel 1 luxury miniature cream linen gift box with overhanging lid, crisp burgundy ribbons & 4-loop satin bow!"""
    box_mat = texgen.make_cotton_paper_material("GiftPaper", (0.91, 0.84, 0.75))
    rib_mat = texgen.make_pbr_mat("GiftRibbon", (0.38, 0.055, 0.12), roughness=0.30, sheen=0.45, coat=0.25)

    root = bpy.data.objects.new("GF_GiftBox", None)
    bpy.context.collection.objects.link(root)

    # Box base + slightly overhanging lid rim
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

    # Crisp satin burgundy cross-ribbons + sculpted 4-loop bow!
    rmesh = bpy.data.meshes.new("GiftRibbonMesh")
    robj = bpy.data.objects.new("GiftRibbonMesh", rmesh)
    bpy.context.collection.objects.link(robj)
    rbm = bmesh.new()
    bmesh.ops.create_cube(rbm, size=1.0, matrix=Matrix.Translation((0, 0, 0.003)) @ Matrix.Diagonal((0.132, 0.022, 0.118, 1.0)))
    bmesh.ops.create_cube(rbm, size=1.0, matrix=Matrix.Translation((0, 0, 0.003)) @ Matrix.Diagonal((0.022, 0.114, 0.118, 1.0)))
    bmesh.ops.create_uvsphere(rbm, u_segments=12, v_segments=8, radius=1.0, matrix=Matrix.Translation((0, 0, 0.064)) @ Matrix.Diagonal((0.015, 0.015, 0.013, 1.0)))
    for ang, sc in [(0.25, 1.0), (math.pi - 0.25, 1.0), (-0.45, 0.78), (math.pi + 0.45, 0.78)]:
        m = (
            Matrix.Translation((math.cos(ang) * 0.026 * sc, math.sin(ang) * 0.022 * sc, 0.072))
            @ Matrix.Rotation(ang, 4, "Z")
            @ Matrix.Rotation(0.35, 4, "Y")
            @ Matrix.Diagonal((0.028 * sc, 0.014 * sc, 0.016 * sc, 1.0))
        )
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
        p_el = Vector((side * (sh_x + arm_len * 0.14), 0.005, sh_z - arm_len * 0.50))
        p_wr = Vector((side * (sh_x + arm_len * 0.22), -0.008, sh_z - arm_len * 0.92))
        p_hn = p_wr + Vector((side * 0.010, -0.006, -0.055))
        add_bone(f"Shoulder_{sname}", (side * 0.04, 0.0, sh_z), p_sh, "Chest")
        add_bone(f"UpperArm_{sname}", p_sh, p_el, f"Shoulder_{sname}")
        add_bone(f"Forearm_{sname}", p_el, p_wr, f"UpperArm_{sname}")
        add_bone(f"Hand_{sname}", p_wr, p_hn, f"Forearm_{sname}")

        add_bone(f"Thigh_{sname}", (side * hip_x, 0, hip_z), (side * hip_x, -0.005, hip_z * 0.52), "Hips")
        add_bone(f"Shin_{sname}", (side * hip_x, -0.005, hip_z * 0.52), (side * hip_x, 0, 0.06), f"Thigh_{sname}")
        add_bone(f"Foot_{sname}", (side * hip_x, 0, 0.06), (side * hip_x, -0.055, 0.02), f"Shin_{sname}")

    if spec["is_girlfriend"]:
        add_bone("Scarf_1", (0.088, 0.048, neck_z - 0.012), (0.155, 0.118, neck_z - 0.055), "Chest")
        add_bone("Scarf_2", (0.155, 0.118, neck_z - 0.055), (0.228, 0.195, neck_z - 0.105), "Scarf_1")
        add_bone("Scarf_3", (0.228, 0.195, neck_z - 0.105), (0.305, 0.275, neck_z - 0.155), "Scarf_2")
        add_bone("HairBack_L", (0.11, 0.09, head_z + 0.02), (0.14, 0.15, head_z - 0.28), "Head")
        add_bone("HairBack_C", (0.0, 0.14, head_z + 0.02), (0.0, 0.19, head_z - 0.30), "Head")
        add_bone("HairBack_R", (-0.11, 0.09, head_z + 0.02), (-0.14, 0.15, head_z - 0.28), "Head")

    # Dedicated clean glTF bones for facial expressions (zero Blender parent-inverse flipping!)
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
            # Apply object transform cleanly into mesh space, then bind rigidly to its dedicated Expr_* bone!
            bpy.context.view_layer.objects.active = nobj
            bpy.ops.object.select_all(action="DESELECT")
            nobj.select_set(True)
            bpy.ops.object.transform_apply(location=True, rotation=True, scale=False)
            # Reset rest scale to 1.0 in mesh (Three.js scales Expr_* bone cleanly for blink & happy smile!)
            nobj.scale = (1.0, 1.0, 1.0)
            bind_rigid(nobj, f"Expr_{node_key}")
            # Collapse Expr_* bone at rest in pose mode? Keep clean 1.0 in GLB & hide in CharacterRig on load!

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
            t = max(0.0, min(1.0, (v.co.y - 0.042) / 0.27))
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
                t = max(0.0, min(1.0, (head_z + 0.04 - v.co.z) / 0.38))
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


def render_turntable(prefix, target_z=0.56):
    """Render both Front-3/4 AND Back-3/4 views side-by-side quality checks."""
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 640
    scene.render.resolution_y = 760

    world = bpy.data.worlds.new("StudioWorld")
    scene.world = world
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.040, 0.026, 0.050, 1.0)

    for lname, loc, energy, col in [
        ("KeyLight", (-1.35, -2.0, 1.65), 78.0, (1.0, 0.90, 0.80)),
        ("FillLight", (1.6, -1.6, 1.1), 28.0, (0.78, 0.72, 0.92)),
        ("RimLight", (0.95, 1.85, 1.65), 95.0, (1.0, 0.74, 0.65)),
    ]:
        ld = bpy.data.lights.new(lname, type="AREA")
        ld.energy = energy
        ld.color = col
        ld.size = 1.25
        lo = bpy.data.objects.new(lname, ld)
        lo.location = loc
        lo.rotation_euler = (Vector((0, 0, target_z)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        bpy.context.collection.objects.link(lo)

    cd = bpy.data.cameras.new("Cam")
    cd.lens = 58
    co = bpy.data.objects.new("Cam", cd)
    bpy.context.collection.objects.link(co)
    scene.camera = co

    for tag, cam_loc in [("front34", (0.62, -2.05, target_z + 0.08)), ("back34", (-0.85, 1.95, target_z + 0.14))]:
        co.location = cam_loc
        co.rotation_euler = (Vector((0, 0, target_z + 0.01)) - Vector(cam_loc)).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = os.path.join(OUT_RENDERS_DIR, f"{prefix}_{tag}.png")
        bpy.ops.render.render(write_still=True)


def build_character(is_girlfriend=True):
    clear_scene()
    prefix = "GF" if is_girlfriend else "BF"

    if is_girlfriend:
        spec = {
            "is_girlfriend": True,
            "z_hem": 0.185, "hip_z": 0.28, "sh_z": 0.515, "neck_z": 0.555, "head_z": 0.768,
            "rx": 0.175, "ry": 0.163, "rz": 0.169, "sh_x": 0.104, "arm_len": 0.235, "hip_x": 0.056,
        }
        coat_mat = texgen.make_cashmere_coat_material("GF_CreamCoat", (0.87, 0.79, 0.69), roughness=0.82, sheen=0.45)
        scarf_mat = texgen.make_knit_scarf_material("GF_BurgundyScarf", (0.40, 0.075, 0.145), roughness=0.88, sheen=0.52)
        hair_mat = texgen.make_silky_hair_material("GF_DarkHair", (0.042, 0.025, 0.032), (0.085, 0.052, 0.058), roughness=0.56)
        tights_mat = texgen.make_pbr_mat("GF_Tights", (0.085, 0.062, 0.068), roughness=0.85)
        boot_mat = texgen.make_pbr_mat("GF_Boots", (0.145, 0.088, 0.074), roughness=0.66, sheen=0.20)
        sole_mat = texgen.make_pbr_mat("GF_Sole", (0.055, 0.036, 0.034), roughness=0.72)
        btn_mat = texgen.make_pbr_mat("GF_Buttons", (0.16, 0.10, 0.085), roughness=0.36, coat=0.25)
        skin_mat = texgen.make_pbr_mat("GF_Skin", (0.985, 0.825, 0.745), roughness=0.58)
    else:
        spec = {
            "is_girlfriend": False,
            "z_hem": 0.205, "hip_z": 0.31, "sh_z": 0.580, "neck_z": 0.618, "head_z": 0.836,
            "rx": 0.177, "ry": 0.165, "rz": 0.171, "sh_x": 0.114, "arm_len": 0.258, "hip_x": 0.060,
        }
        coat_mat = texgen.make_cashmere_coat_material("BF_CharcoalCoat", (0.125, 0.118, 0.142), roughness=0.84, sheen=0.36)
        scarf_mat = texgen.make_knit_scarf_material("BF_SlateScarf", (0.195, 0.180, 0.222), roughness=0.88, sheen=0.46)
        hair_mat = texgen.make_silky_hair_material("BF_DarkHair", (0.035, 0.028, 0.038), (0.062, 0.052, 0.066), roughness=0.58)
        tights_mat = texgen.make_pbr_mat("BF_Trousers", (0.075, 0.070, 0.085), roughness=0.84)
        boot_mat = texgen.make_pbr_mat("BF_Boots", (0.078, 0.068, 0.078), roughness=0.60, sheen=0.14)
        sole_mat = texgen.make_pbr_mat("BF_Sole", (0.04, 0.035, 0.042), roughness=0.72)
        btn_mat = texgen.make_pbr_mat("BF_Buttons", (0.06, 0.055, 0.068), roughness=0.38, coat=0.2)
        skin_mat = texgen.make_pbr_mat("BF_Skin", (0.955, 0.790, 0.715), roughness=0.58)

    snow_mat = texgen.make_pbr_mat("SnowFleck", (0.96, 0.95, 0.98), roughness=0.70, sheen=0.25)
    lash_mat = texgen.make_pbr_mat("LashDark", (0.042, 0.025, 0.032), roughness=0.45)
    face_mat = texgen.make_anime_face_material(f"{prefix}_FaceMat", is_girlfriend=is_girlfriend)

    head_obj = create_sculpted_anime_head(f"{prefix}_Head", spec["head_z"], spec["rx"], spec["ry"], spec["rz"], face_mat, is_girlfriend)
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
        coat_obj, btn_obj = create_tailored_coat("GF_Coat", spec["z_hem"], spec["sh_z"] + 0.02, 0.172, 0.158, 0.108, 0.092, coat_mat, btn_mat, True)
        sc_collar, sc_tail = create_chunky_scarf("GF_Scarf", spec["neck_z"], 0.098, 0.090, scarf_mat, True)
        parts["scarf_tail"] = sc_tail
    else:
        hair_cap, hair_snow = create_boyfriend_hair(spec["head_z"], spec["rx"], spec["ry"], spec["rz"], hair_mat, snow_mat)
        parts["hair_cap"] = hair_cap
        parts["hair_snow"] = hair_snow
        coat_obj, btn_obj = create_tailored_coat("BF_Coat", spec["z_hem"], spec["sh_z"] + 0.02, 0.134, 0.120, 0.118, 0.096, coat_mat, btn_mat, False)
        sc_collar, _ = create_chunky_scarf("BF_Scarf", spec["neck_z"], 0.104, 0.094, scarf_mat, False)

    parts["coat"] = coat_obj
    parts["buttons"] = btn_obj
    parts["scarf_collar"] = sc_collar
    parts.update(create_limbs_and_boots(prefix, spec["sh_x"], spec["sh_z"], spec["arm_len"], spec["hip_x"], spec["hip_z"], coat_mat, skin_mat, tights_mat, boot_mat, sole_mat))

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
        export_image_quality=88,
    )
    print(f"EXPORTED: {out_path}")
    # Hide blink/happy overlays during neutral open-eye turntable preview
    for k in ("Eyelid_L", "Eyelid_R", "SmileCrescents"):
        if parts.get(k) is not None:
            parts[k].hide_render = True
    render_turntable("girlfriend" if is_girlfriend else "boyfriend", target_z=spec["head_z"] * 0.72)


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
        export_image_quality=88,
    )
    print("CHARACTERS + GIFT BOX COMPLETE")
