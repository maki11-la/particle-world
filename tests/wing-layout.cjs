const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
const M=require('../expedition.js');
const byId=id=>M.map.allRooms.find(r=>r.id===id);
function order(routeVariant){
 const seen=[byId('factory')];let from='workshop';
 for(let i=0;i<3;i++){
  const room=seen.at(-1),edge=M.doors(room,{routeVariant}).find(d=>d.to!==from);
  const next=byId(edge.to);
  assert.ok(M.doors(next,{routeVariant}).some(d=>d.to===room.id&&d.x===edge.arrival&&d.arrival===edge.x));
  seen.push(next);from=room.id;
 }
 return seen.map(r=>r.id);
}
assert.deepEqual(order(0),['factory','lab','ruin','trial']);
assert.deepEqual(order(1),['factory','ruin','lab','trial']);
for(const room of M.map.rooms)assert.deepEqual(M.doors(room,{routeVariant:0}),M.doors(room,{routeVariant:1}));
const old=M.fresh();delete old.world.routeVariant;assert.equal(M.readSave(JSON.stringify(old)).world.routeVariant,0);
for(const bad of [null,2,-1,'1']){
 const raw=M.fresh();raw.world.routeVariant=bad;assert.equal(M.readSave(JSON.stringify(raw)),null);
}
(async()=>{const h=await harness(),page=h.page,errors=[];page.on('pageerror',e=>errors.push(e.message));
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 // The carried-over base and the test break belong to the optional room,
 // but are independent of its western courtyard and pre-carved cellar.
 const baseX=224,breakX=240;
 const traverse=async(room,x)=>{
  assert.equal(await run('adventure.room'),room);
  await run(`p.x=expRoomBase()+${x}-3;p.y=96;refreshExpeditionContext()`);
  await page.keyboard.press('KeyE');
  return run('adventure.room');
 };
 try{
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>1});
  await page.goto(h.url+'/?scene=adventure');
  await run("expEnter('factory')");
  assert.equal(await traverse('factory',273),'lab');
  assert.equal(await traverse('lab',274),'ruin');
  const baseState=await run(`(()=>{
   for(const e of enemies)defeatEnemy(e);expeditionStep();
   p.x=expRoomBase()+${baseX};p.y=96;
   if(rectOccupied(p.x,p.y)||!grounded()||!placeHome())throw Error('Could not establish existing base');
   profile.world.storage.push(Expedition.roll(1,()=>.1));
   const floor=expRoomBase()+${breakX};
   if(a[floor+112*W]!==2)throw Error('Need unbroken stone to test terrain persistence');
   put(floor,112,0);rebuild();persistProfile();
   return JSON.stringify([profile.world.home,profile.world.storage]);
  })()`);
  await page.locator('#replay').click();
  assert.equal(await run('adventure.routeVariant'),1);
  await run("expEnter('factory')");
  assert.equal(await traverse('factory',273),'ruin');
  assert.equal(await run(`a[expRoomBase()+${breakX}+112*W]`),0);
  assert.equal(await run('JSON.stringify([profile.world.home,profile.world.storage])'),baseState);
  assert.equal(await traverse('ruin',267),'lab');
  assert.equal(await traverse('lab',274),'trial');
  assert.equal(await traverse('trial',282),'lab');
  await page.reload();
  assert.deepEqual(await run('[adventure.routeVariant,adventure.room,expAllClear()]'),[1,'lab',false]);
  assert.equal(await traverse('lab',29),'ruin');
  assert.equal(await run(`a[expRoomBase()+${breakX}+112*W]`),0,'the newly broken floor stays broken after reload and return');
  assert.equal(await run('JSON.stringify([profile.world.home,profile.world.storage])'),baseState);
  assert.equal(await traverse('ruin',31),'factory');
  await page.locator('#replay').click();
  assert.equal(await run('adventure.routeVariant'),0);
  await run("expEnter('factory')");
  assert.equal(await traverse('factory',273),'lab');
  assert.deepEqual(errors,[]);
  console.log('PASS MAP-002: both reciprocal wing layouts, real replay toggles, saved layout, intact stored base and damaged terrain, legacy validation');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
