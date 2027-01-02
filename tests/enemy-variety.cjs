const assert=require('node:assert/strict');
global.window={};
require('../expedition-combat.js');
const C=window.ExpeditionCombat;
const floor=(x,y,w,h)=>y+h>112;
function run(e,p,ticks,extra={}){
 const hits=[],blasts=[];
 const env={lineClear:()=>true,hurtPlayer:a=>hits.push(a.state),actorBodyImpact:()=>false,
  actorTerrainImpact:()=>false,enemyTerrain:floor,
  enemyMove:(a,dx,dy)=>{if(floor(a.x+dx,a.y+dy,a.w,a.h))return false;a.x+=dx;a.y+=dy;return true;},
  detonate:a=>{blasts.push(a);a.hp=0;},...extra};
 const states=new Set();
 for(let t=1;t<=ticks;t++){C.updateEnemies([e],p,{result:''},{},t,env);states.add(e.state);}
 return {hits,blasts,states};
}
const actor=(kind,o)=>({id:1,kind,hp:30,max:30,x:60,y:112-o.h,vx:0,vy:0,remX:0,remY:0,dir:1,state:'approach',timer:0,stun:0,flash:0,death:0,attackDir:1,...o});
const player={x:90,y:97,w:6,h:15};
const leaper=()=>actor('leaper',{w:8,h:13,speed:.5,range:46,wind:28,recover:44,power:13,leapLift:3.4});
const drone=()=>actor('drone',{w:8,h:8,speed:.55,range:44,wind:30,recover:46,power:10,hover:22,diveSpeed:2.4});
const bomber=()=>actor('bomber',{w:9,h:13,speed:.72,range:12,wind:48,recover:30,power:24,blast:22});

let r=run(leaper(),player,80);
assert.ok(r.states.has('wind')&&r.states.has('leap'),'leaper winds up, then leaps');
assert.deepEqual(r.hits.slice(0,1),['leap'],'the leap hurts on contact, in the air');

r=run(drone(),player,200);
assert.ok(r.states.has('wind')&&r.states.has('dive'),'drone takes aim, then dives');
assert.equal(r.hits[0],'dive');
const high=drone();run(high,{x:200,y:97,w:6,h:15},60);
assert.ok(high.y+high.h<100,'an idle drone flies above the floor');
high.state='stun';high.stun=40;const before=high.y;run(high,{x:400,y:97,w:6,h:15},30);
assert.ok(high.y>before,'a stunned drone drops');

r=run(bomber(),player,140);
assert.equal(r.hits[0],'wind');assert.equal(r.blasts.length,1,'the fuse ends in one blast');
const parried=bomber();
r=run(parried,player,140,{hurtPlayer:a=>{a.state='stun';a.stun=999;}});
assert.equal(r.blasts.length,0,'a parry disarms the fuse');

assert.equal(C.variantKind('scout','12,40'),C.variantKind('scout','12,40'));
for(const [base,added] of [['scout',['leaper','drone']],['guard',['bomber','leaper']],['gunner',['drone']]]){
 const seen=new Set(Array.from({length:64},(_,i)=>C.variantKind(base,i+','+i*7)));
 for(const k of [base,...added])assert.ok(seen.has(k),base+' posts include '+k);
}
assert.equal(C.variantKind('shield','1,1'),'shield');
for(let i=0;i<4000;i++)assert.equal(typeof C.variantKind('guard',i*7919+':procgen-'+(i%7)),'string');
console.log('PASS enemy variety: leap, dive, fuse, parry disarm, stable post variants');
