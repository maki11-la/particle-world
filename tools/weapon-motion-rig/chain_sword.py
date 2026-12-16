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
# Body study (not blade keyframes): lower into the rear leg; open the chest
# with the front foot braced, then drive low across it. The rear arm
# counterbalances and the low forward posture remains briefly on return.
# The last item (the wrist/physics driver) is preserved separately below.
REST=[(0,11.2),(0,6.1),(0,2.9),(2.6,15.1),(-2.4,15.1),(1.3,7.2),(-1.8,8),(.7,8.2)]
LOW=[(-2.5,12.75),(-3.1,9.5),(-2.0,6.5),(4.3,15.1),(-4.9,15.1),(-4.35,6.9),(-1.7,8.9),(.4,8.1)]
OPEN=[(-.55,12.8),(1.9,8.9),(3.15,5.8),(4.65,15.1),(-4.9,15.1),(3.1,6.55),(-.4,8.25),(-2.4,7.6)]
HIT=[(2.65,12.9),(4.75,10.05),(6.25,7.65),(4.65,15.1),(-4.9,15.1),(5.05,9.15),(2.15,8.2),(-.25,6.65)]
HOLD=[(2.25,12.75),(4.05,9.75),(5.2,7.25),(4.65,15.1),(-4.9,15.1),(4.05,9.55),(1.6,8.4),(-.4,7.15)]
BODY_KEYS={
 'wind':[(0,REST),(24,LOW)],
 'uncoil':[(0,LOW),(24,OPEN)],
 'sweep':[(0,OPEN),(14,HIT),(24,HIT)],
 'reseat':[(0,HIT),(10,HOLD),(24,REST)],
}
def body_at(phase,n):
    ks=BODY_KEYS[phase]
    (i,a),(j,b)=next((a,b) for a,b in zip(ks,ks[1:]) if n<=b[0])
    u=(n-i)/(j-i);w=u*u*(3-2*u)
    return [(x+(u-x)*w,y+(v-y)*w) for (x,y),(u,v) in zip(a,b)]

samples=[];markers={}
for phase, (a,b) in KEYS.items():
    markers[phase]=len(samples)+1
    for n in range(25):
        t=n/24; w=t*t*(3-2*t)
        lerp=lambda x,y:x+(y-x)*w
        body=body_at(phase,n)+[tuple(lerp(x,y) for x,y in zip(a[0][-1],b[0][-1]))]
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
    provenance='Original fictional Chain Sword body pose study; editable body and representative blade preview. The game obtains the blade path from physics, not these keys.',markers=markers,samples=samples),indent=2)+'\n')
