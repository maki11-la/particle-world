'use strict';
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const fs=require('node:fs/promises');
const M=require('../expedition.js');
const {harness}=require('./harness.cjs');
const primary='particle-world-expedition-v1',old=process.env.PW_UPPER_PRISTINE_ONLY==='1';
const W=M.terrainWidth,base=13*M.map.width,ground=M.generateFrontier(0,6).heights;
const points=[201,196].map((lx,k)=>({x:base+lx,y:ground[lx]-1,m:k?2:4,i:base+lx+(ground[lx]-1)*W}));
const sha=t=>createHash('sha256').update(JSON.stringify(t)).digest('hex');
const status='(()=>{const f=adventure.frontierPilot;return {resident:f.resident,pinned:f.pinned??null,archived:(f.archive?.singletons??[]).map(b=>b.cells[0])}})()';
(async()=>{
 const h=await harness();
 const importFile=process.env.PW_UPPER_SINGLETON_IN,exportFile=process.env.PW_UPPER_SINGLETON_OUT;
 const prior=importFile?M.readSave(await fs.readFile(importFile,'utf8')):null;
 if(importFile)assert.ok(prior);
 try{
  async function world(use){
   const page=await h.browser.newPage(),errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   try{
    const profile=prior??M.fresh();profile.world.frontierGeneration=2;profile.world.frontierSeed=0;
    await page.addInitScript(({profile,primary})=>{
     window.requestAnimationFrame=()=>0;Math.random=()=>.4;
     if(!localStorage.getItem(primary))localStorage.setItem(primary,JSON.stringify(profile));
    },{profile,primary});
    await page.goto(h.url+'/?scene=adventure');
    const run=code=>page.evaluate(code=>window.__test.run(code),code);
    const read=async()=>{
     const raw=await run('persistProfile()&&localStorage.getItem(saveKey)'),s=M.readSave(raw);
     assert.ok(s);
     assert.equal(s.world.frontierChunks,undefined,'archives reuse the original authoritative terrain field');
     return {raw,terrain:s.world.terrain};
    };
    const result=await use(page,run,read);
    assert.deepEqual(errors,[]);return result;
   }finally{await page.close()}
  }
  function checkSaved(t){
   for(const {i,m} of points)assert.deepEqual(t.bodies.filter(b=>b.runs.some(([j,n])=>i>=j&&i<j+n)),[{runs:[[i,1,m]],feet:[]}]);
  }
  function supportedInstall(testPoints=points,extra=''){
   return `(()=>{
    window.proofRubble=[];
    let id=groups.reduce((max,b)=>Math.max(max,b.id),0);
    for(const {x,y,m,i} of ${JSON.stringify(testPoints)}){
     if(get(x,y)!==0||!get(x,y+1)||cellOwner(i+W)!==0)throw Error('fixture loses physical owner-zero support');
     id++;put(x,y,m,id);
     const rigid=rigidState([{x,y,m,slot:0}]);rigid.rest=15;
     const b={id,cells:Int32Array.of(i),materials:Uint8Array.of(m),foundation:[],rest:15,vx:0,vy:0,omega:0,rigid};
     groups.push(b);window.proofRubble.push({b,rigid});
    }
    ${extra}
   })()`;
  }
  if(prior){
   const hash=await world(async(page,run,read)=>{
    assert.equal(await run('adventure.room'),'frontier3');
    assert.deepEqual(await run('captureTerrain()'),prior.world.terrain);
    await run("expEnter('frontier5');expEnter('frontier6')");
    const t=(await read()).terrain;checkSaved(t);assert.deepEqual(t,prior.world.terrain);
    return sha(t);
   });
   console.log('PASS actual previous singleton saves',hash);
   return;
  }
  const main=await world(async(page,run,read)=>{
   await run("expEnter('frontier5');expEnter('frontier6')");
   await run(supportedInstall());
   const slots=()=>run(`window.proofRubble.map(({b,rigid})=>({
    id:b.id,slot:groups.indexOf(b),rigid:b.rigid===rigid,dormant:!!b.frontierDormant,
    live:[cellMaterial(b.cells[0]),cellOwner(b.cells[0])],reachable:weaponBody(b.id)===b
   }))`);
   const original=await slots(),hot=(await read()).terrain;
   checkSaved(hot);
   assert.ok(original.every(row=>row.slot>=0&&row.rigid&&row.reachable&&!row.dormant));
   await run("expEnter('frontier3')");
   const p=await run(status),sleeping=await slots();
   assert.equal(p.resident,old);
   if(old)assert.deepEqual(sleeping,original);
   else{
    assert.deepEqual(p.archived,points.map(p=>p.i).sort((a,b)=>a-b));
    assert.deepEqual(sleeping,original.map(row=>({...row,dormant:true,live:[0,0],reachable:false})),
     'the two bodies reserve their same slots, IDs and rigid objects without live owned cells');
   }
   const cold=await read();
   assert.deepEqual(cold.terrain,hot);
   if(exportFile)await fs.writeFile(exportFile,cold.raw);
   const writeX=base+76,writeY=97;
   await run(`put(${writeX},${writeY},6)`);
   assert.equal(await run(`get(${writeX},${writeY})`),6);
   assert.deepEqual(await slots(),original,'remote write mounts before it can overwrite dormant body ownership');
   await run(`put(${writeX},${writeY},0)`);
   assert.deepEqual((await read()).terrain,hot);
   await run("expEnter('frontier5');expEnter('frontier6')");
   assert.deepEqual(await slots(),original,'ordinary return restores exactly the same objects without renumbering');

   if(!old){
    await run("expEnter('frontier3')");
    assert.equal((await run(status)).resident,false);
    await run(`rebuild(new Set([cellOwner(${points[0].i})||adventure.frontierPilot.archive.singletons[0].id]))`);
    assert.equal((await run(status)).resident,true,'a targeted cold owner remounts before it can be removed');
    checkSaved((await read()).terrain);
   }

   // Trigger a real all-body regroup from a remote region. The stock
   // engine reassigns IDs in packed scan order; parked rubble must not
   // disappear or be reordered differently because its array is dormant.
   await run("expEnter('frontier3');put(188,113,0);rebuild()");
   if(!old)assert.equal((await run(status)).resident,true,'regroup brings the old owners into the solver before scanning');
   const regrouped=(await read()).terrain;checkSaved(regrouped);
   const ordered=await run(`${JSON.stringify(points)}.map(({i})=>{
    const id=cellOwner(i),slot=groups.findIndex(b=>b.id===id);return [id,slot,groups[slot].cells[0]];
   })`);
   assert.ok(ordered.every((o,k)=>o[0]>0&&o[1]>=0&&o[2]===points[k].i));
   await page.reload();
   assert.deepEqual(await run('captureTerrain()'),regrouped);
   await run("expEnter('frontier5');expEnter('frontier6')");
   assert.deepEqual((await read()).terrain,regrouped);
   return {hot:sha(hot),regrouped:sha(regrouped),ordered};
  });
  const cases=[
   ['body moving','window.proofRubble[0].b.rigid.vx=.3'],
   ['body not settled','window.proofRubble[0].b.rigid.rest=0'],
   ['body rotating','window.proofRubble[0].b.rigid.omega=.02'],
   ['hot support',`heat.set(${points[0].i+W},.8)`],
   ['bond crossing retained floor',`bondScars.set(gridKey(${(base+116)+111*W},${(base+116)+112*W}),.4)`]
  ];
  for(const [label,change] of cases)await world(async(page,run)=>{
   await run("expEnter('frontier5');expEnter('frontier6')");
   await run(supportedInstall([points[0]],change));
   await run("expEnter('frontier3')");
   const end=await run(status);
   assert.equal(end.resident,true,label);
   assert.deepEqual(end.archived,[],label);
   assert.deepEqual(await run(`[cellMaterial(${points[0].i}),cellOwner(${points[0].i})===window.proofRubble[0].b.id]`),[points[0].m,true],label);
  });
  console.log('PASS upper singleton orders and save',JSON.stringify(main));
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
