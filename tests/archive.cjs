const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
const {strikeCache,stepOnCache}=require('./cache-fixture.cjs');
(async()=>{
 const h=await harness(), errors=[];
 const page=h.page;
 page.on('pageerror',e=>errors.push(e.message));
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 try{
  await page.goto(h.url+'/?scene=adventure');
  const entry=await run(`(()=>{
   gamePaused=true;p.x=117;p.y=96;p.dir=1;
   const closed=expNearestDoor()===undefined;
   const hit={};damageRearTile(134,82,hit);damageRearTile(135,82,hit);
   const one=adventure.archiveOpen;
   expeditionInit();gamePaused=true;
   p.x=117;p.y=96;p.dir=1;
   for(const e of enemies)e.x=222;
   const attempts=[];
   for(let i=0;i<5&&!adventure.archiveOpen;i++){
    p.x=117;p.y=96;p.dir=1;expeditionQuickAttack();endAction('hit');
    for(let j=0;j<60;j++)sim();
    attempts.push([...adventure.states.get('hall').wall.keys()]);
   }
   return {closed,one,open:adventure.archiveOpen,attempts};
  })()`);
  console.log(entry);
  assert.ok(entry.closed&&!entry.one&&entry.open);
  await run('p.x=132;p.y=96;gamePaused=false');
  await page.keyboard.press('e');
  assert.equal(await run('adventure.room'),'archive');
  await run('p.x=expRoomBase()+149;p.y=96');
  await page.locator('#journeyAction').click();
  await page.keyboard.press('e');
  assert.deepEqual(await run('[profile.shards,adventure.cacheTaken]'),[0,false],'the action button no longer opens a cache');
  await run(strikeCache);
  assert.deepEqual(await run('[profile.shards,adventure.cacheTaken]'),[0,false],'opening does not collect');
  await run(stepOnCache);
  assert.deepEqual(await run('[profile.shards,adventure.cacheTaken]'),[6,true]);
  await page.reload();
  assert.deepEqual(await run('[adventure.room,adventure.cacheTaken,profile.shards]'),['archive',true,6]);
  await run('p.x=expRoomBase()+149;p.y=96;expeditionInteract();p.x=expRoomBase()+57;expeditionInteract()');
  assert.deepEqual(await run('[adventure.room,expNearestDoor().to,profile.shards]'),['hall','archive',6]);
  assert.equal(await run('expeditionInit();adventure.archiveOpen'),false);
  assert.deepEqual(errors,[]);
  console.log('PASS concealed door, physical hits, one-time cache, reload, return and reset');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
