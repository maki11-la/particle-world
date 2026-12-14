const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
const {vegetationPeriod}=require('../expedition.js');
(async()=>{
 const h=await harness(),page=h.page,errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 const ui=page.getByRole('region',{name:'生活の行動'});
 const state=()=>run("({hp:battle.hp,ticks:profile.world.clock.ticks,food:lifestyleReport().food,shards:profile.shards})");
 try{
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;});
  await page.setViewportSize({width:390,height:844});await page.goto(h.url+'/?scene=adventure');
  const before=await state();
  assert.equal(await run("lifestyleAction('eat').ok"),false);
  assert.equal(await run("lifestyleAction('rest').ok"),false);
  assert.deepEqual(await state(),before,'hostile conditions must not charge or change the clock');
  await page.locator('#packOpen').click();
  assert.ok(await ui.getByText('区画が安全になると利用できます。',{exact:true}).isVisible());
  await page.getByRole('button',{name:'編集を閉じる',exact:true}).click();
  await run(`(()=>{
   for(const e of enemies)defeatEnemy(e);expeditionStep();
   const food=profile.world.ecology.regions.find(r=>r.id==='hall');
   food.farmArea=0;food.food=3;food.foodCarry=250;
   battle.hp=40;updateBattleHUD();
  })()`);
  const beforeChoice=await state();
  assert.equal(await run("lifestyleAction('rest').ok"),false,'rest must require an owned base');
  assert.equal(await run("lifestyleAction('talk','absent').ok"),false);
  assert.deepEqual(await state(),beforeChoice);
  await page.locator('#packOpen').click();
  await ui.getByRole('button',{name:'ナギと話す',exact:true}).click();
  assert.match(await ui.getByRole('status').textContent(),/^ナギ：/);
  assert.deepEqual(await state(),beforeChoice,'conversation does not consume resources or automatically advance time');
  await ui.getByRole('button',{name:'取引所を見る',exact:true}).click();
  assert.equal(await page.evaluate(()=>document.activeElement.getAttribute('aria-label')),'買う品');
  await ui.getByRole('button',{name:'食事（食料1 / HP最大12回復）',exact:true}).click();
  const afterMeal=await state();
  assert.deepEqual(afterMeal,{...beforeChoice,hp:52,food:2250});
  assert.match(await ui.getByRole('status').textContent(),/^食事した。 HP \+12/);
  await page.getByRole('button',{name:'編集を閉じる',exact:true}).click();
  await run("p.x=92;p.y=96;if(!placeHome())throw Error('home fixture could not place base')");
  await page.locator('#packOpen').click();
  await ui.getByRole('button',{name:'アジトで休息（1時間 / HP最大20回復）',exact:true}).click();
  const afterRest=await state();
  assert.equal(afterRest.ticks,afterMeal.ticks+vegetationPeriod);
  assert.equal(afterRest.hp,72);
  assert.equal(afterRest.food,afterMeal.food);
  assert.match(await ui.getByRole('status').textContent(),/^1時間休んだ。 HP \+20/);
  await page.reload();
  assert.deepEqual(await state(),afterRest,'save/reload keeps optional action costs and effects');

  // No new prop types or payments: place an actual owned crate and bench
  // with the existing building workflow, then use only gameplay controls.
  await page.setViewportSize({width:320,height:740});
  await run(`(()=>{
   p.x=203;p.y=96;p.dir=1;
   adventure.drops=[];adventure.states.get('hall').drops=[];
   profile.world.materials.wood=30;
   if(!placeHome()||!changePart(1,'crate','wood',false,10)||!changePart(-1,'bench','wood',false))
    throw Error('Could not build the real care furniture');
   if(!persistProfile())throw Error('Initial save failed');
  })()`);
  const prompt=page.locator('#contextPreview'),button=page.locator('#journeyAction');
  const stand=(x,dir=1)=>run(`p.x=${x};p.y=96;p.dir=${dir};vy=0;refreshExpeditionContext()`);
  const detailed=()=>run(`({
   hp:battle.hp,clock:profile.world.clock,ecology:profile.world.ecology,
   supply:profile.world.supply,residents:profile.world.residents,polity:profile.world.polity,
   materials:profile.world.materials
  })`);
  // Both interactions are genuinely in range. Rapid inputs in one game
  // tick must not buy food or accept an invitation under the other prompt.
  await stand(209);
  const overlap=await detailed();
  assert.deepEqual(await run(`[expeditionRepresentativeCandidate(expRoom())?.kind,
   expeditionCareCandidate(expRoom())?.kind,shownContext.kind]`),['representative','care','representative']);
  const conversation=page.locator('#fieldConversation');
  await page.keyboard.press('KeyE');
  assert.equal(await conversation.isVisible(),true);
  await page.keyboard.press('KeyE');await button.click();
  assert.equal(await conversation.isVisible(),true,'care does not steal an active conversation');
  assert.deepEqual(await detailed(),overlap,'interleaved E and action press do not eat, rest or join');
  await conversation.getByRole('button',{name:'今はしない'}).click();
  assert.equal(await conversation.isVisible(),false);
  await stand(238,-1);
  assert.match(await prompt.textContent(),/保守通路・東へ移動/,'the existing door also takes precedence over care');
  await stand(234,-1);
  assert.match(await prompt.textContent(),/荷箱から食事/,'the same intact crate is usable from the other side');
  assert.deepEqual(await detailed(),overlap);

  // Restore the isolated fixture used for food/rest failure checks below.
  await stand(203);
  await run(`if(!changePart(1,'crate','wood',true)||!changePart(1,'crate','wood',false,5))
   throw Error('Could not move the test crate');
   if(!persistProfile())throw Error('Fixture save failed');`);
  const unmoved=await detailed();
  await stand(206);
  assert.match(await prompt.textContent(),/荷箱から食事（食料1）/);
  assert.ok(await prompt.isVisible());
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.deepEqual(await detailed(),unmoved,'approaching and looking never spends anything');
  await run('for(let y=97;y<112;y++)put(214,y,6)');
  await page.keyboard.press('KeyE');
  assert.deepEqual(await detailed(),unmoved);
  assert.equal(await run('vy'),0,'the stale meal prompt cannot jump or eat through a wall');
  await run('for(let y=97;y<112;y++)put(214,y,0)');
  await stand(206);
  await run('heat.set(p.x+(p.y+p.h)*W,.5)');
  await button.click();
  assert.deepEqual(await detailed(),unmoved,'a hot standing site invalidates a shown meal');
  await run('heat.delete(p.x+(p.y+p.h)*W)');
  await stand(206);
  await run(`window.hotCrateCell=intactBody(profile.world.parts.find(p=>p.kind==='crate')).cells[0];
   heat.set(hotCrateCell,.6)`);
  await page.keyboard.press('KeyE');
  assert.deepEqual(await detailed(),unmoved,'a dangerous crate cannot be used from otherwise safe footing');
  await run('heat.delete(hotCrateCell)');
  await stand(206);
  await run('profile.world.polity.relation=-25');
  await page.keyboard.press('KeyE');
  assert.deepEqual(await run('[battle.hp,lifestyleReport().food,profile.world.clock.ticks]'),
   [unmoved.hp,afterRest.food,unmoved.clock.ticks],'the physical facility follows current jurisdiction');
  await run(`profile.world.polity.relation=${unmoved.polity.relation}`);
  await stand(206);
  await page.keyboard.down('KeyF');
  await button.click();
  assert.deepEqual(await detailed(),unmoved,'weapon use blocks eating even with a visible crate');
  await page.keyboard.up('KeyF');await run('cancelPlayerAttack();cool=0');
  await stand(206);
  await run("adventure.states.get('hall').cleared=false");
  await page.keyboard.press('KeyE');
  assert.deepEqual(await detailed(),unmoved,'a room returning to danger cancels the shown action');
  await run("adventure.states.get('hall').cleared=true");
  await stand(206);

  await run(`window.careFood=profile.world.ecology.regions.find(r=>r.id==='hall');
   window.careCarry=[careFood.food,careFood.foodCarry];careFood.food=0;careFood.foodCarry=999;refreshExpeditionContext()`);
  assert.match(await prompt.textContent(),/食料が足りません/);
  const empty=await detailed();
  await page.keyboard.press('KeyE');
  assert.deepEqual(await detailed(),empty,'999 milli-food is not enough for one meal');
  await run('[careFood.food,careFood.foodCarry]=careCarry;refreshExpeditionContext()');

  const simulateFailure=()=>run(`window.careSave=Storage.prototype.setItem;window.careWrites=0;window.careFail=true;
   Storage.prototype.setItem=function(key,value){
    if(key===saveKey){window.careWrites++;if(window.careFail)throw new DOMException('test quota','QuotaExceededError')}
    return careSave.call(this,key,value)
   }`);
  const durable=()=>run('localStorage.getItem(saveKey)');
  const beforeFieldMeal=await detailed(),savedMeal=await durable();
  await simulateFailure();await page.keyboard.press('KeyE');
  assert.equal(await run('careWrites'),1);
  assert.deepEqual(await detailed(),beforeFieldMeal,'a failed meal save leaves all stock and health unchanged');
  assert.equal(await durable(),savedMeal);
  assert.match(await run('battle.notice'),/保存できなかった/);
  await run('window.careFail=false');
  await page.keyboard.down('KeyE');await page.keyboard.down('KeyE');await page.keyboard.up('KeyE');
  assert.equal(await run('careWrites'),2,'holding the key after retry cannot spend twice');
  await run('Storage.prototype.setItem=careSave');
  const fieldMeal=await state();
  assert.equal(fieldMeal.hp,afterRest.hp+12);
  assert.equal(fieldMeal.food,afterRest.food-1000);
  assert.equal(fieldMeal.ticks,afterRest.ticks);
  assert.equal(await page.locator('#expeditionDialog').isVisible(),false);
  await run("window.removeEventListener('pagehide',persistProfile)");
  await page.reload();
  assert.deepEqual(await state(),fieldMeal);

  await page.setViewportSize({width:390,height:844});
  const touch=await page.context().newCDPSession(page);
  await touch.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
  const tap=async()=>{
   await button.scrollIntoViewIfNeeded();
   const r=await button.boundingBox();
   await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:r.x+r.width/2,y:r.y+r.height/2}]});
   await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  };
  await stand(202,1);
  assert.match(await prompt.textContent(),/アジトの旗で増築する/);
  const beforeTurn=await detailed();
  await run('p.dir=-1'); // Change focus before the next context redraw.
  await page.keyboard.press('KeyE');
  assert.match(await prompt.textContent(),/対象が変わりました.*ベンチで休む/);
  assert.equal(await page.locator('#expeditionDialog').isVisible(),false);
  assert.deepEqual(await detailed(),beforeTurn,'turning from the flag to the bench under an old preview neither rests nor opens construction');
  await run('p.dir=1');
  await page.keyboard.press('KeyE');
  assert.match(await prompt.textContent(),/対象が変わりました.*アジトの旗で増築する/);
  assert.equal(await page.locator('#expeditionDialog').isVisible(),false);
  assert.deepEqual(await detailed(),beforeTurn,'turning from the bench to the flag under an old preview is also inert');
  await page.keyboard.press('KeyE');
  assert.equal(await page.getByRole('dialog',{name:'現地の建築・補修',exact:true}).isVisible(),true);
  assert.deepEqual(await detailed(),beforeTurn,'the current flag preview opens only its dialog without taking any care action');
  await page.keyboard.press('Escape');
  await stand(202,-1);
  assert.match(await prompt.textContent(),/ベンチで休む（1時間）/);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  const beforeFieldRest=await detailed(),savedRest=await durable();
  await simulateFailure();await tap();
  assert.equal(await run('careWrites'),1);
  assert.deepEqual(await detailed(),beforeFieldRest,'a failed rest accrues no time, water pulses, resident work, food or HP');
  assert.equal(await durable(),savedRest);
  await run('window.careFail=false');await tap();
  assert.equal(await run('careWrites'),2,'exactly one successful rest save');
  await touch.send('Emulation.setTouchEmulationEnabled',{enabled:false});
  await run('Storage.prototype.setItem=careSave');
  const fieldRest=await state(),settled=await detailed();
  assert.equal(fieldRest.ticks,fieldMeal.ticks+vegetationPeriod);
  assert.equal(fieldRest.hp,100);
  assert.equal(await page.locator('#expeditionDialog').isVisible(),false);
  await stand(202,-1);assert.doesNotMatch(await prompt.textContent(),/ベンチで休む/,'the field shortcut does not advance time at full HP');
  assert.deepEqual(await state(),fieldRest);
  await run("window.removeEventListener('pagehide',persistProfile)");
  await page.reload();
  assert.deepEqual(await state(),fieldRest);
  assert.deepEqual(await detailed(),settled,'reload settles the same skipped hour once, including residents, food and water cursor');

  await run(`window.careOldClock=profile.world.clock;const clock=profile.world.clock=structuredClone(careOldClock);
   const delta=Number.MAX_SAFE_INTEGER-480*60-(lifeRestTicks-1)-clock.ticks;
   clock.ticks+=delta;const current=clock.regions.find(r=>r.id==='hall');current.local+=delta;current.lastLocal=clock.ticks;
   battle.hp=70;`);
  await stand(202,-1);
  const limit=await detailed();await page.keyboard.press('KeyE');
  assert.deepEqual(await detailed(),limit,'the numeric clock limit rejects a rest without healing');
  assert.match(await run('battle.notice'),/時間を進められません/);
  await run(`(()=>{
   profile.world.clock=careOldClock;expEnter('workshop');
   for(const e of enemies)defeatEnemy(e);expeditionStep();
   adventure.drops=[];adventure.states.get('workshop').drops=[];
   p.x=expRoomBase()+105;p.y=96;profile.world.materials.metal=30;
   if(!createOutpost()||!changePart(-1,'bench','wood',false)||
      !changePart(1,'tank','metal',false,12)||!changePart(1,'pipe','metal',false,20)||
      !changePart(1,'outlet','metal',false,27)||!operateUtility(1,'outlet'))
    throw Error('Could not build an operating workshop outpost');
   p.x=expRoomBase()+103;p.dir=-1;refreshExpeditionContext();
  })()`);
  assert.match(await prompt.textContent(),/ベンチで休む（1時間）/);
  const water=()=>run(`[utilityStatus(1,'tank').water,profile.world.clock.regions.find(r=>r.id==='workshop').remoteWater]`);
  assert.deepEqual(await water(),[60,0]);
  await page.keyboard.press('KeyE');
  assert.deepEqual(await water(),[0,0],'the single skipped hour runs the active outpost irrigation locally');
  const wet=await detailed();
  assert.equal(await run("JSON.parse(localStorage.getItem(saveKey)).world.parts.find(p=>p.kind==='tank').water"),60,
   'the committed save carries the pending interval, not a second repair save');
  // Simulate abrupt exit. Install the exact primary snapshot before
  // application startup; navigation autosaves cannot accidentally settle it.
  await page.addInitScript(raw=>{
   if(new URLSearchParams(location.search).has('restoreCare'))
    localStorage.setItem('particle-world-expedition-v1',raw);
  },await durable());
  await page.goto(h.url+'/?scene=adventure&restoreCare=1');
  assert.equal(await run('adventure.room'),'workshop');
  assert.deepEqual(await water(),[0,0],'the pending hour does not classify the resumed outpost as remote');
  assert.deepEqual(await detailed(),wet);
  assert.deepEqual(errors,[]);
  console.log('PASS LIFE-003 / FIELD-005: menu and physical food/rest, safe previews, mobile inputs, atomic failure and reload accounting');
 }finally{await h.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
