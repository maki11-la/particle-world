'use strict';
const A=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const P=require('../chain-sword-physics.js');
require('../chain-sword-motion.js');
const html=fs.readFileSync(require.resolve('../index.html'),'utf8');
const functions=['chainAim','startChainSword','advanceChainSword','actorStrikeCells','sweptActorContact','combatSweep','chainSwordHand','chainSwordSections','chainSwordWorld','chainSwordObstruction','chainTractionHand','startChainTraction','releaseChainTraction','chainSwordSweepSegment','chainTerrainHit','chainLatch','advanceChainTraction','lineClear','weaponPixels','fixedWeapon','customWeaponSprite'];
const src=functions.map(name=>{
 const start=html.indexOf('\nfunction '+name+'(')+1;A.ok(start,name);
 const line=html.slice(start,html.indexOf('\n',start));
 return line.endsWith('}')&&line.split('{').length===line.split('}').length?line:html.slice(start,html.indexOf('\n}',start)+2);
}).join('\n');
function fixture(angle,wall,owner=0,weight=8,size=1){
 const hits=[],body={id:1,cells:[1],rigid:{x:0,y:0,angle:0,weight},vx:0,vy:0};
 const c={ChainSwordPhysics:P,ChainSwordMotion:global.ChainSwordMotion,p:{x:96,y:92,w:8,h:16,dir:1},
  R:1,W:256,adventure:{chainAim:angle},cool:0,recoil:0,vy:0,pendingCharge:null,swingTrail:[],activeSwing:null,
  mass:[0,1,2,1,1,1,5],inside:(x,y)=>x>=0&&x<256&&y>=0&&y<256,
  solidAt:(x,y)=>wall(x,y),cellMaterial:()=>2,cellOwner:()=>owner,
  expeditionPlaneBounds:()=>({lo:0,hi:256}),weaponBody:id=>id===1?body:null,bodyCenter:b=>({x:b.rigid.x,y:b.rigid.y}),
  collectSweptTerrain(){},flushSweptTerrain(s){s.sweptTerrain?.clear()},expeditionTargets:()=>[],sweepRewardCache(){},actorSolidAt:(x,y)=>wall(x,y),actorLineClear:()=>true,hitEnemy(s,e,q){if(s.hitOwners.has(e.id))return false;s.hitOwners.add(e.id);e.hp-=10;hits.push({enemy:e.id,q});return true;},
  feelNotice(){},syncExpeditionLauncher(){},chargeUI(){},swingSound(){},impact(...q){hits.push(q)},
  expeditionBodyImpulse(b,x,y,jx,jy){hits.push({jx,jy});b.vx+=jx/weight;b.vy+=jy/weight},
  smooth01:t=>t*t*(3-2*t),adventureIdlePose:()=>({angle:-.38}),grip:()=>({x:100,y:100}),
  posePoint:(s,k,pose,o)=>o};
 vm.createContext(c);
 const palette=html.match(/const weaponPalette=([^;]+);/)[1];
 vm.runInContext('const weaponPalette='+palette+';const chainSwordCuts=[7,10,14,17,21,24],chainSwordGap=5.4,chainSwordTicks={wind:5,uncoil:6,sweep:12,reseat:6},chainSwordPhases=["wind","uncoil","sweep","reseat"];'+src,c);
 const v=c.fixedWeapon('chain','sword','edge',7,16,8,55);v.special='chain';c.customWeaponSprite(v);
 Object.assign(c,{battle:{},effectiveTool:()=>v,gamePaused:false,dash:0,counterActive:()=>false,tick:0,playerStun:0,grounded:()=>true,xrem:0,document:{getElementById:()=>({})},posePoint:(s,k,pose,o)=>({x:o.x+s.dir*(k.lx*Math.cos(pose.angle)-k.ly*Math.sin(pose.angle))*(pose.scaleX??1),y:o.y+(k.lx*Math.sin(pose.angle)+k.ly*Math.cos(pose.angle))*(pose.scaleY??1)})});
 const aim=c.chainAim(),s={v,hitOwners:new Set(),dir:aim.dir,aim:aim.aim,chainSword:{size,sections:c.chainSwordSections(v),worldAim:angle,age:0,directed:true,traction:true}};
 return {c,s,hits,body};
}
const walls=[(x,y)=>x>=137,(x,y)=>y>=137,(x,y)=>x<=63,(x,y)=>y<=63];
for(const size of [1,.72]){
 for(let deg=-180;deg<180;deg+=15){
  const a=deg*Math.PI/180,F=fixture(a,()=>false,0,8,size),{c,s}=F;
  A.ok(c.startChainTraction(s));
  const frame=s.chainSword.frame,tip=frame.parts.at(-1).end;
  A.ok(Math.abs(Math.atan2(Math.sin(Math.atan2(tip.y-frame.hand.y,tip.x-frame.hand.x)-a),Math.cos(Math.atan2(tip.y-frame.hand.y,tip.x-frame.hand.x)-a)))<1e-6);
  A.equal(c.p.dir,1,'aim does not change movement facing');
  for(let i=0;i<20&&c.activeSwing;i++)c.advanceChainTraction(s);
  A.equal(c.activeSwing,null,'empty cast releases');
  A.equal(F.hits.length,0);A.equal(c.vy,0);A.equal(c.recoil,0);
 }
}
for(let k=0;k<4;k++){
 const a=k*Math.PI/2,{c,s}=fixture(a,walls[k]);
 A.ok(c.startChainTraction(s));
 for(let i=0;i<15&&!s.chainSword.anchor&&c.activeSwing;i++)c.advanceChainTraction(s);
 A.ok(s.chainSword.anchor,'actual distal hit '+k);
 for(let i=0;i<10&&c.activeSwing;i++)c.advanceChainTraction(s);
 A.ok(c.activeSwing,'remains attached');
 A.ok(c.recoil*Math.cos(a)+c.vy*Math.sin(a)>.1,'pull toward contact');
 A.equal(c.chainSwordObstruction(s,s.chainSword.frame),null,'visible sections clear solid');
 const vel=[c.recoil,c.vy];c.releaseChainTraction();A.deepEqual([c.recoil,c.vy],vel);
}
{
 const F=fixture(0,walls[0],1,8),{c,s,hits}=F;
 A.ok(c.startChainTraction(s));
 for(let i=0;i<8&&!s.chainSword.anchor;i++)c.advanceChainTraction(s);
 A.ok(s.chainSword.anchor);
 for(let i=0;i<8;i++)c.advanceChainTraction(s);
 A.ok(hits.some(q=>q.jx<0),'movable body is pulled toward player');
 A.ok(P.loadShares(8).player<P.loadShares(100).player);
 c.cellOwner=()=>0;c.advanceChainTraction(s);A.equal(c.activeSwing,null,'removed owner releases');
}
{
 const {c,s}=fixture(0,(x,y)=>x>=115);
 A.equal(c.startChainTraction(s),false,'near obstruction cannot teleport blade through wall');
}
{
 const {c,s}=fixture(0,walls[0]);
 A.ok(c.startChainTraction(s));
 for(let i=0;i<8&&!s.chainSword.anchor;i++)c.advanceChainTraction(s);
 c.solidAt=()=>false;c.advanceChainTraction(s);A.equal(c.activeSwing,null,'destroyed anchor releases');
}
A.equal(P.tension(20,24,8),0,'no push or pull while slack');
{
 const {c,s}=fixture(-Math.PI/2,(x,y)=>y<=75,0,8,.72);
 A.ok(c.startChainTraction(s));
 for(let i=0;i<12&&!s.chainSword.anchor&&c.activeSwing;i++)c.advanceChainTraction(s);
 A.ok(s.chainSword.anchor,'scaled ceiling in reach');
 const startY=c.p.y;
 for(let i=0;i<25&&c.activeSwing;i++){
  c.p.y+=c.vy;c.vy+=.17;c.advanceChainTraction(s);
 }
 A.ok(c.p.y<startY-2,'pull can overcome gravity');
}
{
 const {c,s}=fixture(Math.PI,()=>false);
 const aim=c.chainAim();
 const drive=c.chainSwordHand(s,'sweep',1);
 A.ok(Math.cos(drive.angle)*aim.dir<0,'manual reversed strike drives the actual hilt left');
 A.equal(c.p.dir,1);
}
// Long cable is specific to casting, not free-swing gaps.
A.equal(P.gapCap,5.4);
A.ok(P.castReach(1)/P.maxReach(1)>1.8);
for(const size of [1,.72]){
 const distance=Math.round((P.maxReach(size)+P.castReach(size))/2);
 const surfaces=[(x,y)=>x>=100+distance,(x,y)=>y>=100+distance,(x,y)=>x<=100-distance,(x,y)=>y<=100-distance];
 for(let k=0;k<4;k++){
  const {c,s}=fixture(k*Math.PI/2,surfaces[k],0,8,size);
  A.ok(c.startChainTraction(s));
  for(let i=0;i<20&&!s.chainSword.anchor&&c.activeSwing;i++)c.advanceChainTraction(s);
  A.ok(s.chainSword.anchor&&s.chainSword.reach>P.maxReach(size),'extended range contact '+k+'/'+size);
 }
}

for(const size of [1,.72]){
 const oldReach=P.maxReach(size),newReach=P.castReach(size);
 const distance=Math.round((oldReach+newReach)/2);
 const F=fixture(-Math.PI/2,(x,y)=>y<=100-distance,0,8,size),{c,s}=F;
 A.ok(c.startChainTraction(s));
 for(let i=0;i<20&&!s.chainSword.anchor&&c.activeSwing;i++)c.advanceChainTraction(s);
 A.ok(s.chainSword.anchor&&s.chainSword.reach>oldReach,'actual long-range ceiling contact');
 const initialY=c.p.y;
 let xrem=0,yrem=0,minY=initialY,maxX=c.p.x,minX=c.p.x;
 // Mirror the ordinary player velocity/recoil/gravity integrator with
 // integer cell steps. Hold at the ceiling, then move in both directions.
 for(let i=0;i<480;i++){
  const dir=i<80?0:i<130?1:i<230?-1:i<280?1:0;
  xrem+=dir*1.9+c.recoil;c.recoil*=.78;if(Math.abs(c.recoil)<.04)c.recoil=0;
  const mx=Math.trunc(xrem);c.p.x+=mx;xrem-=mx;
  c.vy=Math.min(4.5,c.vy+.17);
  yrem+=c.vy;const my=Math.trunc(yrem);c.p.y+=my;yrem-=my;
  if(c.p.y<=100-distance){c.p.y=101-distance;c.vy=yrem=0;}
  c.advanceChainTraction(s);
  A.ok(c.activeSwing,'stays connected at tick '+i+' size '+size);
  A.equal(c.chainSwordObstruction(s,s.chainSword.frame),null,'all visible extended links stay clear');
  const f=s.chainSword.frame,last=f.parts.at(-1),a=s.chainSword.anchor;
  A.ok(Math.hypot(last.start.x-a.x,last.start.y-a.y)<1e-4,'the seated section never slides off the anchor');
  for(let k=0;k<f.parts.length;k++){
   const part=f.parts[k];
   A.ok(Math.abs(Math.hypot(part.end.x-part.start.x,part.end.y-part.start.y)-P.lengths[k]*size)<1e-5,'rigid section length preserved');
   if(k)A.ok(Math.hypot(part.start.x-f.parts[k-1].end.x,part.start.y-f.parts[k-1].end.y)<=P.tractionGapCap*size+1e-5,'bounded cable gap');
  }
  minY=Math.min(minY,c.p.y);maxX=Math.max(maxX,c.p.x);minX=Math.min(minX,c.p.x);
 }
 A.ok(minY<initialY-5,'lifts off ground');A.ok(maxX-minX>15,'sideways movement while attached');
 A.ok(Math.abs(s.chainSword.length-s.chainSword.holdLength)<1e-6,'reel stops before collapsing blade');
 A.ok(c.p.y<initialY-5,'still suspended after 480 ticks');
 const velocity=[c.recoil,c.vy];c.releaseChainTraction();
 A.deepEqual([c.recoil,c.vy],velocity,'release retains momentum after prolonged hold');
}
{
 const {c,s}=fixture(0,(x,y)=>x>=170);
 A.ok(c.startChainTraction(s));
 for(let i=0;i<20&&!s.chainSword.anchor&&c.activeSwing;i++)c.advanceChainTraction(s);
 A.ok(s.chainSword.anchor);
 c.solidAt=(x,y)=>x>=170||x===135;
 c.advanceChainTraction(s);A.equal(c.activeSwing,null,'new intervening wall releases');
}
console.log('chain traction: 48 directions/scales, four contacts, long reach, 480-tick suspension, side movement, release and movable body OK');

// Both inputs strike first, then attach only to an actual surviving contact.
for(const aimed of [false,true]){
 const {c,hits}=fixture(0,()=>false);
 const e={id:3,x:aimed?142:125,y:91,w:9,h:18,hp:80,vx:0,vy:0};
 c.expeditionTargets=()=>[e];
 A.ok(c.startChainSword(aimed,aimed?c.chainAim():null));
 const s=c.activeSwing;
 for(let i=0;i<35&&c.activeSwing&&!s.chainSword.anchor;i++)c.advanceChainSword(s);
 A.ok(s.chainSword.anchor?.enemy===e,'attack directly latches live actor: '+aimed);
 A.equal(e.hp,70,'damage applied once before attachment');
 const contact=s.chainSword.contact.x;
 e.x+=2;c.advanceChainSword(s);
 A.ok(c.activeSwing,'attachment survives actor movement');
 A.equal(s.chainSword.contact.x,contact+2);
 A.equal(hits.filter(q=>q.enemy).length,1,'no repeated damage during hold');
 e.hp=0;c.advanceChainSword(s);A.equal(c.activeSwing,null);
}
for(const aimed of [false,true]){
 const wall=(x,y)=>x>=(aimed?146:128);
 const {c}=fixture(0,wall);
 let contactCount=0;
 c.flushSweptTerrain=s=>{contactCount+=s.sweptTerrain?.size||0;s.sweptTerrain?.clear();};
 A.ok(c.startChainSword(aimed,aimed?c.chainAim():null));
 const s=c.activeSwing;
 for(let i=0;i<35&&c.activeSwing&&!s.chainSword.anchor;i++)c.advanceChainSword(s);
 A.ok(s.chainSword.anchor&&!s.chainSword.anchor.enemy,'real terrain contact latches '+aimed);
 A.ok(contactCount>0,'material damage dispatched before attachment');
 A.equal(c.chainSwordObstruction(s,s.chainSword.frame),null,'seated blade remains outside solid');
 c.solidAt=()=>false;c.advanceChainSword(s);
 A.equal(c.activeSwing,null,'destroyed material releases unified strike');
}
console.log('unified strike: curved and aimed attacks damage and latch living targets and surviving terrain, follow target motion, and release on target loss');
