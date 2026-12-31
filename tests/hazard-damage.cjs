'use strict';
const assert=require('node:assert/strict'),{harness}=require('./harness.cjs');
(async()=>{const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));try{
 await page.addInitScript(()=>{requestAnimationFrame=()=>0});await page.goto(h.url+'/?scene=adventure');
 await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'));
 const result=await page.evaluate(()=>window.__test.run(`(()=>{
  const foe={id:9001,w:7,h:12,vx:0,vy:0},out={};
  for(const kind of ['none','lava','acid','fire']){
   adventure.waterDrops=[];heat.clear();flameAir.clear();burning.clear();molten.clear();
   battle.hp=battle.max=100;battle.result='';enemies=[foe];foe.hp=100;foe.burnUntil=0;foe.x=p.x+30;foe.y=p.y;
   for(const b of [p,foe]){const x=Math.floor(b.x)+2,y=Math.floor(b.y)+b.h-2;
    if(kind==='lava'||kind==='acid')adventure.waterDrops.push({x:x+.5,y:y+.5,m:kind==='lava'?LAVA:ACID,vx:0,vy:0,t:0});
    if(kind==='fire')flameAir.set(x+y*W,1);}
   tick=0;stepHazards();
   out[kind]=[100-battle.hp,100-foe.hp];
  }
  return out})()`));
 assert.deepEqual(result.none,[0,0]);
 for(const kind of ['lava','acid','fire'])assert.ok(result[kind][0]>0&&result[kind][1]>0,kind+' hurts the player and the enemy '+JSON.stringify(result));
 assert.deepEqual(errors,[]);console.log('PASS hazard damage',JSON.stringify(result));
}finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
