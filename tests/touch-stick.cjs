const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness(),page=h.page,errors=[];
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 const stick=page.locator('#touchStick'),left=page.locator('[data-key="left"]'),right=page.locator('[data-key="right"]');
 const hit=page.locator('[data-key="hit"]'),jump=page.locator('[data-key="jump"]'),dash=page.locator('[data-key="dash"]');
 const context=page.locator('#journeyAction'),hint=page.locator('#contextPreview'),fixturePad=await page.context().newCDPSession(page);
 const state=()=>run('[!!keys.left,!!keys.right,!!keys.hit,!!keys.jump]');
 const idle=[false,false,false,false];
 const open=()=>page.locator('#pauseToggle').click();
 const resume=()=>page.getByRole('button',{name:'再開',exact:true}).click();
 const checkbox=page.getByRole('checkbox',{name:'左右移動を仮想スティックにする'});
 const send=async(type,...touchPoints)=>{
  // CDP may acknowledge a coalesced move before Chromium dispatches it.
  // Wait for the real event, independently of the expected game state.
  if(type==='touchMove')await page.evaluate(()=>{
   window.moveSeen=false;
   window.addEventListener('pointermove',e=>{window.moveSeen=e.isTrusted&&e.pointerType==='touch'},{capture:true,once:true});
  });
  await fixturePad.send('Input.dispatchTouchEvent',{type,touchPoints});
  if(type==='touchMove')await page.waitForFunction(()=>window.moveSeen,null,{polling:10,timeout:2000});
 };
 const clean=async()=>{await send('touchEnd');assert.deepEqual(await state(),idle)};
 const center=async(locator,id=2)=>{
  const {x,y,width,height}=await locator.boundingBox();
  return {x:x+width/2,y:y+height/2,id};
 };
 const geometry=async()=>{
  await stick.scrollIntoViewIfNeeded();
  const r=await stick.boundingBox();
  return {base:{x:r.x+r.width/2,y:r.y+r.height/2,id:1},width:r.width};
 };
 page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.addInitScript(()=>{
   window.requestAnimationFrame=()=>1;
   window.padFixture={id:'Stick fixture pad',index:0,mapping:'standard',connected:true,axes:[0],
    buttons:Array.from({length:17},()=>({pressed:false}))};
   Object.defineProperty(navigator,'getGamepads',{value:()=>padFixture.connected?[padFixture]:[]});
   Object.defineProperty(document,'fullscreenEnabled',{value:false});
   Object.defineProperty(Element.prototype,'webkitRequestFullscreen',{value:undefined,configurable:true});
  });
  await page.setViewportSize({width:320,height:740});
  await fixturePad.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
  await page.goto(h.url+'/?scene=adventure');
  assert.equal(await stick.isVisible(),false);
  assert.equal(await left.isVisible(),true);
  assert.equal(await right.isVisible(),true);
  const raw=await run('localStorage.getItem(saveKey)');
  await open();assert.equal(await checkbox.isChecked(),false);
  await checkbox.check();await resume();
  assert.equal(await run('localStorage.getItem(saveKey)'),raw,'touch preference is not part of gameplay data');
  assert.equal(await stick.isVisible(),true);
  assert.equal(await left.isVisible(),false);
  assert.equal(await right.isVisible(),false);

  const {base,width}=await geometry();
  const pos=dx=>({...base,x:base.x+width*dx});
  await send('touchStart',base);
  assert.deepEqual(await state(),idle,'the center is neutral');
  await send('touchMove',pos(.17));
  assert.deepEqual(await state(),[false,true,false,false]);
  const oldX=await run('p.x');
  await run('frame(17)');
  assert.ok(await run('p.x')>oldX,'real gameplay consumes the stick input');
  await send('touchMove',pos(.074));
  assert.deepEqual(await state(),[false,true,false,false],'hysteresis keeps a held edge stable');
  await send('touchMove',pos(.026));
  assert.deepEqual(await state(),idle);
  await send('touchMove',{...pos(-1.2),x:Math.max(1,pos(-1.2).x)});
  assert.deepEqual(await state(),[true,false,false,false],'captured pointer can travel outside the widget and cross centers');
  assert.ok(await stick.evaluate(el=>[...window.__test.run('controlSources.keys()')].some(k=>k.startsWith('stick:'))));
  await clean();

  // Two touch contacts: the stick must work even when it was not the primary finger.
  const strike=await hit.boundingBox();
  const other={x:strike.x+strike.width/2,y:strike.y+strike.height/2,id:2};
  await send('touchStart',other);
  assert.equal(await run('keys.hit'),true);
  await send('touchStart',other,pos(.17));
  assert.deepEqual(await state(),[false,true,true,false]);
  await send('touchMove',other,{...pos(.17),y:base.y-20}); // y by itself never jumps
  assert.deepEqual(await state(),[false,true,true,false]);
  await send('touchCancel');
  assert.deepEqual(await state(),idle);
  assert.equal(await stick.getAttribute('data-direction'),'0');
  await stick.evaluate(el=>el.addEventListener('gotpointercapture',()=>{window.observedStickCapture=true},{once:true}));
  await send('touchStart',pos(.17));await send('touchMove',pos(.38));
  assert.equal(await page.evaluate(()=>window.observedStickCapture),true);
  const pointer=await run("Number([...controlSources.keys()].find(k=>k.startsWith('stick:')).slice(6))");
  assert.equal(await stick.evaluate((el,id)=>el.hasPointerCapture(id),pointer),true);
  await stick.evaluate((el,id)=>el.releasePointerCapture(id),pointer);
  await send('touchMove',{...pos(.40),y:base.y-18});
  assert.deepEqual(await state(),idle,'losing capture releases the direction even before touchend');
  await clean();

  await page.keyboard.down('d');await send('touchStart',pos(.17));
  assert.equal(await run('controlSources.size'),2);
  await send('touchEnd');
  assert.equal(await run('keys.right'),true,'ending stick contact does not release a keyboard direction');
  await page.keyboard.up('d');
  await run('pollGamepad();padFixture.axes[0]=.8;pollGamepad()');
  await send('touchStart',pos(.17));
  await run("padFixture.connected=false;window.dispatchEvent(Object.assign(new Event('gamepaddisconnected'),{gamepad:padFixture}))");
  assert.equal(await run('keys.right'),true,'disconnecting a pad preserves the stick contact');
  await clean();

  await send('touchStart',pos(.17));assert.equal(await run('keys.right'),true);
  await page.keyboard.press('Escape');
  assert.equal(await run('gamePaused'),true);
  assert.deepEqual(await state(),idle,'pause releases both input and thumb state');
  assert.equal(await stick.getAttribute('data-direction'),'0');
  await clean();await resume();
  assert.equal(await run('gamePaused'),false);
  assert.deepEqual(await state(),idle);
  for(const type of ['blur','pagehide']){
   const r=await geometry();await send('touchStart',{...r.base,x:r.base.x+r.width*.17});
   assert.equal(await run('keys.right'),true);
   await page.evaluate(event=>window.dispatchEvent(new Event(event)),type);
   assert.deepEqual(await state(),idle,type+' releases a captured direction');
   await clean();
  }

  // Context is the third group in the adventure. No separate jump or
  // guard buttons are added by selecting a new movement widget.
  await run(`cancelPlayerAttack();p.x=26;p.y=96;p.dir=1;cool=dash=vy=xrem=yrem=0;
   adventure.parryUntil=0;adventure.fireUntil=0;adventure.moveTap=null;refreshExpeditionContext()`);
  assert.match(await hint.textContent(),/^ジャンプ$/);
  let r=await geometry(),held={...r.base,x:r.base.x+r.width*.17};
  await send('touchStart',held);
  await send('touchStart',held,await center(context));
  assert.deepEqual(await state(),[false,true,false,true],'real move and context jump can overlap');
  await clean();

  await run(`for(const e of enemies)if(e.hp>0)defeatEnemy(e);expeditionStep();adventure.drops.length=0;
   p.x=206;p.y=96;p.dir=1;dash=vy=xrem=yrem=0;adventure.moveTap=null;refreshExpeditionContext()`);
  assert.match(await hint.textContent(),/^ナギと話す$/);
  r=await geometry();held={...r.base,x:r.base.x+r.width*.17};
  await send('touchStart',held);
  await send('touchStart',held,await center(context));
  assert.ok(await page.locator('#fieldConversation').isVisible(),'context still opens the real world conversation');
  assert.equal(await run('keys.right'),true);
  assert.equal(await run('profile.world.polity.affiliation'),null);
  await clean();
  await page.getByRole('button',{name:'今はしない',exact:true}).click();
  assert.equal(await page.locator('#fieldConversation').isVisible(),false);

  await run(`p.x=197;p.y=96;p.dir=-1;dash=vy=xrem=yrem=0;adventure.moveTap=null;refreshExpeditionContext()`);
  assert.match(await hint.textContent(),/^取引所を開く$/);
  r=await geometry();held={...r.base,x:r.base.x-r.width*.17};
  await send('touchStart',held);
  assert.equal(await run('keys.left'),true);
  await send('touchStart',held,await center(context));
  assert.ok(await page.getByRole('dialog',{name:'現地の取引',exact:true}).isVisible());
  assert.deepEqual(await state(),idle,'opening a real field panel releases the movement contact');
  assert.equal(await stick.getAttribute('data-direction'),'0');
  await clean();
  await page.getByRole('button',{name:'現地操作を閉じる',exact:true}).click();

  // Rotating/resizing an active control cannot keep a direction captured.
  r=await geometry();held={...r.base,x:r.base.x+r.width*.17};
  await send('touchStart',held);
  assert.equal(await run('keys.right'),true);
  await page.setViewportSize({width:390,height:760});
  await page.waitForFunction(()=>document.querySelector('#touchStick').dataset.direction==='0',null,{polling:25,timeout:5000});
  assert.deepEqual(await state(),idle);
  await clean();

  await page.reload();
  assert.equal(await stick.isVisible(),true,'selected stick survives reload');
  for(const [w,h] of [[320,740],[390,760],[844,390]]){
   await page.setViewportSize({width:w,height:h});
   assert.equal(await jump.isVisible(),false);assert.equal(await dash.isVisible(),false);assert.equal(await hit.isVisible(),true);
   assert.equal(await context.isVisible(),true);
   assert.ok(await stick.evaluate(el=>{
    const row=el.parentElement.parentElement;
    const visible=[...row.querySelectorAll('button, #touchStick')].filter(v=>!v.hidden);
    return visible.length===3&&visible.includes(el)&&visible.some(v=>v.dataset.key==='hit')&&visible.some(v=>v.dataset.key==='context');
   }),'one move control, attack, and context remain independently reachable');
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   const r=await geometry();
   assert.ok(r.width>=88&&r.base.x-r.width/2>=0&&r.base.x+r.width/2<=w);
   await send('touchStart',{...r.base,x:r.base.x-r.width*.17});assert.equal(await run('keys.left'),true);await clean();
  }
  await page.locator('#fullscreenToggle').click();
  assert.equal(await page.locator('#fullscreenToggle').getAttribute('aria-pressed'),'true');
  assert.equal(await page.evaluate(()=>[...document.querySelectorAll('#touchStick,[data-key]:not([hidden])')].every(el=>{
   const r=el.getBoundingClientRect();return r.width>0&&r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth;
  })),true,'landscape fullscreen still keeps the movement and action row reachable');
  await open();assert.equal(await checkbox.isChecked(),true);await checkbox.uncheck();await resume();
  assert.equal(await stick.isVisible(),false);assert.equal(await left.isVisible(),true);assert.equal(await right.isVisible(),true);
  assert.equal(await run("localStorage.getItem('particle-world:touch-move-v1')"),null);
  await page.reload();
  assert.equal(await stick.isVisible(),false,'opt-out survives reload and restores the arrows');
  assert.equal(await left.isVisible(),true);assert.equal(await right.isVisible(),true);
  assert.deepEqual(errors,[]);
  console.log('PASS UI-006: optional mobile stick, real pointer capture, attack and context together, field UI release, 320/390 and landscape, opt-in/out');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
