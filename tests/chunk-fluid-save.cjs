const assert=require('node:assert/strict');
const Expedition=require('../expedition.js');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;Math.random=()=>.4});
  await page.goto(h.url+'/?scene=adventure&seed=456&terrain=legacy');
  await page.waitForFunction(()=>window.__test?.run('!!adventure'));
  const run=s=>page.evaluate(s=>window.__test.run(s),s);
  const result=await run(`(()=>{streamStart(1410,96);let s=adventure.stream;
    profile.world.ecology={sites:{},fluid:Array.from({length:16},(_,i)=>({x:1410+i*.12,y:85,m:WATER,vx:0,vy:0,t:0,burn:0,active:false})),thermal:[]};
    ecoRestore();streamRecord(s);streamLoad(s,1420,112);
    const count=adventure.waterDrops.length,active=profile.world.ecology.fluid.every(r=>typeof r.active==='boolean');
    const written=commitProfileSnapshot(profile),raw=localStorage.getItem(saveKey),save=JSON.parse(raw);
    return {count,active,bytes:raw.length,written,warn:saveWarning,fluid:save.world.ecology.fluid.length,raw};})()`);
  assert.equal(result.count,16);assert.ok(result.active&&result.written&&!result.warn);assert.ok(result.bytes<50000);assert.equal(result.fluid,16);
  // Small snapshots from the previous bug can still be read; shed the
  // transient resident-object flag without discarding any liquid record.
  const old=JSON.parse(result.raw);old.world.ecology.fluid[0].active={accidentalResident:{cells:[1,2,3]}};
  const loaded=Expedition.readSave(JSON.stringify(old));assert.ok(loaded);assert.equal(loaded.world.ecology.fluid[0].active,true);
  assert.equal(loaded.world.ecology.fluid.length,16);assert.deepEqual(errors,[]);
  console.log('PASS chunk liquid save: 16 drops preserved, boolean residency, bytes',result.bytes);
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exit(1)});
