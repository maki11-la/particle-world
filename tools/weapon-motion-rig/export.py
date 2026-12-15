"""Read the edited X/Z body controls; never replace gameplay contact timing.
blender -b file.blend -t 2 --python export.py -- body-motion.json [--verify-roundtrip]
"""
import json, math, sys
from pathlib import Path

import bpy

args=sys.argv[sys.argv.index('--')+1:]
out=Path(args[0])
verify='--verify-roundtrip' in args[1:]
scene=bpy.context.scene
trace=json.loads(bpy.data.texts['GAME_CAPTURE.json'].as_string())
assert trace['schema']=='pw-side-rig-v1'
assert (scene.frame_start, scene.frame_end, scene.render.fps)==(1,len(trace['samples']),trace['fps']), 'Game timing is locked in body-only export.'
keys=[k for k in trace['samples'][0]['joints'] if not k.startswith('tool_')]
objects={k:bpy.data.objects[k] for k in keys}
max_error=0
pose=[]
for src in trace['samples']:
    scene.frame_set(src['frame'])
    row={}
    for key,obj in objects.items():
        world=obj.matrix_world.translation
        assert abs(world.y)<1e-4, f'{key} must stay on the X/Z side plane'
        scale=obj['px_scale']
        xy=[float(world.x/scale),float(world.z/scale)]
        assert all(math.isfinite(n) for n in xy)
        max_error=max(max_error,max(abs(u-v) for u,v in zip(xy,src['joints'][key])))
        row[key]=[round(v,5) for v in xy]
    pose.append({'frame':src['frame'],'joints':row})
if verify:assert max_error<.0001, f'Unedited import drift: {max_error}'
result={'schema':'pw-authored-body-v1','source':trace['source'],'fps':trace['fps'],
    'clock':'timing and game contact are not edited by this format',
    'markers':trace['markers'],'poses':pose}
out.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
print(f'Exported {len(pose)} samples from {len(keys)} editable controls; max delta vs captured pose {max_error:.8f} cell.')
