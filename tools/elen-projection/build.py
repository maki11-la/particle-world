"""Non-shipping pixel projection experiment; uses the canonical PW armature.
blender -b tools/weapon-motion-rig/templates/StickFigure.blend -t 2 --python tools/elen-projection/build.py
"""
import bpy
import math
import sys
import time
from pathlib import Path
from mathutils import Vector

HERE = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(HERE.parent / "weapon-motion-rig"))
from chain_swing import BODY, DRIVER, smooth_keys
from mantle import S

scene = bpy.context.scene
rig = scene.objects["PW ACTION RIG"]
assert Path(bpy.data.filepath).name == "StickFigure.blend" and len(rig.pose.bones) == 18
if rig.mode != 'OBJECT':
    bpy.ops.object.mode_set(mode='OBJECT')
for ob in list(scene.objects):
    if ob.type == "MESH" or ob.type == "EMPTY":
        bpy.data.objects.remove(ob, do_unlink=True)

# Large low-poly volumes rather than illustration textures. The near/far limbs
# are separated in depth; the existing planar game-compatible pose is unchanged.
COLORS = {
    "skin": (0.95,0.57,0.36), "hair": (0.60,0.30,0.24),
    "hairlight": (0.90,0.53,0.40), "coat": (0.31,0.15,0.095),
    "lapel": (0.48,0.25,0.13), "shorts": (0.10,0.15,0.19),
    "boot": (0.074,0.09,0.12), "sole": (0.30,0.24,0.20),
    "trim": (0.66,0.38,0.20), "eye": (0.08,0.09,0.10),
    "shirt": (0.80,0.71,0.58), "horn": (0.52,0.38,0.25),
}
def bind(ob, name, bone, color):
    ob.name = name
    ob.color = (*COLORS[color],1)
    matrix = ob.matrix_world.copy()
    ob.parent = rig
    ob.parent_type = "BONE"
    ob.parent_bone = bone
    bpy.context.view_layer.update()
    ob.matrix_world = matrix
    return ob

def ell(name, bone, center, scale, color, rotation=None):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, location=center)
    ob = bpy.context.object
    ob.scale = scale
    if rotation is not None:
        ob.rotation_euler = rotation
    bpy.context.view_layer.update()
    return bind(ob,name,bone,color)

def limb(name, bone, depth, radius, color, portion=(0,1)):
    b = rig.data.bones[bone]
    delta = Vector((0,depth,0))
    a = b.head_local.lerp(b.tail_local,portion[0]) + delta
    z = b.head_local.lerp(b.tail_local,portion[1]) + delta
    return ell(name,bone,(a+z)/2,(radius[0],radius[1],(z-a).length/2+radius[2]),color,
               (z-a).to_track_quat('Z','Y').to_euler())

def box(name,bone,center,scale,color,bevel=0.025):
    bpy.ops.mesh.primitive_cube_add(size=1,location=center)
    ob=bpy.context.object
    ob.dimensions=scale
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    mod=ob.modifiers.new("Broad bevels","BEVEL");mod.width=bevel;mod.segments=1
    return bind(ob,name,bone,color)

# A single torso with exaggerated jacket hem and detachable clothing parts.
ell("Oversized jacket","Spine",(0.006,0,.91),(.22,.25,.33),"coat")
ell("Jacket hem","Spine",(-.035,0,.65),(.245,.255,.145),"coat")
ell("Collar","Spine",(.07,0,1.12),(.16,.22,.09),"lapel")
ell("Shirt front","Spine",(.17,-.075,.94),(.076,.14,.185),"shirt")
box("Pocket / hardware","Spine",(-.035,-.241,.77),(.15,.035,.10),"lapel")
box("Pocket tag","Spine",(.02,-.265,.80),(.05,.025,.045),"trim",.008)
ell("Shorts","Hips",(0,0,.56),(.16,.21,.13),"shorts")
ell("Neck","Head",(.035,0,1.18),(.085,.09,.115),"skin")
ell("Face","Head",(.045,0,1.405),(.215,.193,.24),"skin")
ell("Nose","Head",(.25,0,1.40),(.061,.06,.047),"skin")
ell("Ear","Head",(-.075,-.204,1.41),(.07,.036,.080),"skin")
ell("Eye / near","Head",(.165,-.173,1.445),(.052,.026,.035),"eye")
ell("Eye glint","Head",(.178,-.199,1.459),(.012,.009,.013),"shirt")
ell("Hair cap","Head",(-.035,0,1.51),(.268,.23,.191),"hair")
ell("Fringe front","Head",(.17,-.055,1.58),(.12,.16,.105),"hairlight",(0,-.35,0))
ell("Side lock","Head",(-.13,-.188,1.46),(.088,.07,.172),"hairlight",(0,-.28,0))
ell("Back hair","Head",(-.22,.03,1.35),(.16,.19,.24),"hair")
ell("Back hair tip","Head",(-.31,.035,1.22),(.135,.125,.17),"hairlight",(0,-.35,0))
ell("Long rear lock","Head",(-.32,.085,1.08),(.10,.12,.20),"hair",(0,.28,0))
ell("Long side lock","Head",(-.26,-.14,1.17),(.079,.064,.20),"hairlight",(0,.25,0))
# Optional equipment deliberately omitted (including horns) for silhouette comparison.
for side,d in (("RR",.16),("FR",-.16)):
    limb("Sleeve "+side,"Upper Arm."+side,d,(.105,.12,.075),"coat")
    limb("Cuff "+side,"Forearm."+side,d,(.094,.105,.05),"lapel",(.35,.85))
    limb("Sleeve lower "+side,"Forearm."+side,d,(.094,.105,.045),"coat",(0,.62))
    limb("Hand "+side,"Hand."+side,d,(.068,.073,.05),"skin")
    limb("Shorts "+side,"Thigh."+side,d,(.115,.108,.032),"shorts",(0,.45))
    limb("Thigh "+side,"Thigh."+side,d,(.078,.080,.032),"skin",(.30,1))
    limb("Leg "+side,"Shin."+side,d,(.066,.07,.025),"skin",(0,.75))
    limb("Boot shaft "+side,"Shin."+side,d,(.105,.11,.036),"boot",(.68,1))
    ft=rig.data.bones["Foot."+side]
    center=ft.head_local.lerp(ft.tail_local,.6)+Vector((.025,d,.045))
    box("Heavy boot "+side,"Foot."+side,center,(.245,.20,.14),"boot",.035)
    box("Boot sole "+side,"Foot."+side,center+Vector((0,0,-.062)),(.265,.214,.065),"sole",.013)
    box("Boot buckle "+side,"Foot."+side,center+Vector((.02,-.102,.025)),(.07,.022,.045),"trim",.009)

# The existing attack BODY keys are reused (visual study, not a hitbox export).
# Running keys only are new; existing atlas run has no corresponding 3D action.
root=rig.pose.bones["ROOT"]
def pose(frame, angles, offset=(0,0)):
    for bone in rig.pose.bones:
        bone.rotation_euler.z=math.radians(angles.get(bone.name,0))
        bone.keyframe_insert("rotation_euler",index=2,frame=frame,group=bone.name)
    root.location=root.bone.matrix_local.to_3x3().inverted()@Vector((offset[0],0,offset[1]))
    root.keyframe_insert("location",frame=frame,group="ROOT")

pose(1,{},(0,0))
run_frames=[]
for i in range(8):
    phase=i*math.tau/8
    swing=math.cos(phase)
    a={"Spine":17,"Head":-17,"Thigh.FR":-18+48*swing,"Thigh.RR":18-48*swing,
       "Shin.FR":-22-37*max(0,-swing),"Shin.RR":-22-37*max(0,swing),
       "Upper Arm.FR":-40*swing-17,"Upper Arm.RR":40*swing+15,
       "Forearm.FR":48,"Forearm.RR":45}
    f=10+i*4;run_frames.append(f);pose(f,a,(0,.025*math.sin(phase*2)))
pose(42,{"Spine":17,"Head":-17,"Thigh.FR":30,"Thigh.RR":-30,"Shin.FR":-22,"Shin.RR":-59,
         "Upper Arm.FR":-57,"Upper Arm.RR":55,"Forearm.FR":48,"Forearm.RR":45})
attack_frames=[]
for f,(offset,angles) in BODY.items():
    n=60+f;attack_frames.append(n)
    pose(n,angles,(offset[0]*S,offset[1]*S))
# Reuse the authored wrist trajectory and reach constraint, not the blade physics.
hilt=bpy.data.objects.new("Existing chain grip target",None)
scene.collection.objects.link(hilt)
for f,(x,y,a) in DRIVER.items():
    hilt.location=(x*S,0,(16-y)*S)
    hilt.keyframe_insert("location",frame=60+f)
smooth_keys(hilt)
ik=rig.pose.bones["Hand.FR"].constraints.new("IK")
ik.target=hilt;ik.chain_count=3;ik.use_stretch=False;ik.iterations=60
for name in ("Upper Arm.FR","Forearm.FR","Hand.FR"):
    rig.pose.bones[name].lock_ik_x=True
    rig.pose.bones[name].lock_ik_y=True
for f,v in [(1,0),(42,0),(60,0),(61,1),(157,1)]:
    ik.influence=v;ik.keyframe_insert("influence",frame=f)
smooth_keys(rig)
rig.animation_data.action.name="Projection study: idle / run / existing chain body"
scene.frame_start=1;scene.frame_end=attack_frames[-1]
scene.render.fps=60
for name,f in [("Neutral",1),("Run",10),("Existing attack body",61)]:
    scene.timeline_markers.new(name,frame=f)

# Workbench is Blender's built-in renderer; no external models/add-ons needed.
cam=scene.camera
cam.location=(2.15,-7,.83)
cam.rotation_euler=(Vector((0,0,.83))-cam.location).to_track_quat('-Z','Y').to_euler()
cam.data.type="ORTHO";cam.data.ortho_scale=3.96
scene.render.engine="BLENDER_WORKBENCH"
scene.render.resolution_x=192;scene.render.resolution_y=96;scene.render.resolution_percentage=100
scene.render.film_transparent=True
scene.render.image_settings.file_format="PNG";scene.render.image_settings.color_mode="RGBA"
shade=scene.display.shading
shade.light="STUDIO";shade.studiolight_rotate_z=.0
shade.color_type="OBJECT";shade.show_shadows=False
shade.show_cavity=False;shade.show_specular_highlight=False
shade.show_object_outline=False;shade.object_outline_color=(.07,.055,.055)
scene.display.render_aa="OFF"
scene.view_settings.view_transform="Standard"
scene.render.image_settings.color_depth="8"
scene.frame_set(1)
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(HERE/"projection.blend"),compress=True)
# Render straight to 192x96 transparency, with a single 96px-high sprite cell.
frames=[1]+run_frames+attack_frames
start=time.monotonic()
tmp=HERE/".render";tmp.mkdir(exist_ok=True)
for i,f in enumerate(frames):
    scene.frame_set(f)
    scene.render.filepath=str(tmp/f"{i:02}.png")
    bpy.ops.render.render(write_still=True)
print(f"Rendered {len(frames)} frames in {time.monotonic()-start:.2f}s")
