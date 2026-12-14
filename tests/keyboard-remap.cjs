const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness(),page=h.page,errors=[];
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 const dialog=page.locator('#expeditionDialog'),status=dialog.locator('#keyBindStatus');
 const row=action=>dialog.locator('[data-key-binding="'+action+'"]');
 const press=key=>page.keyboard.press(key);
 const store=()=>run('localStorage.getItem(keyboardSetting)');
 const held=()=>run('[!!keys.left,!!keys.right,!!keys.hit,controlSources.size]');
 const idle=[false,false,false,0];
 const atDoor=()=>run("p.x=expRoomBase()+73;p.y=96;refreshExpeditionContext()");
 const open=async()=>{
  await page.getByRole('button',{name:'一時停止',exact:true}).click();
  await dialog.getByText('キー割り当て',{exact:true}).click();
 };
 const resume=()=>dialog.getByRole('button',{name:'再開',exact:true}).click();
 page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.setViewportSize({width:320,height:740});
  await page.addInitScript(()=>{
   window.requestAnimationFrame=()=>1;
   window.testPad={id:'Keyboard remap fixture',index:0,mapping:'standard',connected:true,axes:[0],
    buttons:Array.from({length:17},()=>({pressed:false}))};
   Object.defineProperty(navigator,'getGamepads',{value:()=>window.testPad.connected?[window.testPad]:[]});
  });
  await page.goto(h.url+'/?scene=adventure');
  const savedGame=await run('localStorage.getItem(saveKey)');
  await open();
  assert.equal(await row('left').textContent(),'A / ←');
  assert.equal(await row('interact').textContent(),'E');
  assert.equal(await dialog.evaluate(el=>el.getBoundingClientRect().right<=innerWidth&&el.scrollWidth<=el.clientWidth+1),true);
  await row('left').click();await press('d');
  assert.match(await status.textContent(),/別の操作/);
  for(const reserved of ['g','i','r','Enter','1']){
   await press(reserved);
   assert.match(await status.textContent(),/割り当てられません/);
  }
  await press('Shift+h');
  assert.match(await status.textContent(),/組み合わせ/);
  await row('left').evaluate(el=>el.dispatchEvent(new KeyboardEvent('keydown',{key:'h',code:'KeyH',isComposing:true,bubbles:true})));
  assert.match(await status.textContent(),/変換中/);
  assert.deepEqual(await held(),idle,'capturing keys does not move or attack');
  assert.equal(await store(),null);
  await press('Escape');
  assert.equal(await dialog.isVisible(),true,'first Escape cancels capture rather than closing pause');
  assert.equal(await row('left').textContent(),'A / ←');
  await row('left').click();await press('Tab');
  assert.equal(await row('left').textContent(),'A / ←','Tab leaves capture and remains standard focus navigation');
  await row('left').click();await press('h');
  await row('hit').click();await press('m');
  await row('interact').click();await press('u');
  assert.deepEqual(JSON.parse(await store()),{left:'KeyH',hit:'KeyM',interact:'KeyU'});
  assert.match(await page.locator('#keyboardGuide').textContent(),/左に移動 H.*攻撃 M.*状況アクション U/);
  assert.equal(await run('localStorage.getItem(saveKey)'),savedGame,'key preferences never write to game-save data');
  await resume();
  await page.evaluate(()=>window.dispatchEvent(new KeyboardEvent('keydown',{key:'h',code:'KeyH',isComposing:true})));
  assert.deepEqual(await held(),idle,'IME key does not leak into normal gameplay either');

  for(const old of ['a','ArrowLeft','f','j']){
   await page.keyboard.down(old);assert.deepEqual(await held(),idle);await page.keyboard.up(old);
  }
  await page.keyboard.down('h');assert.equal(await run('keys.left'),true);
  const left=page.locator('[data-key="left"]');await left.scrollIntoViewIfNeeded();
  const finger=await left.boundingBox(),cdp=await page.context().newCDPSession(page);
  await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:finger.x+finger.width/2,y:finger.y+finger.height/2,id:1}]});
  assert.equal(await run('controlSources.size'),2);
  await page.keyboard.up('h');
  assert.equal(await run('keys.left'),true,'releasing remapped keyboard movement does not release touch');
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:false});
  assert.deepEqual(await held(),idle);

  await page.keyboard.down('m');
  assert.ok(await run('keys.hit&&!!activeSwing'),'the mapped physical attack actually starts a swing');
  await run("pollGamepad();testPad.buttons[2].pressed=true;pollGamepad()");
  assert.equal(await run('controlSources.size'),2);
  await run("testPad.connected=false;window.dispatchEvent(Object.assign(new Event('gamepaddisconnected'),{gamepad:testPad}))");
  assert.equal(await run('keys.hit'),true,'a pad disconnect cannot release the remapped held keyboard attack');
  await page.keyboard.up('m');
  assert.deepEqual(await held(),idle);
  await run('cancelPlayerAttack();cool=0'); // Test the remap outside the contextual combat lockout.
  await atDoor();await press('e');
  assert.equal(await run('adventure.room'),'hall');
  await press('u');assert.equal(await run('adventure.room'),'workshop');

  await page.keyboard.down('h');await open();
  assert.deepEqual(await held(),idle,'pause cancels a remapped held key');
  await resume();await page.keyboard.down('h');
  assert.deepEqual(await held(),idle,'a repeat does not restart the held key on resume');
  await page.keyboard.up('h');await page.keyboard.down('h');
  assert.equal(await run('keys.left'),true);await page.keyboard.up('h');

  await page.reload();
  await open();
  assert.equal(await row('left').textContent(),'H');
  assert.equal(await row('hit').textContent(),'M');
  assert.equal(await row('interact').textContent(),'U');
  await dialog.getByRole('button',{name:'標準のキーに戻す',exact:true}).click();
  assert.equal(await store(),null);
  assert.equal(await row('left').textContent(),'A / ←');
  assert.equal(await row('interact').textContent(),'E');
  await resume();await page.reload();
  await page.keyboard.down('a');assert.equal(await run('keys.left'),true);await page.keyboard.up('a');
  await atDoor();await press('e');assert.equal(await run('adventure.room'),'hall');

  await run(`localStorage.setItem(keyboardSetting,'{"left":"KeyD"}')`);
  await page.reload();await open();
  assert.equal(await row('left').textContent(),'A / ←','conflicting on-disk settings fall back safely');
  await run(`
   const baseSet=Storage.prototype.setItem;
   Storage.prototype.setItem=function(k,v){if(k===keyboardSetting)throw Error('disabled');return baseSet.call(this,k,v)}
  `);
  await row('left').click();await press('h');
  assert.match(await status.textContent(),/このタブ内でのみ/);
  await resume();await page.keyboard.down('h');assert.equal(await run('keys.left'),true);await page.keyboard.up('h');
  assert.deepEqual(errors,[]);
  console.log('PASS UI-005: UI remapping, real play, reserved/IME safety, pause and mixed inputs, own preference persistence and reset');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
