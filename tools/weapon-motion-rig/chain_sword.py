"""One straight sword that unfolds into five connected sections."""
import json, math, sys
from pathlib import Path
from burst_arm import joint_data
R=[(-.5,11.3),(.2,6.8),(.5,3.3),(3.4,15.1),(-3.5,15.1),(2.2,8),(-1,8),(1.3,8),(4.4,7.6)]
W=[(-2.1,11.9),(-2.8,7.4),(-2.8,4.0),(3.7,15.1),(-4.6,15.1),(-4.2,5.9),(-1.6,8.6),(1.4,7.1),(-2,4.8)]
U=[(.4,11.4),(1.7,6.7),(2.4,3.5),(3.7,15.1),(-4.6,15.1),(2.7,5.1),(.1,7.9),(3.4,6.6),(4.7,4.9)]
S=[(1.7,12.1),(3.8,8.6),(5.1,5.8),(3.7,15.1),(-4.6,15.1),(4.9,9.9),(1.4,9.0),(2.2,7.6),(6.4,10.3)]
# Export these from the angle and spacing of actual editable metal controls, not this program.
# tuples: body, gap in cells, first segment angle, tangent advance per section (screen-down).
KEYS={
 'wind': [(R,0,-.12,0),(W,0,-2.20,0)],
 'uncoil': [(W,0,-2.20,0),(U,6,-.78,-.17)],
 'sweep': [(U,6,-.78,-.17),(S,6,.22,.32)],
 'reseat': [(S,6,.22,.32),(R,0,-.12,0)],
}
samples=[];markers={}
for phase, (a,b) in KEYS.items():
    markers[phase]=len(samples)+1
    for n in range(25):
        t=n/24; w=t*t*(3-2*t)
        lerp=lambda x,y:x+(y-x)*w
        body=[(lerp(x,u),lerp(y,v)) for (x,y),(u,v) in zip(a[0],b[0])]
        gap,ang,bend=[lerp(x,y) for x,y in zip(a[1:],b[1:])]
        joints=joint_data(body)
        x,y=joints['hand_front']
        for i in range(5):
            dx,dy=math.cos(ang+i*bend),math.sin(ang+i*bend)
            joints[f'blade_{i}_base']=(x,y)
            x,y=x+2.1*dx,y+2.1*dy
            joints[f'blade_{i}_tip']=(x,y)
            x,y=x+gap*dx,y+gap*dy
        joints['tool_tip']=joints['blade_4_tip']
        samples.append(dict(frame=len(samples)+1,phase=phase,t=t,joints={k:[x,16-y] for k,(x,y) in joints.items()},bounds=None,enemy=None))
Path(sys.argv[1]).write_text(json.dumps(dict(schema='pw-side-rig-v1',source=sys.argv[2],fps=60,coordinate='game cells, x right, y up',
    provenance='Original fictional Chain Sword; editable body and five rigid controls with links.',markers=markers,samples=samples),indent=2)+'\n')
