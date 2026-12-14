const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness(),page=h.page,errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 const context=page.locator('#journeyAction'),left=page.locator('[data-key="left"]'),hit=page.locator('[data-key="hit"]');
 const jump=page.locator('[data-key="jump"]'),defense=page.locator('[data-key="dash"]'),modal=page.locator('#expeditionDialog');
 const keys=()=>run('[!!keys.left,!!keys.hit,!!keys.jump,!!keys.dash,contextSources.size]');
 const idle=[false,false,false,false,0];
 const checkTouchRow=async(width)=>{
  await context.scrollIntoViewIfNeeded();
  const row=await context.evaluate(el=>[...el.closest('.row').querySelectorAll('[data-key]')].map(b=>{
   const r=b.getBoundingClientRect();
   return {id:b.dataset.key,hidden:b.hidden,inViewport:r.width>0&&r.height>=40&&r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight};
  }));
  assert.deepEqual(row.filter(b=>!b.hidden).map(b=>b.id),['left','right','hit','context']);
  assert.deepEqual(row.filter(b=>b.hidden).map(b=>b.id),['jump','dash']);
  assert.ok(row.filter(b=>!b.hidden).every(b=>b.inViewport),width+'px: every visible control fits');
 };
 const ground=x=>run(`p.x=expRoomBase()+${x};p.y=96;vy=0;dash=0;recoil=0;adventure.airJump=false;playerStun=0`);
 const pad=(held,slot=3)=>run(`padFixture.buttons[${slot}].pressed=${held};pollGamepad()`);
 const threat=()=>run(`
  expEnter('hall');p.x=73;p.y=96;p.dir=1;vy=0;recoil=0;cancelPlayerAttack();activeSwing=null;playerInv=playerStun=0;
  adventure.parryUntil=adventure.parryReady=0;dash=dodgeCooldown=0;
  window.threatEnemy={...threatPrototype};enemies=[threatEnemy];
  Object.assign(threatEnemy,{x:84,y:96,state:'wind',timer:2,attackDir:-1,vx:0,vy:0});
 `);
 try{
  await page.addInitScript(()=>{
   window.requestAnimationFrame=()=>1;
   window.padFixture={id:'Context input fixture',index:0,mapping:'standard',connected:true,axes:[0],
    buttons:Array.from({length:17},()=>({pressed:false}))};
   Object.defineProperty(navigator,'getGamepads',{value:()=>padFixture.connected?[padFixture]:[]});
  });
  await page.setViewportSize({width:320,height:740});
  await page.goto(h.url+'/?scene=adventure');
  assert.equal(await jump.isVisible(),false);
  assert.equal(await defense.isVisible(),false);
  assert.equal(await page.locator('#expeditionLauncher').isVisible(),false,'auxiliary weapon action is not a regular field button');
  assert.equal(await context.isVisible(),true);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),320);await checkTouchRow(320);
  await ground(30);
  await run("Object.assign(enemies[0],{x:45,y:96,state:'approach'});enemies=enemies.slice(0,1)");
  await page.keyboard.press('e');
  assert.ok(await run("vy<0&&!adventure.airJump&&adventure.room==='hall'"),'nearby enemy alone does not stop a ground jump');
  await run('p.y=83;vy=1');
  await context.click();
  assert.deepEqual(await run('[vy,adventure.airJump,controlSources.size]'),[-3.45,true,0],'same visible button air-jumps once');
  await context.click();
  assert.equal(await run('adventure.airJump'),true);

  // This v1 key setting existed before the context router (E replacement).
  await page.evaluate(()=>localStorage.setItem('particle-world:keyboard-v1',JSON.stringify({interact:'KeyU'})));
  await page.reload();await ground(30);await run('window.threatPrototype={...enemies[0]};enemies=[]');
  await page.keyboard.press('e');assert.equal(await run('vy'),0);
  await page.keyboard.press('u');assert.ok(await run('vy<0'));
  assert.match(await page.locator('#keyboardGuide').textContent(),/状況アクション U/);
  await ground(30);await page.keyboard.press('Space');assert.ok(await run('vy<0'),'legacy dedicated keyboard jump still works');
  await ground(30);await page.keyboard.down('u');await page.keyboard.press('Escape');
  assert.deepEqual(await keys(),idle);
  await page.getByRole('button',{name:'再開',exact:true}).click();
  await page.keyboard.down('u');
  assert.deepEqual(await keys(),idle,'a held remapped contextual key does not repeat on resume');
  await page.keyboard.up('u');

  await threat();
  const hp=await run('[battle.hp,threatEnemy.hp]');
  await page.keyboard.down('u');
  assert.deepEqual(await keys(),[false,false,false,true,1]);
  assert.equal(await run('adventure.room'),'hall','imminent attack takes precedence over the adjacent door');
  await run('tick++;combatStep();tick++;combatStep()');
  assert.ok(await run('counterActive()'));
  const after=await run('[battle.hp,threatEnemy.hp]');
  assert.equal(after[0],hp[0]);assert.ok(after[1]<hp[1]);
  await run('enemies=[];pollGamepad()');
  await pad(true);
  assert.deepEqual(await keys(),[false,false,false,true,2],'second input shares the held context instead of interacting');
  await page.keyboard.up('u');assert.equal(await run('keys.dash'),true);
  await pad(false);assert.deepEqual(await keys(),idle);

  await ground(73);await run('adventure.counterFX=null;playerInv=0;refreshExpeditionContext()');
  await pad(true);assert.equal(await run('adventure.room'),'workshop');
  await page.keyboard.down('u');assert.equal(await run('adventure.room'),'workshop','a held interact is not paid/activated twice across devices');
  await pad(false);await page.keyboard.up('u');
  await ground(73);
  await context.click();assert.equal(await run('adventure.room'),'hall','touch and pad use the same real door interaction');

  await ground(30);await run('enemies=[];refreshExpeditionContext();pollGamepad()');
  await pad(true);assert.ok(await run('keys.jump&&vy<0'),'Y/△ jumps away from a target');
  await page.keyboard.press('Escape');
  assert.equal(await modal.isVisible(),true);assert.deepEqual(await keys(),idle);
  await page.getByRole('button',{name:'再開',exact:true}).click();
  await run('pollGamepad()');assert.deepEqual(await keys(),idle,'held Y stays neutral after resume');
  await pad(false);await ground(30);await pad(true,0);assert.ok(await run('keys.jump&&vy<0'),'legacy pad A still jumps');
  await pad(false,0);
  await threat();await pad(true,4);assert.ok(await run('adventure.parryUntil>tick'),'legacy pad LB still parries');
  await pad(false,4);
  await threat();await pad(true);assert.equal(await run('keys.dash'),true);
  await run("padFixture.connected=false;window.dispatchEvent(Object.assign(new Event('gamepaddisconnected'),{gamepad:padFixture}))");
  assert.deepEqual(await keys(),idle,'disconnect releases only the controller source');

  // Physical phone contact on both the movement and contextual buttons.
  await ground(30);await run('enemies=[];adventure.counterFX=null;adventure.parryUntil=0;refreshExpeditionContext();');
  await page.setViewportSize({width:390,height:740});
  await checkTouchRow(390);
  const cdp=await page.context().newCDPSession(page);
  await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:3});
  const finger=async(locator,id)=>{const r=await locator.boundingBox();return {id,x:r.x+r.width/2,y:r.y+r.height/2}};
  const l=await finger(left,1),ctx=await finger(context,2),attack=await finger(hit,3);
  const touch=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
  await touch('touchStart',l);await touch('touchStart',l,ctx);await touch('touchStart',l,ctx,attack);
  assert.deepEqual(await keys(),[true,true,true,false,1],'three input groups can be held by independent fingers');
  await touch('touchCancel');
  assert.deepEqual(await keys(),idle,'cancel releases captured mobile inputs');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:false});
  await page.getByText('武器の補助操作',{exact:true}).click();
  await run('cancelPlayerAttack();activeSwing=null;cool=0;adventure.shotUntil=0;playerStun=0;dash=0');
  await page.locator('#expeditionLauncher').click();
  assert.ok(await run('adventure.fireUntil>tick'),'the folded auxiliary weapon button remains usable');
  await page.locator('#combatDemo').click();
  assert.equal(await context.isVisible(),false);
  assert.equal(await jump.isVisible(),true);
  assert.equal(await defense.isVisible(),true,'legacy test scenes keep their dedicated UI');
  assert.deepEqual(errors,[]);
  console.log('PASS INPUT-001: shared context jump/guard/interact, compatibility/remap, mobile multi-contact, pause and controller release');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
