'use strict';
const A=require('node:assert/strict');
require('../../chain-sword-motion.js');
const {sample,driver,grip}=globalThis.ChainSwordMotion;
const phases=['wind','uncoil','sweep','reseat'];
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const tangentDelta=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
for(const [n,phase] of phases.entries()){
 let last=null;
 for(let i=0;i<=100;i++){
  const t=i/100,p=sample(phase,t),d=driver(phase,t);
  A.equal(Object.keys(p).length,17);
  A.ok(Object.values(p).every(v=>v.length===2&&v.every(Number.isFinite)&&Math.abs(v[0])<=12&&v[1]>=-2&&v[1]<=18),
   'body and planted game-space coordinates are finite and bounded');
  A.deepEqual(Object.keys(d),['grip','angle'],'no lengths or prescribed distal angles exported to gameplay');
  A.deepEqual(d.grip,p.grip);
  A.deepEqual(grip(phase,t),p.grip);
  A.ok(Number.isFinite(d.angle)&&d.angle>=-2.3&&d.angle<=.4,'safe finite hilt-only tangent');
  if(last){
   const [prevPose,prevDrive]=last;
   for(const k of Object.keys(p))A.ok(distance(p[k],prevPose[k])<.40,k+' stays continuous between adjacent samples');
   A.ok(Math.abs(tangentDelta(d.angle,prevDrive.angle))<.08,'no instantaneous hilt rotation');
  }
  last=[p,d];
 }
 const next=phases[(n+1)%phases.length];
 A.deepEqual(sample(phase,1),sample(next,0),'joined FK poses have no adjacent phase jump');
 A.deepEqual(driver(phase,1),driver(next,0),'joined real grip/heading has no adjacent phase jump');
}
const rest=driver('wind',0),draw=driver('wind',1),lead=driver('uncoil',1),drive=driver('sweep',1);
A.deepEqual(rest,{grip:[3.2,7.7],angle:-.7000000000000001});
A.ok(draw.grip[0]<-3.5&&draw.grip[1]>9.6&&draw.angle<-2.05,'low draw loads the real hilt behind the player');
A.ok(lead.grip[0]<3&&lead.grip[1]>7.5&&lead.angle<-1,'opening stays close to the body');
A.ok(drive.grip[0]>8&&drive.grip[1]>9&&drive.angle>.1,'sweep drives the real hilt forward and down');
console.log('404 finite, continuous canonical-rig body and actual hilt driver samples; exact rest and distinct rear/forward path.');
