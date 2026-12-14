const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
const {strikeCache,stepOnCache}=require('./cache-fixture.cjs');
(async()=>{
 const h=await harness(),page=h.page,errors=[],dialogs=[];
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 const results=page.locator('#expeditionResult'),gear=results.locator('#resultGear li');
 let accept=false;
 page.on('pageerror',error=>errors.push(error.message));
 page.on('dialog',async d=>{dialogs.push(d.message());await (accept?d.accept():d.dismiss())});
 const at=(room,x)=>run(`expEnter('${room}',${x});p.x=expRoomBase()+${x}-p.w/2;p.y=112-p.h`);
 const clear=()=>run("for(const e of enemies)defeatEnemy(e);expeditionStep()");
 const press=()=>page.keyboard.press('KeyE');
 const interact=()=>page.locator('#journeyAction').click();
 const totals=()=> run('[battle.result,profile.runs,profile.shards,!!profile.checkpoint]');
 try{
  await page.setViewportSize({width:320,height:740});
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>1;Math.random=()=>.99});
  await page.goto(h.url+'/?scene=adventure');
  await run(`
   profile.shards=20;
   profile.inventory=[{id:'old-coat',base:'coat',level:90,rarity:0,affixes:[]}];
  `);
  await clear();
  const recovered=await run(`(()=>{
   const [d]=adventure.drops;const item=d.item;
   collectDrop(d,true);
   return {id:item.id,name:Expedition.defs[item.base].name};
  })()`);
  const dismantled=await run(`(()=>{
   const [d]=adventure.drops;const id=d.item.id;
   collectDrop(d,true);
   for(const [slot,worn] of Object.entries(profile.equipped))if(worn===id)profile.equipped[slot]=null;
   if(!Expedition.salvage(profile,id))throw Error('Test fixture could not dismantle collected gear');
   return id;
  })()`);
  await at('archive',152);await run(strikeCache);
  const cacheState=()=>run(`[adventure.cacheTaken,adventure.loot,profile.shards,profile.gearCatalog,profile.inventory.map(i=>i.id),profile.checkpoint]`);
  await run('persistProfile()');
  const beforeCache=await cacheState();
  await run("window.cacheWriter=writeSave;writeSave=()=>{throw Error('fixture cache failure')}");
  await run(stepOnCache);
  assert.deepEqual(await cacheState(),beforeCache,'failed cache saves roll back both rewards and the checkpoint ledger');
  await run('writeSave=window.cacheWriter');
  await run(stepOnCache);
  assert.equal(await run('adventure.cacheTaken'),true);
  const afterCache=await cacheState();await run(stepOnCache);
  assert.deepEqual(await cacheState(),afterCache,'returning to the cache grants neither shards nor another relic');
  await at('workshop',76);await clear();
  await run(`
   for(let i=profile.inventory.length;i<Expedition.inventoryLimit;i++)profile.inventory.push({id:'old-'+i,base:'coat',rarity:0,level:90,affixes:[]});
   adventure.drops[0].item.rarity=0;collectDrop(adventure.drops[0],true); // full bag converts one ordinary drop
   profile.world.runEvent={id:'records',claimed:false};profile.shards-=4; // unrelated prior expense
  `);
  await at('ruin',232);await clear();
  await run("window.writeBeforeFailure=writeSave;writeSave=()=>{throw Error('fixture storage failure')}");
  await press();
  assert.deepEqual(await run('[profile.world.runEvent.claimed,adventure.loot.eventShards]'),[false,0],'failed reward does not leave a summary entry');
  await run('writeSave=window.writeBeforeFailure');
  await press(); // actual expedition encounter
  assert.equal(await run('profile.world.runEvent.claimed'),true);
  await at('hall',289);
  const read=await run(`persistProfile();Expedition.readSave(localStorage.getItem(saveKey)).checkpoint.loot`);
  assert.deepEqual(read.items.map(i=>i.id),[recovered.id,dismantled,'archive-relic']);
  assert.deepEqual([read.overflowShards,read.cacheShards,read.eventShards,read.partial],[2,6,5,false]);
  const modelResumes=await run(`(()=>{
   const data=JSON.parse(localStorage.getItem(saveKey));data.checkpoint.loot.items[0].base='unknown';
   const restored=Expedition.readSave(JSON.stringify(data));
   return [!!restored?.checkpoint,!!restored?.checkpoint?.loot];
  })()`);
  assert.deepEqual(modelResumes,[true,false],'invalid optional metadata does not discard the checkpoint');
  await page.reload();
  assert.equal(await results.isVisible(),false);
  await at('hall',289);await interact();
  assert.match(dialogs[0],/未回収.*保守工房/s);
  assert.deepEqual(await totals(),['',0,37,true]);
  assert.equal(await results.isVisible(),false,'canceled extraction has no results');
  accept=true;await interact();
  await results.waitFor({state:'visible'});
  assert.equal(await results.evaluate(el=>el.open),true,'summary is presented automatically');
  assert.equal(await results.locator('#resultReward').textContent(),'帰還報酬：破片 +10');
  assert.equal(await results.locator('#resultExit').textContent(),'帰還口：旅客ホール東端');
  assert.match(await results.locator('#resultCollected').textContent(),/13（満杯時の自動分解 2／保管箱 6／イベント 5）/);
  assert.equal(await gear.count(),3);
  assert.match(await gear.nth(2).textContent(),/残響の護符 Lv.1（レジェンダリー）/);
  assert.match(await gear.first().textContent(),new RegExp(recovered.name));
  assert.doesNotMatch(await results.textContent(),/Lv.90/);
  assert.doesNotMatch(await gear.first().textContent(),/手元・保管庫になし/);
  assert.match(await gear.nth(1).textContent(),/手元・保管庫になし/);
  assert.deepEqual(await totals(),['win',1,47,false]);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),320,'no mobile horizontal overflow');
  await results.locator('summary').focus();await page.keyboard.press('Space');
  assert.equal(await results.evaluate(el=>el.open),false,'details are optional and keyboard operable');
  assert.deepEqual(await totals(),['win',1,47,false]);
  await page.locator('#replay').click();
  assert.deepEqual(await totals(),['',1,47,true]);
  assert.equal(await results.isVisible(),false);
  assert.equal(await gear.count(),0);
  assert.deepEqual(await run('adventure.loot'),{items:[],overflowShards:0,cacheShards:0,eventShards:0,partial:false});

  // Resume a legacy checkpoint with already-carried gear but no pickup history.
  await at('hall',28);await clear();await at('workshop',76);await clear();await at('trial',233);
  await run('persistProfile()');
  await page.addInitScript(()=>{
   const key='particle-world-expedition-v1',raw=localStorage.getItem(key);
   if(raw){const save=JSON.parse(raw);delete save.checkpoint?.loot;localStorage.setItem(key,JSON.stringify(save))}
  });
  await page.reload();
  assert.equal(await run('adventure.loot.partial'),true);
  assert.ok(await run('profile.inventory.some(i=>i.id==='+JSON.stringify(recovered.id)+')'));
  await at('trial',233);await press();
  await results.waitFor({state:'visible'});
  assert.equal(await results.locator('#resultExit').textContent(),'帰還口：試験線の非常口');
  assert.equal(await results.locator('#resultHistory').isVisible(),true,'old missing records are labeled');
  assert.match(await results.locator('#resultGearTitle').textContent(),/記録にある回収装備：0個/);
  assert.equal(await gear.count(),0,'previous gear is not guessed as a new pickup');
  assert.deepEqual(await totals(),['win',2,57,false]);
  await press(); // Primary E replay path remains unchanged and cannot award the same clearance.
  assert.deepEqual(await totals(),['',2,57,true]);
  assert.equal(await results.isVisible(),false);
  assert.deepEqual(errors,[]);
  console.log('PASS FX-011: actual pickups, shard sources and payout; both exits, cancellation, legacy checkpoint, mobile, and no double reward');
 }finally{await h.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
