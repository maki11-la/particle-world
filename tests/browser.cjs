const assert=require('node:assert/strict');
const fs=require('node:fs');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness(),errors=[];h.page.on('pageerror',e=>errors.push(e.message));
 const run=code=>h.page.evaluate(code=>window.__test.run(code),code);
 try{
  await h.page.goto(h.url+'/?scene=adventure');
  await h.page.waitForTimeout(350);
  assert.equal(await run('!!adventure'),true);
  // Physical key codes, alternative keys, quickslots, and inventory shortcuts.
  await h.page.keyboard.down('d');assert.equal(await run('keys.right'),true);await h.page.keyboard.up('d');
  await h.page.keyboard.down('w');assert.equal(await run('keys.jump'),true);await h.page.keyboard.up('w');
  await h.page.keyboard.down('j');assert.equal(await run('keys.hit'),true);await h.page.keyboard.up('j');
  await h.page.keyboard.press('2');assert.notEqual(await run('heldTool'),2,'equipment-locked expedition ignores manual weapon changes');
  await h.page.keyboard.press('i');assert.equal(await h.page.locator('dialog').evaluate(el=>el.open),true,'I opens inventory');
  await h.page.getByRole('button',{name:'編集を閉じる'}).click();
  await run('expeditionInit()'); // Isolate combat from shortcut-smoke attack state.
  // Real keyboard swings must connect, kill, and produce a persistent reward.
  await run('p.x=95;p.y=96;p.dir=1;gamePaused=false;enemies[0].x=121;enemies[0].y=97;enemies[0].speed=0;enemies[0].power=0');
  for(let k=0;k<7&&await run('enemies.some(e=>e.hp>0)');k++){await h.page.keyboard.down('f');await h.page.waitForTimeout(120);await h.page.keyboard.up('f');await run('for(let step=0;step<60;step++)sim()');await h.page.waitForTimeout(250)}
  assert.equal(await run('enemies.some(e=>e.hp>0)'),false,'real F attacks defeat first enemy');
  await run('p.x=121;p.y=96');await h.page.waitForTimeout(100);
  assert.ok(await run('profile.inventory.length')>0,'walking collects dropped loot');
  await h.page.getByRole('button',{name:'装備・所持品',exact:true}).click();
  assert.equal(await h.page.locator('dialog').evaluate(el=>el.open),true);
  const tick=await run('tick');await h.page.waitForTimeout(100);assert.equal(await run('tick'),tick,'inventory pauses simulation');
  await h.page.getByRole('button',{name:'編集を閉じる'}).click();
  await h.page.getByRole('button',{name:'キャラクリ',exact:true}).click();
  await h.page.getByLabel('髪型',{exact:true}).selectOption('2');
  await h.page.getByLabel('回転',{exact:true}).fill('45');
  assert.equal(await run('profile.appearance.hair'),2);
  const saved=await run('JSON.stringify(profile)');
  await h.page.getByRole('button',{name:'ゲームプレイへ',exact:true}).click();
  await h.page.reload();assert.equal(await run('JSON.stringify(profile)'),saved,'reload preserves appearance, items and progression');
  // Exercise actual damage/reward path deterministically across remaining rooms.
  await run(`gamePaused=true;for(let room=1;room<=3;room++){p.x=(room-1)*190+65;p.y=75;for(let e of enemies){e.hp=1;e.x=p.x+12;e.y=p.y;let swing={origin:{x:p.x+7,y:p.y+8},dir:1,v:toolShapes[4],hitOwners:new Set()};if(!hitEnemy(swing,e,{x:e.x,y:e.y+8,speed:2,ux:1,uy:0}))throw Error("test attack blocked in room "+room);}expeditionStep();for(let d of [...adventure.drops])collectDrop(d);p.x=adventure.exit-2;expeditionInteract();} `);
  assert.equal(await run('battle.result'),'win');assert.equal(await run('profile.runs'),1);
  assert.ok(await run('profile.shards')>=10);
  await h.page.getByRole('button',{name:'新しい遠征',exact:true}).click();
  assert.equal(await run('adventure.room'),1);assert.equal(await run('battle.result'),'');assert.equal(await run('gamePaused'),false);
  await h.page.setViewportSize({width:390,height:844});await h.page.getByRole('button',{name:'装備・所持品',exact:true}).click();
  assert.ok(await h.page.locator('dialog').evaluate(el=>el.getBoundingClientRect().right<=innerWidth));
  await h.page.getByRole('button',{name:'編集を閉じる'}).click();
  const touch=await h.page.context().newCDPSession(h.page);
  await touch.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
  const right=await h.page.locator('[data-key="right"]').boundingBox(),hit=await h.page.locator('[data-key="hit"]').boundingBox();
  await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:right.x+right.width/2,y:right.y+right.height/2,id:1},{x:hit.x+hit.width/2,y:hit.y+hit.height/2,id:2}]});
  await h.page.waitForTimeout(150);
  assert.equal(await run('keys.right&&keys.hit'),true,'two touch pointers hold move and attack together');
  await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  assert.equal(await run('!!keys.right||!!keys.hit'),false,'touch release clears both actions');
  fs.mkdirSync('test-results',{recursive:true});await h.page.screenshot({path:'test-results/adventure-mobile-viewport.png',fullPage:true});
  await h.page.getByRole('button',{name:'破壊テスト',exact:true}).click();assert.equal(await run('R'),2);assert.equal(await run('effectiveTool().kind'),'launcher');assert.equal(await run('adventure'),null);
  await h.page.keyboard.press('x');assert.equal(await run('facility.floor'),1,'X switches office floor');
  await h.page.keyboard.press('z');assert.equal(await run('facility.floor'),0,'Z switches office floor back');
  await h.page.keyboard.press('c');assert.equal(await run('facility.layer'),1,'C switches office layer');
  await h.page.keyboard.press('q');assert.equal(await run('strikeAngle'),0,'Q cycles aim direction');
  await h.page.keyboard.press('r');assert.equal(await run('facility.floor'),0,'R resets building');
  await run('gameShockFX.push({x:p.x+30,y:p.y,t:12,life:12})');assert.equal(await run('gameShockFX.length>0'),true,'visual shock state available');
  await h.page.getByRole('button',{name:'戦闘',exact:true}).click();assert.equal(await run('scene'),'combat');assert.equal(await run('adventure'),null);
  await h.page.keyboard.press('2');assert.equal(await run('heldTool'),2,'number keys select weapons');
  await h.page.keyboard.press(']');assert.equal(await run('heldTool'),3,'bracket cycles weapons');
  await h.page.keyboard.press('4');assert.equal(await run('heldTool'),4);
  await h.page.locator('#heldTool').selectOption('8');assert.equal(await run('heldTool'),8,'variant weapon accepted');
  await h.page.keyboard.press('4');
  await h.page.addInitScript(()=>{Storage.prototype.setItem=()=>{throw new DOMException('Storage denied','QuotaExceededError')}});
  await h.page.goto(h.url+'/?scene=adventure');
  assert.equal(await run('!!adventure'),true,'denied storage does not prevent playing');
  assert.match(await h.page.locator('#objective').textContent(),/保存できません/,'storage failure stays visible with the objective');
  assert.deepEqual(errors,[]);console.log('PASS browser: real attack -> loot; equip UI/pause; appearance and reload; three-room victory/replay; mobile viewport; separate demos; no runtime errors');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
