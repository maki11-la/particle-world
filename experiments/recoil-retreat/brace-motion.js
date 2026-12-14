// ART-002: visual-only adaptation of the original ART-001 Blender poses.
// This function is inserted only into an explicitly opted-in trial frame.
function createBraceMotion(data){
 'use strict';
 const names=['pelvis','chest','head','shoulder_l','shoulder_r','elbow_l','elbow_r','knee_l','knee_r','ankle_l','ankle_r'];
 const rows=data?.clip?.poses;
 if(data?.schema!=='visual-markers-v1'||data.clip.name!=='Brace Retreat'||data.clip.fps!==60||
    !Array.isArray(rows)||rows.length!==32||!rows.every(({frame,joints},i)=>frame===i+1&&
      names.every(k=>Array.isArray(joints?.[k])&&joints[k].length===2&&joints[k].every(Number.isFinite))))return null;
 const marks=new Map(data.clip.phases.map(({name,frame})=>[name,frame]));
 const first=marks.get('CONTACT visual reference'),land=marks.get('LOWER FOOT planted'),finish=marks.get('SETTLE');
 if(first!==7||land!==18||finish!==26)return null;
 const baseline=rows[0].joints;
 const clamp=(v,n)=>Math.max(-n,Math.min(n,v));
 const lerp=(a,b,t)=>a+(b-a)*t;
 let track=null,last={phase:'stock'};
 function raw(row,n,axis){return n==='feet'?(row.ankle_l[axis]+row.ankle_r[axis])*.5:row[n][axis];}
 function draw(q){
  const now=activeSwing,eligible=track&&R===1&&adventure?.room==='factory'&&q.v?.special==='boost'&&
   q.dir===track.dir&&!battle.result&&!playerStun&&!dash&&!keys.left&&!keys.right&&!keys.dash&&!adventure.traverse&&
   !counterActive()&&!(adventure.parryUntil>tick)&&vy>=0&&(!now||track.swing===now);
  if(!eligible){track=null;last={phase:'stock'};return drawCharacter(q);}
  const age=tick-track.tick,foot=p.y+p.h,on=grounded();
  if(track.landed===null&&on&&foot>=track.foot+2&&track.dir*(p.x-track.x)<0)track.landed=tick;
  const elapsed=track.landed===null?null:tick-track.landed;
  if((elapsed===null&&age>30)||(elapsed!==null&&(elapsed>8||!on))){
   track=null;last={phase:'stock'};return drawCharacter(q);
  }
  // Never show a landed drawing because an art timer elapsed. Only the
  // real lower support can release the landing frames.
  const frame=elapsed===null?Math.min(land-1,first+age*.84):Math.min(finish,land+elapsed);
  const lo=Math.floor(frame),hi=Math.ceil(frame),fraction=frame-lo,weight=elapsed===null?1:Math.max(0,1-elapsed/9);
  const delta=(a,b,axis)=>(
   lerp(raw(rows[lo-1].joints,a,axis)-raw(rows[lo-1].joints,b,axis),
        raw(rows[hi-1].joints,a,axis)-raw(rows[hi-1].joints,b,axis),fraction)-
   (raw(baseline,a,axis)-raw(baseline,b,axis)));
  const adapt=(pt,n,relative='pelvis',xMax=2,yMax=1.5)=>({
   x:pt.x+q.dir*clamp(delta(n,relative,0)*14,xMax)*weight,
   y:pt.y-clamp(delta(n,relative,1)*14,yMax)*weight
  });
  const arm=q.armShoulder||q.shoulder,rearArm=q.rearShoulder||{x:q.shoulder.x-q.dir,y:q.shoulder.y+.3};
  const frontHip=q.frontHip||q.hip,backHip=q.backHip||q.hip;
  // Copy render joints only. Keep stock feet, both hands, held-weapon
  // transform, swing object and every footprint coordinate untouched.
  const body={...q,
   hip:adapt(q.hip,'pelvis','feet',.6,1.25),
   shoulder:adapt(q.shoulder,'chest'),
   head:adapt(q.head,'head'),
   frontKnee:adapt(q.frontKnee||joint(frontHip,q.front,q.dir,-.8),'knee_l','ankle_l'),
   backKnee:adapt(q.backKnee||joint(backHip,q.back,q.dir,-.9),'knee_r','ankle_r'),
   armShoulder:adapt(arm,'shoulder_l'),
   rearShoulder:adapt(rearArm,'shoulder_r'),
   elbow:adapt(q.elbow||joint(arm,q.hand,q.dir,1),'elbow_l','wrist_l',2,1.65),
   rearElbow:adapt(q.rearElbow||joint(rearArm,q.other,q.dir,-1),'elbow_r','wrist_r',2,1.65)
  };
  last={phase:elapsed===null?(age===0?'contact':'recoil'):'landed',frame,contactTick:track.tick,landTick:track.landed,foot,rootX:p.x,on};
  return drawCharacter(body);
 }
 return {
  supportedContact(s){track={swing:s,tick,foot:p.y+p.h,x:p.x,dir:s.dir,landed:null};},
  draw,
  read(){return last;}
 };
}
