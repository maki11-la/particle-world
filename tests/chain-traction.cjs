'use strict';
const A=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const P=require('../chain-sword-physics.js');
require('../chain-sword-motion.js');
const html=fs.readFileSync(require.resolve('../index.html'),'utf8');
const functions=['chainAim','startChainSword','advanceChainSword','actorStrikeCells','sweptActorContact','combatSweep','chainSwordHand','chainSwordSections','chainSwordWorld','chainSwordObstruction','chainTractionHand','releaseChainTraction','chainCanLatch','chainSwordSweepSegment','expeditionJump','chainKickTarget','chainArmKick','chainKickMark','stepChainKick','chainKick','chainKickRenderJoints','joint','chainSupportCell','chainFindSupport','chainShiftParts','chainAttachmentPose','chainTerrainHit','chainLatch','advanceChainTraction','lineClear','weaponPixels','fixedWeapon','customWeaponSprite'];
const src=functions.map(name=>{
 const start=html.indexOf('\nfunction '+name+'(')+1;A.ok(start,name);
 const line=html.slice(start,html.indexOf('\n',start));
 return line.endsWith('}')&&line.split('{').length===line.split('}').length?line:html.slice(start,html.indexOf('\n}',start)+2);
}).join('\n');
function fixture(angle,wall,owner=0,weight=8,size=1){
 const hits=[],body={id:1,cells:[1],rigid:{x:0,y:0,angle:0,weight},vx:0,vy:0};
 const c={ChainSwordPhysics:P,ChainSwordMotion:global.ChainSwordMotion,p:{x:96,y:92,w:8,h:16,dir:1},
  keys:{left:false,right:false},R:1,W:256,adventure:{chainAim:angle},cool:0,recoil:0,vy:0,pendingCharge:null,swingTrail:[],activeSwing:null,
  mass:[0,1,2,1,1,1,5],inside:(x,y)=>x>=0&&x<256&&y>=0&&y<256,
  solidAt:(x,y)=>wall(x,y),cellMaterial:()=>2,cellOwner:()=>owner,
  expeditionPlaneBounds:()=>({lo:0,hi:256}),weaponBody:id=>id===1?body:null,bodyCenter:b=>({x:b.rigid.x,y:b.rigid.y}),
  collectSweptTerrain(){},flushSweptTerrain(s){s.sweptTerrain?.clear()},expeditionTargets:()=>[],sweepRewardCache(){},actorSolidAt:(x,y)=>wall(x,y),actorLineClear:()=>true,hitEnemy(s,e,q){if(s.hitOwners.has(e.id))return false;s.hitOwners.add(e.id);e.hp-=10;hits.push({enemy:e.id,q,name:s.v?.name});return true;},
  startJump(){c.vy=-3.8},expeditionBurst(){},feelNotice(){},syncExpeditionLauncher(){},chargeUI(){},swingSound(){},impact(...q){hits.push(q)},
  expeditionBodyImpulse(b,x,y,jx,jy){hits.push({jx,jy});b.vx+=jx/weight;b.vy+=jy/weight},
  smooth01:t=>t*t*(3-2*t),adventureIdlePose:()=>({angle:-.38}),grip:()=>({x:100,y:100}),
  posePoint:(s,k,pose,o)=>o};
 vm.createContext(c);
 const palette=html.match(/const weaponPalette=([^;]+);/)[1];
 vm.runInContext('const weaponPalette='+palette+';const chainSwordCuts=[7,10,14,17,21,24],chainSwordGap=5.4,chainSwordTicks={wind:5,uncoil:6,sweep:12,reseat:6},chainSwordPhases=["wind","uncoil","sweep","reseat"];'+src,c);
 const v=c.fixedWeapon('chain','sword','edge',7,16,8,55);v.special='chain';v.chainSize=size;c.customWeaponSprite(v);
 Object.assign(c,{battle:{},effectiveTool:()=>v,gamePaused:false,dash:0,counterActive:()=>false,riseForAction:()=>true,wallJump:()=>false,standUp:()=>true,tick:0,playerStun:0,grounded:()=>true,xrem:0,document:{getElementById:()=>({})},posePoint:(s,k,pose,o)=>({x:o.x+s.dir*(k.lx*Math.cos(pose.angle)-k.ly*Math.sin(pose.angle))*(pose.scaleX??1),y:o.y+(k.lx*Math.sin(pose.angle)+k.ly*Math.cos(pose.angle))*(pose.scaleY??1)})});
 return {c,hits,body};
}
// same production entry for every attack
function strike(F,aim=true){const {c}=F;A.ok(c.startChainSword(aim?c.chainAim():null));return c.activeSwing;}
function tick(F,s,n=70){const {c}=F;for(let i=0;i<n&&c.activeSwing&&!s.chainSword.anchor;i++)c.advanceChainSword(s);}


{
 const F=fixture(0,()=>false),{c}=F,s=strike(F);
 s.chainSword.phase='uncoil';
 A.equal(c.chainCanLatch(s,2,160,100,.8),false,'inner section cannot latch');
 A.equal(c.chainCanLatch(s,3,160,100,.1),false,'early compact swing cannot latch');
 A.equal(c.chainCanLatch(s,4,117,100,.8),false,'near body cannot latch even with the tip');
 A.equal(c.chainCanLatch(s,3,160,100,.8),true,'outer two sections can latch');
 A.equal(c.chainCanLatch(s,4,160,100,.8),true);
 A.equal(c.chainTerrainHit(s,{segment:1,x:160,y:100,i:25760},{spread:.8},2,1,0),false,'inner terrain impact does not capture');
 A.equal(s.sweptTerrain.size,1,'inner hit still forwarded to material damage');
}
{
 const F=fixture(0,()=>false),{c,hits}=F,e={id:9,x:120,y:92,w:8,h:16,hp:100,vx:0,vy:0};
 c.expeditionTargets=()=>[e];const s=strike(F);tick(F,s);
 A.equal(s.chainSword.anchor,undefined,'near enemy does not capture');
 A.ok(e.hp<100,'near enemy still takes swing damage');
 A.equal(hits.filter(q=>q.enemy===9).length,1);
}
A.equal(typeof P.cast,'undefined','there is no straight cast solver');
for(const size of [1,.72])for(let deg=-180;deg<180;deg+=15){
 const a=deg*Math.PI/180,F=fixture(a,()=>false,0,8,size),{c}=F,s=strike(F);
 A.equal(s.chainSword.phase,'wind');A.equal(s.chainSword.traction,false);
 A.equal(s.chainSword.frame.spread,0,'wound sword starts compact, not extended toward aim');
 let max=0,bend=0,projection=-Infinity,frames=0;
 for(let i=0;i<90&&c.activeSwing;i++){
  c.advanceChainSword(s);const f=s.chainSword.frame;
  if(f.phase==='sweep'||f.phase==='uncoil'){
   frames++;max=Math.max(max,...f.parts.map(p=>Math.hypot(p.end.x-f.hand.x,p.end.y-f.hand.y)));
   bend=Math.max(bend,...f.parts.slice(1).map((p,j)=>Math.abs(Math.atan2(Math.sin(p.pose.angle-f.parts[j].pose.angle),Math.cos(p.pose.angle-f.parts[j].pose.angle)))));
   projection=Math.max(projection,...f.parts.map(p=>(p.end.x-100)*Math.cos(a)+(p.end.y-100)*Math.sin(a)));
  }
 }
 A.ok(frames>=17&&bend>.35,'actual curved swing, not linear extension '+deg);
 A.ok(max>70*size&&projection>65*size,'long physical reach toward requested direction '+deg);
 A.equal(c.activeSwing,null,'empty swing settles');A.equal(c.p.dir,1,'aim independent of movement');
 A.equal(c.vy,0);A.equal(c.recoil,0);A.equal(F.hits.length,0);
}
for(const size of [1,.72])for(let k=0;k<4;k++){
 const a=k*Math.PI/2,dist=Math.round(59*size),walls=[(x,y)=>x>=100+dist,(x,y)=>y>=100+dist,(x,y)=>x<=100-dist,(x,y)=>y<=100-dist];
 const F=fixture(a,walls[k],0,8,size),{c}=F,s=strike(F);tick(F,s);
 A.ok(s.chainSword.anchor,'actual swung blade contacts distant surface '+k+'/'+size);
 A.ok(s.chainSword.frame.spread>.6,'long cable deployed during swing');
 for(let i=0;i<10&&c.activeSwing;i++)c.advanceChainSword(s);
 A.ok(c.activeSwing,'remains attached');
 A.ok(c.recoil*Math.cos(a)+c.vy*Math.sin(a)>.1,'pull toward contact');
 A.equal(c.chainSwordObstruction(s,s.chainSword.frame),null,'visible blade clear of wall');
 const vel=[c.recoil,c.vy];c.releaseChainTraction();A.deepEqual([c.recoil,c.vy],vel);
}
{
 const F=fixture(0,(x,y)=>x>=137,1,8),{c,hits}=F,s=strike(F);tick(F,s);
 A.ok(s.chainSword.anchor);
 for(let i=0;i<8&&c.activeSwing;i++)c.advanceChainSword(s);
 A.ok(hits.some(q=>q.jx<0),'movable body pulled toward player');
 c.cellOwner=()=>0;c.advanceChainSword(s);A.equal(c.activeSwing,null,'owner removed');
}
{
 const F=fixture(-Math.PI/2,(x,y)=>y>=112||y<=53||x>=146,0,8,.72),{c}=F;
 c.p.y=96;c.p.x=92;const s=strike(F);tick(F,s);
 A.equal(s.chainSword.contact?.y,53,'upward swing reaches ceiling rather than winding through floor');
}
{
 const F=fixture(0,(x,y)=>x>=115),{c}=F;
 A.equal(c.startChainSword(c.chainAim()),false,'blocked initial blade cannot teleport through wall');
}
{
 const F=fixture(0,(x,y)=>x>=159),{c}=F,s=strike(F);tick(F,s);
 A.ok(s.chainSword.anchor);
 c.solidAt=(x,y)=>x>=159||x===135;
 c.advanceChainSword(s);A.equal(c.activeSwing,null,'new intervening wall releases');
}
A.equal(P.tension(20,24,8),0,'no push or pull while slack');
for(const size of [1,.72]){
 const distance=Math.round(59*size);
 const F=fixture(-Math.PI/2,(x,y)=>y<=100-distance,0,8,size),{c}=F;c.p.x=146;const s=strike(F);tick(F,s);
 A.ok(s.chainSword.anchor,'actual long-range ceiling contact');
 const initialY=c.p.y;
 let xrem=0,yrem=0,minY=initialY,maxX=c.p.x,minX=c.p.x,reeledGap=0,maxGap=0,freeMinX=Infinity,freeMaxX=-Infinity,freeMinY=Infinity,freeMaxY=-Infinity;
 // Mirror the ordinary player velocity/recoil/gravity integrator with
 // integer cell steps. Hold at the ceiling, then move in both directions.
 for(let i=0;i<480;i++){
  const dir=i<80?0:i<130?1:i<230?-1:i<280?1:0;
  c.keys.left=dir<0;c.keys.right=dir>0;
  xrem+=c.recoil;c.recoil*=.985;if(Math.abs(c.recoil)<.04)c.recoil=0;
  const mx=Math.trunc(xrem);c.p.x+=mx;xrem-=mx;
  c.vy=Math.min(4.5,c.vy+.17);
  yrem+=c.vy;const my=Math.trunc(yrem);c.p.y+=my;yrem-=my;
  if(c.p.y<=100-distance){c.p.y=101-distance;c.vy=yrem=0;}
  c.advanceChainTraction(s);
  A.ok(c.activeSwing,'stays connected at tick '+i+' size '+size);
  A.equal(c.chainSwordObstruction(s,s.chainSword.frame),null,'all visible extended links stay clear');
  const f=s.chainSword.frame,last=f.parts.at(-1),a=s.chainSword.anchor;
  if(i===79)reeledGap=f.spread;
  if(i>=80)maxGap=Math.max(maxGap,f.spread);
  if(i>=280){freeMinX=Math.min(freeMinX,c.p.x);freeMaxX=Math.max(freeMaxX,c.p.x);freeMinY=Math.min(freeMinY,c.p.y);freeMaxY=Math.max(freeMaxY,c.p.y);}
  A.ok(Math.hypot(last.start.x-a.x,last.start.y-a.y)<1e-4,'the seated section never slides off the anchor');
  for(let k=0;k<f.parts.length;k++){
   const part=f.parts[k];
   A.ok(Math.abs(Math.hypot(part.end.x-part.start.x,part.end.y-part.start.y)-P.lengths[k]*size)<1e-5,'rigid section length preserved');
   if(k)A.ok(Math.hypot(part.start.x-f.parts[k-1].end.x,part.start.y-f.parts[k-1].end.y)<=P.tractionGapCap*size+1e-5,'bounded cable gap');
  }
  minY=Math.min(minY,c.p.y);maxX=Math.max(maxX,c.p.x);minX=Math.min(minX,c.p.x);
 }
 A.ok(minY<initialY-5,'lifts off ground');A.ok(maxX-minX>15,'sideways movement while attached');
 A.ok(s.chainSword.length>s.chainSword.holdLength&&maxGap>reeledGap+.1,'movement pays out chain and visibly opens the gaps');
 A.ok(freeMaxX-freeMinX>10&&freeMaxY-freeMinY>3,'pendulum continues horizontally and vertically after input ends');
 A.ok(c.activeSwing,'still attached after 480 ticks');
 const velocity=[c.recoil,c.vy];c.grounded=()=>false;c.adventure.airJump=true;c.expeditionJump();
 A.equal(c.activeSwing,null,'jump detaches even after using air jump');
 A.deepEqual([c.recoil,c.vy],velocity,'jump release retains swing momentum');
}
// Both inputs strike first, then attach only to an actual surviving contact.
for(const aimed of [false,true]){
 const {c,hits}=fixture(0,()=>false);
 const e={id:3,x:166,y:85,w:10,h:22,hp:80,vx:0,vy:0};
 c.expeditionTargets=()=>[e];
 A.ok(c.startChainSword(aimed?c.chainAim():null));
 const s=c.activeSwing;
 for(let i=0;i<70&&c.activeSwing&&!s.chainSword.anchor;i++)c.advanceChainSword(s);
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
 const wall=(x,y)=>x>=137;
 const {c}=fixture(0,wall);
 let contactCount=0;
 c.flushSweptTerrain=s=>{contactCount+=s.sweptTerrain?.size||0;s.sweptTerrain?.clear();};
 A.ok(c.startChainSword(aimed?c.chainAim():null));
 const s=c.activeSwing;
 for(let i=0;i<70&&c.activeSwing&&!s.chainSword.anchor;i++)c.advanceChainSword(s);
 A.ok(s.chainSword.anchor&&!s.chainSword.anchor.enemy,'real terrain contact latches '+aimed);
 A.ok(contactCount>0,'material damage dispatched before attachment');
 A.equal(c.chainSwordObstruction(s,s.chainSword.frame),null,'seated blade remains outside solid');
 c.solidAt=()=>false;c.advanceChainSword(s);
 A.equal(c.activeSwing,null,'destroyed material releases unified strike');
}
console.log('PASS tip-only: 48 direction/scale curves, near and inner damage without latch, long reach, four surfaces, 480-tick payout and free pendulum, jump release, movable target');

// A real attack can latch after its damage has chipped away the first cell.
{
 const holes=new Set(),wall=(x,y)=>x>=137&&!holes.has(x+":"+y),F=fixture(0,wall),{c}=F;
 let broken;
 c.flushSweptTerrain=s=>{if(!broken&&s.chainSword.pendingLatch){const {x,y}=s.chainSword.pendingLatch;broken={x,y};holes.add(x+":"+y);}s.sweptTerrain?.clear();};
 const s=strike(F);tick(F,s);
 A.ok(broken&&s.chainSword.anchor,'small chip on the impact tick retains real support');
 A.ok(Math.hypot(s.chainSword.contact.x-broken.x,s.chainSword.contact.y-broken.y)<=3);
 A.ok(c.solidAt(s.chainSword.contact.x,s.chainSword.contact.y));
 A.equal(c.chainSwordObstruction(s,s.chainSword.frame),null,'reseated sections never pierce solid');
 // Break the replacement contact while held.
 const prev={...s.chainSword.contact};holes.add(prev.x+":"+prev.y);
 c.advanceChainSword(s);
 A.ok(c.activeSwing,'small additional collapse keeps the latch');
 A.equal(s.chainSword.anchor.reseatUsed,0,'fixed terrain regrips only after a real support loss');
 A.ok(c.solidAt(s.chainSword.contact.x,s.chainSword.contact.y));
 c.solidAt=()=>false;c.advanceChainSword(s);A.equal(c.activeSwing,null,'loss of nearby support releases');
}
{
 let face=137;const F=fixture(0,(x,y)=>x>=face),{c}=F,s=strike(F);tick(F,s);
 A.ok(s.chainSword.anchor);
 for(const depth of [2,6,6]){
  const previous={...s.chainSword.contact};face+=depth;c.advanceChainSword(s);
  A.ok(c.activeSwing,'repeated nearby recession keeps attachment');
  A.equal(s.chainSword.contact.x,face);
  A.ok(Math.hypot(s.chainSword.contact.x-previous.x,s.chainSword.contact.y-previous.y)<=10);
  A.equal(c.chainSwordObstruction(s,s.chainSword.frame),null,'regripped blade never penetrates terrain');
 }
 face+=11;c.advanceChainSword(s);
 A.equal(c.activeSwing,null,'recession outside the local radius releases');
}
// The impact itself may destroy a thick surface and expose other material.
{
 let face=137,broken=false;
 const F=fixture(0,(x,y)=>x>=face),{c}=F;
 c.cellMaterial=i=>i%256>=143?6:2;
 c.flushSweptTerrain=s=>{
  if(!broken&&s.chainSword.pendingLatch){broken=true;face=143;}
  s.sweptTerrain?.clear();
 };
 const s=strike(F);tick(F,s);
 A.ok(broken&&s.chainSword.anchor,'impact erosion regrips remaining different material');
 A.equal(s.chainSword.contact.x,143);A.equal(s.chainSword.anchor.m,6);
 A.equal(c.chainSwordObstruction(s,s.chainSword.frame),null);
 const prev={...s.chainSword.contact};
 c.advanceChainSword(s);A.deepEqual({...s.chainSword.contact},prev,'no relocation while support survives');
}
// Nearby free debris is not a fixed anchor, and blocked poses cannot regrip.
{
 const F=fixture(0,()=>false),{c}=F;
 c.solidAt=(x,y)=>y===100&&x>=104&&x<=108;
 c.cellOwner=i=>i%256===104?1:0;
 const picked=c.chainFindSupport(100,100,0,2,0,q=>q.x===105?null:{ok:true},true);
 A.equal(picked.x,106,'skip moving debris and rejected poses, use nearest valid support');
 A.equal(c.chainFindSupport(100,100,0,2,0,()=>null,true),null,'no valid physical pose releases');
}
{
 const F=fixture(0,(x,y)=>x>=137),{c}=F,s=strike(F);tick(F,s);
 c.cellMaterial=()=>6;c.advanceChainSword(s);
 A.equal(c.activeSwing,null,'unrelated material cannot replace the bond');
}
{
 const F=fixture(0,()=>false),{c,hits}=F,e={id:40,x:166,y:85,w:10,h:22,hp:100,vx:0,vy:0};
 c.expeditionTargets=()=>[e];const s=strike(F);tick(F,s);
 A.ok(s.chainSword.anchor?.enemy===e);A.equal(e.hp,90);
 A.equal(c.chainKickTarget(e),null,'no kick from long range');
 let px=0,ex=0;
 for(let i=0;i<120&&c.activeSwing;i++){
  px+=c.recoil;c.recoil*=.985;c.p.x+=Math.trunc(px);px-=Math.trunc(px);
  ex+=e.vx||0;e.vx*=.8;e.x+=Math.trunc(ex);ex-=Math.trunc(ex);
  c.advanceChainSword(s);
 }
 A.equal(e.hp,80,'only one additional kick hit when reeling close');
 A.equal(c.activeSwing,null,'kick releases enemy after hit');
 A.ok(c.adventure.chainKick,'follow-up kick has a body pose');
 const k=c.adventure.chainKick,pose=()=>({hip:{x:c.p.x+4,y:c.p.y+11},front:{x:c.p.x+7,y:c.p.y+15},dir:c.p.dir});
 const q=c.chainKickRenderJoints(pose(),k),h=hits.find(q=>q.name==='節剣・追撃キック');
 A.ok(Math.hypot(q.frontToe.x-h.q.x,q.frontToe.y-h.q.y)<1e-6,'actual foot endpoint coincides with kick contact');
 c.tick=k.until;const resting=pose(),rest=c.chainKickRenderJoints(pose(),k);
 A.equal(rest.front.x,resting.front.x,'kick leg returns to ordinary pose');A.equal(rest.front.y,resting.front.y);
 A.equal(hits.filter(q=>q.name==='節剣・追撃キック').length,1);
 A.ok(c.cool>=14);
 A.equal(c.chainKick(s,e,{origin:{x:c.p.x,y:c.p.y},x:e.x,y:e.y,ux:1,uy:0,reach:2}),false,'no repeated stale kick');
}
{
 const F=fixture(0,()=>false),{c}=F,e={id:41,x:104,y:95,w:8,h:16,hp:100};
 c.expeditionTargets=()=>[e];A.ok(c.chainKickTarget(e),'within foot reach');
 c.actorLineClear=()=>false;A.equal(c.chainKickTarget(e),null,'wall blocks kick');
}
console.log('PASS partial collapse: repeated local regrips, mixed material, blocked poses, full break, material mismatch; one real close-range kick with release and cooldown');

// A real hit arms a window that outlives detaching and ordinary jump movement.
for(const elapsed of [90,180]){
 const F=fixture(0,()=>false),{c,hits}=F,e={id:42,x:166,y:85,w:10,h:22,hp:100};
 c.expeditionTargets=()=>[e];const s=strike(F);tick(F,s);
 A.ok(s.chainSword.anchor?.enemy===e);
 A.ok(c.chainKickMark(e),'real swing marks enemy');
 c.grounded=()=>false;c.expeditionJump();
 A.equal(c.activeSwing,null,'jump detaches');
 A.ok(c.adventure.airJump,'enemy detachment allows air jump');
 A.equal(c.vy,-3.45);
 c.tick=elapsed;c.stepChainKick();A.equal(e.hp,90,'no remote kick');
 c.p.x=e.x-10;c.actorLineClear=()=>false;c.stepChainKick();A.equal(e.hp,90,'wall blocks follow-up');
 c.actorLineClear=()=>true;c.stepChainKick();
 A.equal(e.hp,elapsed<180?80:90,'only close airborne contact within window hits');
 c.stepChainKick();A.equal(hits.filter(q=>q.name==='節剣・追撃キック').length,elapsed<180?1:0,'consumed or expired mark cannot repeat');
}
{
 const F=fixture(0,()=>false),{c}=F,e={id:43,x:120,y:92,w:8,h:16,hp:100};
 c.expeditionTargets=()=>[e];const s=strike(F);tick(F,s);
 A.ok(c.chainKickMark(e),'non-latching chain hit also arms kick');
 c.tick=50;c.p.x=e.x-10;c.stepChainKick();A.equal(e.hp,90,'grounded detached approach does not consume aerial kick');
 c.grounded=()=>false;c.stepChainKick();A.equal(e.hp,80);
 A.equal(c.adventure.chainKickReady.size,0);
}
console.log('PASS chain hit: three-second aerial kick window, jump detach and boost, non-latch hit, no remote/wall/repeat/expired kick');
