"""Verify Blender control editing, evaluated display, and body-only export."""
import hashlib, json, runpy, sys
from pathlib import Path
import bpy
from mathutils import Vector
args=sys.argv[sys.argv.index('--')+1:]
exporter=Path(args[0]).resolve();outfile=Path(args[1]).resolve()
scene=bpy.context.scene
source=bpy.data.texts['GAME_CAPTURE.json'].as_string()
trace=json.loads(source);frame=trace['markers']['contact']
scene.frame_set(frame)
pelvis=bpy.data.objects['pelvis'];tool=bpy.data.objects['tool_pivot'];line=bpy.data.objects['pelvis → chest']
side=pelvis['px_scale'];before_pose=pelvis.matrix_world.translation.copy()
before_tool=tool.matrix_world.translation.copy()
assert tool.hide_select and all(tool.lock_location),'reference axis is locked'
pelvis.location.x+=side
pelvis.keyframe_insert('location',frame=frame)
scene.frame_set(frame)
assert abs(pelvis.matrix_world.translation.x-before_pose.x-side)<.0001
assert (tool.matrix_world.translation-before_tool).length<.0001
assert abs(line.matrix_world.translation.x-pelvis.matrix_world.translation.x)<.0001,'body line follows control'
assert bpy.data.texts['GAME_CAPTURE.json'].as_string()==source
sys.argv=[str(exporter),'--',str(outfile)]
runpy.run_path(str(exporter),run_name='__main__')
body=json.loads(outfile.read_text())
assert len(body['poses'])==len(trace['samples'])
assert body['markers']==trace['markers']
src=trace['samples'][frame-1]['joints']['pelvis']
edited=body['poses'][frame-1]['joints']
assert abs(edited['pelvis'][0]-src[0]-1)<.0001
assert not any(k.startswith('tool_') for k in edited)
print('PASS controlled edit: pelvis +1 game cell; held tool trace unchanged; line updated; original timing and contacts preserved.',hashlib.sha256(source.encode()).hexdigest())
