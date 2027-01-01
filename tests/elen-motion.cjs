'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const ElenMotion=require('../elen-motion.js');
const M=require('../expedition.js');
const profile=M.fresh();
assert(M.selectStarterWeapon(profile,'ramStaff'));
assert.equal(M.starterWeapon(M.readSave(JSON.stringify(profile))),'ramStaff');
assert(!M.weaponKeys.includes('ramStaff'));
assert.equal(M.defs.ramStaff.tool,23);
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
for(const script of html.matchAll(/<script>([\s\S]*?)<\/script>/g))new vm.Script(script[1]);
const image=fs.readFileSync(path.join(__dirname,'../assets/elen/ram-v1.png'));
assert.equal(image.readUInt32BE(16),1152);
assert.equal(image.readUInt32BE(20),480);
// Run the shipped swing, sweep and deflection logic against a controlled
// contact surface. Stub the terrain solver and presentation only.
const names=['swing','swingPixels','selectSwing','weaponMotion','toolForce','readyPose',
 'grip','posePoint','mixPose','grounded','meleeClear','meleeGuard','meleeLift','meleeFit',
 'meleeEnemyAhead','meleeWallAhead','meleeSweepPose','meleeReseat','meleeWallSample',
 'meleeBlockedRecovery','advanceSwing','swingPose','finishSwing','traceSwing',
 'actorStrikeCells','sweptActorContact','combatSweep'];
const source=names.map(name=>{
 const start=html.indexOf('\nfunction '+name+'(')+1;assert(start,name);
 const first=html.slice(start,html.indexOf('\n',start));
 return first.endsWith('}')&&first.split('{').length===first.split('}').length?
  first:html.slice(start,html.indexOf('\n}',start)+2);
}).join('\n');
function fixture(dir,mode){
 let wall=mode==='block'||mode==='break',hits=0;
 const noop=()=>{},enemy={id:1,x:dir===1?114:90,y:95,w:3,h:15,hp:100};
 const c={ElenMotion,p:{x:100,y:96,w:7,h:16,dir},adventure:{fireUntil:0},battle:{},scene:'battle',
  heldTool:23,chargePreview:null,activeSwing:null,cool:0,tick:1,dash:0,playerStun:0,
  R:1,W:256,facility:null,comboKind:-1,comboIndex:0,swingTrail:[],swingStyles:[{aim:0}],
  enemies:mode==='miss'?[]:[enemy],expeditionTargets:()=>c.enemies,hitEnemy(s,e){s.hitOwners.add(e.id);hits++;return true},
  effectiveTool:()=>ElenMotion.tool,counterActive:()=>false,riseForAction:()=>true,actorSolidAt:(x,y)=>y>=112||wall&&(dir>0?x>=113:x<=93),
  actorLineClear:()=>true,inside:()=>true,cellMaterial:()=>2,meleeSoftYield:()=>false,collectSweptTerrain:noop,
  flushSweptTerrain(){if(c.activeSwing.wallSample&&mode==='break')wall=false},
  combatTerrainContact:noop,sweepRewardCache:noop,document:{getElementById:()=>({})},
  swingSound:noop,canPlaySound:()=>false,feelNotice:noop,addContactFlash:noop,
  strongFeel:true,vy:0,recoil:0,yrem:0,hitPause:0};
 vm.runInNewContext(source,c);c.swing();
 assert(c.activeSwing);
 const drawn=new Set();
 for(let i=0;i<80&&c.activeSwing;i++){
  const s=c.activeSwing;
  drawn.add(ElenMotion.frame(s));
  if(i<20)assert.equal(hits,0);
  c.tick++;c.advanceSwing();
 }
 assert.equal(c.activeSwing,null);
 if(mode==='block'){
  assert(drawn.has(15)&&drawn.has(17)&&!drawn.has(12));
  assert(c.recoil*dir<0&&c.vy<0&&c.hitPause>0);
 }else{
  assert(drawn.has(12)&&!drawn.has(15));
  assert.equal(hits,mode==='miss'?0:1);
 }
}
for(const dir of [1,-1])for(const mode of ['miss','open','break','block'])fixture(dir,mode);
console.log('PASS ram staff: starter save, mirrored sweep, break-through and blocked recoil');
