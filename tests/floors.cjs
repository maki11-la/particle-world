const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
const M=require('../expedition.js');
(async()=>{const h=await harness(),page=h.page,errors=[];page.on('pageerror',e=>errors.push(e.message));
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 try{
  await page.setViewportSize({width:390,height:844});
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>1});
  await page.goto(h.url+'/?scene=adventure');
  const initial=await run(`(()=>{
   expEnter('ruin');p.x=expRoomBase()+121;p.y=96;
   enemies[0].hp=11;battle.hp=57;
   Expedition.advanceClock(profile.world.clock,'ruin',48);
   const hole=expRoomBase()+252;put(hole,112,0);rebuild();
   return [adventure.room,p.y,expNearestFloorStop()?.id,battle.hp,enemies[0].hp,a[hole+112*W],profile.world.clock.ticks];
  })()`);
  assert.deepEqual(initial,['ruin',96,1,57,11,0,48]);
  await page.locator('#journeyAction').click();
  assert.deepEqual(await run("[adventure.room,p.x-expRoomBase(),p.y,expNearestFloorStop()?.id,battle.hp,enemies[0].hp,a[expRoomBase()+252+112*W],profile.world.clock.ticks,profile.checkpoint.floor]"),['ruin',155,56,2,57,11,0,48,2]);
  assert.match(await page.locator('#objective').textContent(),/2F/);
  const saved=JSON.parse(await run('JSON.stringify(profile)'));assert.ok(M.readSave(JSON.stringify(saved)));
  const invalid=structuredClone(saved);invalid.checkpoint.floor=27;assert.equal(M.readSave(JSON.stringify(invalid)),null);
  const legacy=structuredClone(saved);delete legacy.checkpoint.floor;assert.ok(M.readSave(JSON.stringify(legacy)));
  await page.reload();
  assert.deepEqual(await run("[adventure.room,p.y,expNearestFloorStop()?.id,battle.hp,enemies[0].hp]"),['ruin',56,2,57,11]);
  await page.keyboard.press('KeyE');
  assert.deepEqual(await run("[p.x-expRoomBase(),p.y,expNearestFloorStop()?.id,profile.checkpoint.floor]"),[121,96,1,undefined]);
  await run('put(expRoomBase()+158,64,6,0)');
  await page.keyboard.press('KeyE');
  assert.deepEqual(await run("[p.x-expRoomBase(),p.y]"),[121,96],'obstructed upper landing');
  await run('put(expRoomBase()+158,64,0)');
  await page.keyboard.press('KeyE');
  assert.equal(await run('p.y'),56);
  // Cut out the lower landing: the upper player stays put when descending.
  await run('for(let x=121;x<128;x++)put(expRoomBase()+x,112,0);');
  await page.keyboard.press('KeyE');
  assert.equal(await run('p.y'),56);
  await run('for(let x=121;x<128;x++)put(expRoomBase()+x,112,2,0);');
  await page.keyboard.press('KeyE');
  assert.equal(await run('p.y'),96);
  // Remove the upper pad entirely and try both a live ascent and loading a
  // prior 2F checkpoint with this ruined terrain. Neither can land in air.
  await run('for(let x=154;x<163;x++)put(expRoomBase()+x,72,0);rebuild();persistProfile()');
  await page.keyboard.press('KeyE');
  assert.equal(await run('p.y'),96);
  await run('profile.checkpoint.floor=2;writeSave(profile);window.removeEventListener("pagehide",persistProfile)');
  await page.reload();
  assert.deepEqual(await run('[p.y,adventure.room,profile.checkpoint.floor]'),[96,'ruin',undefined]);
  assert.deepEqual(errors,[]);
  console.log('PASS MAP-004: mobile/keyboard bidirectional floor links, no state reset, upper save/reload, missing or obstructed landing, legacy save');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
