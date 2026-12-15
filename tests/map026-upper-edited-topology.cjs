'use strict';
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const M=require('../expedition.js');
const {harness}=require('./harness.cjs');
const primary='particle-world-expedition-v1';
const oldPilot=process.env.PW_UPPER_PRISTINE_ONLY==='1';
const W=M.terrainWidth,base=M.map.width*13,room='frontier6',seed=0;
const plan=M.generateFrontier(seed,6),[ox,oy]=plan.rects.find(r=>r[4]===6),x=base+ox;
const idx=(x,y)=>x+y*W,i=idx(x,oy),d=.640523,scar=.371234,severed=1.15;
const hash=t=>createHash('sha256').update(JSON.stringify(t)).digest('hex');
const newState='(()=>{const p=adventure.frontierPilot;return p?{resident:p.resident,evictions:p.evictions,loads:p.loads,pinned:!!p.pinned,archived:!!p.archive}:null})()';
(async()=>{
 const h=await harness();
 try{
  async function newWorld(use){
   const page=await h.browser.newPage(),errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   try{
    const profile=M.fresh();profile.world.frontierGeneration=2;profile.world.frontierSeed=seed;
    await page.addInitScript(({profile,primary})=>{
     window.requestAnimationFrame=()=>0;Math.random=()=>.4;
     if(!localStorage.getItem(primary))localStorage.setItem(primary,JSON.stringify(profile));
    },{profile,primary});
    await page.goto(h.url+'/?scene=adventure');
    const run=code=>page.evaluate(code=>window.__test.run(code),code);
    const read=async()=>{
     const raw=await run('persistProfile()&&localStorage.getItem(saveKey)'),s=M.readSave(raw);
     assert.ok(s);assert.equal(s.world.frontierGeneration,2);assert.equal(s.world.frontierSeed,seed);
     return s.world.terrain;
    };
    await run("expEnter('frontier5');expEnter('frontier6')");
    const p=await run(newState);
    assert.ok(p?.resident,'the fixture seed must be eligible for the real upper-region pilot');
    const result=await use(page,run,read);
    assert.deepEqual(errors,[]);
    return result;
   }finally{await page.close()}
  }
  const digest=await newWorld(async(page,run,read)=>{
   const probe=()=>run(`[get(${x},${oy}),get(${x+1},${oy}),get(${x+2},${oy}),cellOwner(${i+1}),
    cellDamage(${i+1}),gridBond(${i+1},${i+2}),gridBond(${i+2},${i+3})]`);
   await run(`put(${x},${oy},0);put(${x+1},${oy},4);put(${x+2},${oy},7);
    setCellDamage(${i+1},${d});bondScars.set(gridKey(${i+1},${i+2}),${scar});
    bondScars.set(gridKey(${i+2},${i+3}),${severed});rebuild()`);
   assert.deepEqual(await probe(),[0,4,7,0,Math.fround(d),scar,severed]);
   const hot=await read();
   assert.ok(hot.damage.some(([j,v])=>j===i+1&&v===.641));
   assert.ok(hot.bonds.some(([a,b,v])=>a===i+1&&b===i+2&&v===.371));
   assert.ok(hot.bonds.some(([a,b,v])=>a===i+2&&b===i+3&&v===severed));
   function parked(p){
    assert.equal(p.resident,oldPilot);
    if(oldPilot)assert.ok(p.pinned);
    else {assert.ok(p.archived);assert.ok(!p.pinned);}
   }
   await run("expEnter('frontier3')");
   parked(await run(newState));
   if(!oldPilot)assert.deepEqual(await run(`[cellMaterial(${i+1}),cellDamage(${i+1}),gridBond(${i+1},${i+2})]`),
    [0,0,0],'cold values were removed from the live solver rather than copied');
   assert.deepEqual(await read(),hot,'retreat preserves unchanged v1 canonical arrays');
   await run("expEnter('frontier5');expEnter('frontier6')");
   assert.deepEqual(await probe(),[0,4,7,0,Math.fround(d),scar,severed],
    'same-session warm restores exact Float32 fatigue and unrounded bond scars');
   await run("expEnter('frontier3')");
   assert.deepEqual(await read(),hot);
   await page.reload();
   parked(await run(newState));
   assert.deepEqual(await run('captureTerrain()'),hot);
   await run("expEnter('frontier5');expEnter('frontier6')");
   assert.deepEqual(await probe(),[0,4,7,0,Math.fround(.641),.371,severed],
    'reload uses the original rounded v1 records, not a regenerated patch');
   if(!oldPilot){
    await run("expEnter('frontier3')");
    assert.equal((await run(newState)).resident,false);
    await run(`put(${x+1},${oy},0)`);
    assert.deepEqual(await run(`[cellMaterial(${i+1}),gridBond(${i+1},${i+2}),gridBond(${i+2},${i+3})]`),
     [0,0,severed],'remote put clears the original cold scar but preserves its unrelated neighbour');
   }
   return hash(hot);
  });

  const cases=[
   ['cross-boundary scar',`bondScars.set(gridKey(${idx(base+116,111)},${idx(base+116,112)}),.25)`,
    `gridBond(${idx(base+116,111)},${idx(base+116,112)})===.25`],
   ['edited retained foundation',`put(${base+124},112,0)`,`get(${base+124},112)===0`],
   ['active heat',`heat.set(${i+1},.43)`,`heat.get(${i+1})===.43`],
   ['movable owner',`put(${x+1},${oy-1},3,-1)`,`cellOwner(${idx(x+1,oy-1)})===-1`],
   ['rigid owner',`(()=>{const id=groups.reduce((v,b)=>Math.max(v,b.id),0)+1;
    put(${x+1},${oy-1},4,id);put(${x+2},${oy-1},4,id);
    groups.push({id,cells:Int32Array.of(${idx(x+1,oy-1)},${idx(x+2,oy-1)}),materials:Uint8Array.of(4,4),
     foundation:[],rest:0,vx:.2,vy:0,omega:0});
   })()`,`cellOwner(${idx(x+1,oy-1)})>0&&cellOwner(${idx(x+2,oy-1)})===cellOwner(${idx(x+1,oy-1)})`],
   ['floating fixed segment',`(()=>{const z=${base+135},y=100;
    put(z-1,y,0);put(z+1,y,0);put(z,y-1,0);put(z,y+1,0);put(z,y,6,0);
   })()`,`get(${base+135},100)===6`]
  ];
  const pinned=[];
  for(const [name,mutate,probe] of cases)await newWorld(async(page,run)=>{
   await run(mutate);
   assert.equal(await run(probe),true,name);
   await run("expEnter('frontier3')");
   const p=await run(newState);
   assert.equal(p.resident,true,name+' must keep real cells and dependencies live');
   assert.equal(await run(probe),true,name+' cannot be discarded');
   assert.ok(p.pinned,name);
   pinned.push(name);
  });
  if(!oldPilot)await newWorld(async(page,run)=>{
   const result=await run(`(()=>{
    const p=adventure.frontierPilot,z=p.x0,i=z-1+110*W;
    put(z,111,2);put(z,110,2);put(z-1,110,2);put(z-1,111,0);put(z-2,110,0);
    rebuild();
    const probe=()=>[cellMaterial(i),cellOwner(i),cellMaterial(i+W)];
    const before=probe();
    expEnter('frontier3');rebuild();
    return [before,p.resident,p.pinned,probe()];
   })()`);
   assert.deepEqual(result,[[2,0,0],true,'boundary-support',[2,0,0]],
    'above-floor exterior overhang is supported only through the lateral pilot edge');
  });
  console.log('PASS edited upper terrain topology' ,JSON.stringify({digest,pinned}));
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
