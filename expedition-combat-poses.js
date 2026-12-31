/* Read the existing attack, never schedule one. Model and contact poses stay unchanged. */
(function(root){
'use strict';
const clamp=x=>Math.max(0,Math.min(1,x));
const ease=x=>{x=clamp(x);return x*x*(3-2*x);};
const bell=(u,at,r)=>ease(1-Math.abs(u-at)/r);
function shape(q,k){
 const s=k.swing,v=q.v,counter=k.counter,guard=k.guard,charge=k.charge;
 if(!s&&!counter&&!guard&&charge<0)return q;
 const {dir}=q,heavy=v?.special==='boost'||v?.kind==='hammer'&&!v.special;
 const authored=!!s?.authored;
 let pin=0,tx=0,ty=0,hx=0,hy=0,elbow=0,brace=0;
 if(counter){
  // Spring from the existing low guard, then settle over the same
  // foreground supports. The impact still belongs to the real parry.
  const t=k.tick-counter.start,hit=bell(t,2,3),settle=bell(t,7,6);
  const lift=v?.special==='gravity'||v?.special==='chain',pull=v?.special==='harpoon';
  const dirLoad=pull?-1:1;
  tx=dirLoad*(heavy?1.65:1.1)*hit-(pull?.56:.40)*settle;
  ty=(heavy?1.70:.68)*hit+(lift?-.9:.62)*settle;
  hx=.57*tx;hy=.57*ty;elbow=-1.35*hit+.44*settle;
  pin=ease(1-t/14);brace=.7;
 }else if(s){
  const u=clamp(s.age/Math.max(1,s.duration)),ready=s.prepAge<s.prep;
  if(s.recover){
   const w=ease(s.recover/Math.max(1,s.recoverTotal||s.recover));
   tx=(heavy?.59:.34)*w;ty=(heavy?1.38:.38)*w;hx=-.18*w;hy=ty*.71;
   elbow=.55*w;pin=w;brace=heavy?.8:.20;
  }else if(ready){
   const w=ease(s.prepAge/Math.max(1,s.prep));
   tx=-(heavy?1.35:.70)*w;ty=(heavy?1.28:.48)*w;
   hx=-(heavy?1.0:.58)*w;hy=heavy?-.25*w:.23*w;
   elbow=-(heavy?1.38:.66)*w;pin=w;brace=heavy?1:.35;
  }else if(authored){
   // The source keyframes and blade are untouched. The torso starts
   // tucked, leads the contact, and rides out the return.
   const drawBack=bell(u,.085,.15),contact=k.striking?bell(u,.36,.28):0,follow=bell(u,.58,.29);
   tx=-.59*drawBack+.77*contact+.50*follow;
   ty=.66*drawBack-.46*contact+.37*follow;
   hx=-.53*drawBack+.58*contact;hy=ty*.45;
   elbow=-.52*drawBack+.51*follow;pin=0;
  }else{
   const coil=bell(u,0,.38),drive=bell(u,.58,.53),follow=ease((u-.54)/.46);
   tx=-(heavy?1.35:.70)*coil+(heavy?1.65:.92)*drive+.59*follow;
   ty=(heavy?1.28:.48)*coil+(heavy?2.16:.46)*drive+(heavy?1.38:.38)*follow;
   hx=-.96*coil+.67*drive;hy=ty*.58;
   elbow=-1.38*coil+.71*drive+.55*follow;
   if(s.hit){ty+=(heavy?.64:.22)*drive;elbow+=.44*drive;}
   pin=1;brace=heavy?1:.35;
  }
 }else if(guard){
  tx=-.72;ty=1.20;hx=-.57;hy=.75;elbow=-.79;pin=.94;brace=.76;
 }else{
  const w=ease(charge/60);
  tx=-(heavy?1.49:.83)*w;ty=(heavy?1.8:.95)*w;
  hx=-(heavy?1.02:.45)*w;hy=.66*w;
  elbow=-(heavy?1.1:.55)*w;pin=w;brace=heavy?.92:.32;
 }
 // The grip stays on the collision pose. Only the torso/feet respond
 // to the actual impulse recorded by the hammer, not a preset jump clip.
 if(s?.boostReaction){
  const r=s.boostReaction,w=ease(1-(k.tick-r.tick)/8);
  tx+=r.x*dir*.52*w;ty+=r.y*.39*w;
  hx+=r.x*dir*.22*w;hy+=r.y*.22*w;
  elbow+=r.x*dir*.20*w;pin*=1-w*.45;
 }
 const scale=k.reduced?.64:1,R=k.R;
 const move=(p,x,y)=>({x:p.x+x*R*dir*scale,y:p.y+y*R*scale});
 const lower=k.ground?1:.66,hip=move(q.hip,tx*.53,ty*lower),shoulder=move(q.shoulder,tx,ty*lower),head=move(q.head,tx+hx,(ty+hy)*lower);
 const end=(foot,front)=>{
  // Keep grounded feet at a consistent stance relative to player motion,
  // but never plant on air or invent a support across a hole.
  if(!k.ground||!pin)return foot;
  const side=front?2.65+brace*1.16:-2.5-brace*1.30;
  const target=k.x+(3.5+dir*side)*R;
  const x=foot.x+(target-foot.x)*pin,y=k.y+k.height-.9*R;
  return k.support(Math.floor(x),Math.floor(k.y+k.height))?{x,y}:foot;
 };
 const front=end(q.front,true),back=end(q.back,false);
 const linked=(p,a,b,nA,nB,ratio)=>p&&({
  x:p.x+(nA.x-a.x)*(1-ratio)+(nB.x-b.x)*ratio,
  y:p.y+(nA.y-a.y)*(1-ratio)+(nB.y-b.y)*ratio,
 });
 const arm=q.armShoulder||q.shoulder,rear=q.rearShoulder||q.shoulder;
 const armShoulder=move(arm,tx,ty*lower),rearShoulder=move(rear,tx*.87,ty*lower);
 const frontHip=linked(q.frontHip,q.hip,q.hip,hip,hip,0),backHip=linked(q.backHip,q.hip,q.hip,hip,hip,0);
 const frontKnee=linked(q.frontKnee,q.frontHip||q.hip,q.front,frontHip||hip,front,.53);
 const backKnee=linked(q.backKnee,q.backHip||q.hip,q.back,backHip||hip,back,.54);
 const oldElbow=q.elbow||k.joint(arm,q.hand,dir,1);
 const oldRear=q.rearElbow||k.joint(rear,q.other,dir,-1);
 return {...q,hip,shoulder,head,front,back,frontHip,backHip,frontKnee,backKnee,armShoulder,rearShoulder,
  frontToe:linked(q.frontToe,q.front,q.front,front,front,0),
  backToe:linked(q.backToe,q.back,q.back,back,back,0),
  elbow:move(linked(oldElbow,arm,q.hand,armShoulder,q.hand,.62),elbow,elbow*.57),
  rearElbow:move(linked(oldRear,rear,q.other,rearShoulder,q.other,.61),-elbow*.42,elbow*.3)};
}
root.ExpeditionCombatPoses={shape};
})(window);
