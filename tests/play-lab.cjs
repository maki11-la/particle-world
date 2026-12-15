'use strict';
const assert=require('node:assert/strict');
const E=require('../expedition.js');
const {harness}=require('./harness.cjs');
const capture=process.env.CAPTURE_PREFIX,key='particle-world-expedition-v1';
const fixture=E.fresh();fixture.shards=123456;
(async()=>{
 const h=await harness(),ctx=await h.browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true}),p=await ctx.newPage(),errors=[];
 const run=code=>p.evaluate(code=>window.__test.run(code),code);
 const select=async(id,value)=>{
  if(['Weapon','Preset','Room','Wind'].includes(id)&&!await p.locator('#playLabSetup').evaluate(el=>el.open))await p.locator('#playLabSetup summary').tap();
  await p.locator('#playLab'+id).selectOption(String(value));
 };
 const click=name=>p.locator('#playLabPanel').getByRole('button',{name,exact:true}).tap();
 p.on('pageerror',e=>errors.push(e.message));
 try{
  await p.addInitScript(({key,fixture})=>{
   window.requestAnimationFrame=()=>0;
   const get=Storage.prototype.getItem,set=Storage.prototype.setItem,remove=Storage.prototype.removeItem;
   if(!get.call(localStorage,key)){set.call(localStorage,key,JSON.stringify(fixture));set.call(localStorage,key+'-backup','sentinel prior backup');}
   window.realLabStorage=()=>[get.call(localStorage,key),get.call(localStorage,key+'-backup')];
   window.storageOps=[];
   Storage.prototype.getItem=function(k){window.storageOps.push(['read',k]);return get.call(this,k);};
   Storage.prototype.setItem=function(k,v){window.storageOps.push(['write',k]);return set.call(this,k,v);};
   Storage.prototype.removeItem=function(k){window.storageOps.push(['remove',k]);return remove.call(this,k);};
  },{key,fixture});
  await p.goto(h.url+'/?scene=play-lab');
  assert.ok(await p.getByRole('heading',{name:'現象ラボ'}).isVisible());
  assert.equal(await run('profile.shards'),50,'does not restore campaign');
  const before=await p.evaluate(()=>window.realLabStorage());
  assert.equal(JSON.parse(before[0]).shards,fixture.shards);
  const canvas=p.locator('#game');
  const shot=async name=>{if(capture)await p.screenshot({path:capture+'-'+name+'.png'});};
  await shot('entry');
  const tap=async (u,v)=>{
   await canvas.scrollIntoViewIfNeeded();
   const box=await canvas.boundingBox();
   await canvas.tap({position:{x:box.width*u,y:box.height*v}});
  };
  assert.ok(!await p.locator('#pauseToggle').isVisible(),'only the lab pause control is visible');
  await click('一時停止');
  await p.keyboard.press('Escape');
  await p.keyboard.press('Escape');
  assert.ok(await run('gamePaused'),'closing the game settings does not resume a paused experiment');
  await select('Tool','enemy');await select('Enemy','boss');await tap(.67,.48);
  assert.deepEqual(await run('enemies.map(e=>[e.kind,e.hp])'),[['boss',126]]);
  await select('Tool','material');await select('Material',3);await select('Size',8);await tap(.48,.44);
  const grains=await run('Array.from(a).filter(m=>m===3).length');
  assert.ok(grains>=50,'actually inserts native sand cells '+grains+' '+await p.locator('#playLabPanel output').textContent());
  await select('Tool','water');await tap(.49,.26);
  assert.ok(await run('adventure.waterDrops.length>0'));
  await shot('placed');
  await click('再開');
  await run('for(let i=0;i<15;i++)sim();draw()');
  assert.ok(await run('enemies[0].y>50')); // The ordinary actor falls.
  await select('Tool','play');
  const pos=await run('p.x');
  await p.keyboard.down('KeyD');try{await run('for(let i=0;i<9;i++)sim();draw()')}finally{await p.keyboard.up('KeyD')}
  assert.ok(await run('p.x')>pos,'ordinary keyboard movement is not replaced');
  await select('Weapon','boostHammer');
  assert.equal(await run('effectiveTool().special'),'boost');
  await click('敵を消す');
  assert.equal(await run('enemies.length'),0);
  await select('Tool','water');
  await select('Preset','fire');await click('実験を開く');
  assert.equal(await p.locator('#playLabTool').inputValue(),'play','presets begin in ordinary play, not a previous placement tool');
  assert.ok(await run('burning.size>0'),'preset ignites native wood');
  await run('for(let i=0;i<30;i++)sim();draw()');
  assert.ok(await run('smokeFX.length>0'),'smoke comes from the native combustion loop');
  await shot('fire');
  await select('Preset','utilities');await click('実験を開く');
  assert.ok(await run("utilityStatus(-1,'lamp')?.connected&&utilityStatus(1,'outlet')?.connected"),'actual prebuilt facility');
  assert.ok(await run('g.getImageData(48,43,12,12).data.some((v,i)=>i%4!==3&&v>20)'),
   'preset renders before the next animation callback');
  await shot('utilities');
  await select('Preset','sprinkler');await click('実験を開く');
  assert.deepEqual(await run('[adventure.room,adventure.spray]'),['workshop',180]);
  await run('for(let i=0;i<20;i++)sim();draw()');
  assert.ok(await run('adventure.spray>0&&adventure.spray<180'));
  await shot('sprinkler');
  for(const [preset,hazard] of [['outage','outage'],['flood','flood'],['tunnel-fire','fire']]){
   await select('Preset',preset);await click('実験を開く');
   assert.deepEqual(await run('[adventure.serviceRoute.id,adventure.serviceRoute.restored]'),[hazard,false]);
   await p.keyboard.press('KeyE');
   assert.equal(await run('adventure.serviceRoute.restored'),true,'ordinary interaction restores '+hazard);
  }
  await select('Preset','run-event');await click('実験を開く');
  await p.keyboard.press('KeyE');
  assert.equal(await run('profile.world.runEvent.claimed'),true,'normal event action');
  await select('Preset','extract');await click('実験を開く');
  await p.keyboard.press('KeyE');
  assert.equal(await run('battle.result'),'win','normal expedition settlement');
  await select('Preset','ridge');await click('実験を開く');
  assert.equal(await run('adventure.room'),'frontier0');
  assert.ok(await run('!!adventure.branchingFrontier'));
  await select('Wind','-1.1');assert.equal(await run('localWind(p.x,p.y)'),-1.1);
  const time=await run('profile.world.clock.ticks');
  await click('時刻を1時間進める');
  assert.equal(await run('profile.world.clock.ticks'),time+3600);
  await p.locator('#packOpen').tap();
  assert.equal(await p.getByText('中断セーブ・バックアップ',{exact:true}).count(),0);
  await p.keyboard.press('Escape');
  assert.ok(await run('persistProfile()'));
  assert.deepEqual(await p.evaluate(()=>window.realLabStorage()),before);
  assert.deepEqual(await p.evaluate(()=>window.storageOps),[]);
  await p.reload();
  assert.deepEqual(await run('[adventure.room,enemies.length,profile.shards]'),['hall',0,50]);
  assert.deepEqual(await p.evaluate(()=>window.realLabStorage()),before);
  await p.locator('#adventureDemo').tap();
  await p.waitForURL(/scene=adventure/);
  assert.equal(await run('profile.shards'),fixture.shards);
  assert.equal(await p.locator('#playLabPanel').count(),0);
  const afterCampaign=await p.evaluate(()=>window.realLabStorage());
  await p.locator('#playLabDemo').tap();
  await p.waitForURL(/scene=play-lab/);
  assert.equal(await run('profile.shards'),50);
  assert.deepEqual(await p.evaluate(()=>window.realLabStorage()),afterCampaign,'entering lab by nav does not change the campaign snapshot');
  assert.deepEqual(errors,[]);
  console.log('PASS real touch spawns and deployment entry; live native enemy, sand, water, preset fire/sprinkler/utilities/ridge, all service routes, event, extraction, clock and wind; isolated campaign, backup and settings');
 } finally {await ctx.close();await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
