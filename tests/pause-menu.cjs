const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness(),page=h.page,errors=[];
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 const state=()=>run('[tick,profile.world.clock.ticks,p.x,p.y,battle.hp,adventure.room,profile.runs]');
 const inputs=()=>run('[controlSources.size,Object.values(keys).some(Boolean),chargeTicks,pendingCharge,adventure.shotQueued]');
 const released=[0,false,-1,null,0];
 const toggle=page.getByRole('button',{name:'一時停止',exact:true});
 const modal=page.locator('#expeditionDialog');
 const fullscreen=page.locator('#fullscreenToggle');
 const esc=()=>page.keyboard.press('Escape');
 page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.setViewportSize({width:320,height:740});
  await page.addInitScript(()=>{
   window.requestAnimationFrame=()=>1;
   window.padFixture={id:'Pause fixture',index:0,mapping:'standard',connected:true,axes:[0],
    buttons:Array.from({length:17},()=>({pressed:false}))};
   Object.defineProperty(navigator,'getGamepads',{value:()=>[window.padFixture]});
   Object.defineProperty(document,'fullscreenEnabled',{value:false});
   Object.defineProperty(Element.prototype,'webkitRequestFullscreen',{value:undefined,configurable:true});
  });
  await page.goto(h.url+'/?scene=adventure&terrain=classic');
  await toggle.waitFor({state:'visible'});
  assert.ok((await toggle.boundingBox()).height>=40,'pause has a mobile tap target');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),320);
  await run('p.x=73;p.y=96;frame(17)');
  await page.keyboard.down('d');
  await run('padFixture.axes[0]=.8;pollGamepad()');
  assert.equal(await run('controlSources.size===2&&keys.right'),true);
  await toggle.click();
  assert.equal(await page.getByRole('dialog',{name:'一時停止'}).isVisible(),true);
  assert.equal(await run('gamePaused'),true);
  assert.equal(await page.getByRole('button',{name:'再開',exact:true}).evaluate(el=>el===document.activeElement),true);
  assert.deepEqual(await inputs(),released);

  const before=await state();
  for(const key of ['e','g','i','r','w'])await page.keyboard.press(key);
  await run('padFixture.buttons[2].pressed=padFixture.buttons[3].pressed=true;frame(117);frame(217)');
  assert.deepEqual(await state(),before,'real frame, clock, combat and interact are frozen');
  assert.deepEqual(await inputs(),released,'paused inputs do not queue attacks or movement');
  await page.getByRole('button',{name:'再開',exact:true}).click();
  assert.equal(await modal.isVisible(),false);
  assert.equal(await run('gamePaused'),false);
  await page.keyboard.down('d'); // Still physically held: keyboard sends a repeated event.
  await run('frame(237)');
  assert.equal((await state())[0]-before[0],1,'normal frames resume without a catch-up');
  assert.deepEqual(await inputs(),released,'held keys and buttons must release before resuming actions');
  await page.keyboard.up('d');
  await run('padFixture.axes[0]=0;padFixture.buttons[2].pressed=padFixture.buttons[3].pressed=false;pollGamepad()');
  await run('padFixture.axes[0]=.8;pollGamepad()');
  assert.equal(await run('keys.right'),true,'new gamepad input works after neutral');
  await run('padFixture.axes[0]=0;pollGamepad()');

  const right=page.locator('[data-key="right"]');
  await right.scrollIntoViewIfNeeded();
  const finger=await right.boundingBox();
  const cdp=await page.context().newCDPSession(page);
  await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:finger.x+finger.width/2,y:finger.y+finger.height/2,id:1}]});
  assert.equal(await run("keys.right&&Array.from(controlSources.keys()).some(s=>s.startsWith('pointer:'))"),true);
  await esc();
  assert.equal(await modal.isVisible(),true);
  assert.deepEqual(await inputs(),released,'pause cancels a captured touch without firing on release');
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await esc();
  assert.equal(await modal.isVisible(),false);
  assert.deepEqual(await inputs(),released);
  await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:false});

  await fullscreen.click();
  assert.equal(await fullscreen.getAttribute('aria-pressed'),'true');
  await toggle.click();
  assert.equal(await page.getByRole('dialog',{name:'一時停止'}).isVisible(),true);
  await esc();
  assert.equal(await modal.isVisible(),false);
  assert.equal(await fullscreen.getAttribute('aria-pressed'),'true','Escape closes the paused overlay first');
  await page.locator('#packOpen').click();
  assert.equal(await page.getByRole('dialog',{name:'装備',exact:true}).isVisible(),true);
  await esc();
  assert.equal(await modal.isVisible(),false);
  assert.equal(await fullscreen.getAttribute('aria-pressed'),'true','inventory closes without changing fullscreen');
  await esc();
  assert.equal(await fullscreen.getAttribute('aria-pressed'),'false');
  assert.equal(await run('gamePaused'),false,'same Escape must not then open pause');
  await page.keyboard.down('Escape');
  assert.equal(await page.getByRole('dialog',{name:'一時停止'}).isVisible(),true);
  await page.keyboard.down('Escape');
  await page.keyboard.up('Escape');
  assert.equal(await run('gamePaused'),true,'holding Escape does not close the pause it just opened');
  await esc();
  assert.equal(await modal.isVisible(),false);

  await page.goto(h.url+'/?scene=building');
  await toggle.click();
  assert.equal(await run('gamePaused'),true,'the building demo can also pause');
  await esc();
  await page.goto(h.url+'/?scene=character');
  await esc();
  assert.equal(await toggle.isVisible(),false);
  assert.equal(await modal.isVisible(),false,'Escape does not pause the non-game editor');
  assert.deepEqual(errors,[]);
  console.log('PASS UI-008: pause and resume, frozen gameplay, neutral input, equipment and fullscreen Escape priority, mobile and demo separation');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
