'use strict';
const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness(),p=h.page,run=code=>p.evaluate(code=>window.__test.run(code),code),errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 try{
  await p.addInitScript(()=>{Math.random=()=>.4;window.requestAnimationFrame=()=>0});
  await p.goto(h.url+'/?scene=adventure&terrain=classic&seed=10');
  const result=await run(`(()=>{
   // A controlled local wall uses the live terrain grid, not the retired hall.
   for(let x=12;x<100;x++)for(let y=12;y<105;y++)put(x,y,0);
   for(let x=12;x<100;x++)put(x,48,2,0);
   rebuild();
   const canvas=document.createElement('canvas');canvas.width=112;canvas.height=112;
   const ctx=canvas.getContext('2d'),key={},lights=[{kind:'ceiling',x:56,y:24,radius:70,lo:0,hi:112}];
   const state=()=>JSON.stringify([tick,rngState,stackStamp,profile,p.x,p.y]);
   const measure=()=>{
    const before=state();let probes=0;
    const drawLight=()=>{ctx.clearRect(0,0,112,112);ExpeditionView.drawOccludedLights(ctx,key,lights,0,stackStamp,(x,y)=>{probes++;return !!get(x,y)},false)};
    drawLight();const first=probes;drawLight();
    return {alpha:ctx.getImageData(56,68,1,1).data[3],probes:first,cache:probes-first,unchanged:before===state()};
   };
   const blocked=measure();
   for(let x=12;x<100;x++)put(x,48,0);
   rebuild();
   const clear=measure();
   return {blocked,clear};
  })()`);
  assert.ok(result.blocked.unchanged&&result.clear.unchanged,'rendering must not mutate state');
  assert.equal(result.blocked.alpha,0,'solid terrain blocks light');
  assert.ok(result.clear.alpha>12,'removing cover admits light: '+JSON.stringify(result));
  assert.equal(result.clear.cache,0,'same-stamp light reuses occlusion polygons');
  assert.ok(result.clear.probes>0&&result.clear.probes<=13000,'geometry changes invalidate cache, with bounded sampling');
  const flame=await run(`(()=>{
   const x=56,y=65;put(x,y,4,0);igniteAt(x,y);cam=0;p.x=40;p.y=65;
   const drawLights=ExpeditionView.drawOccludedLights;let count=0;
   ExpeditionView.drawOccludedLights=(...args)=>{count+=args[2].filter(l=>l.kind==='flame').length;return drawLights(...args)};
   try{draw();return {count,burning:burning.has(x+y*W)}}finally{ExpeditionView.drawOccludedLights=drawLights;}
  })()`);
  assert.deepEqual(flame,{count:1,burning:true});
  assert.deepEqual(errors,[]);
  console.log('PASS expedition lighting',JSON.stringify(result));
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
