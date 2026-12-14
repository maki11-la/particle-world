'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');
const E=require('../../expedition.js');
const {start}=require('./serve.cjs');

const primary='particle-world-expedition-v1';
const old=E.fresh();
old.checkpoint={room:'factory',hp:82,rooms:[{id:'factory',hp:[47],wall:[],drops:[]}]};
const oldJSON=JSON.stringify(old);
assert.ok(E.readSave(oldJSON));
const legacy={
 [primary]:oldJSON,[primary+'-backup']:JSON.stringify(E.fresh()),
 'particle-world:keyboard-v1':'{"left":"KeyH"}',
 'particle-world:screen-shake':'off','particle-world:touch-move-v1':'stick',
 'unchanged-origin-canary':'9\/影'
};
const rawStorage=p=>p.evaluate(()=>Object.fromEntries(Object.keys(localStorage).sort().map(k=>[k,localStorage.getItem(k)])));
const read=f=>f.evaluate(()=>retreatProbe.read());
const advance=(f,n)=>f.evaluate(n=>retreatProbe.advance(n),n);
const last=async(f,n)=>(await advance(f,n)).at(-1);
async function boot(page,mode){
 await page.locator('#mode').selectOption(mode);
 await page.locator('#play').tap();
 const nursery=page.locator('#arena iframe');
 await nursery.waitFor({state:'visible'});
 const handle=await nursery.elementHandle(),frame=await handle.contentFrame();
 await frame.waitForFunction(()=>!!window.retreatProbe,undefined,{polling:100,timeout:5500});
 return frame;
}
async function bounds(page,frame,width){
 const frameBox=await page.locator('#arena iframe').boundingBox();
 const controls=await Promise.all(['#hitButton','[data-key="left"]','[data-key="right"]','#journeyAction']
  .map(selector=>frame.locator(selector).boundingBox()));
 const repeat=await page.locator('#play').boundingBox(),exit=await page.locator('#leave').boundingBox();
 assert.ok(frameBox&&repeat&&exit);
 assert.ok([repeat,exit].every(b=>b.width>=44&&b.height>=44));
 for(const b of controls){
  assert.ok(b&&b.width>=44&&b.height>=44&&b.x>=0&&b.x+b.width<=width&&b.y>=frameBox.y&&b.y+b.height<=frameBox.y+frameBox.height,JSON.stringify({width,b,frameBox}));
 }
 assert.ok(await frame.locator('#game').isVisible());
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
 return controls;
}
async function untouched(page,expected){
 assert.deepEqual(await rawStorage(page),expected,'the origin storage must be byte-for-byte unchanged');
}
async function inspectOpaque(frame){
 const verdict=await frame.evaluate(()=>retreatProbe.isolation());
 assert.deepEqual(verdict,{origin:'null',read:'SecurityError',write:'SecurityError',parent:'SecurityError'});
}
async function strike(page,frame,mode,width,touch=true){
 const layout=await bounds(page,frame,width);
 const origin=await read(frame);
 assert.deepEqual([origin.room,origin.x,origin.y,origin.hp,origin.launcher],['factory',145,96,100,'boost']);
 assert.ok(origin.stored,'ordinary save function still works against a valid ephemeral checkpoint');
 await inspectOpaque(frame);
 const approach=await advance(frame,104),ready=approach.at(-1);
 assert.match(await frame.locator('#objective').textContent(),/組立重機.*なぎ払い/);
 assert.equal(ready.boss.state,'wind');assert.ok(ready.boss.hits&&ready.boss.timer>16);
 if(touch)await frame.locator('#hitButton').tap();
 else{
  await frame.locator('#hitButton').focus();
  await page.keyboard.press('KeyF');
 }
 const path=await advance(frame,70);
 const resolved=path.find(s=>s.boss.flash>0),contact=path.find(s=>s.firstSteel),
  pre=path.findLast(s=>s.tick<resolved?.tick&&s.boss.state==='wind'),end=path.at(-1);
 assert.ok(resolved&&contact&&pre,'the real swing contacts steel and the actual boss resolves');
 assert.deepEqual([resolved.boss.state,resolved.boss.strike,resolved.boss.hp],['recover','sweep',100]);
 assert.equal(resolved.hp,mode==='supported'?100:82);
 assert.equal(pre.boss.hits,mode!=='supported');
 if(mode==='supported'){
  assert.deepEqual([resolved.x,resolved.y,resolved.inv,origin.wallPins,end.wallPins],[133,103,0,2,0]);
  assert.equal(end.braced.applied,true);
 }else if(mode==='stock'){
  assert.deepEqual([origin.wallPins,end.wallPins,end.braced.applied],[2,0,false]);
 }else assert.equal(end.braced,null);
 return {layout,origin,ready,contact:contact.firstSteel,pre,resolved,end};
}
async function nativeContext(page,width){
 // The fixture starts with the native contextual jump hint. No terrain
 // or actor state is modified after boot in either of these two checks.
 let frame=await boot(page,'supported');
 const initial=await read(frame);
 assert.equal(initial.context,'jump');
 assert.match(await frame.locator('#contextPreview').textContent(),/ジャンプ/);
 await frame.locator('#hitButton').focus();
 await page.keyboard.press('KeyE');
 const jump=await last(frame,6);
 assert.equal(jump.room,'factory');
 assert.ok(jump.y<initial.y&&jump.vy<0&&!jump.on,'native E actually jumps');
 assert.ok((await frame.evaluate(()=>trialCapturedInputs)).some(e=>e[0]==='keydown'&&e[1]==='KeyE'&&e[2]));

 frame=await boot(page,'supported');
 const tell=await last(frame,126);
 assert.deepEqual([tell.context,tell.boss.state,tell.boss.timer,tell.hp],['defense','wind',5,100]);
 assert.match(await frame.locator('#contextPreview').textContent(),/防御/);
 if(width===320)await frame.locator('#journeyAction').tap();
 else{
  await frame.locator('#hitButton').focus();
  await page.keyboard.press('KeyE');
 }
 const opening=await read(frame);
 assert.ok(opening.parry>0,'the existing parry window opens');
 const resolved=await last(frame,8);
 assert.equal(resolved.hp,100);
 assert.ok(resolved.boss.hp<tell.boss.hp&&resolved.counter,'the same actual boss hit triggers the stock automatic counter');
 const inputs=await frame.evaluate(()=>trialCapturedInputs);
 assert.ok(inputs.some(e=>e[0]===(width===320?'pointerdown':'keydown')&&e[1]===(width===320?'touch':'KeyE')&&e[2]));
 return {initial,jump,tell,opening,resolved,inputs};
}
async function sameNormal(page,url){
 await page.goto(url+'/?scene=adventure');
 await page.locator('#combatHUD').waitFor({state:'visible'});
 return {title:await page.title(),hp:await page.locator('#playerHP').textContent(),
  objective:await page.locator('#objective').textContent(),storage:await rawStorage(page)};
}
async function context(browser,width){
 const ctx=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1});
 await ctx.addInitScript(()=>{
  Math.random=()=>.4;window.requestAnimationFrame=()=>1;
  const inputs=[];
  for(const name of ['pointerdown','pointerup','keydown','keyup'])window.addEventListener(name,e=>{
   if(e.target.closest?.('#hitButton,#journeyAction')||['KeyF','KeyE'].includes(e.code))inputs.push([name,e.pointerType||e.code,e.isTrusted]);
  },true);
  window.trialCapturedInputs=inputs;
 });
 return ctx;
}
async function seed(page,keys){
 await page.evaluate(keys=>{for(const [key,value] of Object.entries(keys))localStorage.setItem(key,value);},keys);
}
(async()=>{
 // Some headless Chromium bundles disable cross-origin protection by
 // default. This regression specifically requires ordinary web security.
 const host=await start({test:true}),browser=await chromium.launch({headless:true,ignoreDefaultArgs:[
  '--disable-web-security','--disable-site-isolation-trials',
  '--disable-features=AudioServiceOutOfProcess,IsolateOrigins,site-per-process'
 ]}),evidence={};
 try{
  const app=await fetch(host.url+'/index.html');
  assert.equal(await app.text(),fs.readFileSync(path.resolve(__dirname,'../../index.html'),'utf8'),'the normal server serves the exact untouched app');
  const header=await fetch(host.url+'/trial/frame?mode=supported');
  assert.match(header.headers.get('content-security-policy'),/sandbox allow-scripts/);
  assert.equal((await fetch(host.url+'/trial/frame?mode=outside')).status,400);
  for(const [width,keys] of [[320,{}],[390,legacy]]){
   const c=await context(browser,width),baseline=await context(browser,width);
   const page=await c.newPage(),control=await baseline.newPage(),errors=[];
   page.on('pageerror',e=>{errors.push(e.message);console.error('pageerror',e.message)});
   try{
    await page.goto(host.url+'/trial');await seed(page,keys);await untouched(page,keys);
    await control.goto(host.url+'/trial');await seed(control,keys);
    const modes={};
    for(const mode of ['supported','stock','loose','wall']){
     const frame=await boot(page,mode);
     const touch=mode!=='wall';
     modes[mode]=await strike(page,frame,mode,width,touch);
     const events=await frame.evaluate(()=>trialCapturedInputs.slice());
     assert.ok(touch?events.some(e=>e[0]==='pointerdown'&&e[1]==='touch'&&e[2]) :
      events.some(e=>e[0]==='keydown'&&e[1]==='KeyF'&&e[2]),JSON.stringify(events));
     await untouched(page,keys);
    }
    const keyboard={};
    if(width===390){
     for(const mode of ['supported','loose']){
      const frame=await boot(page,mode);
      keyboard[mode]=await strike(page,frame,mode,width,false);
      assert.ok((await frame.evaluate(()=>trialCapturedInputs)).some(e=>e[0]==='keydown'&&e[1]==='KeyF'&&e[2]));
      await untouched(page,keys);
     }
    }
    const contextProof=await nativeContext(page,width);await untouched(page,keys);
    const oldTrial=page.frames().find(f=>f.url().includes('/trial/frame'));
    await page.locator('#play').tap();
    await page.frameLocator('#arena iframe').locator('#hitButton').waitFor({state:'visible'});
    const renewed=page.frames().find(f=>f.url().includes('/trial/frame')&&!f.isDetached());
    await renewed.waitForFunction(()=>!!window.retreatProbe,undefined,{polling:100,timeout:5500});
    assert.ok(oldTrial.isDetached());
    assert.deepEqual([(await read(renewed)).tick,(await read(renewed)).hp],[0,100]);
    await untouched(page,keys);
    const oldDocument=renewed;
    await page.reload();
    assert.equal(await page.locator('#arena iframe').count(),0);
    assert.ok(oldDocument.isDetached());
    await untouched(page,keys);

    await boot(page,'loose');
    await page.locator('#leave').tap();
    assert.equal(await page.locator('#arena iframe').count(),0);
    assert.equal(await page.locator('#mode').evaluate(e=>e===document.activeElement),true);
    await untouched(page,keys);
    // A top-level frame URL retains the response sandbox, even when there
    // is no wrapper or iframe attribute to supply the isolation.
    const direct=await c.newPage();
    await direct.goto(host.url+'/trial/frame?mode=supported');
    await direct.waitForFunction(()=>!!window.retreatProbe,undefined,{polling:100,timeout:5500});
    await inspectOpaque(direct.mainFrame());
    const directState=await read(direct.mainFrame());
    assert.deepEqual([directState.room,directState.x,directState.hp,directState.boss.hp],['factory',145,100,126],
     'direct URL loads only the ephemeral trial even when old origin keys exist');
    await direct.keyboard.press('KeyI');
    assert.equal(await direct.locator('#expeditionDialog').isVisible(),false);
    await direct.close();
    await untouched(page,keys);
    const after=await sameNormal(page,host.url),withoutTrial=await sameNormal(control,host.url);
    assert.deepEqual(after,withoutTrial,'normal fresh/legacy boot and subsequent storage are identical without the trial');
    assert.equal(after.hp,width===320?'HP 100/100':'HP 82/100');
    assert.deepEqual(errors,[]);
    evidence[width]={normal:{hp:after.hp,objective:after.objective,identicalToControl:true},
     unchangedKeys:Object.keys(keys),opaqueDirectURL:true,modes,keyboard,contextProof};
   }finally{await c.close();await baseline.close();}
  }
  console.log(JSON.stringify(evidence,null,2));
 }finally{await browser.close();await host.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
