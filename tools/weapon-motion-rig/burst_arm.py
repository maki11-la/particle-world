"""Original fictional Burst Arm silhouettes; generate X/Z authoring keys.

python3 burst_arm.py Poses.json
"""
from pathlib import Path
import json
import sys

# Player-centered screen coordinates. Time is an authoring ruler only.
# The gameplay controller decides when actual contact or pursuit occurs.
KNOTS=(0,.23,.41,.58,.80,1)
# Each key: pelvis / chest / head / front foot / back foot /
# near elbow / far elbow / free hand / tool axis point (reference only).
POSES={
 'strike':[
  [(-.1,11),(0,6.3),(0,3),(3.3,15.1),(-3.2,15.1),(1.8,7.5),(-1.9,7.8),(.6,9),(2.6,8.4)],
  [(-1.8,12.3),(-2.4,8.0),(-2.6,5.1),(3.6,15.1),(-3.7,15.1),(-3.8,7.1),(-2.3,8.8),(0,8.4),(-4.2,5.4)],
  [(-1.2,12.2),(-2.1,7.5),(-2.0,4.2),(3.7,15.1),(-3.7,15.1),(-1.9,6.2),(-1.2,8.0),(1.8,8.2),(-1.8,5.2)],
  [(1.3,12.0),(3.5,7.3),(4.5,4.8),(3.7,15.1),(-3.7,15.1),(4.5,8.2),(1.2,8.1),(2.1,6.3),(7.1,8.7)],
  [(2.3,11.9),(3.0,7.7),(4.0,5.2),(3.7,15.1),(-3.7,15.1),(3.2,9.2),(.3,8.4),(1.0,7.1),(6.3,10.2)],
  [(.4,11.6),(.9,7.1),(1.4,4.1),(3.3,15.1),(-3.2,15.1),(1.9,9.2),(-1.8,8.3),(.9,8.7),(2.8,8.5)],
 ],
 'pursuit':[
  [(.4,11.6),(.9,7.1),(1.4,4.1),(3.3,15.1),(-3.2,15.1),(1.9,9.2),(-1.8,8.3),(.9,8.7),(2.8,8.5)],
  [(.1,11.8),(3.7,9.7),(5.5,7.5),(4.6,13.1),(-5.5,15.1),(.7,10.9),(2.6,8.5),(4.3,8.0),(1.8,11.2)],
  [(.7,12.3),(4.2,9.1),(5.8,7.0),(5.4,15.1),(-4.6,13.4),(1.5,10.8),(2.8,8.4),(4.8,7.0),(2.2,10.5)],
  [(1.1,11.4),(4.1,8.5),(5.9,6.5),(-2.6,14.2),(3.5,15.1),(2.8,9.5),(1.9,9.1),(3.3,7.7),(3.2,9.1)],
  [(1.3,12.1),(3.5,8.9),(4.8,6.0),(3.8,13.1),(-3.5,15.1),(2.1,10.1),(1.6,8.3),(3.5,7.4),(2.4,10.8)],
  [(1.0,12.1),(2.2,8.6),(2.9,5.8),(4.1,15.1),(-3.4,15.1),(1.0,9.7),(1.4,7.1),(3.2,6.6),(2.2,9.2)],
 ],
 'followup':[
  [(1.0,12.1),(2.2,8.6),(2.9,5.8),(4.1,15.1),(-3.4,15.1),(1.0,9.7),(1.4,7.1),(3.2,6.6),(2.2,9.2)],
  [(-1.4,13.0),(-1.3,10.2),(-1.4,7.1),(4.2,15.1),(-3.9,15.1),(-4.0,10.7),(1.4,8.7),(2.5,6.9),(-3.8,12.5)],
  [(-.6,12.4),(-.4,9.1),(.0,5.7),(4.2,15.1),(-3.9,15.1),(-3.3,9.8),(1.3,7.4),(3.0,7.0),(-1.9,11.0)],
  [(1.7,10.6),(2.9,5.2),(3.0,1.7),(4.2,15.1),(-3.9,15.1),(2.5,5.8),(.6,7.0),(1.8,7.8),(6.5,4.1)],
  [(2.1,10.3),(3.4,5.1),(3.6,1.9),(4.2,15.1),(-3.9,15.1),(2.8,4.4),(.0,7.4),(1.8,8.3),(5.8,2.4)],
  [(1.1,11.3),(1.9,6.5),(2.5,3.6),(3.8,15.1),(-3.5,15.1),(2.0,7.3),(-.4,8.5),(1.3,8.7),(3.7,6.5)],
 ],
 'recover':[
  [(1.1,11.3),(1.9,6.5),(2.5,3.6),(3.8,15.1),(-3.5,15.1),(2.0,7.3),(-.4,8.5),(1.3,8.7),(3.7,6.5)],
  [(1.2,12.1),(1.5,7.5),(2.0,4.2),(3.7,15.1),(-3.5,15.1),(1.8,8.6),(-.7,8.9),(1.0,9.4),(3.1,7.4)],
  [(.7,12.0),(.6,7.7),(1.1,4.8),(3.6,15.1),(-3.4,15.1),(1.1,9.0),(-1.3,8.9),(.7,9.2),(2.6,8.1)],
  [(.2,11.7),(.2,7.1),(.3,4.2),(3.5,15.1),(-3.3,15.1),(1.3,8.7),(-1.6,8.4),(.5,8.9),(2.6,8.3)],
  [(.0,11.3),(.1,6.7),(.1,3.6),(3.4,15.1),(-3.2,15.1),(1.6,7.9),(-1.8,8.0),(.5,8.8),(2.6,8.4)],
  [(-.1,11),(0,6.3),(0,3),(3.3,15.1),(-3.2,15.1),(1.8,7.5),(-1.9,7.8),(.6,9),(2.6,8.4)],
 ]
}

def joint_data(row):
    hip,chest,head,front,back,elbow,rear,other,arm=row
    def plus(v,x,y):return (v[0]+x,v[1]+y)
    def knee(a,b,arch):return ((a[0]+b[0])*.5+arch,(a[1]+b[1])*.5-.4)
    fh,bh=plus(hip,.41,.06),plus(hip,-.50,.16)
    return dict(pelvis=hip,chest=chest,head=head,shoulder_front=plus(chest,.61,.24),
        elbow_front=elbow,hand_front=arm,shoulder_rear=plus(chest,-1.14,.38),elbow_rear=rear,hand_rear=other,
        hip_front=fh,knee_front=knee(fh,front,1.08),ankle_front=front,toe_front=plus(front,1.06,0),
        hip_rear=bh,knee_rear=knee(bh,back,.65),ankle_rear=back,toe_rear=plus(back,1.02,0),
        tool_pivot=arm,tool_tip=plus(arm,6.0,0))

def interpolate(keys,t):
    i=next((i for i,v in enumerate(KNOTS[1:]) if t<=v),4)
    a,b=keys[i],keys[i+1]
    w=(t-KNOTS[i])/(KNOTS[i+1]-KNOTS[i])
    w=w*w*(3-2*w)
    return [(ax+(bx-ax)*w,ay+(by-ay)*w) for (ax,ay),(bx,by) in zip(a,b)]

def create(base):
    samples=[];markers={}
    for phase,keys in POSES.items():
        markers[phase]=len(samples)+1
        for step in range(25):
            t=step/24
            joints={k:[x,16-y] for k,(x,y) in joint_data(interpolate(keys,t)).items()}
            samples.append(dict(frame=len(samples)+1,phase=phase,t=t,joints=joints,bounds=None,enemy=[13,0,6,16]))
    markers['contact_1']=markers['strike']+14
    markers['contact_2']=markers['followup']+14
    return dict(schema='pw-side-rig-v1',source=base,fps=60,coordinate='game cells, x right, y up',
        provenance='Original in-game fictional Burst Arm poses; keyframes created for Particle World, not copied from Riot footage; tool/target preview guide are visual stand-ins, not hit evidence',
        markers=markers,samples=samples)

if __name__=='__main__':
    Path(sys.argv[1]).write_text(json.dumps(create(sys.argv[2]),indent=2)+'\n')
