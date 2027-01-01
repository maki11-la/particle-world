'use strict';
const A=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const P=require('../chain-sword-physics.js');
require('../chain-sword-motion.js');
const html=fs.readFileSync(require.resolve('../index.html'),'utf8');
const functions=['chainAim','chainSwordHand','chainSwordSections','chainSwordWorld','chainSwordObstruction','chainTractionHand','startChainTraction','releaseChainTraction','advanceChainTraction','lineClear','weaponPixels','fixedWeapon','customWeaponSprite'];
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
  feelNotice(){},syncExpeditionLauncher(){},swingSound(){},impact(...q){hits.push(q)},
  expeditionBodyImpulse(b,x,y,jx,jy){hits.push({jx,jy});b.vx+=jx/weight;b.vy+=jy/weight},
  smooth01:t=>t*t*(3-2*t),adventureIdlePose:()=>({angle:-.38}),grip:()=>({x:100,y:100}),
  posePoint:(s,k,pose,o)=>o};
 vm.createContext(c);
 const palette=html.match(/const weaponPalette=([^;]+);/)[1];
 vm.runInContext('const weaponPalette='+palette+';const chainSwordCuts=[7,10,14,17,21,24],chainSwordGap=5.4,chainSwordPhases=["wind","uncoil","sweep","reseat"];'+src,c);
 const v=c.fixedWeapon('chain','sword','edge',7,16,8,55);v.special='chain';c.customWeaponSprite(v);
 const aim=c.chainAim(),s={v,dir:aim.dir,aim:aim.aim,chainSword:{size,sections:c.chainSwordSections(v),worldAim:angle,age:0,directed:true,traction:true}};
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
console.log('chain traction: 48 directions/scales, four contacts, pull, release and movable body OK');
