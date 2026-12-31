'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const ElenMotion=require('../elen-motion.js');
const Expedition=require('../expedition.js');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const names=['swing','swingPixels','selectSwing','weaponMotion','toolForce','readyPose',
 'boostAimable','boostAim','boostMotion','grip','posePoint','mixPose','smooth01','grounded',
 'meleeClear','meleeGuard','meleeLift','meleeFit','meleeEnemyAhead','meleeWallAhead','meleeSweepPose',
 'meleeReseat','meleeWallSample','meleeBlockedRecovery','advanceSwing','swingPose','finishSwing',
 'traceSwing','actorStrikeCells','sweptActorContact','combatSweep','adventureIdlePose',
 'weaponPixels','fixedWeapon','customWeaponSprite'];
const source=names.map(name=>{
 const start=html.indexOf('\nfunction '+name+'(')+1;assert(start,name);
 const first=html.slice(start,html.indexOf('\n',start));
 return first.endsWith('}')&&first.split('{').length===first.split('}').length?
  first:html.slice(start,html.indexOf('\n}',start)+2);
}).join('\n');
function fixture(angle,obstacle){
 const noop=()=>{},contacts=[],hits=[];
 const c={ElenMotion,Expedition,p:{x:100,y:96,w:7,h:16,dir:1},adventure:{fireUntil:0,boostAim:angle},
 battle:{},scene:'combat',heldTool:16,chargePreview:null,activeSwing:null,cool:0,tick:1,dash:0,playerStun:0,
 R:1,W:256,facility:null,comboKind:-1,comboIndex:0,swingTrail:[],swingStyles:[{aim:0,start:0,end:0}],
 enemies:[],expeditionTargets:()=>c.enemies,hitEnemy(s,e,q){s.hitOwners.add(e.id);hits.push(q);return true},
 effectiveTool:()=>c.weapon,counterActive:()=>false,actorSolidAt:obstacle||(()=>false),
 actorLineClear:()=>true,inside:()=>true,cellMaterial:()=>2,meleeSoftYield:()=>false,collectSweptTerrain:noop,
 flushSweptTerrain(){if(c.activeSwing.wallSample)contacts.push(c.activeSwing.wallSample)},
 combatTerrainContact:noop,sweepRewardCache:noop,document:{getElementById:()=>({})},
 swingSound:noop,canPlaySound:()=>false,feelNotice:noop,addContactFlash:noop,
 strongFeel:true,vy:0,recoil:0,yrem:0,hitPause:0,isFirearm:()=>false,ledgeAt:()=>false,
 onDropWindow:()=>false};
 const palette=html.match(/const weaponPalette=([^;]+);/)[1];
 vm.runInNewContext('const weaponPalette='+palette+';'+source,c);
 c.weapon=c.fixedWeapon('boost','hammer','blunt',10,25,13,95);
 c.weapon.special='boost';c.customWeaponSprite(c.weapon);
 // Do not replace production weapon geometry or pose transforms.
 return {c,contacts,hits};
}
for(let deg=-180;deg<180;deg+=15){
 const rad=deg*Math.PI/180,{c}=fixture(rad);
 const a=c.boostAim(),m=c.boostMotion(a.aim);
 assert.ok(Math.abs(Math.cos(rad)-Math.cos(a.aim)*a.dir)<1e-8);
 assert.ok(Math.abs(Math.sin(rad)-Math.sin(a.aim))<1e-8);
 const s={dir:a.dir,v:c.weapon,motion:m,directedBoost:true};
 const d=c.swingPose(s,.58),o={x:0,y:0},base=c.posePoint(s,{lx:0,ly:0},d,o);
 const tip=c.posePoint(s,{lx:20,ly:0},d,o);
 assert.ok(Math.abs((tip.x-base.x)/20-Math.cos(rad))<1e-8);
 assert.ok(Math.abs((tip.y-base.y)/20-Math.sin(rad))<1e-8);
 const step=(x,y)=>Math.abs(c.swingPose(s,y).angle-c.swingPose(s,x).angle);
 assert.ok(step(.4,.5)>step(0,.1)*3,'drive accelerates');
 assert.ok(step(.9,1)<step(.6,.7),'follow-through decelerates');
 c.swing();assert.ok(c.activeSwing,'swing starts');
 const swing=c.activeSwing,dir=swing.dir,aim=swing.aim;
 c.p.dir=-dir;c.adventure.boostAim=rad+1;
 for(let i=0;i<40&&c.activeSwing;i++){
  c.tick++;c.advanceSwing();
  if(c.activeSwing){assert.equal(c.activeSwing.dir,dir);assert.equal(c.activeSwing.aim,aim);
   assert.equal(c.activeSwing.origin.x,c.grip(dir).x);}
 }
 assert.equal(c.activeSwing,null,'recovery completes');
}
for(const [deg,solid] of [[90,(x,y)=>y>=112],[-90,(x,y)=>y<=80],[0,(x,y)=>x>=115],[180,(x,y)=>x<=92]]){
 const {c,contacts}=fixture(deg*Math.PI/180,solid);
 c.swing();
 assert.ok(c.activeSwing);
 for(let i=0;i<60&&c.activeSwing;i++){c.tick++;c.advanceSwing();}
 assert.ok(contacts.length,'real swept contact in direction '+deg);
 assert.ok(contacts.every(q=>solid(q.x,q.y)),'no contact outside material');
 assert.equal(c.activeSwing,null);
}
console.log('PASS boost hammer: 24 directions, acceleration, follow-through, locked grip, four swept solid contacts');
