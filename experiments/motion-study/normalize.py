"""Adapt the two original Blender phase exports to common display markers."""
import json,sys
from pathlib import Path

def load(p): return json.loads(Path(p).read_text())
def save(p,data): Path(p).write_text(json.dumps(data,ensure_ascii=False,separators=(',',':'))+'\n')
w,m=map(load,sys.argv[1:3])
names='pelvis chest head shoulder_l shoulder_r elbow_l elbow_r wrist_l wrist_r knee_l knee_r ankle_l ankle_r'.split()
def make(frames,xy):
    marks=lambda f:{j:xy(f['joints'][j]) for j in names}
    s=marks(frames[0]);x0=s['pelvis'][0];y0=min(s['ankle_l'][1],s['ankle_r'][1]);h=s['head'][1]-y0
    if h<.5: raise ValueError('invalid normalized height')
    return [{'frame':f['frame'],'joints':{j:[round((x-x0)/h,8),round((y-y0)/h,8)] for j,(x,y) in marks(f).items()}} for f in frames]
save(sys.argv[3],{'schema':'visual-markers-v1','axes':'x right, y up, initial head height normalized; marker poses ONLY, simulation owns root-position and collision','clips':[
 {'name':'Brace Retreat','fps':w['fps'],'phases':[{'name':n,'frame':f} for n,f in [('LOAD',4),('CONTACT visual reference',w['contact_frame']),('LOWER FOOT planted',18),('SETTLE',26)]],
  'poses':make(w['frames'],lambda j:j['xy'])},
 {'name':'Low Route','fps':m['simulationReferenceHz'],'phases':[{'name':n.upper(), 'frame':f[0]} for n,f in m['phaseFrames'].items()],
  'poses':make(m['frames'],lambda j:(j['x'],j['y']))}]})
