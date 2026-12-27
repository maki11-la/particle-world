'use strict';
const assert=require('node:assert/strict');
const Expedition=require('../expedition.js');
const {harness}=require('./harness.cjs');

(async()=>{
 const h=await harness();
 try{
  const initial=Expedition.fresh();
  initial.world.frontierSeed=117;
  initial.world.frontierGeneration=Expedition.frontierGenerationCurrent;
  if(process.argv.includes('--live'))return await live(h.page,h.url,initial);
  async function attack(reference){
   const page=await h.browser.newPage(),errors=[];
   try{
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(initial=>{
     localStorage.setItem('particle-world-expedition-v1',JSON.stringify(initial));
     let seed=117;
     Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
     Date.now=()=>1770000000000;
     requestAnimationFrame=()=>0;
    },initial);
    await page.goto(h.url+'/?scene=adventure&terrain=classic');
    const run=code=>page.evaluate(code=>window.__test.run(code),code);
    await run(`{
     // Fixed maintenance budget, real keyboard action and physical contacts.
     const now=performance.now.bind(performance);
     let clock=0;
     performance.now=()=>clock+=.05;
     for(let n=0;n<60;n++)sim();
     window.trace={steps:[],times:[],seeds:[],size:N};
     const select=swingRasterSeeds,regroup=rebuild;
     swingRasterSeeds=(...args)=>{
      const cells=${reference?'null':'select(...args)'};
      trace.seeds.push(cells?.length??N);
      return cells;
     };
     rebuild=(...args)=>{
      const t=now();
      regroup(...args);
      trace.times.push(now()-t);
      let hash=0;
      const mix=value=>{hash=(Math.imul(hash,31)+value)|0};
      for(const b of groups){
       mix(b.id);mix(b.cells.length);
       for(let k=0;k<b.cells.length;k++){
        const i=b.cells[k];
        if(cellOwner(i)!==b.id||cellMaterial(i)!==b.materials[k])throw Error('owner or material mismatch');
        mix(i);mix(cellMaterial(i));mix(cellDamage(i)*1e7);
       }
       for(const i of b.foundation||[])mix(i);
       for(const v of [b.vx,b.vy,b.omega,b.rigid?.angle,b.rigid?.weight])mix(v*1e7);
       if(b.rigid)for(const [k,v] of b.rigid.links){mix(k);mix(v*1e7)}
      }
      trace.steps.push([tick,groups.length,hash]);
     };
    }`);
    // A hard wall contact now ends that swing; exercise the same repeated
    // regroup parity across a sequence of real presses, not through a wall.
    for(let hit=0;hit<3;hit++){await page.keyboard.press('KeyF');await run('for(let n=0;n<48;n++)sim()');}
    const result=await run(`(()=>{
     const swingCount=trace.seeds.length;
     // A terrain edit with no surviving cut edge must still detach the
     // cell above the removed support, in the same order as a full pass.
     const x=145,y=110,i=x+y*W;
     put(x,y,2);put(x,y+1,2);rebuild();
     if(cellOwner(i)!==0)throw Error('fixture lacks support');
     put(x,y+1,0);rebuild(null,null,true);
     if(cellOwner(i)<=0)throw Error('missed detached terrain');
     // A bulk restore must invalidate support until the next full scan.
     const terrain=captureTerrain(profile.world.removed,true);
     restoreTerrain(terrain,JSON.parse(adventure.terrainBaseline));
     rebuild(null,null,true);
     trace.fallback=trace.seeds.pop();
     return {...trace,swingCount,terrain};
    })()`);
    assert.deepEqual(errors,[]);
    return result;
   }finally{await page.close()}
  }
  const full=await attack(true),fast=await attack(false);
  assert.ok(fast.swingCount>1,'the sequence of attacks must cause repeated physical contacts');
  assert.equal(fast.swingCount,full.swingCount);
  assert.equal(fast.fallback,fast.size);
  assert.ok(fast.seeds.every(n=>n<fast.size/10),'avoid whole-map passes on the reference swing');
  assert.deepEqual(fast.steps,full.steps);
  assert.deepEqual(fast.terrain,full.terrain);
  console.log('PASS swing raster parity and terrain save', {regroups:fast.swingCount,size:fast.size,maxSeeds:Math.max(...fast.seeds),
   fullMs:full.times.slice(0,full.swingCount).map(t=>+t.toFixed(1)),fastMs:fast.times.slice(0,fast.swingCount).map(t=>+t.toFixed(1))});
 }finally{await h.close()}
})().catch(e=>{console.error(String(e).slice(0,1200),e.stack?.split('\n').slice(-3));process.exitCode=1});

// Run this same probe in a base checkout for paired wall-clock measurements.
// Use the native animation loop here; do not replace the physics budget clock.
async function live(page,url,initial){
 await page.addInitScript(profile=>{
  localStorage.setItem('particle-world-expedition-v1',JSON.stringify(profile));
  let seed=117;
  Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 },initial);
 const run=code=>page.evaluate(s=>window.__test.run(s),code);
 for(let i=0;i<3;i++){
  await page.goto(url+'/?scene=adventure&terrain=classic');
  await page.waitForTimeout(1400);
  await run(`{
   window.sample={intervals:[],times:[],audio:[],long:0,steps:0,hits:0};
   let prev=0;
   requestAnimationFrame(function measure(t){
    if(prev)sample.intervals.push(t-prev);
    prev=t;requestAnimationFrame(measure);
   });
   new PerformanceObserver(l=>sample.long+=l.getEntries().length).observe({type:'longtask'});
   const re=rebuild,adv=advanceSwing,contact=applySweptContact,unlock=unlockSound;
   rebuild=(...args)=>{
    const t=performance.now();re(...args);sample.times.push(performance.now()-t);
   };
   unlockSound=(...args)=>{
    const t=performance.now();unlock(...args);sample.audio.push(performance.now()-t);
   };
   advanceSwing=(...args)=>{if(activeSwing)sample.steps++;return adv(...args)};
   applySweptContact=(...args)=>{sample.hits++;return contact(...args)};
  }`);
  await page.keyboard.press('KeyF');
  await page.waitForTimeout(2000);
  const {intervals,times,audio,long,steps,hits}=await run('sample');
  // A real solid may shorten the swing; record contact/recovery length
  // rather than requiring the old fixed trajectory to pass through it.
  assert.ok(hits&&intervals.length&&steps>0&&steps<60,'real contact and bounded attack duration');
  assert.equal(await run('!!activeSwing'),false,'the swing must finish within the sample');
  intervals.sort((a,b)=>a-b);
  const total=xs=>xs.reduce((n,x)=>n+x,0),ms=t=>+t.toFixed(1);
  console.log({steps,hits,long,regroups:times.length,rebuildMs:ms(total(times)),audioMs:ms(total(audio)),
   fps:ms(1000*intervals.length/total(intervals)),p95:ms(intervals[Math.floor(.95*intervals.length)]),
   p99:ms(intervals[Math.floor(.99*intervals.length)]),max:ms(intervals.at(-1))});
 }
}
