'use strict';
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const M=require('../expedition.js');
const {harness}=require('./harness.cjs');
const primary='particle-world-expedition-v1';
const W=M.terrainWidth,x=15*M.map.width,y=146,at=(x,y)=>x+y*W;
const first=at(x,y),second=at(x,y+1),westFatigue=at(200,150);
const sha=terrain=>createHash('sha256').update(JSON.stringify(terrain)).digest('hex');
(async()=>{
 const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));
 try{
  const seed=M.fresh();seed.world.frontierGeneration=2;seed.world.frontierSeed=1;
  await page.addInitScript(({primary,seed})=>{
   window.requestAnimationFrame=()=>0;Math.random=()=>.4;
   if(!localStorage.getItem(primary))localStorage.setItem(primary,JSON.stringify(seed));
  },{primary,seed});
  await page.goto(h.url+'/?scene=adventure');
  const run=code=>page.evaluate(code=>window.__test.run(code),code);
  const mat='i=>typeof cellMaterial==="function"?cellMaterial(i):a[i]';
  const own='i=>typeof cellOwner==="function"?cellOwner(i):owner[i]';
  const state=()=>run(`[${westFatigue},${first-1},${first},${second-1},${second}].map(i=>[(${mat})(i),(${own})(i)])`);
  const snapshot=()=>run('captureTerrain()');
  const uniform=await run('typeof terrainBanks!=="undefined"&&terrainBanks?.solidWest?terrainBanks.solidWest():null');
  if(uniform!==null)assert.equal(uniform,true,'blank lower-west is eligible for the optimized owner-zero path');
  const pristine=await snapshot();
  assert.deepEqual(pristine.damage,[]);

  // The render/navigation surface intentionally treats y>=132 on the
  // western side as inaccessible. Imported terrain can still carry data
  // there, so initialize a storage fixture without changing that rule.
  assert.deepEqual(await state(),Array.from({length:5},()=>[2,0]));
  await run(`setCellDamage(${westFatigue},.6738)`);
  const fatigued=await snapshot();
  assert.ok(fatigued.damage.some(([i,value])=>i===westFatigue&&value===.674),
   'uniform west stone still contributes its fatigue to canonical saves');
  assert.ok(!fatigued.fixed.some(([i,n])=>i<=westFatigue&&i+n>westFatigue),
   'fatigue alone must not synthesize a material or owner delta');

  // Leave exactly two east cells hanging off the uniform underlay.
  await run(`put(${x},${y-1},0);put(${x},${y+2},0);put(${x+1},${y},0);put(${x+1},${y+1},0);rebuild()`);
  assert.deepEqual((await state()).slice(1),Array.from({length:4},()=>[2,0]),
   'an unbroken west contact anchors the otherwise unsupported east pair');
  const attached=await snapshot();

  // One severed seam edge uses the alternate row for support and must
  // stay serialized. An optimizer that drops intact uniform regions from
  // the graph is only allowed here if it can preserve these exact links.
  await run(`bondScars.set(gridKey(${first-1},${first}),1.25);rebuild()`);
  const alternate=await snapshot();
  assert.deepEqual((await state()).slice(1),Array.from({length:4},()=>[2,0]));
  assert.ok(alternate.bonds.some(([i,j,d])=>i===first-1&&j===first&&d===1.25),
   'severed seam bond survives when endpoints still share anchored support');
  const raw=await run('persistProfile()&&localStorage.getItem(saveKey)');
  const saved=M.readSave(raw);
  assert.ok(saved);
  assert.deepEqual(saved.world.terrain,alternate);
  await page.reload();
  assert.deepEqual(await snapshot(),alternate,'old-style terrain reload retains the broken seam and western fatigue');

  // Breaking the last unbroken contact frees the pair, and cross-owner
  // scars disappear exactly as they do in the stock full rebuild.
  await run(`bondScars.set(gridKey(${second-1},${second}),1.125);rebuild()`);
  const [fatigue,west0,east0,west1,east1]=await state();
  assert.deepEqual([fatigue,west0,west1],[[2,0],[2,0],[2,0]]);
  assert.ok(east0[1]>0&&east0[1]===east1[1]);
  assert.deepEqual([east0[0],east1[0]],[2,2]);
  const detached=await snapshot();
  assert.ok(detached.bodies.some(b=>b.runs.length===2&&b.runs[0][0]===first&&b.runs[1][0]===second&&b.feet.length===0));
  assert.ok(detached.damage.some(([i,value])=>i===westFatigue&&value===.674));
  assert.ok(!detached.bonds.some(([i,j])=>(i===first-1&&j===first)||(i===second-1&&j===second)));
  assert.deepEqual(errors,[]);
  console.log('PASS uniform western underlay guards',JSON.stringify({
   pristine:sha(pristine),fatigued:sha(fatigued),attached:sha(attached),alternate:sha(alternate),detached:sha(detached)
  }));
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
