"""Bake original authored side-view markers into one Blender comparison rig.

Run: blender -b -t 2 --python build_common.py -- clips.json common-motion.blend
Coordinates: x right, y up, display units normalized by each clip's author.
The clip data has no authority over movement, hitboxes or terrain.
"""
import bpy, json, math, os, sys
from mathutils import Vector

JOINTS=('pelvis','chest','head','shoulder_l','elbow_l','wrist_l','shoulder_r','elbow_r','wrist_r',
        'knee_l','ankle_l','knee_r','ankle_r')
PAIRS=(('pelvis','chest'),('chest','head'),('chest','shoulder_l'),('shoulder_l','elbow_l'),
       ('elbow_l','wrist_l'),('chest','shoulder_r'),('shoulder_r','elbow_r'),('elbow_r','wrist_r'),
       ('pelvis','knee_l'),('knee_l','ankle_l'),('pelvis','knee_r'),('knee_r','ankle_r'))
def xyz(xy):
    x,y=xy
    if not all(math.isfinite(v) for v in (x,y)): raise ValueError('finite XY required')
    return Vector((x,0,y))
inp,out=sys.argv[sys.argv.index('--')+1:]
clips=json.load(open(inp,encoding='utf-8'))['clips']
if len(clips)<2: raise ValueError('Need two distinct clips')
for clip in clips:
    frames=clip['poses']
    if len(frames)<3: raise ValueError('Need at least three authored poses')
    if sorted(set(x['frame'] for x in frames))!=[x['frame'] for x in frames]: raise ValueError('repeat frame')
    for p in frames:
        for j in JOINTS: xyz(p['joints'][j])
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.render.fps=30
arm=bpy.data.armatures.new('Original 2D Motion Reference')
rig=bpy.data.objects.new('Shared 2D Display Rig',arm); scene.collection.objects.link(rig)
rig.show_in_front=True; arm.display_type='STICK'
bpy.context.view_layer.objects.active=rig; rig.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
ref=clips[0]['poses'][0]['joints']
bones={}
def bone(name,start,end):
    b=arm.edit_bones.new(name); b.head=start
    b.tail=end if (end-start).length>1e-5 else start+Vector((0,0,.04))
    bones[name]=(b.head.copy(),b.tail.copy())
for j in JOINTS:
    pos=xyz(ref[j]);bone(j,pos,pos+Vector((0,0,.05)))
for a,z in PAIRS: bone(a+'__'+z,xyz(ref[a]),xyz(ref[z]))
bpy.ops.object.mode_set(mode='POSE')
for ix,clip in enumerate(clips):
    # On one armature, each Action drives the same channels. Keep the poses
    # disjoint on the timeline as comparison strips, not a movement loop.
    for pb in rig.pose.bones: pb.rotation_mode='QUATERNION'
    rig.animation_data_create()
    act=bpy.data.actions.new(clip['name'])
    rig.animation_data.action=act
    slot=getattr(rig.animation_data,'action_slot',None)
    if hasattr(rig.animation_data,'action_slot') and slot is None:
        slot=act.slots.new('OBJECT',rig.name)
        rig.animation_data.action_slot=slot
    for sample in clip['poses']:
        frame=int(sample['frame']); pts={n:xyz(sample['joints'][n]) for n in JOINTS}
        for name,(start,end) in bones.items():
            pb=rig.pose.bones[name]
            loc_inv=pb.bone.matrix_local.to_3x3().inverted()
            a,z=name.split('__') if '__' in name else (name,None)
            pb.location=loc_inv@(pts[a]-start)
            pb.rotation_quaternion=(1,0,0,0); pb.scale=(1,1,1)
            if z:
                delta=loc_inv@(pts[z]-pts[a])
                if delta.length>1e-5:
                    pb.rotation_quaternion=Vector((0,1,0)).rotation_difference(delta.normalized())
                pb.scale=(1,max(delta.length,1e-5)/(end-start).length,1)
            for prop in ('location','rotation_quaternion','scale'):
                pb.keyframe_insert(data_path=prop,frame=frame,group=name)
    curves=[]
    if slot is None:
        curves.extend(act.fcurves)
    else:
        for layer in act.layers:
            for action_strip in layer.strips:
                if action_strip.type=='KEYFRAME':
                    bag=action_strip.channelbag(slot)
                    if bag: curves.extend(bag.fcurves)
    for fc in curves:
        for k in fc.keyframe_points: k.interpolation='LINEAR'
    end=clip['poses'][-1]['frame'];first=clip['poses'][0]['frame']
    rig.animation_data.action=None
    track=rig.animation_data.nla_tracks.new(); track.name=clip['name']
    strip=track.strips.new(clip['name'],1,act)
    if slot is not None: strip.action_slot=slot
    strip.action_frame_start=first;strip.action_frame_end=end
    strip.scale=30/float(clip.get('fps',30)); strip.extrapolation='NOTHING'
    start=1+ix*120;strip.frame_start=start
    strip.frame_end=start+(end-first)*strip.scale
    scene.timeline_markers.new(clip['name'],frame=start)
    for phase in clip.get('phases',[]):
        scene.timeline_markers.new(phase['name'],frame=start+round((phase['frame']-first)*strip.scale))
scene.frame_start=1;scene.frame_end=max(int(s.frame_end) for t in rig.animation_data.nla_tracks for s in t.strips)
bpy.ops.object.mode_set(mode='OBJECT')
scene.frame_set(1)
rig['authority']='Visual analysis only. GAME simulation owns motion and contacts.'
rig['source_format']='Original sampled XY, consistent joint channel names, no root motion authority.'
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(out))
print('Baked',len(clips),'actions on one rig',len(JOINTS),'joints',scene.frame_end,'frames')
