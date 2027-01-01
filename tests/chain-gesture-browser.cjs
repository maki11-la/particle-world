'use strict';
const A=require('node:assert/strict'),{harness}=require('./harness.cjs');
(async()=>{
 const h=await harness(),page=await h.browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.addInitScript(()=>{requestAnimationFrame=()=>0;});
  await page.goto(h.url+'/?scene=play-lab');
  await page.locator('#playLabSetup summary').tap();
  await page.locator('#playLabPreset').selectOption('chain-sword-traction');
  await page.getByRole('button',{name:'実験を開く'}).tap();
  const run=s=>page.evaluate(s=>__test.run(s),s),hit=page.locator('#hitButton');
  A.equal(await page.locator('#flameAimPanel').isVisible(),false,'chain requires no slider');
  await hit.scrollIntoViewIfNeeded();
  A.ok(await hit.isVisible());A.ok(await page.locator('[data-key="left"]').isVisible(),'default arrow controls still available');
  const center=async(b,id)=>{const r=await b.boundingBox();A.ok(r);return {x:r.x+r.width/2,y:r.y+r.height/2,id}};
  let p=await center(hit,1);
  await page.touchscreen.tap(p.x,p.y);
  A.ok(await run('activeSwing?.chainSword&&!activeSwing.chainSword.traction'),'tap makes a normal strike');
  await run('cancelPlayerAttack();cool=0');
  const cdp=await page.context().newCDPSession(page),send=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
  for(const direction of ['left','right']){
   p=await center(hit,1);
   const movement=await center(page.locator('[data-key="'+direction+'"]'),2),up={...p,y:p.y-36};
   await send('touchStart',movement);await send('touchStart',movement,p);
   await send('touchMove',movement,up);
   await page.waitForFunction(()=>__test.run('Number.isFinite(chainGesture?.angle)'),null,{polling:20});
   A.ok(await run('keys.'+direction+'&&!activeSwing&&Math.abs(chainGesture.angle+Math.PI/2)<.1'),'movement and aiming coexist');
   await run('sim();sim()');
   await send('touchEnd');
   A.ok(await run("activeSwing?.chainSword?.phase==='wind'&&Math.abs(activeSwing.chainSword.worldAim+Math.PI/2)<.1"),'release starts an upward windup');
   await run('for(let i=0;i<29&&activeSwing&&!activeSwing.chainSword.anchor;i++)sim()');
   A.ok(await run('activeSwing?.chainSword?.anchor&&activeSwing.chainSword.contact.y<=54'),'actual ceiling attachment from touch');
   A.equal(await hit.textContent(),'解除');
   await page.locator('#journeyAction').tap();
   A.equal(await run('activeSwing'),null,'mobile jump releases attachment');
   await run('cool=0;labPreset("chain-sword-traction")');
  }
  p=await center(hit,1);await send('touchStart',p);
  await send('touchMove',{...p,y:p.y-36});await page.waitForFunction(()=>__test.run('Number.isFinite(chainGesture?.angle)'),null,{polling:20});
  await send('touchMove',p);await page.waitForFunction(()=>__test.run('chainGesture?.dragged&&chainGesture.angle===null'),null,{polling:20});
  await send('touchEnd');A.equal(await run('activeSwing'),null,'return to origin cancels');
  await send('touchStart',p);await send('touchMove',{...p,y:p.y-36});
  await send('touchCancel');A.equal(await run('activeSwing'),null,'browser cancellation cannot attack');
  A.deepEqual(errors,[]);
  console.log('PASS trusted mobile tap, two-thumb move/aim, upward swing and ceiling attachment, release and cancellation');
 }finally{await page.close();await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
