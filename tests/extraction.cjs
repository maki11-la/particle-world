const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness(),page=h.page;
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 const messages=[];
 let accept=false;
 page.on('dialog',async d=>{
  messages.push(d.message());
  if(accept)await d.accept();else await d.dismiss();
 });
 try{
  await page.goto(h.url+'/?scene=adventure');
  await run(`
   gamePaused=true;
   profile.inventory=Array.from({length:Expedition.inventoryLimit},(_,i)=>({
    base:'coat',id:'coat'+i,level:1,rarity:0,affixes:[]
   }));
   for(const id of ['hall','workshop']){
    expEnter(id);
    for(const e of enemies)defeatEnemy(e);
    for(const [n,d] of adventure.drops.entries()){
     d.item.rarity=n===0?2:0;d.item.id=id+n;
    }
    collectDrop(adventure.drops[0]);
    expeditionStep();
   }
   expEnter('hall');p.x=286;p.y=96;
   expeditionInteract();
  `);
  assert.equal(messages.length,1);
  assert.match(messages[0],/旅客ホール\s+1個/);
  assert.match(messages[0],/保守工房\s+1個/);
  assert.deepEqual(await run('[battle.result,profile.runs,profile.shards]'),['',0,0]);
  await page.reload();
  await run(`
   gamePaused=true;
   Expedition.salvage(profile,'coat0');
   collectDrop(adventure.drops.find(d=>d.item.id==='hall0'));
   p.x=286;p.y=96;
  `);
  assert.equal(await run("profile.inventory.at(-1).id"),'hall0');
  accept=true;
  await run('expeditionInteract()');
  assert.equal(messages.length,2);
  assert.doesNotMatch(messages[1],/旅客ホール/);
  assert.match(messages[1],/保守工房\s+1個/);
  assert.deepEqual(await run('[battle.result,profile.runs,profile.shards,!!profile.checkpoint]'),['win',1,12,false]);
  await run('expeditionInteract()');
  assert.deepEqual(await run('[profile.runs,profile.shards]'),[1,12]);
  console.log('PASS extraction: both rooms, cancel, reload, recover, discard, one reward');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
