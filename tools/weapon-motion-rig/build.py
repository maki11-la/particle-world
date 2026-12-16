"""Build editable planar Blender controls from a real Particle World capture.

blender -b -t 2 --python tools/weapon-motion-rig/build.py -- capture.json file.blend [preview-dir]
"""
import json, math, os, sys
from pathlib import Path

import bpy
from mathutils import Vector

SCALE = .12
SOURCE_NAME = 'GAME_CAPTURE.json'
PAIRS = (
    ('pelvis', 'chest'), ('chest', 'head'),
    ('chest', 'shoulder_front'), ('shoulder_front', 'elbow_front'), ('elbow_front', 'hand_front'),
    ('chest', 'shoulder_rear'), ('shoulder_rear', 'elbow_rear'), ('elbow_rear', 'hand_rear'),
    ('pelvis', 'hip_front'), ('hip_front', 'knee_front'), ('knee_front', 'ankle_front'), ('ankle_front', 'toe_front'),
    ('pelvis', 'hip_rear'), ('hip_rear', 'knee_rear'), ('knee_rear', 'ankle_rear'), ('ankle_rear', 'toe_rear'),
)
def planar(xy):
    return (xy[0]*SCALE, 0, xy[1]*SCALE)

def collection(name):
    group=bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(group)
    return group

def move_to(obj, group):
    for existing in list(obj.users_collection):
        existing.objects.unlink(obj)
    group.objects.link(obj)

def control(name, group, editable=True, glyph='CIRCLE', color=(.16,.78,.78,1)):
    handle=bpy.data.objects.new(name,None)
    group.objects.link(handle)
    handle.empty_display_type=glyph
    handle.empty_display_size=.055
    handle.color=color
    handle.show_in_front=True
    handle.lock_location=(not editable,True,not editable)
    handle.lock_scale=(True,True,True); handle.lock_rotation=(True,True,True)
    handle.hide_select=not editable
    return handle

def variable(driver, name, node, dim):
    v=driver.variables.new()
    v.name=name;v.type='TRANSFORMS'
    target=v.targets[0];target.id=node;target.transform_type='LOC_'+dim;target.transform_space='WORLD_SPACE'

def link(a, b, group, radius, color, name=None, depth=0):
    bpy.ops.mesh.primitive_cylinder_add(vertices=8,radius=radius,depth=1)
    obj=bpy.context.object
    obj.name=name or a.name+' → '+b.name
    move_to(obj,group)
    for vert in obj.data.vertices:vert.co.z+=.5
    obj.color=color;obj.hide_select=True
    for axis, expr in ((0,'ax'), (2,'az')):
        d=obj.driver_add('location',axis).driver
        variable(d,'ax',a,'X');variable(d,'az',a,'Z');d.expression=expr
    obj.location.y=depth
    for prop,axis,expression in (
        ('rotation_euler',1,'atan2(bx-ax,bz-az)'),
        ('scale',2,'max(0.002,sqrt((bx-ax)**2+(bz-az)**2))')):
        d=obj.driver_add(prop,axis).driver
        for name,node,dim in (('ax',a,'X'),('az',a,'Z'),('bx',b,'X'),('bz',b,'Z')):
            variable(d,name,node,dim)
        d.expression=expression
    return obj

def block(name, group, location, size, color):
    bpy.ops.mesh.primitive_cube_add(size=1, location=location)
    obj=bpy.context.object;obj.name=name;move_to(obj,group)
    obj.dimensions=size;obj.color=color;obj.hide_select=True
    return obj

def set_frame_interpolation(obj):
    action=obj.animation_data.action if obj.animation_data else None
    if action:
        for fc in action.fcurves:
            for key in fc.keyframe_points:key.interpolation='LINEAR'

def label(group, name, text, x, z, size, color):
    c=bpy.data.curves.new(name,'FONT');c.body=text;c.size=size
    obj=bpy.data.objects.new(name,c);group.objects.link(obj)
    obj.location=(x,-.055,z);obj.rotation_euler=(math.pi/2,0,0);obj.color=color;obj.hide_select=True
    return obj

def preview_camera(group, data):
    coords=[p for s in data['samples'] for p in s['joints'].values()]
    x0=min(-.39,min(x for x,_ in coords)*SCALE-.35)
    x1=max(3.7,max(x for x,_ in coords)*SCALE+.35)
    z0=min(-.48,min(z for _,z in coords)*SCALE-.23)
    z1=max(2.56,max(z for _,z in coords)*SCALE+.52)
    mid,mid_z=(x0+x1)/2,(z0+z1)/2
    cam=bpy.data.cameras.new('True side projection')
    obj=bpy.data.objects.new('Side Camera',cam);group.objects.link(obj)
    obj.location=(mid,-9,mid_z)
    obj.rotation_euler=(Vector((mid,0,mid_z))-obj.location).to_track_quat('-Z','Y').to_euler()
    cam.type='ORTHO';cam.ortho_scale=max(x1-x0+.15,(z1-z0)*600/360)
    bpy.context.scene.camera=obj
    view_h=cam.ortho_scale*360/600
    return obj,mid-cam.ortho_scale/2+.20,mid_z+view_h/2,mid_z-view_h/2

def build(data):
    assert data['schema']=='pw-side-rig-v1'
    samples=data['samples']
    keys=tuple(samples[0]['joints'])
    assert all(tuple(s['joints'])==keys for s in samples)
    assert all(math.isfinite(v) for s in samples for xy in s['joints'].values() for v in xy)
    assert [s['frame'] for s in samples]==list(range(1,len(samples)+1))

    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene=bpy.context.scene
    editable=collection('01 • EDIT BODY — X/Z only')
    meshes=collection('02 • DRAW BODY — follows controls')
    guides=collection('03 • GAME TRACE — held tool and hit guides')
    stage=collection('04 • PREVIEW — fixed floor, camera and labels')
    clr={'body':(.23,.81,.84,1),'rear':(.39,.51,.68,1),
         'tool':(.96,.74,.30,1),'hit':(.98,.33,.21,1),'muted':(.32,.46,.55,1)}
    handles={}
    for key in keys:
        editable_key=not key.startswith('tool_')
        handles[key]=control(key,editable if editable_key else guides, editable_key,
            'CIRCLE' if editable_key else 'CUBE',clr['body'] if editable_key else clr['tool'])
        handles[key]['px_scale']=SCALE
    for sample in samples:
        f=sample['frame']
        for key,xy in sample['joints'].items():
            handles[key].location=planar(xy);handles[key].keyframe_insert('location',frame=f)
    for h in handles.values():set_frame_interpolation(h)
    for a,b in PAIRS:
        link(handles[a],handles[b],meshes,.037 if a in ('pelvis','chest') else .026,
            clr['rear'] if 'rear' in a or 'rear' in b else clr['body'])
    segmented='blade_0_base' in handles
    if segmented:
        for i in range(5):
            base,tip=[handles[f'blade_{i}_{point}'] for point in ('base','tip')]
            link(base,tip,meshes,.045,clr['tool'],f'Rigid metal segment {i+1}',-.054)
            if i:link(handles[f'blade_{i-1}_tip'],base,guides,.014,(.57,.68,.73,1),f'Connected joint {i}',-.034)
    else:
        link(handles['tool_pivot'],handles['tool_tip'],guides,.031,clr['tool'],'Tool axis — captured, locked',-.035)

    # Actual target box and discrete-frame contact-footprint bounds are
    # separate debug geometry, and never confused with editable hand poses.
    for name,key,radius,color,depth in [('Target','enemy',.013,clr['muted'],.075),
        ('Active contact bounds','bounds',.010,clr['hit'],.037)]:
        nodes=[control(name+' corner '+str(i+1),guides,False,'PLAIN_AXES',color) for i in range(4)]
        stripes=[link(nodes[i],nodes[(i+1)%4],guides,radius,color,name+' edge '+str(i+1),depth) for i in range(4)]
        for s in samples:
            valid=s[key] is not None
            if valid:
                a,b,c,d=s[key]
                if key=='enemy':c+=a;d+=b
                for p,xy in zip(nodes,[(a,b),(c,b),(c,d),(a,d)]):
                    p.location=planar(xy);p.keyframe_insert('location',frame=s['frame'])
            for edge in stripes:
                edge.hide_render=not valid;edge.hide_viewport=not valid
                edge.keyframe_insert('hide_render',frame=s['frame'])
                edge.keyframe_insert('hide_viewport',frame=s['frame'])
        for p in nodes:set_frame_interpolation(p)
    cam,x0,z1,z0=preview_camera(stage,data)
    mid=cam.location.x
    block('Reference floor',stage,(mid,.065,-.020),(8,.025,.045),(.12,.33,.39,1))
    for i in range(-10,55,5):
        block('Floor unit '+str(i),stage,(i*SCALE,.048,-.068),(.014,.024,.080),clr['muted'])
    authored='Original in-game fictional Burst Arm' in data.get('provenance','')
    label(stage,'Title','PARTICLE WORLD / CHAIN SWORD DESIGN' if segmented else 'PARTICLE WORLD / BURST ARM POSE DESIGN' if authored else 'PARTICLE WORLD / MOTION WORKBENCH',x0,z1-.24,.152,(.84,.94,.93,1))
    label(stage,'Axis legend','EDITABLE X/Z BODY AND FIVE LINKED METAL SECTIONS' if segmented else 'ORIGINAL BODY KEYS   /   AXIS IS A PREVIEW GUIDE ONLY' if authored else 'BODY   /   GAME TOOL AXIS   /   ACTIVE CONTACT BOUNDS',x0,z1-.44,.092,clr['body'])
    label(stage,'Game snapshot',('EDITABLE POSE STUDY   ' if authored else 'LIVE BASELINE    ')+data['source'][:10]+'   |   '+('GAME CONTROLLER OWNS TRAVEL' if authored else '60 GAME TICKS/S'),x0,z0+.14,.110,(.57,.71,.75,1))
    for label_,f in data['markers'].items():scene.timeline_markers.new(label_.upper(),frame=f)
    text=bpy.data.texts.new(SOURCE_NAME);text.write(json.dumps(data,ensure_ascii=False,indent=2))
    scene['body_export']='X/Z controls only. Actual game hit/ground/timing trace is a locked guide.'
    scene.frame_start=1;scene.frame_end=samples[-1]['frame'];scene.render.fps=data['fps']
    scene.render.engine='BLENDER_WORKBENCH'
    scene.render.resolution_x=600;scene.render.resolution_y=360;scene.render.resolution_percentage=100
    shading=scene.display.shading
    shading.light='FLAT';shading.color_type='OBJECT';shading.show_shadows=False
    shading.show_cavity=False;shading.show_specular_highlight=False
    shading.background_type='WORLD';scene.world=bpy.data.worlds.new('Workbench background')
    scene.world.color=(.035,.055,.075);scene.render.film_transparent=False
    scene.view_settings.view_transform='Standard'
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type=='VIEW_3D':
                space=area.spaces.active
                space.region_3d.view_perspective='CAMERA';space.overlay.show_floor=False
                space.overlay.show_axis_x=False;space.overlay.show_axis_y=False
                space.clip_end=100
                space.shading.type='SOLID';space.shading.color_type='OBJECT'
    bpy.ops.object.select_all(action='DESELECT')
    handles['pelvis'].select_set(True);bpy.context.view_layer.objects.active=handles['pelvis']
    scene.frame_set(data['markers'].get('wind',data['markers'].get('strike',1)))
    return scene

if __name__=='__main__':
    args=sys.argv[sys.argv.index('--')+1:]
    src,blend=args[:2]
    data=json.loads(Path(src).read_text())
    scene=build(data)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(blend))
    if len(args)>2:
        preview=Path(args[2]).resolve();preview.mkdir(parents=True,exist_ok=True)
        scene.render.image_settings.file_format='PNG'
        for f in range(scene.frame_start,scene.frame_end+1,2):
            scene.frame_set(f);scene.render.filepath=str(preview/('%04d.png'%((f+1)//2)))
            bpy.ops.render.render(write_still=True)
