const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
const model=require('../expedition.js');
(async()=>{
 const h=await harness(),page=h.page;
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 try{
  await page.goto(h.url+'/?scene=adventure');
  const raw=await run(`
   gamePaused=true;
   damageRearTile(135,82,{});
   damageRearTile(35,42,{});
   damageRearTile(35,42,{});
   expEnter('workshop');
   damageRearTile(expRoomBase()+35,42,{});
   persistProfile();localStorage.getItem(saveKey)
  `);
  await page.reload();
  assert.deepEqual(await run(`
   gamePaused=true;
   const work=adventure.states.get('workshop').wall;
   const hall=adventure.states.get('hall').wall;
   [adventure.room,work.get('3:2'),hall.get('3:2'),hall.get('13:6'),adventure.archiveOpen]
  `),['workshop',1,0,1,false]);
  await run("expEnter('hall');damageRearTile(135,82,{});persistProfile()");
  await page.reload();
  assert.deepEqual(await run("[adventure.archiveOpen,adventure.states.get('hall').wall.get('13:6')]"),[true,0]);
  assert.deepEqual(await run("expeditionInit();[adventure.archiveOpen,adventure.states.get('hall').wall.size]"),[false,0]);
  const legacy=JSON.parse(raw);
  for(const room of legacy.checkpoint.rooms)delete room.wall;
  assert.deepEqual(model.readSave(JSON.stringify(legacy)).checkpoint.rooms[0].wall,[]);
  for(const wall of [null,{},[['3:2',2]],[['31:1',1]],[['0:8',0]],[['03:2',1]],
   [['3:2',1],['3:2',0]],[['13:6',0]],Array(249).fill(['0:0',1])]){
   legacy.checkpoint.rooms[0].wall=wall;
   assert.equal(model.readSave(JSON.stringify(legacy)),null);
  }
  console.log('PASS rear walls: separate rooms, second hit after reload, reset, legacy and invalid input');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
