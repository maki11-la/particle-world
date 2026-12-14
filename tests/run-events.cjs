const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
const M=require('../expedition.js');
const select=(prior,x)=>M.rollRunEvent(prior,()=>x);
const events=new Set([0,.3,.6,.99].map(n=>select(null,n).id));
assert.equal(events.size,4);
for(const id of events)for(const x of [0,.4,.9])assert.notEqual(select({id},x).id,id);
const legacy=M.fresh();delete legacy.world.runEvent;
assert.equal(M.readSave(JSON.stringify(legacy)).world.runEvent,null);
for(const bad of [{id:'made-up',claimed:false},{id:'supply',claimed:1},{id:['supply'],claimed:false}]){
 const raw=M.fresh();raw.world.runEvent=bad;assert.equal(M.readSave(JSON.stringify(raw)),null);
}
(async()=>{const h=await harness(),page=h.page,errors=[];page.on('pageerror',e=>errors.push(e.message));
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 const press=()=>page.keyboard.press('KeyE');
 const stats=()=>run('[profile.world.runEvent.id,profile.world.runEvent.claimed,profile.world.materials.wood,profile.world.materials.metal,profile.shards]');
 try{
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>1;Math.random=()=>0;});
  await page.goto(h.url+'/?scene=adventure');
  assert.deepEqual(await stats(),['supply',false,0,0,0]);
  await run("expEnter('factory');p.x=expRoomBase()+180;p.y=96;persistProfile()");
  await press();
  assert.deepEqual(await stats(),['supply',false,0,0,0],'guarded cache');
  await run('for(const e of enemies)defeatEnemy(e);expeditionStep();profile.world.materials.wood=999997');
  await press();
  assert.deepEqual(await stats(),['supply',false,999997,0,0],'no partial reward');
  await run('profile.world.materials.wood=0');
  await press();
  assert.deepEqual(await stats(),['supply',true,4,2,0]);
  await page.reload();
  assert.deepEqual(await stats(),['supply',true,4,2,0]);
  await run('p.x=expRoomBase()+180;p.y=96');await press();
  assert.deepEqual(await stats(),['supply',true,4,2,0],'once per expedition');
  await page.locator('#replay').click();
  assert.deepEqual(await stats(),['signal',false,4,2,0],'forced low roll must not repeat supply');
  await run("expEnter('lab');p.x=expRoomBase()+239;p.y=96;for(const e of enemies)defeatEnemy(e);expeditionStep();profile.world.materials.metal=0;persistProfile()");
  await press();
  assert.deepEqual(await stats(),['signal',false,4,0,0],'repair needs a metal');
  await page.reload();
  await run('p.x=expRoomBase()+239;p.y=96;profile.world.materials.metal=1');
  // A failed write must not leave the claim marked or reward duplicated.
  await run('window.storeWrite=Storage.prototype.setItem;Storage.prototype.setItem=function(){throw Error("quota")}');
  await press();
  assert.deepEqual(await stats(),['signal',false,4,1,0]);
  await run('Storage.prototype.setItem=storeWrite');
  await press();
  assert.deepEqual(await stats(),['signal',true,4,0,7]);
  assert.equal(await run('expAllClear()'),false);
  assert.deepEqual(errors,[]);
  console.log('PASS MAP-009: non-repeating random encounter, guarded rewards, capacity/repair gates, reload, failed write rollback and no duplicate reward');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
