import bpy,sys,json,math
from mathutils import Vector
source=sys.argv[sys.argv.index('--')+1]
rig=bpy.data.objects['Shared 2D Display Rig']
scene=bpy.context.scene
clips=json.load(open(source,encoding='utf-8'))['clips']
assert len(rig.animation_data.nla_tracks)==len(clips)
max_error=0
for i,clip in enumerate(clips):
    track=rig.animation_data.nla_tracks[i]
    strip=track.strips[0]
    start=1+i*120
    assert strip.frame_start==start,(strip.frame_start,start)
    for sample in clip['poses']:
        sub=(sample['frame']-clip['poses'][0]['frame'])*30/clip['fps']+start
        scene.frame_set(math.floor(sub),subframe=sub%1)
        for j,v in sample['joints'].items():
            if j not in rig.pose.bones: continue
            error=(rig.pose.bones[j].head-Vector((v[0],0,v[1]))).length
            max_error=max(max_error,error)
            assert error<1e-4,(i,j,sub,error)
print('Evaluated two authored actions; projected marker maximum error',max_error)
