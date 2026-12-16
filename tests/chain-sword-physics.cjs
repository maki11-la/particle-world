'use strict';
// Independent gameplay simulation probe: same current hand command and a
// different motion history, plus one solid contact that is later removed.
const assert=require('node:assert/strict'),path=require('node:path');
const P=require(path.resolve(__dirname,'../chain-sword-physics.js'));
const drive=t=>({x:0,y:0,angle:-1.35+Math.min(t,13)*.14});
const signWrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const joint=state=>state.frame.parts.slice(1).map((z,n)=>signWrap(z.pose.angle-state.frame.parts[n].pose.angle));
const diff=(a,b)=>Math.max(...joint(a).map((v,k)=>Math.abs(signWrap(v-joint(b)[k]))));
const nothing=()=>null;
const a=P.create(drive(0),1),b=P.create(drive(0),1),obstacle=P.create(drive(0),1);
let contact=0,stayedDifferent=0,pulseDifferent=0,afterRelease=0;
const xBlocked=frame=>{
 for(const [segment,p] of frame.parts.entries()){
  if(Math.max(p.start.x,p.end.x)>28)return {segment,x:28,y:p.end.y};
 }
 return null;
};
for(let i=1;i<=20;i++){
 const d=drive(i),mode=i<14?'free':'reel',pulse={...d,x:({6:1,7:2,8:1})[i]??0};
 P.step(a,d,mode,nothing);P.step(b,pulse,mode,nothing);
 const barrier=i>=8&&i<=15?xBlocked:nothing;
 P.step(obstacle,d,mode,barrier,()=>{},hit=>{if(!hit.budget)contact++;});
 if(i<8)assert.ok(diff(a,obstacle)<1e-9,'equal until contact');
 if(barrier===xBlocked)assert.equal(xBlocked(obstacle.frame),null,'every accepted link remains in front of wall');
 for(const z of [a,b,obstacle]){
  for(const [j,s] of z.frame.parts.entries()){
   const d=(u,v)=>Math.hypot(u.x-v.x,u.y-v.y);
   assert.ok(Math.abs(d(s.start,s.end)-[3,4,3,4,3][j])<1e-6,'five rigid, constant-size links');
   if(j)assert.ok(d(z.frame.parts[j-1].end,s.start)<=5.400001,'adjacent ends stay connected');
  }
 }
 if(i>=9&&diff(a,b)>.025)pulseDifferent++;
 if(i>=8&&i<=15&&diff(a,obstacle)>.05)stayedDifferent++;
 if(i>15&&diff(a,obstacle)>.025)afterRelease++;
}
assert.ok(contact>0&&stayedDifferent>=2&&afterRelease>=2,'same commands, contact changes relative hinges and leaves dynamic state');
assert.ok(pulseDifferent>=2,'after hand returns to same driver command the prior movement still changes relative hinge angles');
console.log(JSON.stringify({contact,stayedDifferent,afterRelease,pulseDifferent}));
