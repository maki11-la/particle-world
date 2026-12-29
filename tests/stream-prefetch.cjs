const assert=require('node:assert/strict'),{harness}=require('./harness.cjs');
(async()=>{const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));try{
 await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;Math.random=()=>.4});
 const run=s=>page.evaluate(s=>window.__test.run(s),s);
 for(const mode of ['legacy','natural','city','walls','breach','biomes','lakes','nature','wild-v2','gameplay-v1','gameplay-v2','gameplay-v3','gameplay-v4','gameplay-v5','wild','mega']){
  await page.goto(h.url+'/?scene=adventure&terrain='+mode+'&seed=456');
  const fixture=await run(`(()=>{
   if(!adventure.stream)streamStart(1410,96);
   const s=adventure.stream,x=4710,y=95;
   streamRecord(s);ParticleWorldPrefetch.stop();streamLoad(s,x,y);
   const q={seed:profile.world.seed,generation:s.generation,left:s.x,top:s.y,w:W,h:H,homeW:W,homeH:expeditionViewHeight};
   window.probeQ=q;window.expected={initial:Array.from(s.initial),ground:Array.from(ground),sites:JSON.stringify(s.ecoSites),tints:s.plantTint?Array.from(s.plantTint):null};
   streamRecord(s);streamLoad(s,x+3100,y+192);ParticleWorldPrefetch.request(q);return{q};
  })()`);
  await page.waitForFunction(()=>ParticleWorldPrefetch.available(window.probeQ),null,{polling:20,timeout:5000});
  const result=await run(`(()=>{
   const s=adventure.stream,hits=ParticleWorldPrefetch.metrics.hits;
   streamRecord(s);streamLoad(s,4710,95);
   let same=s.initial.every((m,i)=>m===expected.initial[i]),g=ground.every((v,i)=>v===expected.ground[i]);
   return {same,ground:g,tints:s.plantTint?expected.tints!==null&&s.plantTint.every((v,i)=>v===expected.tints[i]):expected.tints===null,sites:JSON.stringify(s.ecoSites)===expected.sites,hits:ParticleWorldPrefetch.metrics.hits-hits,cells:s.initial.length};
  })()`);
  assert.deepEqual([result.same,result.ground,result.sites,result.tints,result.hits],[true,true,true,true,1]);
  console.log('PASS prefetch exact baseline',mode,result);
 }
 // PERF-009: windows overlapping the parked home use the worker too; the
 // home rows are laid over the raster exactly as the synchronous path does.
 for(const [mode,x,y] of [['gameplay-v5',300,96],['',300,96],['',900,200],['',-200,64]]){
  await page.goto(h.url+'/?scene=adventure&seed=456'+(mode?'&terrain='+mode:''));
  await run(`(()=>{
   if(!adventure.stream)streamStart(1410,96);
   const s=adventure.stream;streamRecord(s);streamLoad(s,4710,95);
   // A marker only the parked home can supply.
   for(let i=0;i<40;i++)s.home.a[W*100+300+i]=2;
   ParticleWorldPrefetch.stop();streamRecord(s);streamLoad(s,${x},${y});
   const q={seed:profile.world.seed,generation:s.generation,left:s.x,top:s.y,w:W,h:H,homeW:W,homeH:expeditionViewHeight};
   window.probeQ=q;window.expected={initial:Array.from(s.initial),ground:Array.from(ground),sites:JSON.stringify(s.ecoSites),tints:s.plantTint?Array.from(s.plantTint):null};
   streamRecord(s);streamLoad(s,4710,95);ParticleWorldPrefetch.request(q);return 0;
  })()`);
  await page.waitForFunction(()=>ParticleWorldPrefetch.available(window.probeQ),null,{polling:20,timeout:5000});
  const result=await run(`(()=>{
   const s=adventure.stream,hits=ParticleWorldPrefetch.metrics.hits;
   streamRecord(s);streamLoad(s,${x},${y});
   const home=s.x<W&&s.x+W>0&&s.y<expeditionViewHeight,marker=s.y<=100&&s.y+H>100&&s.x<=320&&320<s.x+W?s.initial[(100-s.y)*W+320-s.x]:2;
   return{home,marker,generation:s.generation,same:s.initial.every((m,i)=>m===expected.initial[i]),ground:ground.every((v,i)=>v===expected.ground[i]),tints:s.plantTint?expected.tints!==null&&s.plantTint.every((v,i)=>v===expected.tints[i]):expected.tints===null,sites:JSON.stringify(s.ecoSites)===expected.sites,hits:ParticleWorldPrefetch.metrics.hits-hits};
  })()`);
  console.log('home overlap',mode||'main',x,y,result);
  assert.deepEqual([result.same,result.ground,result.sites,result.tints,result.hits,result.marker],[true,true,true,true,1,2]);
 }
 await page.addInitScript(()=>{window.Worker=function(){throw Error('test unavailable Worker')}});
 await page.goto(h.url+'/?scene=adventure&terrain=breach&seed=456');
 const fallback=await run(`(()=>{let s=adventure.stream,xx=4710,yy=95;streamRecord(s);streamLoad(s,xx,yy);
 const q={seed:profile.world.seed,generation:s.generation,left:s.x,top:s.y,w:W,h:H,homeW:W,homeH:expeditionViewHeight};ParticleWorldPrefetch.request(q);
 let base=s.initial.slice();streamRecord(s);streamLoad(s,xx,yy);return base.every((v,i)=>v===s.initial[i])})()`);
 assert.equal(fallback,true);assert.deepEqual(errors,[]);
 console.log('PASS unavailable Worker falls back without changing terrain');
}finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
