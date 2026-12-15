const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');

(async()=>{
 const h=await harness(),errors=[];
 try{
  for(const [width,height,touch] of [[1280,800,false],[320,740,true],[390,844,true],[760,390,true]]){
   const page=await h.browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch});
   page.on('pageerror',error=>errors.push(error.message));
   try{
    await page.addInitScript(()=>{window.requestAnimationFrame=()=>1});
    await page.goto(h.url+'/?scene=adventure');
    const run=code=>page.evaluate(code=>window.__test.run(code),code);
    const hud=page.locator('#combatHUD'),map=page.locator('#expeditionMap'),summary=map.locator('summary');
    const cursor=map.locator('.miniCursor');
    const toggle=async()=>{
     if(touch)await summary.tap();
     else{await summary.focus();await page.keyboard.press('Space')}
    };
    const row=()=>page.locator('.expeditionTouchRow [data-key]:not([hidden])').evaluateAll(els=>
     els.map(el=>[el.dataset.key,el.offsetTop,el.offsetLeft,el.offsetWidth,el.offsetHeight]));
    const step=n=>run('for(let i=0;i<'+n+';i++){tick++;combatStep()}');
    assert.equal(await hud.isVisible(),true,'entry status');
    assert.equal(await map.evaluate(el=>el.open),false);
    await run("adventure.archiveOpen=true;expEnter('archive');refreshExpeditionContext()");
    const before=await row();
    await step(180);
    assert.equal(await hud.isVisible(),false,'safe, idle exploration');
    assert.deepEqual(await row(),before,'hiding the HUD must not move held controls');
    assert.ok(await page.locator('#contextPreview').isVisible(),'an action remains predictable');
    const snapshot=()=>run("JSON.stringify([profile,adventure.states.get('archive').survey,p.x,p.y,battle.hp,tick])");
    const save=await snapshot();
    await toggle();
    await cursor.waitFor({state:'visible'});
    assert.ok(await hud.isVisible(),'existing map gesture recalls HP, time and area');
    assert.match(await page.locator('#battleStatus').textContent(),/旧遺失物庫/);
    await toggle();
    assert.equal(await cursor.isVisible(),false);
    assert.equal(await hud.isVisible(),false);
    assert.equal(await snapshot(),save,'opening and closing never advances play or edits exploration');
    await run("battleNotice('建材を回収')");
    await step(1);
    assert.ok(await hud.isVisible(),'pickup notice');
    await step(96);
    assert.equal(await hud.isVisible(),false);
    await page.keyboard.press('Shift');
    assert.equal(await page.locator('#parryHUD').getAttribute('data-phase'),'open');
    assert.ok(await hud.isVisible(),'parrying wakes the HUD immediately');
    await step(24);
    assert.ok(await hud.isVisible(),'the recharge result is readable');
    await step(90);
    assert.equal(await hud.isVisible(),false);
    await run('battle.hp-=5;updateBattleHUD()');
    assert.ok(await hud.isVisible(),'new damage');
    await step(180);
    assert.equal(await hud.isVisible(),false);
    await run('battle.hp=1;updateBattleHUD()');await step(180);
    assert.ok(await hud.isVisible(),'critical health remains available');
    assert.deepEqual(await row(),before);
    await run("battle.hp=battle.max;expEnter('hall');tick+=180;battle.noticeT=0;updateBattleHUD()");
    assert.equal(await hud.isVisible(),false,'distant idle enemy');
    await run("enemies[0].state='wind';updateParryHUD()");
    assert.ok(await hud.isVisible(),'attack telegraph even at distance');
    await run("enemies[0].state='approach';tick+=180;updateBattleHUD()");
    assert.equal(await hud.isVisible(),false);
    await run('combatInit()');
    assert.ok(await page.locator('#dodgeStatus').isVisible(),'standalone combat is unchanged');
   }finally{await page.close()}
  }
  assert.deepEqual(errors,[]);
  console.log('PASS contextual HUD: quiet exploration, on-demand map, critical HP, cues, parry, stable desktop and phone controls');
 }finally{await h.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
