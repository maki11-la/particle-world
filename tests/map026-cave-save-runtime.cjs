'use strict';
const assert=require('node:assert/strict');
const M=require('../expedition.js');
const {harness}=require('./harness.cjs');
const primary='particle-world-expedition-v1';
const {x0}=M.frontierCaveChunk;
(async()=>{
 const h=await harness(),{page}=h,errors=[];
 page.on('pageerror',err=>errors.push(err.message));
 try{
  const seed=M.fresh();seed.world.frontierGeneration=2;seed.world.frontierSeed=1;
  await page.addInitScript(({primary,seed})=>{
   window.requestAnimationFrame=()=>0;
   if(!localStorage.getItem(primary))localStorage.setItem(primary,JSON.stringify(seed));
  },{primary,seed});
  await page.goto(h.url+'/?scene=adventure');
  const run=code=>page.evaluate(code=>window.__test.run(code),code);
  const plan=M.generateTerraceAddon(seed.world.frontierSeed);
  const x=M.map.width*15+plan.shaft.x+4,y=plan.chamber.floor-1,i=x+y*M.terrainWidth;
  assert.equal(await run('adventure.terraceChunk.resident'),false);

  // These helpers provide controlled fixture states only. The remote
  // archive, its serializer, and its restore/enter actions are production.
  await run(`(()=>{
   expEnter('frontier7');const i=${i},id=groups.reduce((max,b)=>Math.max(max,b.id),0)+1;
   put(${x},${y},4,id);
   const body={id,cells:Int32Array.of(i),materials:Uint8Array.of(4),foundation:[],rest:12,vx:0,vy:0,omega:0};
   groups.push(body);window.originalCaveDebris=body;
   setCellDamage(i,.75123);
  })()`);
  assert.equal(await run(`get(${x},${y})`),4);
  await run("expEnter('frontier6')");
  assert.deepEqual(await run(`[adventure.terraceChunk.resident,adventure.terraceChunk.archive.bodies.length,owner[${i}],groups.includes(window.originalCaveDebris)]`),
   [false,1,0,false]);
  await run("expEnter('frontier7')");
  assert.deepEqual(await run(`[adventure.terraceChunk.resident,get(${x},${y}),cellDamage(${i}),groups.find(b=>b.id===owner[${i}])===window.originalCaveDebris]`),[true,4,Math.fround(.75123),true],
   'same in-memory object and exact cells are restored upon reentry');

  await run("expEnter('frontier6')");
  const raw=await run('persistProfile()&&localStorage.getItem(saveKey)');
  const restored=M.readSave(raw);
  assert.ok(restored,'cold archive is serialized to a valid ordinary save');
  assert.equal(restored.world.frontierChunks,undefined);
  // A conflicting cold archive must fail closed, leave the prior save
  // unchanged and report the normal warning rather than throw from save.
  const failed=await run(`(()=>{const a=adventure.terraceChunk.archive,key=a.key;a.key='invalid-pilot';try{return [persistProfile(),saveWarning,localStorage.getItem(saveKey)]}finally{a.key=key}})()`);
  assert.deepEqual(failed,[false,true,raw]);
  const t=restored.world.terrain;
  const body=t.bodies.find(b=>b.runs.some(([start])=>start===i));
  assert.deepEqual(body,{runs:[[i,1,4]],feet:[]});
  assert.ok(t.damage.some(([j,d])=>j===i&&d===.751));
  await page.reload();
  assert.equal(await run('adventure.terraceChunk.resident'),false);
  await run("expEnter('frontier7')");
  assert.deepEqual(await run(`[get(${x},${y}),cellDamage(${i}),!!groups.find(b=>b.id===owner[${i}]&&b.cells[0]===${i})]`),[4,Math.fround(.751),true]);

  await run(`(()=>{
   const id=groups.reduce((max,b)=>Math.max(max,b.id),0)+1;
   const x=${x0-1},y=101;
   put(x,y,4,id);put(x+1,y,4,id);
   groups.push({id,cells:Int32Array.of(x+y*W,x+1+y*W),materials:Uint8Array.of(4,4),foundation:[],rest:12,vx:0,vy:0,omega:0});
   expEnter('frontier6');
  })()`);
  assert.deepEqual(await run('[adventure.terraceChunk.resident,adventure.terraceChunk.archive===null,!!adventure.terraceChunk.pinned]'),
   [true,true,true],'a body spanning the cave boundary pins the active section instead of being detached');
  assert.ok(M.readSave(await run('persistProfile()&&localStorage.getItem(saveKey)')));
  assert.deepEqual(errors,[]);
  console.log('PASS MAP-026 cold archive browser: exact in-memory singleton, canonical save/reload, cross-boundary rigid pin');
 }finally{await h.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
