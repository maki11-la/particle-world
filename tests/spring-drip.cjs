'use strict';
const assert=require('node:assert/strict'),{harness}=require('./harness.cjs');
(async()=>{const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));try{
 await page.addInitScript(()=>{requestAnimationFrame=()=>0});await page.goto(h.url+'/?scene=adventure');
 await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'));
 // A cave spring dripping from one mouth must not build a one-cell water pillar.
 const result=await page.evaluate(()=>window.__test.run(`(()=>{
  const s=adventure.stream;streamRecord(s);streamLoad(s,-975-Math.floor(W/2),336);enemies=[];
  p.x=-1005-adventure.stream.x;p.y=398-adventure.stream.y;vy=0;
  const spring=adventure.stream.ecoSites.find(q=>q.spring&&q.x===-975);let tallest=0;
  for(let i=1;i<=1400;i++){enemies=[];battle.hp=battle.max=1e5;sim();
   if(i%100)continue;
   const columns=new Map();for(const d of adventure.waterDrops)if(d.m===WATER&&Math.abs(d.vy)<.3){const k=Math.floor(d.x*2);columns.set(k,(columns.get(k)||0)+1)}
   tallest=Math.max(tallest,0,...columns.values())}
  return {spring:!!spring,tallest,drops:adventure.waterDrops.filter(d=>d.m===WATER).length}})()`));
 assert.ok(result.spring&&result.drops>0,'the spring is running '+JSON.stringify(result));
 assert.ok(result.tallest<12,'dripping water spreads instead of stacking '+JSON.stringify(result));
 assert.deepEqual(errors,[]);console.log('PASS spring drip',JSON.stringify(result));
}finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
