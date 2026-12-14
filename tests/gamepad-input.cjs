const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness(),page=h.page,errors=[];
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 page.on('pageerror',e=>errors.push(e.message));
 const pad=async(x=0,buttons=[],mapping='standard')=>{
  await page.evaluate(({x,buttons,mapping})=>{
   window.padTest.pads=[{id:'Test controller',index:0,connected:true,mapping,axes:[x,0,0,0],
    buttons:Array.from({length:17},(_,i)=>({pressed:buttons.includes(i)}))}];
  },{x,buttons,mapping});
  await run('pollGamepad()');
 };
 const unplug=()=>run('window.padTest.pads=[];pollGamepad()');
 const state=()=>run("['left','right','jump','hit','dash'].map(k=>!!keys[k])");
 const idle=[false,false,false,false,false];
 try{
  await page.addInitScript(()=>{
   window.requestAnimationFrame=()=>0;
   window.padTest={pads:[],denied:false};
   Object.defineProperty(navigator,'getGamepads',{value:()=>{
    if(window.padTest.denied)throw Error('Gamepad permission denied');
    return window.padTest.pads;
   }});
  });
  await page.goto(h.url+'/?scene=adventure');
  assert.match(await page.locator('#gamepadGuide').textContent(),/左スティック.*A \/ ×.*X \/ □.*LB \/ L1.*Y \/ △/);
  assert.equal(await page.locator('#gamepadGuide').isVisible(),true);
  await pad(.9,[2],'');
  assert.deepEqual(await state(),idle,'unmapped controllers cannot send commands');
  await pad(.9,[2]);
  assert.deepEqual(await state(),idle,'connect with buttons already held');
  await pad(.1);
  await pad(.29);
  assert.deepEqual(await state(),idle,'neutral dead zone');
  await pad(.6);
  assert.deepEqual(await state(),[false,true,false,false,false]);
  await run("p.x=95;p.y=96;enemies=[];frame(17)");
  assert.ok(await run('p.x>95||xrem>0'),'normal frame consumes controller movement');
  await pad(.30);assert.equal(await run('keys.right'),true,'subtle stick jitter does not create extra taps');
  await pad(.21);assert.equal(await run('keys.right'),false);
  await pad(.8,[14]);assert.deepEqual(await state(),[true,false,false,false,false],'D-pad wins over the stick');

  await page.keyboard.down('a');await page.keyboard.down('ArrowLeft');
  await pad();assert.equal(await run('keys.left'),true,'pad neutral cannot release held keyboard movement');
  await page.keyboard.up('a');assert.equal(await run('keys.left'),true,'physical keyboard aliases do not release each other');
  await page.keyboard.up('ArrowLeft');assert.equal(await run('keys.left'),false);
  await pad(0,[15]);
  await page.keyboard.press('d');assert.equal(await run('keys.right'),true,'keyboard release cannot release the pad');

  const right=page.locator('[data-key="right"]');
  await right.scrollIntoViewIfNeeded();
  const finger=await right.boundingBox();
  const session=await page.context().newCDPSession(page);
  await session.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
  await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:finger.x+finger.width/2,y:finger.y+finger.height/2,id:1}]});
  assert.equal(await run("Array.from(controlSources.keys()).some(key=>key.startsWith('pointer:'))"),true);
  await run("window.dispatchEvent(Object.assign(new Event('gamepaddisconnected'),{gamepad:window.padTest.pads[0]}))");
  assert.equal(await run('keys.right'),true,'disconnect event preserves held touch movement');
  await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  assert.deepEqual(await state(),idle,'last physical source releases the action');
  await pad(0,[15]);assert.deepEqual(await state(),idle,'a reconnect at the same index still needs neutral');

  await pad();
  await run('p.x=62;p.y=96;vy=0;dash=0;dodgeCooldown=0;adventure.moveTap=null');
  await pad(0,[0]);assert.ok(await run('vy<0'),'A / cross jumps');
  await run('vy=0');
  await pad(0,[0]);assert.equal(await run('vy'),0,'holding jump does not repeat');
  await pad();await pad(0,[4]);
  const parry=await run('adventure.parryUntil');
  assert.ok(parry>0,'LB / L1 invokes existing defense');
  await run('tick=adventure.parryReady+1');
  await pad(0,[4]);assert.equal(await run('adventure.parryUntil'),parry,'holding defense does not retry');
  await pad();

  await run('p.x=73;p.y=96;p.dir=1;refreshExpeditionContext()');
  await pad(0,[3]);assert.equal(await run('adventure.room'),'workshop');
  await pad(0,[3]);assert.equal(await run('adventure.room'),'workshop','interact is a single edge');
  await pad();await pad(0,[3]);assert.equal(await run('adventure.room'),'hall');
  await pad();await pad(.8,[2]);
  assert.ok(await run('keys.right&&keys.hit&&adventure.attackHold!==null'),'X / square holds attack');
  await page.keyboard.press('i');
  assert.ok(await page.locator('#expeditionDialog').isVisible());
  assert.deepEqual(await state(),idle,'opening a modal synchronously clears all gameplay buttons');
  assert.equal(await run('adventure.attackHold'),null);
  await pad(.8,[2,3]);
  assert.equal(await run('adventure.room'),'hall','paused pad cannot activate the nearby door');
  await page.getByRole('button',{name:'編集を閉じる'}).click();
  await pad(.8,[2,3]);assert.deepEqual(await state(),idle,'resuming with held buttons waits for neutral');
  await pad();await pad(.8);
  assert.equal(await run('keys.right'),true);
  await run("window.dispatchEvent(new Event('blur'))");
  assert.deepEqual(await state(),idle,'window blur clears held buttons');
  await pad(.8);assert.deepEqual(await state(),idle);
  await pad();await pad(.8,[2]);

  await page.getByRole('button',{name:'戦闘',exact:true}).click();
  await pad(.8,[2]);assert.deepEqual(await state(),idle,'changing demos cannot carry a held attack or movement');
  await pad();await pad(0,[2]);assert.equal(await run('chargeTicks'),0);
  await page.keyboard.down('j');
  await unplug();assert.equal(await run('chargeTicks'),0,'disconnect cannot cancel a keyboard-held attack');
  await page.keyboard.up('j');
  assert.ok(await run('chargeTicks===-1&&!!activeSwing'),'normal final release performs the attack');
  await run('cancelPlayerAttack();cool=0');
  await pad();await pad(0,[2]);
  assert.equal(await run('chargeTicks'),0);
  await run('window.padTest.denied=true;pollGamepad()');
  assert.ok(await run('chargeTicks===-1&&!activeSwing&&!keys.hit'),'pad-only loss cancels instead of releasing a strike');
  assert.deepEqual(await state(),idle);
  await page.locator('#buildingDemo').click();
  assert.equal(await page.locator('#gamepadGuide').isVisible(),false);
  assert.deepEqual(errors,[]);
  console.log('PASS UI-004: default mapping, dead zone/hysteresis, button edges, frame integration, concurrent keyboard and touch, no attack on disconnect, modal/reset/focus gating');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
