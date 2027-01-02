const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness(),page=h.page,errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const toggle=page.locator('#fullscreenToggle'),status=page.locator('#fullscreenStatus');
 const state=()=>page.evaluate(()=>window.__test.run('[scene,tick,p.x,p.y,vy,battle.hp,gamePaused,c.width,c.height,JSON.stringify(profile)]'));
 async function check(active,label){
  assert.equal(await toggle.getAttribute('aria-pressed'),String(active));
  assert.equal(await toggle.textContent(),label);
  assert.equal(await page.locator('#demoNav').isVisible(),!active);
 }
 async function checkViewport(){
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&
   [...document.querySelectorAll('#game,#fullscreenToggle,#combatHUD,[data-key]:not([hidden])')].every(el=>{
    const r=el.getBoundingClientRect();
    return r.width>0&&r.height>0&&r.top>=0&&r.left>=0&&r.bottom<=innerHeight&&r.right<=innerWidth;
   })),true,'game, HUD, exit and touch controls fit');
 }
 try{
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>1});
  await page.goto(h.url+'/?scene=adventure&terrain=classic');
  // Emulate browser events and a rejected exit without relying on the host window manager.
  await page.evaluate(()=>{
   let active=null;
   window.calls=[];window.locks=[];
   Object.defineProperty(navigator,'keyboard',{value:{lock:async k=>locks.push(k.join()),unlock:()=>locks.push('unlock')}});
   window.setFullscreen=el=>{active=el;document.dispatchEvent(new Event('fullscreenchange'))};
   Object.defineProperties(document,{
    fullscreenElement:{get:()=>active},fullscreenEnabled:{value:true}
   });
   document.documentElement.requestFullscreen=async function(){calls.push(this.nodeName);setFullscreen(this)};
   document.exitFullscreen=async function(){
    calls.push('exit');
    if(window.denyExit)throw new Error('denied');
    setFullscreen(null);
   };
  });
  const start=await state(),width=(await page.locator('#game').boundingBox()).width;
  await check(false,'全画面');
  await toggle.click();await check(true,'全画面を終了');
  assert.ok((await page.locator('#game').boundingBox()).width>width);
  await checkViewport();
  await page.evaluate(()=>window.denyExit=true);
  await toggle.click();await check(true,'全画面を終了');
  assert.match(await status.textContent(),/終了できません/);
  await page.evaluate(()=>window.denyExit=false);
  await toggle.click();await check(false,'全画面');
  assert.deepEqual(await page.evaluate(()=>calls),['HTML','exit','exit']);
  await toggle.focus();await page.keyboard.press('Space');await check(true,'全画面を終了');
  assert.deepEqual(await page.evaluate(()=>locks),['Escape','unlock','Escape'],'Escape is held only while fullscreen');
  const menu=page.getByRole('dialog',{name:'一時停止'});
  assert.equal(await menu.isVisible(),false,'leaving with the button does not open the menu');
  // Locked Escape reaches the page: the menu opens and fullscreen stays.
  await page.keyboard.press('Escape');await menu.waitFor();await check(true,'全画面を終了');
  await page.keyboard.press('Escape');await menu.waitFor({state:'hidden'});
  await page.evaluate(()=>setFullscreen(null)); // system exit (unlocked Escape)
  await menu.waitFor();await check(false,'全画面');
  await page.keyboard.press('Escape');await menu.waitFor({state:'hidden'});
  assert.deepEqual(await state(),start);

  await page.setViewportSize({width:844,height:390});
  await page.evaluate(()=>document.documentElement.requestFullscreen=()=>Promise.reject(new Error('denied')));
  await toggle.click();await check(true,'元に戻す');
  assert.match(await status.textContent(),/画面内/);await checkViewport();
  await page.keyboard.press('Escape');await menu.waitFor();await check(true,'元に戻す');
  await page.keyboard.press('Escape');await menu.waitFor({state:'hidden'});
  await toggle.click();await check(false,'全画面');
  await page.setViewportSize({width:320,height:700});
  await page.evaluate(()=>{document.documentElement.requestFullscreen=undefined;document.documentElement.webkitRequestFullscreen=undefined});
  await toggle.click();await check(true,'元に戻す');await checkViewport();
  await page.locator('#packOpen').click();
  await page.keyboard.press('Escape');
  await page.locator('#expeditionDialog').waitFor({state:'hidden'});
  await check(true,'元に戻す');
  await toggle.click();await check(false,'全画面');
  assert.deepEqual(await state(),start);
  // Event-only WebKit can return undefined for both operations.
  await page.evaluate(()=>{
   let webkitElement=null;
   Object.defineProperty(document,'webkitFullscreenElement',{get:()=>webkitElement});
   document.documentElement.webkitRequestFullscreen=function(){
    webkitElement=this;document.dispatchEvent(new Event('webkitfullscreenchange'));
   };
   document.webkitExitFullscreen=()=>{
    webkitElement=null;document.dispatchEvent(new Event('webkitfullscreenchange'));
   };
  });
  await toggle.click();await check(true,'全画面を終了');
  await toggle.click();await check(false,'全画面');
  await page.evaluate(()=>{document.documentElement.webkitRequestFullscreen=()=>{document.dispatchEvent(new Event('webkitfullscreenerror'))}});
  await toggle.click();await check(true,'元に戻す');
  await toggle.click();await check(false,'全画面');
  assert.deepEqual(errors,[]);
  console.log('Fullscreen controls, system exit and mobile fallback passed');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
