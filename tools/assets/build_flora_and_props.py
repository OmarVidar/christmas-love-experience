"""
Studio-Grade Miniature 3D Botanical & World Props Builder (Blender 5.2 LTS)
Faithfully crafts high-detail PBR binary glTF (.glb) assets matching Panels 2, 3, 4, 6
of "A Modern Christmas Love Journey.png":
  - public/models/rose_bloom.glb (22 articulated velvet-veined petals, 5 sepals, thorny stem, snow-drifted serrated leaves)
  - public/models/bouquet_wrap.glb (origami cotton-parchment sheets, puffy satin burgundy bow w/ dovetail tails, 36 baby's-breath pearls)
  - public/models/props_world.glb (Panel 2 rustic lantern post w/ stone snow base, vintage burgundy enamel mailbox w/ hinged door & brass knob, Victorian scrolled wooden bench + faceted secret heart, ornate iron lattice archway, Panel 6 cotton envelope w/ 3D embossed crimson wax heart seal!)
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


def create_sculpted_petal_mesh(name, width, height, cup_depth, lip_curl):
    """Doubly-curved sculpted botanical rose petal with cupped belly, recurved velvety upper lip & fine UV veins."""
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    nu, nv = 11, 11
    grid = []
    for iv in range(nv):
        v = iv / (nv - 1.0)
        row = []
        w_prof = math.sin(v * math.pi * 0.85) ** 0.70
        if v > 0.84:
            w_prof *= 1.0 - 0.24 * ((v - 0.84) / 0.16) ** 1.65
        for iu in range(nu):
            u = (iu / (nu - 1.0)) * 2.0 - 1.0
            x = u * width * 0.5 * max(0.13, w_prof)
            cup = cup_depth * (1.0 - u * u) * math.sin(v * math.pi * 0.92)
            curl_t = max(0.0, (v - 0.55) / 0.45)
            lip_out = -lip_curl * (curl_t ** 1.85) * (0.62 + 0.38 * (1.0 - u * u))
            ruffle = 0.0045 * math.sin(u * 4.8 + 0.4) * (v ** 2.0)
            y = -cup + lip_out + ruffle
            z = v * height - 0.013 * (u * u) * (v ** 1.45) - lip_curl * 0.38 * (curl_t ** 2.2)
            row.append(bm.verts.new(Vector((x, y, z))))
        grid.append(row)

    for iv in range(nv - 1):
        for iu in range(nu - 1):
            bm.faces.new((grid[iv][iu], grid[iv][iu + 1], grid[iv + 1][iu + 1], grid[iv + 1][iu]))

    bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=0.0034)
    uv_l = bm.loops.layers.uv.new("UVMap")
    for f in bm.faces:
        for lp in f.loops:
            co = lp.vert.co
            lp[uv_l].uv = (max(0.0, min(1.0, co.x / max(1e-4, width) + 0.5)), max(0.0, min(1.0, co.z / max(1e-4, height))))
    bm.to_mesh(mesh)
    bm.free()
    set_smooth(mesh)
    return mesh


def create_serrated_rose_leaf(name, length=0.152, width=0.074, with_snow=True):
    """Botanical serrated-margin curved rose leaf with raised midrib & softly contoured snow frost pillow (Panel 3!)."""
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    nu, nv = 9, 13
    grid = []
    for iv in range(nv):
        v = iv / (nv - 1.0)
        row = []
        base_w = math.sin(v * math.pi) ** 0.76 * (1.0 - 0.24 * (v ** 2.1))
        # Subtle delicate rose-leaf serrated tooth margin along outer edges!
        serr = 1.0 + 0.07 * math.sin(v * math.pi * 12.0) * math.sin(v * math.pi)
        for iu in range(nu):
            u = (iu / (nu - 1.0)) * 2.0 - 1.0
            edge_serr = 1.0 + (serr - 1.0) * (abs(u) ** 2.0)
            x = u * width * 0.5 * base_w * edge_serr
            y = v * length
            z = 0.024 * math.sin(v * math.pi * 0.78) - 0.025 * (v ** 2.0) + abs(u) * 0.010 * base_w
            row.append(bm.verts.new(Vector((x, y, z))))
        grid.append(row)
    for iv in range(nv - 1):
        for iu in range(nu - 1):
            bm.faces.new((grid[iv][iu], grid[iv][iu + 1], grid[iv + 1][iu + 1], grid[iv + 1][iu]))
    bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=0.0036)
    uv_l = bm.loops.layers.uv.new("UVMap")
    for f in bm.faces:
        for lp in f.loops:
            c = lp.vert.co
            lp[uv_l].uv = (max(0.0, min(1.0, c.x / width + 0.5)), max(0.0, min(1.0, c.y / length)))
    bm.to_mesh(mesh)
    bm.free()
    set_smooth(mesh)

    snow_mesh = None
    if with_snow:
        # Organic contoured drifted snow pillow hugging the curved leaf silhouette (not an oval blob!)
        snow_mesh = bpy.data.meshes.new(f"{name}_Snow")
        sbm = bmesh.new()
        s_nu, s_nv = 9, 11
        top_grid, bot_grid = [], []
        for iv in range(s_nv):
            v = 0.10 + (iv / (s_nv - 1.0)) * 0.76
            w_p = math.sin(v * math.pi) ** 0.78 * (1.0 - 0.24 * (v ** 2.1))
            len_env = math.sin(((v - 0.10) / 0.76) * math.pi)
            trow, brow = [], []
            for iu in range(s_nu):
                u = (iu / (s_nu - 1.0)) * 2.0 - 1.0
                x = u * width * 0.44 * w_p
                y = v * length
                leaf_z = 0.024 * math.sin(v * math.pi * 0.78) - 0.025 * (v ** 2.0) + abs(u) * 0.010 * w_p
                puff = 0.015 * (1.0 - u * u) * (len_env ** 0.7) + 0.002 * math.sin(v * 18.0 + u * 5.0) * len_env
                trow.append(sbm.verts.new(Vector((x, y, leaf_z + 0.003 + puff))))
                brow.append(sbm.verts.new(Vector((x * 0.96, y, leaf_z + 0.002))))
            top_grid.append(trow)
            bot_grid.append(brow)
        for iv in range(s_nv - 1):
            for iu in range(s_nu - 1):
                sbm.faces.new((top_grid[iv][iu], top_grid[iv][iu + 1], top_grid[iv + 1][iu + 1], top_grid[iv + 1][iu]))
                sbm.faces.new((bot_grid[iv][iu + 1], bot_grid[iv][iu], bot_grid[iv + 1][iu], bot_grid[iv + 1][iu + 1]))
        # Stitch outer snow skirt
        for iu in range(s_nu - 1):
            sbm.faces.new((bot_grid[0][iu], bot_grid[0][iu + 1], top_grid[0][iu + 1], top_grid[0][iu]))
            sbm.faces.new((top_grid[-1][iu], top_grid[-1][iu + 1], bot_grid[-1][iu + 1], bot_grid[-1][iu]))
        for iv in range(s_nv - 1):
            sbm.faces.new((top_grid[iv][0], bot_grid[iv][0], bot_grid[iv + 1][0], top_grid[iv + 1][0]))
            sbm.faces.new((bot_grid[iv][-1], top_grid[iv][-1], top_grid[iv + 1][-1], bot_grid[iv + 1][-1]))
        sbm.to_mesh(snow_mesh)
        sbm.free()
        set_smooth(snow_mesh)
    return mesh, snow_mesh


def build_rose_bloom_glb():
    clear_scene()
    petal_mat = texgen.make_velvet_petal_material("RosePetalMat")
    stem_mat = texgen.make_pbr_mat("RoseStemMat", (0.14, 0.21, 0.12), roughness=0.72, sheen=0.16)
    leaf_mat = texgen.make_botanical_leaf_material("RoseLeafMat", (0.14, 0.22, 0.13))
    snow_mat = texgen.make_pbr_mat("RoseSnowMat", (0.96, 0.95, 0.98), roughness=0.70, sheen=0.28)

    root = bpy.data.objects.new("RoseRoot", None)
    bpy.context.collection.objects.link(root)

    # S-curved woody rose stem with subtle realistic miniature thorns!
    stem_mesh = bpy.data.meshes.new("RoseStem")
    stem_obj = bpy.data.objects.new("RoseStem", stem_mesh)
    bpy.context.collection.objects.link(stem_obj)
    bm = bmesh.new()
    steps = 16
    rings, stem_pts = [], []
    for i in range(steps):
        t = i / (steps - 1.0)
        z = t * 0.42
        x = 0.015 * math.sin(t * math.pi * 1.15)
        y = 0.008 * math.sin(t * math.pi * 0.85)
        stem_pts.append(Vector((x, y, z)))
        r = 0.0115 * (1.0 - 0.16 * t)
        rings.append([bm.verts.new(Vector((x + math.cos(j * math.tau / 12.0) * r, y + math.sin(j * math.tau / 12.0) * r, z))) for j in range(12)])
    for i in range(steps - 1):
        for j in range(12):
            jn = (j + 1) % 12
            bm.faces.new((rings[i][j], rings[i][jn], rings[i + 1][jn], rings[i + 1][j]))
    # 3 subtle delicate rose thorns along the lower stem
    for tz, ang in [(0.11, 0.4), (0.26, 2.5), (0.34, -1.2)]:
        tx = 0.015 * math.sin((tz / 0.42) * math.pi * 1.15)
        ty = 0.008 * math.sin((tz / 0.42) * math.pi * 0.85)
        m_th = (
            Matrix.Translation((tx + math.cos(ang) * 0.012, ty + math.sin(ang) * 0.012, tz))
            @ Matrix.Rotation(ang, 4, "Z")
            @ Matrix.Rotation(1.15, 4, "Y")
        )
        bmesh.ops.create_cone(bm, cap_ends=True, segments=6, radius1=0.0045, radius2=0.0005, depth=0.018, matrix=m_th)
    bm.to_mesh(stem_mesh)
    bm.free()
    set_smooth(stem_mesh)
    stem_obj.data.materials.append(stem_mat)
    stem_obj.parent = root

    # Two articulated snow-drifted serrated rose leaves (exact Panel 3 silhouette!)
    for li, (z_pos, yaw, pitch, sc) in enumerate([(0.23, 0.78, 0.34, 1.06), (0.16, -2.18, 0.40, 0.98)]):
        l_mesh, ls_mesh = create_serrated_rose_leaf(f"Leaf_{li}", length=0.155 * sc, width=0.074 * sc, with_snow=True)
        l_obj = bpy.data.objects.new(f"Leaf_{li}", l_mesh)
        bpy.context.collection.objects.link(l_obj)
        l_obj.data.materials.append(leaf_mat)
        l_obj.location = (0.015 * math.sin((z_pos / 0.42) * math.pi * 1.15), 0.006, z_pos)
        l_obj.rotation_euler = (pitch, 0.0, yaw)
        l_obj.parent = root

        ls_obj = bpy.data.objects.new(f"LeafSnow_{li}", ls_mesh)
        bpy.context.collection.objects.link(ls_obj)
        ls_obj.data.materials.append(snow_mat)
        ls_obj.parent = l_obj

    # BlossomHead (detached cleanly during Chapter 6 bouquet helix choreography!)
    blossom = bpy.data.objects.new("BlossomHead", None)
    bpy.context.collection.objects.link(blossom)
    blossom.location = stem_pts[-1]
    blossom.parent = root

    # Botanical pear-shaped green calyx receptacle
    cal_mesh = bpy.data.meshes.new("Calyx")
    cal_obj = bpy.data.objects.new("Calyx", cal_mesh)
    bpy.context.collection.objects.link(cal_obj)
    cbm = bmesh.new()
    bmesh.ops.create_uvsphere(cbm, u_segments=16, v_segments=12, radius=1.0, matrix=Matrix.Translation((0, 0, 0.016)) @ Matrix.Diagonal((0.027, 0.027, 0.034, 1.0)))
    cbm.to_mesh(cal_mesh)
    cbm.free()
    set_smooth(cal_mesh)
    cal_obj.data.materials.append(stem_mat)
    cal_obj.parent = blossom

    # 5 pointed arched sepals
    sep_mesh = create_sculpted_petal_mesh("SepalGeo", width=0.042, height=0.140, cup_depth=0.018, lip_curl=0.032)
    for si in range(5):
        ang = si * math.tau / 5.0 + 0.3
        spivot = bpy.data.objects.new(f"SepalPivot_{si}", None)
        bpy.context.collection.objects.link(spivot)
        spivot.location = (math.cos(ang) * 0.024, math.sin(ang) * 0.024, 0.018)
        spivot.rotation_euler = (0.0, 0.0, ang + math.pi * 0.5)
        spivot.parent = blossom

        sobj = bpy.data.objects.new(f"Sepal_{si}", sep_mesh)
        bpy.context.collection.objects.link(sobj)
        sobj.data.materials.append(leaf_mat)
        sobj.rotation_euler = (0.52, 0.0, 0.0)
        sobj.parent = spivot

    # 22 sculpted velvet rose petals in 4 golden-spiral phyllotaxis rings (5 + 5 + 6 + 6!)
    ring_specs = [
        (0, 5, 0.010, 0.034, 0.062, 0.122, 0.026, 0.010, 0.0),
        (1, 5, 0.018, 0.031, 0.084, 0.136, 0.032, 0.019, 0.62),
        (2, 6, 0.026, 0.027, 0.105, 0.148, 0.037, 0.030, 0.31),
        (3, 6, 0.034, 0.023, 0.126, 0.156, 0.040, 0.042, 0.85),
    ]
    p_idx = 0
    petal_objs = []
    for r_i, count, rad, z_off, pw, ph, cup, curl, a_off in ring_specs:
        pmesh = create_sculpted_petal_mesh(f"PetalGeo_R{r_i}", width=pw, height=ph, cup_depth=cup, lip_curl=curl)
        for k in range(count):
            ang = a_off + k * math.tau / count + r_i * 0.42
            pivot = bpy.data.objects.new(f"PetalPivot_{r_i}_{k}", None)
            bpy.context.collection.objects.link(pivot)
            pivot.location = (math.cos(ang) * rad, math.sin(ang) * rad, z_off)
            pivot.rotation_euler = (0.0, 0.0, ang + math.pi * 0.5)
            pivot.parent = blossom

            pobj = bpy.data.objects.new(f"Petal_{p_idx:02d}_R{r_i}", pmesh)
            bpy.context.collection.objects.link(pobj)
            pobj.data.materials.append(petal_mat)
            pobj.rotation_euler = (0.14 + r_i * 0.18, 0.0, 0.0)
            pobj.parent = pivot
            petal_objs.append((pobj, r_i))
            p_idx += 1

    bpy.ops.object.select_all(action="SELECT")
    out_path = os.path.join(OUT_MODELS_DIR, "rose_bloom.glb")
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_materials="EXPORT",
        export_texcoords=True,
        export_normals=True,
        export_image_format="WEBP",
        export_image_quality=90,
    )
    print(f"EXPORTED: {out_path}")

    # Render both CLOSED BUD (Panel 3!) and FULL OPEN ROSE (Panel 4!) previews tinted velvet burgundy!
    nt = petal_mat.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    tex_node = [n for n in nt.nodes if n.type == "TEX_IMAGE" and n.image.name.endswith("BaseColor")][0]
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.blend_type = "MULTIPLY"
    mix.inputs["Factor"].default_value = 1.0
    mix.inputs[7].default_value = (0.48, 0.048, 0.115, 1.0)
    nt.links.new(tex_node.outputs["Color"], mix.inputs[6])
    nt.links.new(mix.outputs[2], bsdf.inputs["Base Color"])

    # Open bloom preview
    for pobj, r_i in petal_objs:
        pobj.rotation_euler = ([0.22, 0.56, 0.88, 1.18][r_i], 0.0, 0.0)
    render_studio("rose_open.png", cam_loc=(0.0, -0.78, 0.54), target=(0.0, 0.0, 0.36))
    # Closed bud preview (Panel 3 check!)
    for pobj, r_i in petal_objs:
        pobj.rotation_euler = ([-0.42, -0.34, -0.26, -0.18][r_i], 0.0, 0.0)
    render_studio("rose_bud.png", cam_loc=(0.0, -0.76, 0.42), target=(0.0, 0.0, 0.35))


def build_bouquet_wrap_glb():
    """Exact Panel 4 luxury origami kraft parchment wrap + sculpted satin burgundy bow w/ dovetail tails + 36 baby's-breath pearls!"""
    clear_scene()

    paper_mat = texgen.make_cotton_paper_material("BouquetPaperMat", (0.94, 0.87, 0.79))
    paper_inner = texgen.make_cotton_paper_material("BouquetPaperInner", (0.87, 0.78, 0.70))
    ribbon_mat = texgen.make_pbr_mat("BouquetRibbonMat", (0.24, 0.028, 0.072), roughness=0.38, sheen=0.62, coat=0.14)
    pearl_mat = texgen.make_pbr_mat("BabysBreathMat", (0.97, 0.95, 0.91), roughness=0.52)
    leaf_mat = texgen.make_botanical_leaf_material("BouquetLeafMat", (0.14, 0.22, 0.13))

    root = bpy.data.objects.new("BouquetWrapRoot", None)
    bpy.context.collection.objects.link(root)

    # 4 sculpted diamond-origami parchment sheets pivoted cleanly at tie waist (Z=0)
    # Local center of each sheet is +Y (back), so ang=0 is back tall peak, ang=pi is front low apron behind bow!
    for pi, (ang, flare, h_top, z_bot) in enumerate([
        (0.0, 0.56, 0.35, -0.17),       # Center tall back diamond peak
        (0.76, 0.54, 0.31, -0.16),      # Left-back flaring sheet
        (-0.76, 0.54, 0.31, -0.16),     # Right-back flaring sheet
        (math.pi, 0.44, 0.13, -0.15),   # Front low apron revealing lush roses above bow!
    ]):
        piv = bpy.data.objects.new(f"WrapPivot_{pi}", None)
        bpy.context.collection.objects.link(piv)
        piv.rotation_euler = (0.0, 0.0, ang)
        piv.parent = root

        pmesh = bpy.data.meshes.new(f"WrapPanel_{pi}")
        pobj = bpy.data.objects.new(f"WrapPanel_{pi}", pmesh)
        bpy.context.collection.objects.link(pobj)
        bm = bmesh.new()
        nu, nv = 11, 10
        grid = []
        for iv in range(nv):
            v = iv / (nv - 1.0)
            z = z_bot + (h_top - z_bot) * v
            r_rad = 0.048 + max(0.0, z) * flare + max(0.0, -z) * 0.40
            arc_span = 1.50 + 0.35 * v
            row = []
            for iu in range(nu):
                u = (iu / (nu - 1.0)) * 2.0 - 1.0
                th = u * arc_span * 0.5
                # Crisp origami paper corner peak + subtle folded paper crease line!
                peak = 0.052 * (1.0 - abs(u)) * (v ** 1.5)
                crease = 0.008 * math.cos(u * math.pi * 2.0) * v
                row.append(bm.verts.new(Vector((math.sin(th) * (r_rad + crease), math.cos(th) * (r_rad + crease), z + peak))))
            grid.append(row)
        for iv in range(nv - 1):
            for iu in range(nu - 1):
                bm.faces.new((grid[iv][iu], grid[iv][iu + 1], grid[iv + 1][iu + 1], grid[iv + 1][iu]))
        bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=0.0045)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        uv_l = bm.loops.layers.uv.new("UVMap")
        for f in bm.faces:
            for lp in f.loops:
                lp[uv_l].uv = (lp.vert.co.x * 3.0 + 0.5, lp.vert.co.z * 2.5 + 0.5)
        bm.to_mesh(pmesh)
        bm.free()
        set_smooth(pmesh)
        pobj.data.materials.append(paper_mat if pi != 3 else paper_inner)
        pobj.parent = piv

    # Satin Burgundy Waist Ribbon + Sculpted Puffy Satin Bow + Curved V-Notched Ribbon Tails!
    rib_root = bpy.data.objects.new("RibbonGroup", None)
    bpy.context.collection.objects.link(rib_root)
    rib_root.parent = root

    wb_mesh = bpy.data.meshes.new("RibbonBand")
    wb_obj = bpy.data.objects.new("RibbonBand", wb_mesh)
    bpy.context.collection.objects.link(wb_obj)
    bm = bmesh.new()
    segs = 32
    r_wb, h_wb = 0.056, 0.028
    r0 = [bm.verts.new(Vector((math.cos(i * math.tau / segs) * r_wb, math.sin(i * math.tau / segs) * r_wb, -h_wb * 0.5))) for i in range(segs)]
    r1 = [bm.verts.new(Vector((math.cos(i * math.tau / segs) * r_wb, math.sin(i * math.tau / segs) * r_wb, h_wb * 0.5))) for i in range(segs)]
    for i in range(segs):
        inext = (i + 1) % segs
        bm.faces.new((r0[i], r0[inext], r1[inext], r1[i]))
    bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=0.006)
    bm.to_mesh(wb_mesh)
    bm.free()
    set_smooth(wb_mesh)
    wb_obj.data.materials.append(ribbon_mat)
    wb_obj.parent = rib_root

    # Pinched satin center knot
    kn_mesh = bpy.data.meshes.new("BowKnot")
    kn_obj = bpy.data.objects.new("BowKnot", kn_mesh)
    bpy.context.collection.objects.link(kn_obj)
    kbm = bmesh.new()
    bmesh.ops.create_uvsphere(kbm, u_segments=16, v_segments=12, radius=1.0, matrix=Matrix.Translation((0, -0.064, 0)) @ Matrix.Diagonal((0.022, 0.019, 0.024, 1.0)))
    kbm.to_mesh(kn_mesh)
    kbm.free()
    set_smooth(kn_mesh)
    kn_obj.data.materials.append(ribbon_mat)
    kn_obj.parent = rib_root

    # Lush sculpted puffy bow loops & graceful curving ribbon tails with dovetail notches!
    for side, sname in ((-1.0, "R"), (1.0, "L")):
        lmesh = bpy.data.meshes.new(f"BowLoop_{sname}")
        lobj = bpy.data.objects.new(f"BowLoop_{sname}", lmesh)
        bpy.context.collection.objects.link(lobj)
        lbm = bmesh.new()
        steps = 20
        rings = []
        for i in range(steps):
            t = i / (steps - 1.0)
            ang = t * math.tau
            lx = side * (0.010 + 0.088 * (0.5 - 0.5 * math.cos(ang)) ** 0.76)
            ly = -0.066 - 0.026 * math.sin(ang * 0.5)
            lz = 0.040 * math.sin(ang) + 0.010 * (0.5 - 0.5 * math.cos(ang))
            c = Vector((lx, ly, lz))
            bw = 0.014 + 0.018 * (0.5 - 0.5 * math.cos(ang))
            rings.append([lbm.verts.new(c + Vector((0, math.cos(j * math.tau / 8.0) * 0.0055, math.sin(j * math.tau / 8.0) * bw))) for j in range(8)])
        for i in range(steps - 1):
            for j in range(8):
                jn = (j + 1) % 8
                lbm.faces.new((rings[i][j], rings[i][jn], rings[i + 1][jn], rings[i + 1][j]))
        lbm.to_mesh(lmesh)
        lbm.free()
        set_smooth(lmesh)
        lobj.data.materials.append(ribbon_mat)
        lobj.parent = rib_root

        # Flowing curved ribbon tail with clean V-notched dovetail tip!
        tmesh = bpy.data.meshes.new(f"RibbonTail_{sname}")
        tobj = bpy.data.objects.new(f"RibbonTail_{sname}", tmesh)
        bpy.context.collection.objects.link(tobj)
        tbm = bmesh.new()
        tsteps = 14
        trings = []
        for i in range(tsteps):
            t = i / (tsteps - 1.0)
            tx = side * (0.016 + 0.060 * (t ** 1.1) + 0.014 * math.sin(t * math.pi * 1.5))
            ty = -0.066 - 0.022 * math.sin(t * math.pi)
            tz = -0.010 - 0.175 * t
            w = 0.017 + 0.011 * t
            notch = 0.016 if i == tsteps - 1 else 0.0
            trings.append([
                tbm.verts.new(Vector((tx - w * 0.5, ty, tz))),
                tbm.verts.new(Vector((tx, ty - 0.003, tz + notch))),
                tbm.verts.new(Vector((tx + w * 0.5, ty, tz))),
            ])
        for i in range(tsteps - 1):
            tbm.faces.new((trings[i][0], trings[i][1], trings[i + 1][1], trings[i + 1][0]))
            tbm.faces.new((trings[i][1], trings[i][2], trings[i + 1][2], trings[i + 1][1]))
        bmesh.ops.solidify(tbm, geom=tbm.faces[:], thickness=0.004)
        tbm.to_mesh(tmesh)
        tbm.free()
        set_smooth(tmesh)
        tobj.data.materials.append(ribbon_mat)
        tobj.parent = rib_root

    # 36 delicate ivory baby's-breath pearls peeking through the bouquet!
    bb_mesh = bpy.data.meshes.new("BabysBreath")
    bb_obj = bpy.data.objects.new("BabysBreath", bb_mesh)
    bpy.context.collection.objects.link(bb_obj)
    bbm = bmesh.new()
    for i in range(36):
        ang = i * 2.39996
        rad = 0.048 + 0.105 * math.sqrt((i + 1) / 36.0)
        z = 0.178 + 0.056 * math.cos(rad * 7.5) + 0.016 * math.sin(i * 1.9)
        r_p = 0.0080 + 0.0032 * (i % 3)
        bmesh.ops.create_icosphere(bbm, subdivisions=2, radius=r_p, matrix=Matrix.Translation((math.cos(ang) * rad, math.sin(ang) * rad, z)))
    bbm.to_mesh(bb_mesh)
    bbm.free()
    set_smooth(bb_mesh)
    bb_obj.data.materials.append(pearl_mat)
    bb_obj.parent = root

    # 8 serrated collar leaves tucked neatly around bouquet edge
    l_mesh, _ = create_serrated_rose_leaf("BqLeafGeo", length=0.132, width=0.062, with_snow=False)
    for li in range(8):
        ang = li * math.tau / 8.0 + 0.2
        lobj = bpy.data.objects.new(f"BqLeaf_{li}", l_mesh)
        bpy.context.collection.objects.link(lobj)
        lobj.data.materials.append(leaf_mat)
        lobj.location = (math.cos(ang) * 0.095, math.sin(ang) * 0.095, 0.148)
        lobj.rotation_euler = (0.56, 0.0, ang - math.pi * 0.5)
        lobj.parent = root

    bpy.ops.object.select_all(action="SELECT")
    out_path = os.path.join(OUT_MODELS_DIR, "bouquet_wrap.glb")
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_materials="EXPORT",
        export_image_format="WEBP",
        export_image_quality=90,
    )
    print(f"EXPORTED: {out_path}")
    render_studio("bouquet_wrap.png", cam_loc=(0.0, -0.82, 0.24), target=(0.0, 0.0, 0.08))


def create_iron_scroll(bm, points, radius=0.015):
    """Sweep clean wrought-iron cylindrical bar along smooth 3D scroll path."""
    rings = []
    n = len(points)
    for i, p in enumerate(points):
        tan = (points[min(n - 1, i + 1)] - points[max(0, i - 1)]).normalized()
        up = Vector((0, 1, 0)) if abs(tan.y) < 0.9 else Vector((1, 0, 0))
        n1 = tan.cross(up).normalized()
        n2 = tan.cross(n1).normalized()
        rings.append([bm.verts.new(p + n1 * (math.cos(j * math.tau / 8.0) * radius) + n2 * (math.sin(j * math.tau / 8.0) * radius)) for j in range(8)])
    for i in range(n - 1):
        for j in range(8):
            jn = (j + 1) % 8
            bm.faces.new((rings[i][j], rings[i][jn], rings[i + 1][jn], rings[i + 1][j]))


def build_props_world_glb():
    """Handcrafted Panel 2 Lantern, Vintage Burgundy Enamel Mailbox, Victorian Bench, Lattice Archway, Panel 6 Wax-Sealed Envelope."""
    clear_scene()

    wood_mat = texgen.make_cashmere_coat_material("PropWood", (0.19, 0.125, 0.095), roughness=0.78, sheen=0.08)
    iron_mat = texgen.make_pbr_mat("PropIron", (0.09, 0.085, 0.105), roughness=0.40, metallic=0.72)
    brass_mat = texgen.make_pbr_mat("PropBrass", (0.86, 0.68, 0.34), roughness=0.28, metallic=0.82)
    stone_mat = texgen.make_pbr_mat("PropStone", (0.28, 0.25, 0.30), roughness=0.88)
    snow_mat = texgen.make_pbr_mat("PropSnow", (0.95, 0.94, 0.98), roughness=0.72, sheen=0.28)
    glass_mat = texgen.make_pbr_mat("PropLanternGlass", (1.0, 0.80, 0.45), roughness=0.18, emission=(1.0, 0.74, 0.36), emission_strength=3.0)
    burgundy_enamel = texgen.make_pbr_mat("PropBurgundyMailbox", (0.26, 0.036, 0.082), roughness=0.32, metallic=0.12, coat=0.52)
    heart_glow_mat = texgen.make_pbr_mat("PropSecretHeart", (0.58, 0.08, 0.18), roughness=0.28, coat=0.45, emission=(0.82, 0.18, 0.30), emission_strength=1.4)
    paper_mat = texgen.make_cotton_paper_material("PropEnvPaper", (0.94, 0.88, 0.81))
    wax_mat = texgen.make_pbr_mat("PropWaxSeal", (0.34, 0.035, 0.076), roughness=0.28, coat=0.55)

    # ----------------------------------------------------------
    # 1. PROP_LANTERNPOST (Exact Panel 2 rustic winter lantern!)
    # ----------------------------------------------------------
    lan_root = bpy.data.objects.new("Prop_LanternPost", None)
    bpy.context.collection.objects.link(lan_root)

    pmesh = bpy.data.meshes.new("LanternTimber")
    pobj = bpy.data.objects.new("LanternTimber", pmesh)
    bpy.context.collection.objects.link(pobj)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=12, radius1=0.054, radius2=0.040, depth=1.52, matrix=Matrix.Translation((0, 0, 0.76)))
    bmesh.ops.create_cone(bm, cap_ends=True, segments=10, radius1=0.032, radius2=0.026, depth=0.46, matrix=Matrix.Translation((-0.17, 0, 1.44)) @ Matrix.Rotation(math.pi * 0.5, 4, "Y"))
    bmesh.ops.create_cone(bm, cap_ends=True, segments=8, radius1=0.021, radius2=0.021, depth=0.28, matrix=Matrix.Translation((-0.10, 0, 1.33)) @ Matrix.Rotation(-0.78, 4, "Y"))
    bm.to_mesh(pmesh)
    bm.free()
    set_smooth(pmesh)
    pobj.data.materials.append(wood_mat)
    pobj.parent = lan_root

    # Rustic stone cluster base at foot of lamppost (exact Panel 2!)
    st_mesh = bpy.data.meshes.new("LanternStones")
    st_obj = bpy.data.objects.new("LanternStones", st_mesh)
    bpy.context.collection.objects.link(st_obj)
    stbm = bmesh.new()
    for sx, sy, sz, rx, ry, rz in [
        (0.08, -0.05, 0.045, 0.095, 0.082, 0.055),
        (-0.09, -0.03, 0.040, 0.085, 0.075, 0.050),
        (0.02, 0.09, 0.048, 0.090, 0.085, 0.058),
        (-0.06, 0.08, 0.035, 0.072, 0.068, 0.042),
    ]:
        bmesh.ops.create_icosphere(stbm, subdivisions=2, radius=1.0, matrix=Matrix.Translation((sx, sy, sz)) @ Matrix.Diagonal((rx, ry, rz, 1.0)))
    stbm.to_mesh(st_mesh)
    stbm.free()
    set_smooth(st_mesh)
    st_obj.data.materials.append(stone_mat)
    st_obj.parent = lan_root

    # Victorian hexagonal iron lantern cage & cupola cap
    imesh = bpy.data.meshes.new("LanternCage")
    iobj = bpy.data.objects.new("LanternCage", imesh)
    bpy.context.collection.objects.link(iobj)
    ibm = bmesh.new()
    bmesh.ops.create_cone(ibm, cap_ends=True, segments=8, radius1=0.011, radius2=0.011, depth=0.12, matrix=Matrix.Translation((-0.34, 0, 1.38)))
    bmesh.ops.create_uvsphere(ibm, u_segments=10, v_segments=8, radius=0.022, matrix=Matrix.Translation((-0.34, 0, 1.365)))
    bmesh.ops.create_cone(ibm, cap_ends=True, segments=6, radius1=0.122, radius2=0.022, depth=0.092, matrix=Matrix.Translation((-0.34, 0, 1.315)))
    bmesh.ops.create_cone(ibm, cap_ends=True, segments=6, radius1=0.082, radius2=0.098, depth=0.036, matrix=Matrix.Translation((-0.34, 0, 1.07)))
    for ci in range(6):
        a = ci * math.tau / 6.0
        bmesh.ops.create_cone(ibm, cap_ends=True, segments=6, radius1=0.0085, radius2=0.0085, depth=0.215, matrix=Matrix.Translation((-0.34 + math.cos(a) * 0.086, math.sin(a) * 0.086, 1.18)))
    ibm.to_mesh(imesh)
    ibm.free()
    set_smooth(imesh)
    iobj.data.materials.append(iron_mat)
    iobj.parent = lan_root

    gmesh = bpy.data.meshes.new("LanternGlass")
    gobj = bpy.data.objects.new("LanternGlass", gmesh)
    bpy.context.collection.objects.link(gobj)
    gbm = bmesh.new()
    bmesh.ops.create_cone(gbm, cap_ends=True, segments=6, radius1=0.068, radius2=0.080, depth=0.185, matrix=Matrix.Translation((-0.34, 0, 1.18)))
    gbm.to_mesh(gmesh)
    gbm.free()
    set_smooth(gmesh)
    gobj.data.materials.append(glass_mat)
    gobj.parent = lan_root

    smesh = bpy.data.meshes.new("LanternSnow")
    sobj = bpy.data.objects.new("LanternSnow", smesh)
    bpy.context.collection.objects.link(sobj)
    sbm = bmesh.new()
    bmesh.ops.create_uvsphere(sbm, u_segments=16, v_segments=10, radius=1.0, matrix=Matrix.Translation((-0.14, 0, 1.482)) @ Matrix.Diagonal((0.19, 0.044, 0.028, 1.0)))
    bmesh.ops.create_uvsphere(sbm, u_segments=16, v_segments=10, radius=1.0, matrix=Matrix.Translation((-0.34, 0, 1.355)) @ Matrix.Diagonal((0.092, 0.092, 0.028, 1.0)))
    bmesh.ops.create_uvsphere(sbm, u_segments=16, v_segments=10, radius=1.0, matrix=Matrix.Translation((0.0, 0, 0.072)) @ Matrix.Diagonal((0.16, 0.14, 0.036, 1.0)))
    sbm.to_mesh(smesh)
    sbm.free()
    set_smooth(smesh)
    sobj.data.materials.append(snow_mat)
    sobj.parent = lan_root

    # ----------------------------------------------------------
    # 2. PROP_MAILBOX (Vintage burgundy enamel romantic postbox + hinged door!)
    # ----------------------------------------------------------
    mb_root = bpy.data.objects.new("Prop_Mailbox", None)
    bpy.context.collection.objects.link(mb_root)

    mp_mesh = bpy.data.meshes.new("MailboxPost")
    mp_obj = bpy.data.objects.new("MailboxPost", mp_mesh)
    bpy.context.collection.objects.link(mp_obj)
    mbm = bmesh.new()
    bmesh.ops.create_cone(mbm, cap_ends=True, segments=16, radius1=0.046, radius2=0.036, depth=0.86, matrix=Matrix.Translation((0, 0, 0.43)))
    bmesh.ops.create_cone(mbm, cap_ends=True, segments=16, radius1=0.115, radius2=0.058, depth=0.11, matrix=Matrix.Translation((0, 0, 0.055)))
    bmesh.ops.create_cube(mbm, size=1.0, matrix=Matrix.Translation((0, 0, 0.86)) @ Matrix.Diagonal((0.27, 0.45, 0.036, 1.0)))
    # Ornate curved iron S-scroll brackets supporting mailbox base!
    for sy in (-1.0, 1.0):
        s_pts = [Vector((0, sy * 0.04, 0.68)), Vector((0, sy * 0.11, 0.72)), Vector((0, sy * 0.16, 0.79)), Vector((0, sy * 0.18, 0.85))]
        create_iron_scroll(mbm, s_pts, radius=0.013)
    mbm.to_mesh(mp_mesh)
    mbm.free()
    set_smooth(mp_mesh)
    mp_obj.data.materials.append(iron_mat)
    mp_obj.parent = mb_root

    w_box, h_wall = 0.148, 0.155
    arch_pts = [Vector((-w_box, 0, 0.88)), Vector((-w_box, 0, 0.88 + h_wall))]
    for i in range(15):
        a = math.pi - i * (math.pi / 14.0)
        arch_pts.append(Vector((math.cos(a) * w_box, 0, 0.88 + h_wall + math.sin(a) * w_box)))
    arch_pts.append(Vector((w_box, 0, 0.88)))

    mb_mesh = bpy.data.meshes.new("MailboxBody")
    mb_obj = bpy.data.objects.new("MailboxBody", mb_mesh)
    bpy.context.collection.objects.link(mb_obj)
    bbm = bmesh.new()
    front_v = [bbm.verts.new(Vector((p.x, -0.22, p.z))) for p in arch_pts]
    back_v = [bbm.verts.new(Vector((p.x, 0.22, p.z))) for p in arch_pts]
    for i in range(len(arch_pts) - 1):
        bbm.faces.new((front_v[i], front_v[i + 1], back_v[i + 1], back_v[i]))
    bbm.faces.new((front_v[-1], front_v[0], back_v[0], back_v[-1]))
    bbm.faces.new(back_v)
    bmesh.ops.solidify(bbm, geom=bbm.faces[:], thickness=0.017)
    bmesh.ops.recalc_face_normals(bbm, faces=bbm.faces)
    bmesh.ops.bevel(bbm, geom=bbm.edges[:], offset=0.004, segments=1, affect="EDGES")
    bbm.to_mesh(mb_mesh)
    bbm.free()
    set_smooth(mb_mesh)
    mb_obj.data.materials.append(burgundy_enamel)
    mb_obj.parent = mb_root

    # Draped curved snow blanket conforming organically over the arched burgundy mailbox roof!
    ms_mesh = bpy.data.meshes.new("MailboxSnow")
    ms_obj = bpy.data.objects.new("MailboxSnow", ms_mesh)
    bpy.context.collection.objects.link(ms_obj)
    msbm = bmesh.new()
    s_nu, s_nv = 13, 11
    tgrid, bgrid = [], []
    for iv in range(s_nv):
        v = iv / (s_nv - 1.0)
        y = -0.21 + v * 0.42
        y_env = math.sin(v * math.pi) ** 0.55
        tr, br = [], []
        for iu in range(s_nu):
            u = (iu / (s_nu - 1.0)) * 2.0 - 1.0
            a = math.pi * 0.5 - u * 1.18
            bx = math.cos(a) * (w_box + 0.010)
            bz = 0.88 + h_wall + math.sin(a) * (w_box + 0.010)
            thick = 0.036 * (1.0 - 0.65 * u * u) * y_env + 0.004 * math.sin(v * 10.0 + u * 4.0) * y_env
            nx, nz = math.cos(a), math.sin(a)
            tr.append(msbm.verts.new(Vector((bx + nx * thick, y, bz + nz * thick))))
            br.append(msbm.verts.new(Vector((bx, y, bz))))
        tgrid.append(tr)
        bgrid.append(br)
    for iv in range(s_nv - 1):
        for iu in range(s_nu - 1):
            msbm.faces.new((tgrid[iv][iu], tgrid[iv][iu + 1], tgrid[iv + 1][iu + 1], tgrid[iv + 1][iu]))
            msbm.faces.new((bgrid[iv][iu + 1], bgrid[iv][iu], bgrid[iv + 1][iu], bgrid[iv + 1][iu + 1]))
    for iu in range(s_nu - 1):
        msbm.faces.new((bgrid[0][iu], bgrid[0][iu + 1], tgrid[0][iu + 1], tgrid[0][iu]))
        msbm.faces.new((tgrid[-1][iu], tgrid[-1][iu + 1], bgrid[-1][iu + 1], bgrid[-1][iu]))
    for iv in range(s_nv - 1):
        msbm.faces.new((tgrid[iv][0], bgrid[iv][0], bgrid[iv + 1][0], tgrid[iv + 1][0]))
        msbm.faces.new((bgrid[iv][-1], tgrid[iv][-1], tgrid[iv + 1][-1], bgrid[iv + 1][-1]))
    bmesh.ops.recalc_face_normals(msbm, faces=msbm.faces)
    msbm.to_mesh(ms_mesh)
    msbm.free()
    set_smooth(ms_mesh)
    ms_obj.data.materials.append(snow_mat)
    ms_obj.parent = mb_root

    door_piv = bpy.data.objects.new("Prop_MailboxDoorPivot", None)
    bpy.context.collection.objects.link(door_piv)
    door_piv.location = (0.0, -0.225, 0.885)
    door_piv.parent = mb_root

    d_mesh = bpy.data.meshes.new("MailboxDoor")
    d_obj = bpy.data.objects.new("MailboxDoor", d_mesh)
    bpy.context.collection.objects.link(d_obj)
    dbm = bmesh.new()
    dv = [dbm.verts.new(Vector((p.x * 0.96, 0.0, p.z - 0.885))) for p in arch_pts]
    dbm.faces.new(dv)
    bmesh.ops.solidify(dbm, geom=dbm.faces[:], thickness=0.016)
    bmesh.ops.recalc_face_normals(dbm, faces=dbm.faces)
    bmesh.ops.bevel(dbm, geom=dbm.edges[:], offset=0.004, segments=1, affect="EDGES")
    dbm.to_mesh(d_mesh)
    dbm.free()
    set_smooth(d_mesh)
    d_obj.data.materials.append(burgundy_enamel)
    d_obj.parent = door_piv

    # Antique brass door handle knob
    knob_m = bpy.data.meshes.new("MailboxKnob")
    knob_o = bpy.data.objects.new("MailboxKnob", knob_m)
    bpy.context.collection.objects.link(knob_o)
    kbm = bmesh.new()
    bmesh.ops.create_uvsphere(kbm, u_segments=12, v_segments=8, radius=0.016, matrix=Matrix.Translation((0, -0.028, 0.265)))
    kbm.to_mesh(knob_m)
    kbm.free()
    set_smooth(knob_m)
    knob_o.data.materials.append(brass_mat)
    knob_o.parent = door_piv

    # Sculpted glowing ruby heart crest on mailbox door
    h_mesh = bpy.data.meshes.new("MailboxHeart")
    h_obj = bpy.data.objects.new("MailboxHeart", h_mesh)
    bpy.context.collection.objects.link(h_obj)
    hbm = bmesh.new()
    hpts = []
    for i in range(28):
        t = i * math.tau / 28.0
        hx = 16.0 * (math.sin(t) ** 3) * 0.0030
        hz = (13.0 * math.cos(t) - 5.0 * math.cos(2 * t) - 2.0 * math.cos(3 * t) - math.cos(4 * t)) * 0.0030
        hpts.append(hbm.verts.new(Vector((hx, -0.022, 0.155 + hz))))
    hbm.faces.new(hpts)
    bmesh.ops.solidify(hbm, geom=hbm.faces[:], thickness=0.014)
    hbm.to_mesh(h_mesh)
    hbm.free()
    set_smooth(h_mesh)
    h_obj.data.materials.append(heart_glow_mat)
    h_obj.parent = door_piv

    # ----------------------------------------------------------
    # 3. PROP_BENCH (Victorian scrolled iron & warm oak bench + hidden ruby heart!)
    # ----------------------------------------------------------
    bn_root = bpy.data.objects.new("Prop_Bench", None)
    bpy.context.collection.objects.link(bn_root)

    bw_mesh = bpy.data.meshes.new("BenchWood")
    bw_obj = bpy.data.objects.new("BenchWood", bw_mesh)
    bpy.context.collection.objects.link(bw_obj)
    bwm = bmesh.new()
    for si in range(4):
        sy = -0.18 + si * 0.115
        bmesh.ops.create_cube(bwm, size=1.0, matrix=Matrix.Translation((0, sy, 0.34)) @ Matrix.Diagonal((1.38, 0.092, 0.032, 1.0)))
    for bi in range(3):
        bz = 0.50 + bi * 0.115
        by = 0.22 + bi * 0.030
        bmesh.ops.create_cube(bwm, size=1.0, matrix=Matrix.Translation((0, by, bz)) @ Matrix.Rotation(0.22, 4, "X") @ Matrix.Diagonal((1.38, 0.030, 0.092, 1.0)))
    bmesh.ops.bevel(bwm, geom=bwm.edges[:], offset=0.006, segments=2, affect="EDGES")
    bwm.to_mesh(bw_mesh)
    bwm.free()
    set_smooth(bw_mesh)
    bw_obj.data.materials.append(wood_mat)
    bw_obj.parent = bn_root

    bi_mesh = bpy.data.meshes.new("BenchIron")
    bi_obj = bpy.data.objects.new("BenchIron", bi_mesh)
    bpy.context.collection.objects.link(bi_obj)
    bim = bmesh.new()
    for sx in (-0.58, 0.58):
        # Gracefully curved scrolled wrought-iron legs & armrest S-curves!
        create_iron_scroll(bim, [Vector((sx, -0.22, 0.0)), Vector((sx, -0.18, 0.18)), Vector((sx, -0.16, 0.33)), Vector((sx, 0.0, 0.33)), Vector((sx, 0.18, 0.33)), Vector((sx, 0.20, 0.16)), Vector((sx, 0.24, 0.0))], radius=0.020)
        create_iron_scroll(bim, [Vector((sx, 0.18, 0.33)), Vector((sx, 0.22, 0.52)), Vector((sx, 0.28, 0.78)), Vector((sx, 0.31, 0.83))], radius=0.019)
        create_iron_scroll(bim, [Vector((sx, 0.22, 0.54)), Vector((sx, 0.02, 0.53)), Vector((sx, -0.16, 0.52)), Vector((sx, -0.22, 0.48)), Vector((sx, -0.18, 0.44)), Vector((sx, -0.16, 0.34))], radius=0.017)
    bim.to_mesh(bi_mesh)
    bim.free()
    set_smooth(bi_mesh)
    bi_obj.data.materials.append(iron_mat)
    bi_obj.parent = bn_root

    bs_mesh = bpy.data.meshes.new("BenchSnow")
    bs_obj = bpy.data.objects.new("BenchSnow", bs_mesh)
    bpy.context.collection.objects.link(bs_obj)
    bsm = bmesh.new()
    bmesh.ops.create_uvsphere(bsm, u_segments=16, v_segments=10, radius=1.0, matrix=Matrix.Translation((-0.34, 0.29, 0.79)) @ Matrix.Diagonal((0.30, 0.048, 0.026, 1.0)))
    bmesh.ops.create_uvsphere(bsm, u_segments=16, v_segments=10, radius=1.0, matrix=Matrix.Translation((0.36, 0.29, 0.79)) @ Matrix.Diagonal((0.26, 0.044, 0.025, 1.0)))
    bsm.to_mesh(bs_mesh)
    bsm.free()
    set_smooth(bs_mesh)
    bs_obj.data.materials.append(snow_mat)
    bs_obj.parent = bn_root

    sh_mesh = bpy.data.meshes.new("Prop_BenchSecretHeart")
    sh_obj = bpy.data.objects.new("Prop_BenchSecretHeart", sh_mesh)
    bpy.context.collection.objects.link(sh_obj)
    shbm = bmesh.new()
    pts_h = []
    for i in range(28):
        t = i * math.tau / 28.0
        hx = 16.0 * (math.sin(t) ** 3) * 0.0040
        hz = (13.0 * math.cos(t) - 5.0 * math.cos(2 * t) - 2.0 * math.cos(3 * t) - math.cos(4 * t)) * 0.0040
        pts_h.append(shbm.verts.new(Vector((hx, 0.0, hz))))
    shbm.faces.new(pts_h)
    bmesh.ops.solidify(shbm, geom=shbm.faces[:], thickness=0.024)
    shbm.to_mesh(sh_mesh)
    shbm.free()
    set_smooth(sh_mesh)
    sh_obj.data.materials.append(heart_glow_mat)
    sh_obj.location = (0.0, -0.15, 0.245)
    sh_obj.parent = bn_root

    # ----------------------------------------------------------
    # 4. PROP_ARCHWAY (Ornate wrought-iron botanical lattice garden arch!)
    # ----------------------------------------------------------
    ar_root = bpy.data.objects.new("Prop_Archway", None)
    bpy.context.collection.objects.link(ar_root)
    ar_mesh = bpy.data.meshes.new("ArchwayIron")
    ar_obj = bpy.data.objects.new("ArchwayIron", ar_mesh)
    bpy.context.collection.objects.link(ar_obj)
    abm = bmesh.new()

    span_x, post_h, depth_y = 1.28, 1.65, 0.26
    for sx in (-span_x, span_x):
        for sy in (-depth_y, depth_y):
            bmesh.ops.create_cone(abm, cap_ends=True, segments=10, radius1=0.032, radius2=0.028, depth=post_h, matrix=Matrix.Translation((sx, sy, post_h * 0.5)))
        # Diamond botanical lattice trellis between front & back side posts!
        for rz in (0.30, 0.68, 1.06, 1.44):
            create_iron_scroll(abm, [Vector((sx, -depth_y, rz)), Vector((sx, depth_y, rz))], radius=0.013)
            create_iron_scroll(abm, [Vector((sx, -depth_y, rz - 0.18)), Vector((sx, depth_y, rz + 0.18))], radius=0.009)
            create_iron_scroll(abm, [Vector((sx, depth_y, rz - 0.18)), Vector((sx, -depth_y, rz + 0.18))], radius=0.009)
    for sy in (-depth_y, depth_y):
        arch_curve = [Vector((math.cos(math.pi - i * (math.pi / 24.0)) * span_x, sy, post_h + math.sin(math.pi - i * (math.pi / 24.0)) * 0.92)) for i in range(25)]
        create_iron_scroll(abm, arch_curve, radius=0.026)
    for i in range(1, 24, 2):
        a = math.pi - i * (math.pi / 24.0)
        create_iron_scroll(abm, [Vector((math.cos(a) * span_x, -depth_y, post_h + math.sin(a) * 0.92)), Vector((math.cos(a) * span_x, depth_y, post_h + math.sin(a) * 0.92))], radius=0.013)
    abm.to_mesh(ar_mesh)
    abm.free()
    set_smooth(ar_mesh)
    ar_obj.data.materials.append(iron_mat)
    ar_obj.parent = ar_root

    # ----------------------------------------------------------
    # 5. PROP_ENVELOPE (Exact Panel 6 cotton envelope + melted-edge 3D embossed crimson wax heart seal!)
    # ----------------------------------------------------------
    env_root = bpy.data.objects.new("Prop_Envelope", None)
    bpy.context.collection.objects.link(env_root)
    ew, eh = 0.68, 0.44

    eb_mesh = bpy.data.meshes.new("Env_Body")
    eb_obj = bpy.data.objects.new("Env_Body", eb_mesh)
    bpy.context.collection.objects.link(eb_obj)
    ebm = bmesh.new()
    bmesh.ops.create_cube(ebm, size=1.0, matrix=Matrix.Translation((0, 0.012, 0)) @ Matrix.Diagonal((ew, 0.012, eh, 1.0)))
    # Cleanly extruded solid triangular envelope pocket flaps (guaranteed outward -Y front normals!)
    def add_solid_tri(bm_target, p0, p1, p2, depth=0.008):
        # Ensure front face normal points toward -Y (camera)
        n = (p1 - p0).cross(p2 - p0)
        pts_f = [p0, p1, p2] if n.y < 0 else [p0, p2, p1]
        vf = [bm_target.verts.new(p) for p in pts_f]
        vb = [bm_target.verts.new(p + Vector((0, depth, 0))) for p in pts_f]
        bm_target.faces.new(vf)
        bm_target.faces.new(list(reversed(vb)))
        for k in range(3):
            kn = (k + 1) % 3
            bm_target.faces.new((vf[k], vb[k], vb[kn], vf[kn]))

    add_solid_tri(ebm, Vector((-ew * 0.5, -0.012, eh * 0.5)), Vector((-ew * 0.5, -0.012, -eh * 0.5)), Vector((-0.01, -0.016, 0.005)))
    add_solid_tri(ebm, Vector((ew * 0.5, -0.012, -eh * 0.5)), Vector((ew * 0.5, -0.012, eh * 0.5)), Vector((0.01, -0.016, 0.005)))
    add_solid_tri(ebm, Vector((-ew * 0.5, -0.018, -eh * 0.5)), Vector((ew * 0.5, -0.018, -eh * 0.5)), Vector((0.0, -0.022, 0.038)))
    uv_e = ebm.loops.layers.uv.new("UVMap")
    for f in ebm.faces:
        for lp in f.loops:
            lp[uv_e].uv = (lp.vert.co.x * 1.5 + 0.5, lp.vert.co.z * 1.5 + 0.5)
    ebm.to_mesh(eb_mesh)
    ebm.free()
    set_smooth(eb_mesh)
    eb_obj.data.materials.append(paper_mat)
    eb_obj.parent = env_root

    flap_piv = bpy.data.objects.new("Env_TopFlapPivot", None)
    bpy.context.collection.objects.link(flap_piv)
    flap_piv.location = (0.0, -0.016, eh * 0.5)
    flap_piv.parent = env_root

    fl_mesh = bpy.data.meshes.new("Env_TopFlap")
    fl_obj = bpy.data.objects.new("Env_TopFlap", fl_mesh)
    bpy.context.collection.objects.link(fl_obj)
    fbm = bmesh.new()
    f0 = fbm.verts.new(Vector((-ew * 0.495, 0.0, 0.0)))
    f1 = fbm.verts.new(Vector((ew * 0.495, 0.0, 0.0)))
    f2 = fbm.verts.new(Vector((0.0, -0.015, -eh * 0.56)))
    fbm.faces.new((f0, f2, f1))
    bmesh.ops.solidify(fbm, geom=fbm.faces[:], thickness=0.009)
    bmesh.ops.recalc_face_normals(fbm, faces=fbm.faces)
    uv_f = fbm.loops.layers.uv.new("UVMap")
    for f in fbm.faces:
        for lp in f.loops:
            lp[uv_f].uv = (lp.vert.co.x * 1.5 + 0.5, lp.vert.co.z * 1.5 + 0.5)
    fbm.to_mesh(fl_mesh)
    fbm.free()
    set_smooth(fl_mesh)
    fl_obj.data.materials.append(paper_mat)
    fl_obj.parent = flap_piv

    # Authentic melted-edge crimson wax seal split into Left/Right halves WITH raised rim & embossed 3D heart relief!
    for side, sname in ((-1.0, "Left"), (1.0, "Right")):
        w_mesh = bpy.data.meshes.new(f"Env_Wax{sname}")
        w_obj = bpy.data.objects.new(f"Env_Wax{sname}", w_mesh)
        bpy.context.collection.objects.link(w_obj)
        wbm = bmesh.new()
        segs = 20
        r_wax = 0.072
        ring_out = []
        ring_rim = []
        for i in range(segs + 1):
            t = i / segs
            ang = math.pi * 0.5 + (t * math.pi if side < 0 else -t * math.pi)
            # Artisan gently rounded hand-poured wax medallion rim (exact Panel 6!)
            wob = 1.0 + 0.024 * math.sin(ang * 5.0 + 0.6) + 0.014 * math.cos(ang * 9.0)
            ring_out.append(wbm.verts.new(Vector((math.cos(ang) * r_wax * wob, -0.015, math.sin(ang) * r_wax * wob))))
            ring_rim.append(wbm.verts.new(Vector((math.cos(ang) * r_wax * 0.76, -0.024, math.sin(ang) * r_wax * 0.76))))
        center_v = wbm.verts.new(Vector((side * 0.002, -0.018, 0.0)))
        for i in range(segs):
            if side < 0:
                wbm.faces.new((ring_out[i], ring_out[i + 1], ring_rim[i + 1], ring_rim[i]))
                wbm.faces.new((ring_rim[i], ring_rim[i + 1], center_v))
            else:
                wbm.faces.new((ring_out[i + 1], ring_out[i], ring_rim[i], ring_rim[i + 1]))
                wbm.faces.new((ring_rim[i + 1], ring_rim[i], center_v))
        # Raised embossed half-heart relief stamped cleanly in center (both sides outward -Y normals!)
        h_half_f = []
        h_half_b = []
        for hi in range(13):
            ht = (hi / 12.0) * math.pi
            t_param = ht if side > 0 else (math.tau - ht)
            hx = 16.0 * (math.sin(t_param) ** 3) * 0.0022
            hz = (13.0 * math.cos(t_param) - 5.0 * math.cos(2 * t_param) - 2.0 * math.cos(3 * t_param) - math.cos(4 * t_param)) * 0.0022
            h_half_f.append(wbm.verts.new(Vector((hx, -0.029, hz))))
            h_half_b.append(wbm.verts.new(Vector((hx, -0.018, hz))))
        hc_f = wbm.verts.new(Vector((side * 0.001, -0.030, 0.0)))
        for hi in range(12):
            v0, v1 = (h_half_f[hi], h_half_f[hi + 1]) if side < 0 else (h_half_f[hi + 1], h_half_f[hi])
            f_tri = wbm.faces.new((v0, v1, hc_f))
            if f_tri.normal.y > 0:
                f_tri.normal_flip()
            f_side = wbm.faces.new((h_half_f[hi], h_half_b[hi], h_half_b[hi + 1], h_half_f[hi + 1]))

        bmesh.ops.solidify(wbm, geom=wbm.faces[:segs * 2], thickness=0.015)
        bmesh.ops.recalc_face_normals(wbm, faces=wbm.faces)
        wbm.to_mesh(w_mesh)
        wbm.free()
        set_smooth(w_mesh)
        w_obj.data.materials.append(wax_mat)
        w_obj.location = (0.0, -0.024, -0.018)
        w_obj.parent = env_root

    card_mesh = bpy.data.meshes.new("Env_LetterCard")
    card_obj = bpy.data.objects.new("Env_LetterCard", card_mesh)
    bpy.context.collection.objects.link(card_obj)
    cbm = bmesh.new()
    bmesh.ops.create_cube(cbm, size=1.0, matrix=Matrix.Diagonal((ew * 0.86, 0.008, eh * 0.84, 1.0)))
    cbm.to_mesh(card_mesh)
    cbm.free()
    set_smooth(card_mesh)
    card_obj.data.materials.append(paper_mat)
    card_obj.location = (0.0, 0.0, -0.01)
    card_obj.parent = env_root

    bpy.ops.object.select_all(action="SELECT")
    out_path = os.path.join(OUT_MODELS_DIR, "props_world.glb")
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_materials="EXPORT",
        export_image_format="WEBP",
        export_image_quality=90,
    )
    print(f"EXPORTED: {out_path}")

    # Render clean studio verification stills of Envelope & Mailbox!
    for o in [lan_root, bn_root, ar_root, mb_root]:
        o.location.x = 50.0
    render_studio("envelope_preview.png", cam_loc=(0.0, -1.05, 0.08), target=(0.0, 0.0, 0.0))

    env_root.location.x = 50.0
    mb_root.location.x = 0.0
    render_studio("mailbox_preview.png", cam_loc=(0.55, -1.45, 1.15), target=(0.0, 0.0, 0.78))


def render_studio(filename, cam_loc, target):
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 640
    scene.render.resolution_y = 640
    scene.render.filepath = os.path.join(OUT_RENDERS_DIR, filename)

    world = bpy.data.worlds.new("StudioW")
    scene.world = world
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.040, 0.026, 0.050, 1.0)

    for obj in list(bpy.data.objects):
        if obj.type in ("LIGHT", "CAMERA"):
            bpy.data.objects.remove(obj, do_unlink=True)

    for lname, loc, energy, col in [
        ("Key", (-1.1, -1.5, 1.4), 52.0, (1.0, 0.90, 0.80)),
        ("Fill", (1.2, -1.2, 0.8), 18.0, (0.76, 0.70, 0.90)),
        ("Rim", (0.9, 1.4, 1.3), 65.0, (1.0, 0.74, 0.65)),
    ]:
        ld = bpy.data.lights.new(lname, type="AREA")
        ld.energy = energy
        ld.color = col
        ld.size = 1.0
        lo = bpy.data.objects.new(lname, ld)
        lo.location = loc
        lo.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        bpy.context.collection.objects.link(lo)

    cd = bpy.data.cameras.new("Cam")
    cd.lens = 54
    co = bpy.data.objects.new("Cam", cd)
    co.location = cam_loc
    co.rotation_euler = (Vector(target) - Vector(cam_loc)).to_track_quat("-Z", "Y").to_euler()
    bpy.context.collection.objects.link(co)
    scene.camera = co
    bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    build_rose_bloom_glb()
    build_bouquet_wrap_glb()
    build_props_world_glb()
    print("ALL BOTANICAL & WORLD PROPS COMPLETE")
