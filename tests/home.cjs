const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
const model=require('../expedition.js');
(async()=>{
 const h=await harness(),page=h.page;
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 const open=()=>page.locator('#packOpen').click();
 const button=name=>page.getByRole('button',{name,exact:true});
 try{
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;});
  await page.setViewportSize({width:390,height:844});
  await page.goto(h.url+'/?scene=adventure');
  assert.equal(await run('gamePaused=true;placeHome()'),false);
  await run(`
   window.clearRoom=()=>{for(const e of enemies)defeatEnemy(e);expeditionStep()};
   window.clearRoom();p.x=92;p.y=96;
  `);
  await open();
  await button('ここに設置').click();
  assert.deepEqual(await run('profile.world.home'),{room:'hall',x:92,y:96});
  await page.keyboard.press('Escape');
  await run("gamePaused=true;expEnter('workshop');window.clearRoom();p.x=400;p.y=96");
  await open();
  page.once('dialog',d=>d.accept());
  await button('ここに移設').click();
  await page.keyboard.press('Escape');
  await run("gamePaused=true;expEnter('hall');persistProfile()");
  await page.reload();
  assert.deepEqual(await run('gamePaused=true;profile.world.home'),{room:'workshop',x:90,y:96});
  // A missing support or burning destination must not teleport the player.
  assert.deepEqual(await run(`(()=>{
   put(400,112,0);const broken=travelHome();
   put(400,112,2);heat.set(400+112*W,1);const hot=travelHome();
   heat.clear();return [broken,hot,adventure.room];
  })()`),[false,false,'hall']);
  // Even the fallback refuses if all nearby candidates are too hot.
  assert.deepEqual(await run(`(()=>{
   put(400,112,0);
   for(let x=366;x<=434;x++)for(let y=83;y<=125;y++)heat.set(x+y*W,1);
   const blocked=[travelHome(true),adventure.room,profile.world.home.x];
   heat.clear();return blocked;
  })()`),[false,'hall',90]);
  const alternate=await run('homeOptions(true).fallback');
  assert.equal(alternate.room,'workshop');
  assert.notEqual(alternate.x,90);
  assert.ok(await run('safeHomeSite(homeOptions(true).fallback)'));
  await open();
  assert.equal(await button('アジトに戻る').isEnabled(),false);
  await button('近くの安全地点に戻る').click();
  assert.deepEqual(await run('[adventure.room,p.x,p.y,profile.world.home.x]'),['workshop',310+alternate.x,alternate.y,90]);
  await run("expEnter('hall');put(400,112,2)");
  await open();
  await button('アジトに戻る').click();
  assert.deepEqual(await run('[adventure.room,p.x,p.y,battle.result,profile.runs]'),['workshop',400,96,'',0]);
  // A fallback outpost switch keeps the active marker and vault intact.
  await run("profile.world.storage=[{id:'outpost-vault-item',base:'coat',rarity:0,level:1,affixes:[]}];expEnter('hall');p.x=92;p.y=96;if(!createOutpost())throw Error('hall outpost');put(400,112,0)");
  assert.equal(await run("visitOutpost('workshop')"),false);
  await open();
  await button('周辺の安全地点へ移動・切替').click();
  assert.deepEqual(await run("[adventure.room,profile.world.home.x,profile.world.storage.map(i=>i.id),p.x!==400]"),['workshop',90,['outpost-vault-item'],true]);
  assert.deepEqual(await run('expeditionInit();[profile.world.home.room,travelHome()]'),['workshop',false]);
  const data=model.fresh();
  for(const home of [{room:'bad',x:4,y:96},{room:'hall',x:-1,y:96},{room:'hall',x:56,y:120}]){
   data.world.home=home;
   assert.equal(model.readSave(JSON.stringify(data)),null);
  }
  console.log('PASS home: mobile placement, relocation, reload, blocked destination, explicit fallback, outpost storage, travel and replay');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
