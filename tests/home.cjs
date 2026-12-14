const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
const model=require('../expedition.js');
(async()=>{
 const h=await harness(),page=h.page;
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 const open=()=>page.locator('#packOpen').click();
 const button=name=>page.getByRole('button',{name,exact:true});
 try{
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
  await open();
  await button('アジトに戻る').click();
  assert.deepEqual(await run('[adventure.room,p.x,p.y,battle.result,profile.runs]'),['workshop',400,96,'',0]);
  assert.deepEqual(await run('expeditionInit();[profile.world.home.room,travelHome()]'),['workshop',false]);
  const data=model.fresh();
  for(const home of [{room:'bad',x:4,y:96},{room:'hall',x:-1,y:96},{room:'hall',x:56,y:120}]){
   data.world.home=home;
   assert.equal(model.readSave(JSON.stringify(data)),null);
  }
  console.log('PASS home: mobile placement, relocation, reload, blocked destination, travel and replay');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
