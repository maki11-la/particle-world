const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
const M=require('../expedition.js');
(async()=>{const h=await harness(),page=h.page,errors=[];page.on('pageerror',e=>errors.push(e.message));
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 const step=n=>run(`for(let i=0;i<${n};i++){tick++;stepFloorLift()}`);
 const press=()=>page.keyboard.press('KeyE');
 const status=()=>run("[adventure.room,p.x-expRoomBase(),p.y,expNearestFloorStop()?.id,!!adventure.pendingLift,profile.checkpoint.floor]");
 try{
  await page.setViewportSize({width:390,height:844});
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>1});
  await page.goto(h.url+'/?scene=adventure');
  // An older damaged save has a snapshot of intact but untagged lift feet.
  await run(`(()=>{
   expEnter('factory');p.x=expRoomBase()+93;p.y=96;persistProfile();
   const old=JSON.parse(JSON.stringify(profile)),ground=expRoomBase()+72+111*W;
   const terrain=captureTerrain(),body=terrain.bodies.find(b=>b.runs.some(([i,n])=>i<=ground&&ground<i+n));
   if(!body?.feet.includes(ground))throw Error('Missing factory foundation');
   body.feet=[];old.world.terrain=terrain;
   if(!importProfile(Expedition.readSave(JSON.stringify(old))))throw Error('Failed previous save');
   p.x=expRoomBase()+93;p.y=96;battle.hp=73;enemies[0].hp=17;refreshExpeditionContext();
  })()`);
  assert.deepEqual(await status(),['factory',93,96,1,false,undefined]);
  await page.locator('#journeyAction').click();
  assert.match(await page.locator('#objective').textContent(),/昇降機の扉を閉めています/);
  assert.deepEqual(await status(),['factory',93,96,1,true,undefined]);
  await step(23);
  assert.equal((await status())[2],96);
  await step(1);
  assert.deepEqual(await status(),['factory',93,52,2,false,2]);
  assert.deepEqual(await run('[battle.hp,enemies[0].hp]'),[73,17]);
  const saved=await run('JSON.stringify(profile)');assert.equal(M.readSave(saved).checkpoint.floor,2);
  await page.reload();
  assert.deepEqual(await status(),['factory',93,52,2,false,2]);
  // Cancel explicitly, then verify leaving the landing cancels even if
  // the assigned time subsequently elapses.
  await press();await press();await step(30);
  assert.equal((await status())[4],false);
  await press();await run('p.x=expRoomBase()+79');await step(30);
  assert.deepEqual((await status()).slice(2,5),[52,undefined,false]);
  await run('p.x=expRoomBase()+93');
  // An obstruction can appear before the scheduled move.
  await press();await run('put(expRoomBase()+96,103,6,0)');await step(24);
  assert.deepEqual((await status()).slice(2,5),[52,2,false]);
  await run('put(expRoomBase()+96,103,0)');
  await press();await step(24);
  assert.deepEqual(await status(),['factory',93,96,1,false,undefined]);
  await press();await run('expEnter("ruin");p.x=expRoomBase()+121;p.y=96');await step(30);
  assert.equal((await status())[4],false);
  assert.equal(await run('expRoom().floorAccess'),'emergency');
  await press();
  assert.deepEqual(await status(),['ruin',155,56,2,false,2],'emergency stairs require no wait');
  assert.deepEqual(errors,[]);
  console.log('PASS MAP-005: timed lift, upper reload, legacy support, two forms of cancellation, blockage during boarding, emergency stairs');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
