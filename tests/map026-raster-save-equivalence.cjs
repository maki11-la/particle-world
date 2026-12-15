'use strict';
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const M=require('../expedition.js');
const {harness}=require('./harness.cjs');
const primary='particle-world-expedition-v1',backup=primary+'-backup';
const W=M.terrainWidth,at=(x,y)=>x+y*W;
const source=M.fresh();
source.world.frontierGeneration=2;source.world.frontierSeed=1;source.shards=135;
source.inventory=[{id:'test-hammer',base:'boostHammer',level:1,rarity:0,affixes:[]}];source.equipped.weapon='test-hammer';
Object.assign(source.world,{home:{room:'workshop',x:126,y:96},parts:[{side:1,kind:'floor',material:'wood'}],
 storage:[{id:'test-storage',base:'charm',level:1,rarity:0,affixes:[]}]});
const cave=M.generateTerraceAddon(source.world.frontierSeed);
const caveX=M.map.width*15+cave.shaft.x+4,caveY=cave.chamber.floor-1;
const points=[
 // Both directions of a tile boundary, an old regional boundary, the
 // original 132-row limit, and the bottom-right of the 164-row expansion.
 [31,31,6,0],[32,31,4,0],[31,32,3,0],[32,32,7,0],
 [309,112,3,0],[310,112,6,0],[410,112,0,0],[2170,131,0,0],
 [4649,111,1,0],[4650,132,3,0],[4958,162,6,0],
 // Loose layers above and below the implicit floor are distinctly owned.
 [63,62,3,-1],[64,62,4,-1],[4650,115,3,-1]
];
const support={cells:[[159,63,4],[160,63,4],[159,64,6],[160,64,6]],feet:[at(159,64),at(160,64)]};
const nearLoose=[[160,65,2,0],[159,65,2,0]];
const expectedLoose=points.filter(p=>p[3]<0).map(([x,y,m])=>[at(x,y),m]);
const fixedZero=points.filter(p=>p[2]===0).map(([x,y])=>at(x,y));
const bCells=support.cells.map(([x,y,m])=>[at(x,y),m]);
function sign(save){
 const {world}=save;
 return createHash('sha256').update(JSON.stringify({
  terrain:world.terrain,home:world.home,parts:world.parts,storage:world.storage,
  removed:world.removed,inventory:save.inventory,equipped:save.equipped,shards:save.shards
 })).digest('hex');
}
(async()=>{
 const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.addInitScript(({source,primary})=>{
   window.requestAnimationFrame=()=>0;Math.random=()=>.4;
   if(!localStorage.getItem(primary))localStorage.setItem(primary,JSON.stringify(source));
  },{source,primary});
  await page.goto(h.url+'/?scene=adventure');
  const run=code=>page.evaluate(code=>window.__test.run(code),code);
  const read=async()=>{
   const raw=await run('persistProfile()&&localStorage.getItem(saveKey)'),save=M.readSave(raw);
   assert.ok(save,'ordinary reader must accept the material/owner save');
   for(const k of ['inventory','equipped','shards'])assert.deepEqual(save[k],source[k]);
   for(const k of ['home','parts','storage'])assert.deepEqual(save.world[k],source.world[k]);
   assert.equal(save.world.frontierChunks,undefined);
   return {raw,save};
  };
  const ownerRead='i=>typeof cellOwner==="function"?cellOwner(i):owner[i]';
  const materialRead='i=>typeof cellMaterial==="function"?cellMaterial(i):a[i]';
  const probe=(selected=points)=>run(`${JSON.stringify(selected)}.map(([x,y])=>{
   const i=x+y*W;return [get(x,y),(${materialRead})(i),Math.sign((${ownerRead})(i))];
  })`);
  const want=selected=>selected.map(([, ,m,o])=>[m,m,o]);
  async function lowerResidency(wantHot){
   const b=await run('typeof terrainBacking==="function"?terrainBacking():null');
   if(!b)return; // The baseline used for independent checksum comparison.
   const mine=M.map.width*15;
   const lower=b.banks.find(p=>p.x0===mine);
   assert.ok(lower);
   assert.deepEqual([lower.x0,lower.x1,lower.y0,lower.y1,lower.resident],[mine,W,132,M.terrainHeight,wantHot]);
   if(!wantHot)assert.ok(lower.bytes<(W-mine)*(M.terrainHeight-132)*5);
   assert.ok(b.banks.every(p=>p.y0>=132),'upper collision raster is never a retired bank');
  }
  assert.equal(await run('adventure.terraceChunk.resident'),false);
  await lowerResidency(false);
  await run(`(()=>{
   expEnter('frontier7');
   for(const [x,y,m,move] of ${JSON.stringify([...points,...nearLoose])})put(x,y,m,move);
   let id=groups.reduce((n,b)=>Math.max(n,b.id),0)+1;
   const cells=${JSON.stringify(support.cells)};
   for(const [x,y,m] of cells)put(x,y,m,id);
   groups.push({id,cells:Int32Array.from(cells,([x,y])=>x+y*W),materials:Uint8Array.from(cells,c=>c[2]),
    foundation:${JSON.stringify(support.feet)},rest:12,vx:0,vy:0,omega:0});
   setCellDamage(${at(159,64)},.562345);
   bondScars.set(gridKey(${at(159,63)},${at(159,64)}),.375);
   bondScars.set(gridKey(${at(159,63)},${at(160,63)}),.625);
   id++;put(${caveX},${caveY},4,id);
   groups.push({id,cells:Int32Array.of(${at(caveX,caveY)}),materials:Uint8Array.of(4),foundation:[],rest:12,vx:0,vy:0,omega:0});
   setCellDamage(${at(caveX,caveY)},.76234);
   // Relocate a real fixture with its original ID metadata retained.
   const fixture=groups.find(b=>b.fixture?.id==='hall.case');
   const shifted=Array.from(fixture.cells,(i,k)=>[(i%W)+16,Math.floor(i/W),fixture.materials[k]]);
   for(const i of fixture.cells)put(i%W,Math.floor(i/W),0);
   for(const [x,y,m] of shifted)put(x,y,m,fixture.id);
   fixture.cells=Int32Array.from(shifted,([x,y])=>x+y*W);
   fixture.foundation=fixture.foundation?.map(i=>i+16)??[];
  })()`);
  assert.deepEqual(await probe(),want(points));
  await lowerResidency(true);
  const snapshot=(await read()).save,t=snapshot.world.terrain;
  for(const [i,m] of expectedLoose)assert.ok(t.loose.some(([j,n,type])=>i>=j&&i<j+n&&type===m));
  for(const i of fixedZero)assert.ok(t.fixed.some(([j,n,m])=>i>=j&&i<j+n&&m===0));
  const rigid=t.bodies.find(b=>b.feet.includes(support.feet[0]));
  assert.deepEqual(rigid.feet,support.feet);
  assert.deepEqual(rigid.runs.flatMap(([i,n,m])=>Array.from({length:n},(_,k)=>[i+k,m])),bCells);
  assert.ok(t.bodies.some(b=>b.fixture==='hall.case'&&b.size>1));
  assert.ok(t.damage.some(([i,d])=>i===at(159,64)&&d===.562));
  assert.ok(t.bonds.some(([i,j,d])=>i===at(159,63)&&j===at(159,64)&&d===.375));
  await run("expEnter('frontier6')");
  assert.equal(await run('adventure.terraceChunk.resident'),false);
  await lowerResidency(false);
  await run("expEnter('frontier5')");
  const {raw,save}=await read();
  assert.equal(sign(save),sign(snapshot),'owner and material archives produce the same canonical snapshot');
  await page.reload();
  assert.equal(await run('adventure.terraceChunk.resident'),false);
  assert.deepEqual(await probe(),want(points));
  await run("expEnter('frontier7')");
  assert.deepEqual(await probe(),want(points));
  assert.equal(await run(`get(${caveX},${caveY})`),4);
  assert.equal(sign((await read()).save),sign(snapshot));

  // Preserve the identity of a rigid body and its bond across the last
  // native row and first potentially retired row. Its cells are read
  // through the production accessors whether the lower storage is hot.
  const crossX=15*M.map.width+20,crossY=131,cross=at(crossX,crossY),crossBelow=at(crossX,crossY+1);
  await run(`(()=>{
   const id=groups.reduce((n,b)=>Math.max(n,b.id),0)+1;
   put(${crossX},${crossY},4,id);put(${crossX},${crossY+1},6,id);
   const b={id,cells:Int32Array.of(${cross},${crossBelow}),materials:Uint8Array.of(4,6),foundation:[],rest:12,vx:0,vy:0,omega:0};
   window.rasterBankCrossingFixture=b;groups.push(b);bondScars.set(gridKey(${cross},${crossBelow}),.187);
  })()`);
  const rigidRead=expected=>run(`(()=>{
   const i=${cross},id=(${ownerRead})(i),b=groups.find(b=>b.id===id);
   return [id>0,id===(${ownerRead})(${crossBelow}),get(${crossX},${crossY}),get(${crossX},${crossY+1}),
    Array.from(b.cells),gridBond(${cross},${crossBelow}),${expected}?(b===window.rasterBankCrossingFixture):true];
  })()`);
  const rigidExpectation=[true,true,4,6,[cross,crossBelow],.187,true];
  assert.deepEqual(await rigidRead(true),rigidExpectation);
  await run("expEnter('frontier5')");
  await lowerResidency(false);
  assert.deepEqual(await rigidRead(true),rigidExpectation);
  const crossSaved=(await read()).save;
  assert.deepEqual(crossSaved.world.terrain.bodies.find(b=>b.runs[0][0]===cross),{
   runs:[[cross,1,4],[crossBelow,1,6]],feet:[]
  });
  assert.ok(crossSaved.world.terrain.bonds.some(([i,j,d])=>i===cross&&j===crossBelow&&d===.187));
  await page.reload();
  assert.deepEqual(await rigidRead(false),rigidExpectation);

  // A write in the lower portion while the player is far away may
  // mount it. The same write must not change any unrelated upper/lower
  // samples or the crossing group's ID, material or bond.
  const targetX=crossX+4,targetY=139;
  await run(`put(${targetX},${targetY},7,0)`);
  await lowerResidency(true);
  assert.equal(await run(`get(${targetX},${targetY})`),7);
  assert.deepEqual(await probe(),want(points));
  assert.deepEqual(await rigidRead(false),rigidExpectation);
  assert.ok((await read()).save.world.terrain.fixed.some(([i,n,m])=>i<=at(targetX,targetY)&&i+n>at(targetX,targetY)&&m===7));

  await page.addInitScript(({raw,primary,backup})=>{localStorage.setItem(backup,raw);localStorage.setItem(primary,'{bad')},{raw,primary,backup});
  await page.reload();
  assert.equal(await run("recoveryMessage.includes('バックアップ')"),true);
  assert.deepEqual(await probe(),want(points));
  assert.equal(sign((await read()).save),sign(snapshot));
  assert.deepEqual(errors,[]);
  console.log('PASS canonical terrain raster save checks',sign(snapshot));
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
