const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;Math.random=()=>.4});
  const run=code=>page.evaluate(code=>window.__test.run(code),code);
  const boot=async terrain=>{await page.goto(h.url+'/?scene=adventure&seed=456&terrain='+terrain);await page.waitForFunction(()=>window.__test?.run('!!adventure'))};
  await boot('natural');
  const freshHome=await run(`(()=>{const cells=a.slice(),plan=adventure.procgen,counts={};for(let x=0;x<W;x++)for(let y=plan.heights[x];y<126;y++){const m=get(x,y);if(m)counts[m]=(counts[m]||0)+1}return{counts,cells:Array.from(cells),generation:profile.world.streamGeneration}})()`);
  assert.equal(freshHome.generation,3);
  const original=await run(`(()=>{profile.world.streamGeneration=2;expeditionInit();const home=Array.from(a.slice()),counts={};for(let x=0;x<W;x++)for(let y=adventure.procgen.heights[x];y<126;y++){const m=get(x,y);if(m)counts[m]=(counts[m]||0)+1}streamStart(2100,340);const s=adventure.stream;let target;
   search:for(let x=10;x<W-10;x++)for(let y=10;y<H-10;y++)if(get(x,y)===2){target=[s.x+x,s.y+y];put(x,y,0);break search}
   persistProfile();return{target,home,counts,generation:s.generation,initial:Array.from(s.initial),raw:localStorage.getItem(saveKey)};
  })()`);
  assert.equal(original.generation,2);assert.ok(original.target);
  assert.equal(freshHome.cells.length,original.home.length);
  assert.equal(freshHome.cells.reduce((n,m,i)=>n+((m!==0)!==(original.home[i]!==0)),0),0,'home collision mask unchanged');
  assert.ok(freshHome.counts[2]<original.counts[2],'more visible non-stone home terrain');
  console.log('home ground counts generation 2 and 3',original.counts,freshHome.counts);
  await boot('materials');
  assert.equal(await run('streamStart(2100,340);persistProfile();adventure.stream.generation'),3);
  assert.equal(await run('localStorage.getItem("particle-world-expedition-v2-seed-456-natural")'),original.raw,'new materials slot leaves old natural bytes intact');
  const newRaster=await run('Array.from(adventure.stream.initial)');
  assert.notDeepEqual(newRaster,original.initial,'new generation uses a different material baseline');
  await boot('natural');
  const restored=await run(`(()=>{const s=adventure.stream;return {generation:s.generation,initial:Array.from(s.initial),edited:get(${original.target[0]}-s.x,${original.target[1]}-s.y)}})()`);
  assert.equal(restored.generation,2);assert.deepEqual(restored.initial,original.initial);assert.equal(restored.edited,0);
  assert.deepEqual(errors,[]);
  console.log('PASS generation-2 terrain and edited cell preserved, generation-3 materials save isolated');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exit(1)});
