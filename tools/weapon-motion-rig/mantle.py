"""Animate the canonical StickFigure.blend; export render-only 2D motion.

blender -b tools/weapon-motion-rig/templates/StickFigure.blend -t 2 \
  --python tools/weapon-motion-rig/mantle.py -- /tmp/mantle.blend parkour-vault-motion.js
"""
import bpy, hashlib, json, math, sys
from pathlib import Path
from mathutils import Vector

S=.12
KEYS={
 # Static render offsets from the traversing physical root; FK angles
 # are an original low-deck top-out, not transplanted mocap.
 1: ((0,0),(0,0),{}),
 5: ((0,2),(.22,-.30),{'Hips':8,'Spine':21,'Head':-11,'Clavicle.RR':-29,'Upper Arm.RR':-36,'Forearm.RR':28,'Thigh.FR':-35,'Shin.FR':35,'Foot.FR':10,'Thigh.RR':23,'Shin.RR':-19}),
 10: ((0,8),(.40,-.85),{'Hips':14,'Spine':29,'Head':-25,'Clavicle.RR':-28,'Upper Arm.RR':-37,'Forearm.RR':19,'Thigh.FR':-73,'Shin.FR':58,'Foot.FR':16,'Thigh.RR':15,'Shin.RR':-49,'Foot.RR':14}),
 14: ((3,8),(.55,-.65),{'Hips':10,'Spine':27,'Head':-24,'Clavicle.RR':-13,'Upper Arm.RR':-27,'Forearm.RR':23,'Thigh.FR':-53,'Shin.FR':40,'Foot.FR':10,'Thigh.RR':4,'Shin.RR':-46,'Foot.RR':25}),
 18: ((7,8),(.42,-.48),{'Hips':4,'Spine':15,'Head':-9,'Upper Arm.RR':12,'Forearm.RR':17,'Thigh.FR':-20,'Shin.FR':25,'Foot.FR':-4,'Thigh.RR':-11,'Shin.RR':-21,'Foot.RR':19}),
 21: ((7,8),(0,0),{}),
}
JOINTS={
 'hip':('Hips',0),'shoulder':('Spine',1),'head':('Head',.60),
 'rearShoulder':('Clavicle.RR',1),'armShoulder':('Clavicle.FR',1),
 'rearElbow':('Forearm.RR',0),'elbow':('Forearm.FR',0),
 'other':('Hand.RR',1),'hand':('Hand.FR',1),
 'frontHip':('Thigh.FR',0),'backHip':('Thigh.RR',0),
 'frontKnee':('Shin.FR',0),'backKnee':('Shin.RR',0),
 'front':('Shin.FR',1),'back':('Shin.RR',1),
 'frontToe':('Foot.FR',1),'backToe':('Foot.RR',1),
}
def run(blend,out):
    source=Path(bpy.data.filepath)
    assert source.name=='StickFigure.blend'
    hash0=hashlib.sha256(source.read_bytes()).hexdigest()
    scene=bpy.context.scene
    rig=scene.objects['PW ACTION RIG']
    assert len(rig.pose.bones)==18 and rig.animation_data is None
    scene.name='Mantle - Study'
    scene.frame_end=21
    scene['template']='tools/weapon-motion-rig/templates/StickFigure.blend sha256 '+hash0
    root=rig.pose.bones['ROOT']
    rows=[]
    for frame,(world,body,rot) in KEYS.items():
        for bone in rig.pose.bones:
            bone.rotation_euler.z=math.radians(rot.get(bone.name,0))
            bone.keyframe_insert('rotation_euler',index=2,frame=frame,group=bone.name)
        root.location=root.bone.matrix_local.to_3x3().inverted()@Vector(((world[0]+body[0])*S,0,(world[1]+body[1])*S))
        root.keyframe_insert('location',frame=frame,group='ROOT')
    rig.animation_data.action.name='Mantle - reach, plant, tuck, stand'
    def world_at(frame):
        i,a,j,b=next((i,a,j,b) for (i,a),(j,b) in zip(KEYS.items(),list(KEYS.items())[1:]) if frame<=j)
        t=(frame-i)/(j-i)
        return tuple(x+(y-x)*t for x,y in zip(a[0],b[0]))
    # Separate demo travel from body. Export points on the actual animated
    # armature; the game's checked player route supplies world movement.
    prev_y=0
    text='''/* Original Particle World mantle body, sampled from the canonical Blender stick figure.
   Positions in grid units about player center x and player top y. Render only. */
(function(global){
'use strict';
const keys=KEYS;
const frames=FRAMES;
function sample(t){
 if(!Number.isFinite(t))return null;
 const f=Math.min(1,Math.max(0,t))*(frames.length-1);
 const i=Math.floor(f),j=Math.min(i+1,frames.length-1),u=f-i,pose={};
 for(let n=0;n<keys.length;n++)pose[keys[n]]=[0,1].map(k=>(frames[i][n*2+k]*(1-u)+frames[j][n*2+k]*u)/100);
 return pose;
}
global.ParkourVaultMotion={sample};
})(globalThis);
'''
    # Match Blender interpolation exactly when separating the demonstration path.
    # Reuse a custom rig property as an independent animation channel.
    rig['demo_x']=0.0;rig['demo_z']=0.0
    for frame,(world,_,_) in KEYS.items():
        for k,n in [('demo_x',0),('demo_z',1)]:
            rig[k]=float(world[n]);rig.keyframe_insert(data_path='["'+k+'"]',frame=frame,group='Reference preview travel')
    for frame in range(1,22):
        scene.frame_set(frame);bpy.context.view_layer.update()
        dx,dz=rig['demo_x'],rig['demo_z']
        points=[]
        for bone,t in JOINTS.values():
            pos=rig.pose.bones[bone].head.lerp(rig.pose.bones[bone].tail,t)
            points.extend((round((pos.x/S-dx)*100),round((16-pos.z/S+dz)*100)))
        rows.append(points)
    out.write_text(text.replace('KEYS',json.dumps(list(JOINTS))).replace('FRAMES',json.dumps(rows)))
    # An original low block is staged only in this editable motion file.
    bpy.ops.object.mode_set(mode='OBJECT') if rig.mode!='OBJECT' else None
    bpy.ops.mesh.primitive_cube_add(size=1,location=(1.12,.09,.48))
    block=bpy.context.object;block.name='Preview: low deck (not in game export)'
    block.dimensions=(1.28,.33,.96);block.color=(.32,.42,.54,1)
    scene.camera.location=(.48,-7,1.32)
    scene.camera.rotation_euler=(Vector((.48,0,1.32))-scene.camera.location).to_track_quat('-Z','Y').to_euler()
    scene.camera.data.ortho_scale=4.0
    scene.timeline_markers.new('Reach',frame=1)
    scene.timeline_markers.new('Hands at the lip',frame=5)
    scene.timeline_markers.new('Knee crosses',frame=10)
    scene.timeline_markers.new('Stand',frame=21)
    bpy.ops.object.select_all(action='DESELECT')
    rig.select_set(True);bpy.context.view_layer.objects.active=rig
    bpy.ops.object.mode_set(mode='POSE')
    scene.frame_set(1)
    assert hashlib.sha256(source.read_bytes()).hexdigest()==hash0
    bpy.ops.wm.save_as_mainfile(filepath=str(blend),compress=True)
    print('Motion written from canonical template:',hash0)

if __name__=='__main__':
    args=sys.argv[sys.argv.index('--')+1:]
    run(*map(lambda p:Path(p).resolve(),args[:2]))
