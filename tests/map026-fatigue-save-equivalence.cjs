'use strict';
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const M=require('../expedition.js');
const {harness}=require('./harness.cjs');
const primary='particle-world-expedition-v1',backup=primary+'-backup',W=M.terrainWidth;
const input=[
 [31,31,.123456789],[32,31,.42449999],[31,32,.71150001],[32,32,.875123456],
 [309,96,.54321],[310,96,.1512345],[2170,131,3.56789],[4650,131,2.12356],
 [4895,95,.211234567],[4896,95,.322345678],[4895,96,.433456789],[4896,96,.544567891],
 [4958,162,12.34567]
].map(([x,y,d])=>({x,y,i:x+y*W,d}));
const sorted=input.slice().sort((a,b)=>a.i-b.i);
const mounted=sorted.map(({i,d})=>[i,Math.fround(d)]),rounded=d=>Math.round(Math.fround(d)*1000)/1000;
const serialized=sorted.map(({i,d})=>[i,rounded(d)]),reloaded=sorted.map(({i,d})=>[i,Math.fround(rounded(d))]);
function canonicalSig(s){
 return createHash('sha256').update(JSON.stringify({
  terrain:s.world.terrain,seed:s.world.frontierSeed,generation:s.world.frontierGeneration,
  home:s.world.home,parts:s.world.parts,storage:s.world.storage,inventory:s.inventory,equipped:s.equipped,shards:s.shards
 })).digest('hex');
}
(async()=>{
 const h=await harness(),{page}=h,errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 try{
  const start=M.fresh();
  start.world.frontierGeneration=2;start.world.frontierSeed=1;start.shards=63;
  start.inventory=[{id:'fixture-kit',base:'boostHammer',level:1,rarity:0,affixes:[]}];
  start.equipped.weapon='fixture-kit';
  Object.assign(start.world,{home:{room:'workshop',x:126,y:96},parts:[{side:1,kind:'floor',material:'wood'}],
   storage:[{id:'warehouse-kit',base:'charm',level:1,rarity:0,affixes:[]}]});
  await page.addInitScript(({start,primary})=>{
   window.requestAnimationFrame=()=>0;Math.random=()=>.4;
   if(!localStorage.getItem(primary))localStorage.setItem(primary,JSON.stringify(start));
  },{start,primary});
  await page.goto(h.url+'/?scene=adventure');
  const run=code=>page.evaluate(code=>window.__test.run(code),code);
  const read='i=>typeof cellDamage==="function"?cellDamage(i):damage[i]';
  const write='(i,d)=>{if(typeof setCellDamage==="function")setCellDamage(i,d);else damage[i]=d}';
  const probe=async()=>run(`${JSON.stringify(sorted.map(k=>k.i))}.map(i=>[i,(${read})(i)])`);
  const snapshot=async()=>{
   const raw=await run('persistProfile()&&localStorage.getItem(saveKey)'),s=M.readSave(raw);
   assert.ok(s);
   assert.deepEqual(s.inventory,start.inventory);assert.deepEqual(s.equipped,start.equipped);
   assert.deepEqual(s.world.home,start.world.home);assert.deepEqual(s.world.parts,start.world.parts);
   assert.deepEqual(s.world.storage,start.world.storage);assert.equal(s.shards,start.shards);
   return {raw,s};
  };
  assert.equal(await run('adventure.terraceChunk.resident'),false);
  await run("expEnter('frontier7')");
  await run(`for(const {x,y,i,d} of ${JSON.stringify(input)}){put(x,y,2,0);(${write})(i,d)}`);
  assert.deepEqual(await probe(),mounted,'the exact Float32 value must survive writes across both tile directions and world seams');
  const activeBacking=await run('typeof damageBacking==="function"?damageBacking():null');
  if(activeBacking){
   assert.equal(activeBacking.mode,'tiles');assert.equal(activeBacking.activeCells,input.length);
   assert.equal(activeBacking.activeTiles,new Set(input.map(({x,y})=>[x>>5,y>>5].join(':'))).size);
   assert.ok(activeBacking.bytes<activeBacking.denseEquivalentBytes/10);
  }
  const hot=(await snapshot()).s;
  assert.deepEqual(hot.world.terrain.damage,serialized);
  await run("expEnter('frontier6')");
  assert.equal(await run('adventure.terraceChunk.resident'),false);
  const near=await run(`[4895+95*W,4896+95*W,4895+96*W,4896+96*W].map(i=>(${read})(i))`);
  assert.deepEqual(near,[0,0,0,0]);
  const {raw,s:cold}=await snapshot();
  assert.equal(canonicalSig(cold),canonicalSig(hot),'serializing hidden chunks must not change canonical terrain');
  await run("expEnter('frontier7')");
  assert.equal(await run('adventure.terraceChunk.resident'),true);
  assert.deepEqual(await probe(),mounted,'same session reentry retains unrounded fatigue in the cave');
  await run("expEnter('frontier6');persistProfile()");
  await page.reload();
  assert.equal(await run('adventure.terraceChunk.resident'),false);
  await run("expEnter('frontier7')");
  assert.deepEqual(await probe(),reloaded,'browser reload keeps the canonical historic three-decimal encoding');
  assert.equal(canonicalSig((await snapshot()).s),canonicalSig(cold));
  await run(`for(const i of ${JSON.stringify(sorted.map(k=>k.i))})(${write})(i,0)`);
  const cleared=await run('typeof damageBacking==="function"?damageBacking():null');
  if(cleared)assert.deepEqual([cleared.activeTiles,cleared.activeCells,cleared.tileBytes],[0,0,0]);
  assert.deepEqual((await snapshot()).s.world.terrain.damage,[]);

  // Known-good whole save as backup restores its mixed hot/cold fatigue
  // even when the newly loaded primary is not a parseable save.
  await page.addInitScript(({raw,primary,backup})=>{
   localStorage.setItem(backup,raw);localStorage.setItem(primary,'{invalid');
  },{raw,primary,backup});
  await page.reload();
  assert.equal(await run('adventure.terraceChunk.resident'),false);
  assert.equal(await run("recoveryMessage.includes('バックアップ')"),true);
  await run("expEnter('frontier7')");
  assert.deepEqual(await probe(),reloaded);
  assert.deepEqual(errors,[]);
  console.log('PASS sparse fatigue canonical save and restore',JSON.stringify({canonicalSha:canonicalSig(hot),cells:input.length,activeBacking,cleared}));
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
