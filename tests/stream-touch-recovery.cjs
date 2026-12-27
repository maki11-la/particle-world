const assert=require('node:assert/strict'),{harness}=require('./harness.cjs');
(async()=>{
 const h=await harness();const failures=[],errors=[];
 const check=(description,fn)=>{try{fn();console.log('PASS',description)}catch(e){failures.push(description+': '+e.message);console.error('FAIL',description,e.message)}};
 const context=await h.browser.newContext({viewport:{width:390,height:844},screen:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1});
 try{
  const page=await context.newPage(),cdp=await context.newCDPSession(page);
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;Math.random=()=>.4;let ms=0;performance.now=()=>++ms*.05;});
  const run=s=>page.evaluate(s=>window.__test.run(s),s);
  const state=()=>run('({x:p.x,y:p.y,vy,grounded:grounded(),right:!!keys.right,left:!!keys.left,jump:!!keys.jump,dash,airJump:adventure.airJump,sources:[...controlSources.keys()],context:shownContext?.action??null})');
  const send=async(type,...touchPoints)=>{if(type==='touchMove')await page.evaluate(()=>{window.moveSeen=false;window.addEventListener('pointermove',e=>{window.moveSeen=e.isTrusted},{capture:true,once:true})});await cdp.send('Input.dispatchTouchEvent',{type,touchPoints});if(type==='touchMove')await page.waitForFunction(()=>window.moveSeen,null,{timeout:2500,polling:10})};
  const point=async(locator,id=1,bias=0)=>{const r=await locator.boundingBox();return {id,x:r.x+r.width*(.5+bias),y:r.y+r.height/2}};
  const action=page.locator('#journeyAction'),right=page.locator('[data-key="right"]'),stick=page.locator('#touchStick');
  for(const terrain of ['city','walls','breach']){
   await page.goto(h.url+'/?scene=adventure&terrain='+terrain+'&seed=456');
   await run('enemies=[];adventure.stream.ecoSites=[];for(let i=0;i<5;i++)sim();draw();0');
   const start=await state();
   const a=await point(action,2),m=await point(right,1);
   await send('touchStart',m);await send('touchStart',m,a);
   let pressed=await state();
   check(terrain+' native touch simultaneously walks and jumps',()=>{assert.equal(start.grounded,true);assert.equal(pressed.context,'jump');assert.equal(pressed.right,true);assert.equal(pressed.jump,true);assert.ok(pressed.vy<0)});
   await run('for(let i=0;i<3;i++)sim();draw();0');
   const airborne=await state();
   check(terrain+' actual jump height',()=>assert.ok(airborne.y<start.y));
   await send('touchEnd',m);await send('touchEnd');
   await send('touchStart',a);
   let air=await state();
   check(terrain+' native second jump',()=>{assert.equal(air.airJump,true);assert.ok(air.vy<0)});
   await send('touchEnd');
   let end=await state();
   check(terrain+' both fingers release',()=>{assert.equal(end.right,false);assert.equal(end.jump,false);assert.equal(end.sources.length,0)});
  }
  // One uninterrupted contact crosses the stick's neutral region and
  // re-enters the same direction. It is not a second tap.
  await run('touchMovement.set(true);adventure.moveTap=null;dash=dodgeCooldown=0;for(let i=0;i<100;i++)sim();0');
  const r=await stick.boundingBox(),at=b=>({id:1,x:r.x+r.width*(.5+b),y:r.y+r.height/2});
  await send('touchStart',at(.18));await send('touchMove',at(.02));await send('touchMove',at(.19));
  let jitter=await state();
  check('one dragged stick contact cannot launch a double-tap dash',()=>{assert.equal(jitter.right,true);assert.equal(jitter.dash,0)});
  await send('touchEnd');await run('adventure.moveTap=null;dash=dodgeCooldown=0;0');
  await send('touchStart',at(.18));await send('touchEnd');await send('touchStart',at(.18));
  let deliberate=await state();
  check('two distinct stick taps still dash',()=>assert.equal(deliberate.dash,8));
  await send('touchCancel');
  let cancelled=await state();check('cancelled dash cannot continue by itself',()=>{assert.equal(cancelled.dash,0);assert.equal(cancelled.right,false)});
  // Fault injection: the release is retargeted to the document rather than
  // delivered to the control. The pointerdown itself is a real touch.
  await run('touchMovement.set(false);adventure.moveTap=null;dash=dodgeCooldown=0;0');
  const m=await point(right,1);await send('touchStart',m);
  const id=await run("Number([...controlSources.keys()].find(k=>k.startsWith('pointer:')).slice(8))");
  await page.evaluate(id=>document.body.dispatchEvent(new PointerEvent('pointerup',{pointerId:id,pointerType:'touch',bubbles:true})),id);
  let retarget=await state();
  check('retargeted pointer release clears movement immediately',()=>{assert.equal(retarget.right,false);assert.equal(retarget.sources.length,0)});
  await send('touchEnd');
  // Missing terminal pointer event, but Touch Events still report zero
  // fingers. Use a synthetic terminal event to emulate this browser fault.
  await send('touchStart',m);await page.keyboard.down('ArrowLeft');
  await page.evaluate(()=>document.body.dispatchEvent(new TouchEvent('touchend',{touches:[],changedTouches:[],bubbles:true})));
  await page.waitForFunction(()=>window.__test.run('!keys.right'),null,{polling:20,timeout:1500}).catch(()=>{});
  let fallback=await state();
  check('touchend fallback removes stale touch without releasing keyboard',()=>{assert.equal(fallback.right,false);assert.equal(fallback.left,true);assert.deepEqual(fallback.sources,['keyboard:ArrowLeft'])});
  await send('touchEnd');await page.keyboard.up('ArrowLeft');
  // Mobile browser chrome may resize the viewport with no rotation and
  // with the same real finger held down. The stick must keep its owner
  // and the live simulation must still move, not just show a pressed UI.
  await page.goto(h.url+'/?scene=adventure');
  await run('touchMovement.set(true);enemies=[];adventure.moveTap=null;0');
  await stick.scrollIntoViewIfNeeded();
  const rs=await stick.boundingBox(),held={id:1,x:rs.x+rs.width*.69,y:rs.y+rs.height/2};
  await send('touchStart',held);
  const beforeResize=await state();
  await page.evaluate(()=>{window.resizeSeen=false;window.addEventListener('resize',()=>window.resizeSeen=true,{once:true})});
  await cdp.send('Emulation.setDeviceMetricsOverride',{width:390,height:794,deviceScaleFactor:1,mobile:true,screenWidth:390,screenHeight:844,screenOrientation:{type:'portraitPrimary',angle:0}});
  await page.waitForFunction(()=>window.resizeSeen,null,{timeout:5000,polling:25});
  const afterResize=await state();
  await run('for(let i=0;i<5;i++)sim();draw();0');
  const moved=await state();
  check('same-orientation resize preserves held stick and actual walking',()=>{
   assert.equal(beforeResize.right,true);assert.equal(afterResize.right,true);
   assert.deepEqual(afterResize.sources,beforeResize.sources);assert.ok(moved.x>beforeResize.x);
   assert.equal(moved.dash,0);
  });
  await send('touchEnd');
  const released=await state();
  check('release after viewport resize removes stick owner',()=>{assert.equal(released.right,false);assert.deepEqual(released.sources,[])});
  // iOS can show native long-press callouts. Synthetic cancelable menu
  // events verify the prevention hook; the contact itself is trusted CDP
  // touch and still controls actual movement until its physical release.
  for(const usingStick of [false,true]){
   await run('touchMovement.set('+usingStick+');adventure.moveTap=null;dash=dodgeCooldown=0;0');
   const button=usingStick?stick:right;
   await button.scrollIntoViewIfNeeded();
   const heldPoint=await point(button,1,usingStick?.19:0);
   await send('touchStart',heldPoint);
   const heldState=await state();
   const prevented=await button.evaluate(el=>!el.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true})));
   await run('for(let i=0;i<5;i++)sim();draw();0');
   const afterMenu=await state();
   check((usingStick?'stick':'arrow')+' long-press menu suppressed without releasing live touch',()=>{
    assert.equal(heldState.right,true);assert.equal(prevented,true);assert.equal(afterMenu.right,true);
    assert.deepEqual(afterMenu.sources,heldState.sources);assert.ok(afterMenu.x>heldState.x);
   });
   await send('touchEnd');
   const ended=await state();
   check((usingStick?'stick':'arrow')+' release after menu clears input',()=>{assert.equal(ended.right,false);assert.deepEqual(ended.sources,[])});
  }
  check('no page errors',()=>assert.deepEqual(errors,[]));
  assert.deepEqual(failures,[]);
 }finally{await context.close();await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
