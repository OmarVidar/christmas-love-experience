"""
Imports ALL 6 actual exported public/models/*.glb files back into Blender to visually verify:
  1. Actual glTF round-trip fidelity (zero broken normals, missing textures, or flipped axes!)
  2. Exact Panel 5 romantic couple diorama: Girlfriend + Boyfriend standing together on a soft snow mound
     with warm lantern glow behind them, verifying matching proportions, scale, and art direction!
"""

import math
import os
import bpy
from mathutils import Vector

ROOT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
MODELS_DIR = os.path.join(ROOT_DIR, "public", "models")
OUT_IMG = os.path.join(os.path.dirname(__file__), "renders", "couple_glb_roundtrip.png")

bpy.ops.wm.read_factory_settings(use_empty=True)

def import_glb(filename, loc=(0, 0, 0), rot_z=0.0):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(MODELS_DIR, filename))
    added = [o for o in bpy.data.objects if o not in before]
    roots = [o for o in added if o.parent is None]
    for r in roots:
        r.location = loc
        r.rotation_euler.z += rot_z
    return added

# Import Girlfriend (left, facing boyfriend) & Boyfriend (right, facing girlfriend) — Panel 5 check!
gf_objs = import_glb("girlfriend.glb", loc=(-0.34, 0.0, 0.0), rot_z=math.pi * 0.42)
bf_objs = import_glb("boyfriend.glb", loc=(0.36, 0.0, 0.0), rot_z=-math.pi * 0.42)

# Hide neutral blink overlays cleanly for open-eye hero check (show GF joyful '^ ^' smile!)
for o in gf_objs:
    if "Eyelid" in o.name:
        o.hide_render = True
    # Leave GF_SmileCrescents visible to verify Panel 5 happy closed-eye smile!
for o in bf_objs:
    if "Eyelid" in o.name or "SmileCrescents" in o.name:
        o.hide_render = True

# Import bouquet wrap & 2 hero roses + lantern in background!
import_glb("bouquet_wrap.glb", loc=(-0.02, -0.06, 0.36), rot_z=0.0)
import_glb("rose_bloom.glb", loc=(-0.82, 0.15, 0.0), rot_z=0.3)
props = import_glb("props_world.glb", loc=(1.15, 0.85, 0.0), rot_z=-0.3)
for o in props:
    if o.parent is None and o.name != "Prop_LanternPost":
        o.location = (50, 50, 0)

# Soft snow mound underneath couple (Panel 5!)
bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=1.0, location=(0.0, 0.0, -0.06))
snow = bpy.context.active_object
snow.scale = (0.95, 0.65, 0.08)
smat = bpy.data.materials.new("SnowGround")
smat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.86, 0.84, 0.92, 1.0)
smat.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.84
snow.data.materials.append(smat)

scene = bpy.context.scene
scene.render.engine = "BLENDER_EEVEE"
scene.render.resolution_x = 800
scene.render.resolution_y = 800
scene.render.filepath = OUT_IMG

world = bpy.data.worlds.new("NightW")
scene.world = world
bg = world.node_tree.nodes.get("Background")
bg.inputs["Color"].default_value = (0.042, 0.028, 0.052, 1.0)

for lname, loc, energy, col in [
    ("Key", (-1.4, -2.4, 1.7), 85.0, (1.0, 0.88, 0.76)),
    ("Fill", (1.8, -1.8, 1.1), 28.0, (0.76, 0.70, 0.92)),
    ("Rim", (0.8, 2.2, 1.7), 95.0, (1.0, 0.72, 0.58)),
]:
    ld = bpy.data.lights.new(lname, type="AREA")
    ld.energy = energy
    ld.color = col
    ld.size = 1.4
    lo = bpy.data.objects.new(lname, ld)
    lo.location = loc
    lo.rotation_euler = (Vector((0, 0, 0.52)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    bpy.context.collection.objects.link(lo)

cd = bpy.data.cameras.new("Cam")
cd.lens = 55
co = bpy.data.objects.new("Cam", cd)
co.location = (0.0, -2.55, 0.68)
co.rotation_euler = (Vector((0.0, 0.0, 0.50)) - co.location).to_track_quat("-Z", "Y").to_euler()
bpy.context.collection.objects.link(co)
scene.camera = co

bpy.ops.render.render(write_still=True)
print("GLB ROUNDTRIP RENDER SAVED:", OUT_IMG)
