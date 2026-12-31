'use strict';
const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness();
 const errors=[];
 const configure=async page=>{
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;});
  await page.goto(h.url+'/?scene=play-lab');
  await page.locator('#playLabSetup summary').click();
  await page.locator('#playLabPreset').selectOption('boost-hammer-aim');
  await page.getByRole('button',{name:'実験を開く'}).click();
  return code=>page.evaluate(code=>window.__test.run(code),code);
 };
 try{
  const page=h.page,run=await configure(page);
  assert.equal(await run('effectiveTool().special'),'boost');
  const slider=page.getByLabel('ハンマーの照準');
  assert.equal(await slider.getAttribute('min'),'-180');
  assert.equal(await slider.getAttribute('max'),'180');
  await slider.evaluate(el=>{el.value='180';el.dispatchEvent(new Event('input',{bubbles:true}));el.blur();});
  await page.keyboard.down('KeyF');await run('for(let i=0;i<24;i++)sim()');
  assert.ok(await run('chargeTicks>=20&&!activeSwing'));
  await page.keyboard.up('KeyF');
  assert.ok(await run('activeSwing.dir===-1&&activeSwing.charge>1'));
  await page.keyboard.down('KeyD');
  await run('sim();sim()');
  assert.ok(await run('p.dir===1&&activeSwing.dir===-1'));
  await page.keyboard.up('KeyD');
  await run('for(let i=0;i<45&&activeSwing;i++)sim();draw()');
  assert.ok(await run('!activeSwing'));
  // Cancelled charge never launches a delayed attack.
  await page.keyboard.down('KeyF');await run('sim();suspendGameInput()');
  await page.keyboard.up('KeyF');
  assert.ok(await run('chargeTicks===-1&&!activeSwing'));
  const physical=await run(`(()=>{
   labPreset('boost-hammer-aim');
   for(let x=65;x<140;x++){
    for(let y=50;y<112;y++)put(x,y,0);
    for(let y=112;y<H;y++)put(x,y,2,0);
   }
   rebuild();p.x=96;p.y=96;p.dir=1;vy=xrem=yrem=recoil=0;
   adventure.boostAim=Math.PI/2;swing(2);const attack=activeSwing;
   let minY=p.y;
   for(let i=0;i<40;i++){sim();minY=Math.min(minY,p.y);}
   return {y:minY,reaction:attack?.boostReaction};
  })()`);
  assert.ok(physical.reaction?.y<0&&physical.y<96,'a real stone floor strike launches the player');
  const touch=await h.browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  const tr=await configure(touch),button=touch.locator('#hitButton');
  await button.scrollIntoViewIfNeeded();
  const box=await button.boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
  const client=await touch.context().newCDPSession(touch);
  const point=(dy)=>({x,y:y+dy,id:1});
  await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point(0)]});
  await client.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[point(-32)]});
  assert.ok(await tr('Math.abs(adventure.boostAim+Math.PI/2)<.05&&chargeTicks>=0'));
  await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  assert.ok(await tr('activeSwing&&Math.abs(activeSwing.aim+Math.PI/2)<.05&&chargeTicks===-1'));
  assert.deepEqual(errors,[]);
  console.log('PASS boost hammer: PC charge and independent movement, mobile drag-to-aim and release');
 }finally{await h.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
