"""Author the held hilt and body from the common Particle World figure.

blender -b tools/weapon-motion-rig/templates/StickFigure.blend -t 2 \
  --python tools/weapon-motion-rig/chain_swing.py -- /tmp/ChainSwing.blend chain-sword-motion.js
"""
import bpy, hashlib, json, math, sys
from pathlib import Path
from mathutils import Vector
sys.path.insert(0,str(Path(__file__).resolve().parent))
from mantle import JOINTS, S

# Facing-right cells relative to player center/top; game-facing mirrors X.
# This is only the wrist pivot and hilt heading, not poses of the blade links.
DRIVER={
 1:(3.2,7.7,-.70),
 15:(-1.2,8.65,-1.65),
 25:(-3.65,9.85,-2.14),
 37:(-2.7,7.75,-1.95),
 49:(2.0,8.0,-1.16),
 56:(4.3,7.85,-.84),
 63:(6.7,8.45,-.10),
 73:(8.15,9.3,.13),
 82:(6.65,10.0,.20),
 90:(4.0,8.8,-.25),
 97:(3.2,7.7,-.70),
}
BODY={
 1:((0,0),{}),
 15:((-.65,-.40),{'Hips':-9,'Spine':-10,'Head':11,'Upper Arm.RR':-22,'Forearm.RR':19,'Thigh.FR':17,'Shin.FR':-22,'Thigh.RR':-10,'Shin.RR':17}),
 25:((-1.2,-.65),{'Hips':-8,'Spine':-15,'Head':15,'Clavicle.FR':-14,'Upper Arm.RR':-25,'Forearm.RR':16,'Thigh.FR':7,'Shin.FR':-9,'Thigh.RR':-7,'Shin.RR':8}),
 37:((-.55,-.5),{'Hips':-4,'Spine':-5,'Head':7,'Clavicle.FR':-7,'Upper Arm.RR':-12,'Forearm.RR':20,'Thigh.FR':14,'Shin.FR':-17,'Thigh.RR':-9,'Shin.RR':14}),
 49:((.15,-.25),{'Hips':3,'Spine':13,'Head':-14,'Clavicle.FR':8,'Upper Arm.RR':42,'Forearm.RR':-28,'Thigh.FR':-8,'Shin.FR':12,'Thigh.RR':4,'Shin.RR':-8}),
 56:((.8,-.25),{'Hips':8,'Spine':18,'Head':-20,'Clavicle.FR':7,'Clavicle.RR':10,'Upper Arm.RR':48,'Forearm.RR':-35,'Thigh.FR':-12,'Shin.FR':20,'Thigh.RR':-8,'Shin.RR':10}),
 63:((1.45,-.30),{'Hips':8,'Spine':22,'Head':-22,'Clavicle.FR':8,'Clavicle.RR':17,'Upper Arm.RR':48,'Forearm.RR':-40,'Thigh.FR':-15,'Shin.FR':19,'Thigh.RR':-6,'Shin.RR':2}),
 73:((2.0,-.40),{'Hips':12,'Spine':24,'Head':-27,'Clavicle.FR':8,'Clavicle.RR':21,'Upper Arm.RR':49,'Forearm.RR':-36,'Thigh.FR':-17,'Shin.FR':24,'Thigh.RR':-8,'Shin.RR':4}),
 84:((1.30,.0),{'Hips':8,'Spine':15,'Head':-14,'Clavicle.FR':5,'Upper Arm.RR':25,'Forearm.RR':-18,'Thigh.FR':-9,'Shin.FR':13,'Thigh.RR':-4}),
 97:((0,0),{}),
}
PHASES={'wind':1,'uncoil':25,'sweep':49,'reseat':73}


def action(owner):
    return owner.animation_data.action


def smooth_keys(owner):
    act=action(owner)
    if hasattr(act,'fcurves'):
        channels=act.fcurves
    else:
        channels=[fc for layer in act.layers for strip in layer.strips
                  for fc in strip.channelbag(owner.animation_data.action_slot).fcurves]
    for channel in channels:
        for key in channel.keyframe_points:
            key.interpolation='BEZIER'
            key.handle_left_type=key.handle_right_type='AUTO_CLAMPED'


def run(blend,out):
    source=Path(bpy.data.filepath)
    assert source.name=='StickFigure.blend'
    checksum=hashlib.sha256(source.read_bytes()).hexdigest()
    scene=bpy.context.scene
    rig=scene.objects['PW ACTION RIG']
    assert len(rig.pose.bones)==18 and rig.animation_data is None
    scene.name='Chain Whip - Load, accelerate, follow through'
    scene.frame_end=97
    scene['template']=f'{source.name} sha256 {checksum}'
    scene['motion']='Original hilt and body only. No rigid-link trajectory keys are exported.'
    root=rig.pose.bones['ROOT']
    for f,(offset,angles) in BODY.items():
        for bone in rig.pose.bones:
            bone.rotation_euler.z=math.radians(angles.get(bone.name,0))
            bone.keyframe_insert('rotation_euler',index=2,frame=f,group=bone.name)
        root.location=root.bone.matrix_local.to_3x3().inverted()@Vector((offset[0]*S,0,offset[1]*S))
        root.keyframe_insert('location',frame=f,group='ROOT')
    action(rig).name='Chain Sword - load, whip, follow through'
    smooth_keys(rig)

    hilt=bpy.data.objects.new('CTRL - Held hilt / physics input',None)
    hilt.empty_display_type='ARROWS'
    hilt.empty_display_size=.23
    hilt.show_in_front=True
    scene.collection.objects.link(hilt)
    for f,(x,y,angle) in DRIVER.items():
        hilt.location=(x*S,0,(16-y)*S)
        hilt.rotation_euler.y=angle
        hilt.keyframe_insert('location',frame=f)
        hilt.keyframe_insert('rotation_euler',index=1,frame=f)
    smooth_keys(hilt)
    action(hilt).name='Real held grip + tangent (not blade)'
    ik=rig.pose.bones['Hand.FR'].constraints.new(type='IK')
    ik.name='Reach the authored hilt';ik.target=hilt;ik.chain_count=3
    ik.use_stretch=False;ik.iterations=60
    for name in ('Upper Arm.FR','Forearm.FR','Hand.FR'):
        b=rig.pose.bones[name];b.lock_ik_x=True;b.lock_ik_y=True
    draw=bpy.data.objects.get('PROP SOCKET - Hand.FR')
    if draw: draw.hide_render=True
    bpy.ops.mesh.primitive_cube_add(size=1)
    marker=bpy.context.object
    marker.name='Preview hilt only (no fixed blade)'
    marker.parent=hilt;marker.location=(.14,-.045,0);marker.dimensions=(.45,.05,.085)
    marker.color=(.92,.69,.26,1)
    scene.camera.location=(.23,-7,1.15)
    scene.camera.rotation_euler=(Vector((.23,0,1.15))-scene.camera.location).to_track_quat('-Z','Y').to_euler()
    scene.camera.data.ortho_scale=3.9
    for p,f in PHASES.items():scene.timeline_markers.new(p.upper(),frame=f)
    data=[]
    grip_error=0
    for f in range(1,98):
        scene.frame_set(f);bpy.context.view_layer.update()
        error=(rig.pose.bones['Hand.FR'].tail-hilt.location).length/S
        grip_error=max(grip_error,error)
        row=[]
        for name,(bone,n) in JOINTS.items():
            if name=='hand': continue
            pt=rig.pose.bones[bone].head.lerp(rig.pose.bones[bone].tail,n)
            row.extend((round(pt.x/S*100),round((16-pt.z/S)*100)))
        row.extend((round(hilt.location.x/S*100),round((16-hilt.location.z/S)*100),round(hilt.rotation_euler.y*1000)))
        data.append(row)
    assert grip_error<.13, f'Rig hand failed to reach the actual hilt: {grip_error:.4f} cells'
    text="""/* Original Particle World held-grip and body study. Blender source only
   supplies the wrist and hilt; the five actual metal links are simulated. */
(function(root){
'use strict';
const keys=@KEYS@,marks=@MARKS@;
const frames=@FRAMES@;
function pair(phase,t){
 if(!Object.hasOwn(marks,phase)||!Number.isFinite(t))return null;
 const i=marks[phase]+Math.max(0,Math.min(1,t))*24,n=Math.floor(i);
 return [frames[n],frames[Math.min(n+1,frames.length-1)],i-n];
}
const mix=(a,b,t)=>a+(b-a)*t;
function driver(phase,t){
 const p=pair(phase,t);if(!p)return null;
 const [a,b,u]=p,n=keys.length*2;
 return {grip:[mix(a[n],b[n],u)*.01,mix(a[n+1],b[n+1],u)*.01],angle:mix(a[n+2],b[n+2],u)*.001};
}
function sample(phase,t){
 const p=pair(phase,t);if(!p)return null;
 const [a,b,u]=p,out={};
 for(let j=0;j<keys.length;j++)out[keys[j]]=[mix(a[j*2],b[j*2],u)*.01,mix(a[j*2+1],b[j*2+1],u)*.01];
 out.grip=driver(phase,t).grip;return out;
}
root.ChainSwordMotion={sample,driver,grip:(phase,t)=>driver(phase,t)?.grip||null};
})(globalThis);
"""
    out.write_text(text.replace('@KEYS@',json.dumps([n for n in JOINTS if n!='hand'])).replace('@MARKS@',json.dumps({p:f-1 for p,f in PHASES.items()})).replace('@FRAMES@',json.dumps(data,separators=(',',':'))))
    bpy.ops.object.select_all(action='DESELECT')
    rig.select_set(True);bpy.context.view_layer.objects.active=rig
    scene.frame_set(1)
    assert hashlib.sha256(source.read_bytes()).hexdigest()==checksum
    bpy.ops.wm.save_as_mainfile(filepath=str(blend),compress=True)
    print(f'Exported 97 authored body/real held hilt samples, max IK error {grip_error:.6f} cell; canonical template: {checksum}')

if __name__=='__main__':
    args=sys.argv[sys.argv.index('--')+1:]
    run(*[Path(a).resolve() for a in args[:2]])
