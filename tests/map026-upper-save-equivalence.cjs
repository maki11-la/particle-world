'use strict';
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const fs=require('node:fs/promises');
const M=require('../expedition.js');
const {harness}=require('./harness.cjs');
const primary='particle-world-expedition-v1';
const target='frontier6',base=M.map.width*13,W=M.terrainWidth,seed=0;
const plan=M.generateFrontier(seed,6),ore=plan.rects.find(r=>r[4]===6);
const cutX=base+ore[0],cutY=ore[1],cutI=cutX+cutY*W;
const scarI=cutI+1,scarJ=cutI+2,site={room:target,x:196,y:87},oldSite={room:'workshop',x:126,y:96};
const sha=t=>createHash('sha256').update(JSON.stringify(t)).digest('hex');
const oldPilot=process.env.PW_UPPER_PRISTINE_ONLY==='1';
const runtimeState='(()=>{const p=adventure.frontierPilot;return p?{resident:p.resident,loads:p.loads,evictions:p.evictions,pinned:p.pinned??null,archived:!!p.archive}:null})()';
const prior=M.fresh();prior.world.frontierGeneration=2;prior.world.frontierSeed=seed;
prior.inventory=[{id:'saved-pilot-kit',base:'boostHammer',level:1,rarity:0,affixes:[]}];
prior.equipped.weapon='saved-pilot-kit';prior.shards=17;
Object.assign(prior.world,{home:oldSite,parts:[{side:1,kind:'floor',material:'wood'}],
 storage:[{id:'saved-warehouse',base:'charm',level:1,rarity:0,affixes:[]}],materials:{wood:11,metal:2}});
(async()=>{
 const compare=process.env.PW_UPPER_LEGACY_IN,exportFile=process.env.PW_UPPER_LEGACY_OUT,cutOnlyFile=process.env.PW_UPPER_LEGACY_CUT_OUT;
 const expected=compare?M.readSave(await fs.readFile(compare,'utf8')):null;
 if(compare)assert.ok(expected,'known legacy fixture is valid');
 const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.addInitScript(({profile,primary})=>{
   window.requestAnimationFrame=()=>0;Math.random=()=>.4;
   if(!localStorage.getItem(primary))localStorage.setItem(primary,JSON.stringify(profile));
  },{profile:expected??prior,primary});
  await page.goto(h.url+'/?scene=adventure');
  const run=code=>page.evaluate(code=>window.__test.run(code),code);
  const snap=()=>run('captureTerrain()');
  const read=async()=>{
   const raw=await run('persistProfile()&&localStorage.getItem(saveKey)'),s=M.readSave(raw);
   assert.ok(s);assert.equal(s.world.frontierGeneration,2);assert.equal(s.world.frontierSeed,seed);
   assert.deepEqual(s.inventory,prior.inventory);assert.deepEqual(s.equipped,prior.equipped);assert.equal(s.shards,prior.shards);
   return {s,raw};
  };
  const state=async()=>run(`(()=>{
   const bases=Expedition.allBases(profile.world),now=bases.find(b=>b.home.room==='${target}'),
    previous=bases.find(b=>b.home.room==='workshop'),floor=intactBody(now.parts[0]);
   return {material:get(${cutX},${cutY}),damage:cellDamage(${scarI}),scar:gridBond(${scarI},${scarJ}),
    home:now.home,wood:profile.world.materials.wood,oldHome:previous.home,oldStorage:previous.storage,
    floor:Array.from(floor.cells,i=>[i%W,Math.floor(i/W),get(i%W,Math.floor(i/W))]),
    oldFloorCount:intactBody(previous.parts[0]).cells.length};
  })()`);
  const expectedFloor=Array.from({length:10},(_,j)=>[base+site.x+9+j,102,4]);
  function checkCutParked(p){
   if(!p)return;
   assert.equal(p.resident,oldPilot,
    oldPilot?'legacy implementations keep supported edits live':'supported fixed edits are genuinely retired');
   if(oldPilot)assert.ok(p.pinned);else assert.ok(p.archived);
  }
  const checkCut=async()=>assert.deepEqual(await run(`[get(${cutX},${cutY}),cellDamage(${scarI}),gridBond(${scarI},${scarJ})]`),[0,.625,.375]);
  const check=async()=>{
   assert.deepEqual(await state(),{material:0,damage:Math.fround(.625),scar:.375,home:site,
    wood:10,oldHome:oldSite,oldStorage:prior.world.storage,floor:expectedFloor,oldFloorCount:10});
  };
  if(expected){
   // A real previous build wrote this profile with Frontier 6 already
   // modified but the active checkpoint in a distant region.
   assert.equal(await run('adventure.room'),'frontier3');
   assert.deepEqual(await snap(),expected.world.terrain);
   const early=await run(runtimeState);
   if(expected.world.home.room===target){if(early)assert.equal(early.resident,true);}
   else checkCutParked(early);
   await run("expEnter('frontier5');expEnter('frontier6')");
   await checkCut();
   if(expected.world.home.room===target)await check();
   else assert.deepEqual((await read()).s.world.home,oldSite);
   assert.deepEqual((await read()).s.world.terrain,expected.world.terrain);
   assert.deepEqual(errors,[]);
   console.log('PASS actual prior upper-region save',JSON.stringify({canonical:sha(expected.world.terrain),built:expected.world.home.room===target}));
   return;
  }

  assert.equal(await run("adventure.states.has('frontier6')"),false);
  const before=await snap(),cold=await run(runtimeState);
  if(cold){
   assert.equal(cold.resident,false);assert.equal(cold.loads,0);
   assert.equal(await run(`cellMaterial(${cutI})`),0,'cold strip has no generated live mineral cell');
  }
  const coldSave=await read();
  if(coldSave.s.world.terrain)assert.deepEqual(coldSave.s.world.terrain,before);
  await page.reload();
  assert.equal(await run("adventure.states.has('frontier6')"),false);
  assert.deepEqual(await snap(),before,'logical terrain is preserved on a never-visited reload');
  await run("expEnter('frontier5');expEnter('frontier6')");
  assert.equal(await run(`get(${cutX},${cutY})`),6,'original mineral is real after first entry');
  assert.deepEqual(await snap(),before,'the first materialization is byte-equivalent to initial canonical terrain');
  const entered=await run(runtimeState);
  if(cold){assert.equal(entered.resident,true);assert.equal(entered.loads,1);}
  await run("expEnter('frontier3')");
  assert.deepEqual(await snap(),before,'unedited retreat is logically the same while parked');
  if(cold){
   const retired=await run(runtimeState);
   assert.equal(retired.resident,false);assert.equal(retired.evictions,1);
   assert.equal(await run(`cellMaterial(${cutI})`),0);
  }
  await run("expEnter('frontier5');expEnter('frontier6')");
  assert.equal(await run(`get(${cutX},${cutY})`),6,'a pristine return reconstructs the same mineral');
  await run(`put(${cutX},${cutY},0);setCellDamage(${scarI},.625);bondScars.set(gridKey(${scarI},${scarJ}),.375)`);
  const cutOnly=await snap();
  await run("expEnter('frontier3')");
  const cutState=await run(runtimeState);
  checkCutParked(cutState);
  const beforeBuild=await read();
  assert.deepEqual(beforeBuild.s.world.terrain,cutOnly);
  if(cutOnlyFile)await fs.writeFile(cutOnlyFile,beforeBuild.raw);
  await page.reload();
  assert.deepEqual(await snap(),cutOnly);
  const reloadedCut=await run(runtimeState);
  checkCutParked(reloadedCut);
  await run("expEnter('frontier5');expEnter('frontier6')");
  await checkCut();
  const built=await run(`(()=>{
   p.x=${base+site.x};p.y=${site.y};p.on=true;vy=xrem=yrem=0;refreshExpeditionContext();
   const place=createOutpost(),reason=buildOptions(1,'floor','wood')?.reason,floor=changePart(1,'floor','wood',false);
   return {place,reason,floor};
  })()`);
  assert.deepEqual(built,{place:true,reason:'',floor:true});
  await check();
  const edited=await snap();
  const fixedAt=(t,i)=>t.fixed.find(([j,n])=>j<=i&&i<j+n)?.[2]??(i>=112*W?2:0);
  assert.equal(fixedAt(before,cutI),6);
  assert.equal(fixedAt(edited,cutI),0,'the terrain cut is encoded against the original zero-or-stone datum');
  assert.ok(edited.damage.some(([i,d])=>i===scarI&&d===.625));
  assert.ok(edited.bonds.some(([i,j,d])=>i===scarI&&j===scarJ&&d===.375));
  await run("expEnter('frontier3')");
  const awayState=await run(runtimeState);
  if(awayState){assert.equal(awayState.resident,true);assert.ok(awayState.pinned);}
  const away=await read();
  assert.deepEqual(away.s.world.terrain,edited);
  assert.equal(away.s.checkpoint.room,'frontier3');
  if(exportFile)await fs.writeFile(exportFile,away.raw);
  await page.reload();
  assert.equal(await run('adventure.room'),'frontier3');
  assert.deepEqual(await snap(),edited,'saved modifications are not regenerated while away');
  await run("expEnter('frontier5');expEnter('frontier6')");
  await check();
  assert.deepEqual((await read()).s.world.terrain,edited);
  assert.deepEqual(errors,[]);
  console.log('PASS upper region canonical save',JSON.stringify({neverVisited:sha(before),edited:sha(edited),cold,entered,after:await run(runtimeState)}));
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
