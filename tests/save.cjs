const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness(),page=h.page,errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 const open=async()=>{
  await page.locator('#packOpen').click();
  await page.locator('.saveControls summary').click();
 };
 try{
  await page.goto(h.url+'/?scene=adventure');
  await run(`
   gamePaused=true;
   for(const e of enemies){e.hp=0;rewardEnemy(e)}
   expeditionStep();expEnter('workshop');battle.hp=53;
   enemies[0].hp=9;profile.shards=42;
   profile.world.removed.push('archive.case');
   profile.world.materials.wood=3;
   persistProfile();
  `);
  const drops=await run('adventure.states.get("hall").drops.map(d=>d.item.id)');
  assert.equal(drops.length,2);
  await open();
  await page.getByText('今の進行を保存').click();
  const downloading=page.waitForEvent('download',{timeout:5000});
  await page.getByText('ファイルに書き出す').click();
  const file=await downloading,raw=await fs.readFile(await file.path(),'utf8');
  assert.equal(JSON.parse(raw).checkpoint.room,'workshop');
  await page.reload();
  assert.deepEqual(await run('gamePaused=true;[adventure.room,battle.hp,enemies[0].hp,adventure.rewarded.size,battle.cleared,profile.shards]'),['workshop',53,9,2,2,42]);
  assert.deepEqual(await run('expEnter("hall");[enemies.length,adventure.phase,adventure.drops.map(d=>d.item.id)]'),[0,'explore',drops]);
  await run('expeditionInit();gamePaused=true;profile.shards=2;persistProfile()');
  await open();
  const upload=buffer=>page.locator('.saveControls input').setInputFiles({name:'save.json',mimeType:'application/json',buffer:Buffer.from(buffer)});
  await upload('{bad');
  await page.getByText(/形式が不正/).waitFor({timeout:3000});
  assert.equal(await run('profile.shards'),2);
  page.once('dialog',d=>d.accept());
  await upload(raw);
  await page.locator('#expeditionDialog').waitFor({state:'hidden',timeout:3000});
  assert.deepEqual(await run('gamePaused=true;[profile.shards,adventure.room,battle.hp]'),[42,'workshop',53]);
  // A corrupt primary save must not replace its last good backup on startup.
  await run('profile.shards=50;persistProfile();localStorage.setItem(saveKey,"{broken");window.removeEventListener("pagehide",persistProfile);adventure=null');
  await page.reload();
  assert.deepEqual(await run('gamePaused=true;[profile.shards,adventure.room,!!recoveryMessage]'),[42,'workshop',true]);
  await run('battle.result="lose";persistProfile()');
  assert.equal(await run('!!JSON.parse(localStorage.getItem(saveKey)).checkpoint'),false);
  await page.reload();
  assert.deepEqual(await run(`gamePaused=true;[
   profile.world.materials.wood,profile.world.removed,
   a[2*Expedition.map.width+210+107*W],enemies[0].spawnId
  ]`),[3,['archive.case'],0,'hall.west']);
  assert.deepEqual(errors,[]);
  console.log('PASS checkpoint: rooms, HP, loot, JSON export/import, recovery and defeat');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
