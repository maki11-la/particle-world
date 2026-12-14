const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
const M=require('../expedition.js');
const old=M.fresh();delete old.world.serviceRoute;
assert.deepEqual(M.readSave(JSON.stringify(old)).world.serviceRoute,{id:'outage',restored:false});
for(const bad of [null,{id:'other',restored:false},{id:['fire'],restored:false},{id:'flood',restored:1}]){
 const raw=M.fresh();raw.world.serviceRoute=bad;
 assert.equal(M.readSave(JSON.stringify(raw)),null);
}
// All three tunnels on both layouts must leave the ordinary route usable.
// Default pathfinding, including NPC travel, cannot see closed edges.
for(const routeVariant of [0,1]){
 const run={routeVariant},rooms=M.map.allRooms;
 for(let i=0;i<3;i++){
  run.serviceRoute=M.nextServiceRoute(run.serviceRoute);
  const ends=rooms.filter(room=>M.doors(room,run,true).some(d=>d.hazard));
  assert.equal(ends.length,2);
  for(const room of rooms)assert.deepEqual(M.doors(room,run),M.doors(room,{routeVariant}));
  for(const room of ends){
   assert.ok(!M.map.rooms.includes(room));
   const door=M.doors(room,run,true).find(d=>d.hazard);
   assert.ok(!M.doors(room,run).some(d=>d.to===door.to));
   assert.ok(M.doors(room,run).every(d=>Math.abs(d.x-door.x)>26));
  }
  run.serviceRoute.restored=true;
  for(const room of ends){
   const other=ends.find(r=>r!==room),door=M.doors(room,run).find(d=>d.to===other.id);
   assert.ok(door&&!door.hazard);
   assert.ok(M.doors(other,run).some(d=>d.to===room.id&&d.x===door.arrival&&d.arrival===door.x));
  }
 }
}
(async()=>{
 const h=await harness(),page=h.page,errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 const press=()=>page.keyboard.press('KeyE');
 const at=async(room,x=59)=>run("expEnter('"+room+"',"+x+");tick=15;expeditionStep();drawExpeditionBackdrop();drawExpedition();persistProfile()");
 const state=()=>run('[adventure.room,profile.world.serviceRoute.id,profile.world.serviceRoute.restored,expAllClear()]');
 const blocked=page.locator('#expeditionMap .miniBlocked title');
 try{
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>1});
  await page.goto(h.url+'/?scene=adventure');
  await page.locator('#expeditionMap summary').click();
  await at('factory');
  assert.match(await blocked.textContent(),/試験線.*停電.*通行止め/);
  await press();
  assert.match(await run('battle.notice'),/警備/);
  assert.deepEqual(await state(),['factory','outage',false,false]);
  await run('for(const e of enemies)defeatEnemy(e);expeditionStep()');
  assert.match(await page.locator('#objective').textContent(),/予備電源/);
  await run('window.write=Storage.prototype.setItem;Storage.prototype.setItem=()=>{throw Error("quota")}');
  await press();
  assert.deepEqual(await state(),['factory','outage',false,false]);
  assert.equal(await blocked.count(),1);
  await run('Storage.prototype.setItem=write');
  await press();
  assert.equal(await blocked.count(),0);
  assert.deepEqual(await state(),['factory','outage',true,false]);
  await press();
  assert.deepEqual(await state(),['trial','outage',true,false]);
  assert.match(await page.locator('#mapRoute').textContent(),/工場への近道/);
  await page.reload();
  assert.deepEqual(await state(),['trial','outage',true,false]);
  await run('p.x=expRoomBase()+56;p.y=96;refreshExpeditionContext()');await press();
  assert.deepEqual(await state(),['factory','outage',true,false]);
  await page.locator('#replay').click();
  await at('trial');await press();
  assert.deepEqual(await state(),['trial','flood',false,false]);
  assert.match(await run('battle.notice'),/浸水.*旧庁舎.*排水/);
  assert.doesNotMatch(await run('expeditionMapInfo().route'),/近道/);
  await at('ruin');
  await run('for(const e of enemies)defeatEnemy(e);expeditionStep()');
  await press();await press();
  assert.deepEqual(await state(),['trial','flood',true,false]);
  await page.locator('#replay').click();
  await at('factory');await press();
  assert.match(await run('battle.notice'),/火災.*旧庁舎.*消火/);
  // Reach the control from the ordinary passage, then return directly.
  await at('factory',273);await press();
  assert.deepEqual(await state(),['lab','fire',false,false]);
  await run('p.x=expRoomBase()+271;p.y=96;refreshExpeditionContext()');await press();
  assert.deepEqual(await state(),['ruin','fire',false,false]);
  await run('p.x=expRoomBase()+56;p.y=96;for(const e of enemies)defeatEnemy(e);expeditionStep()');
  await press();
  assert.deepEqual(await state(),['ruin','fire',true,false]);
  await run('profile.world.polity.owners.factory="station";profile.world.polity.relation=-25');
  assert.equal(await run('expeditionMapInfo().doors.find(d=>d.x===59).allowed'),false);
  await press();
  assert.deepEqual(await state(),['ruin','fire',true,false]);
  await run('profile.world.polity.owners.factory=null;profile.world.polity.relation=0');
  await press();
  assert.deepEqual(await state(),['ruin','fire',true,false],'changed permission does not activate from an old preview');
  await press();
  assert.deepEqual(await state(),['factory','fire',true,false]);
  assert.deepEqual(errors,[]);
  console.log('PASS MAP-010: closed service tunnels, detours, guard gating, power/drain/fire repairs, save rollback, reciprocal shortcuts, minimap, law and replay');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
