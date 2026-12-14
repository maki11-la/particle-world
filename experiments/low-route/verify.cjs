'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const os=require('node:os');
const {chromium}=require('playwright');
const E=require('../../expedition.js');
const {start}=require('./serve.cjs');

const root=path.resolve(__dirname,'../..'),primary='particle-world-expedition-v1',legacy=E.fresh();
legacy.checkpoint={room:'hall',hp:78,rooms:[{id:'hall',hp:[17,24],wall:[],drops:[]}]};
assert.ok(E.readSave(JSON.stringify(legacy)));
const old={
 [primary]:JSON.stringify(legacy),[primary+'-backup']:JSON.stringify(E.fresh()),
 'particle-world:keyboard-v1':'{"left":"KeyH"}','particle-world:touch-move-v1':'stick',
 'particle-world:screen-shake':'off','trial-isolation-canary':'９\u2603'
};
const raw=p=>p.evaluate(()=>Object.fromEntries(Object.keys(localStorage).sort().map(k=>[k,localStorage.getItem(k)])));
const seed=(p,values)=>p.evaluate(v=>{for(const [k,s] of Object.entries(v))localStorage.setItem(k,s);},values);
const read=f=>f.evaluate(()=>lowRouteProbe.read());
const ticks=(f,n)=>f.evaluate(n=>lowRouteProbe.advance(n),n);
const last=async(f,n)=>(await ticks(f,n)).at(-1);
const ready=f=>f.waitForFunction(()=>!!window.lowRouteProbe,null,{polling:30,timeout:6500});
const denied={origin:'null',read:'SecurityError',write:'SecurityError',parent:'SecurityError'};
async function inspectOpaque(frame){assert.deepEqual(await frame.evaluate(()=>lowRouteProbe.isolation()),denied);}
async function context(browser,width){
 const c=await browser.newContext({viewport:{width,height:844},deviceScaleFactor:1,hasTouch:true,isMobile:true});
 await c.addInitScript(()=>{
  requestAnimationFrame=()=>1;Math.random=()=>.4;
  window.lowInput=[];
  for(const type of ['pointerdown','pointerup','keydown','keyup'])window.addEventListener(type,e=>{
   if(e.target.closest?.('#journeyAction,#hitButton,#expeditionLauncher,[data-key]')||e.code)
    lowInput.push([e.type,e.pointerType||e.code,e.isTrusted]);
  },true);
 });
 return c;
}
async function boot(page,mode='clear',weapon='blade'){
 await page.locator('#mode').selectOption(mode);await page.locator('#weapon').selectOption(weapon);
 await page.locator('#play').tap();
 const locator=page.locator('#arena iframe');await locator.waitFor({state:'visible'});
 assert.equal(await locator.getAttribute('sandbox'),'allow-scripts');
 const frame=await (await locator.elementHandle()).contentFrame();
 await ready(frame);
 assert.equal((await read(frame)).tick,0);
 await inspectOpaque(frame);
 return frame;
}
async function bounds(page,frame,width){
 const area=await page.locator('#arena iframe').boundingBox();
 const controls=await Promise.all(['#hitButton','[data-key="left"]','[data-key="right"]','#journeyAction','#expeditionLauncher']
  .map(s=>frame.locator(s).boundingBox()));
 for(const b of controls)assert.ok(b&&b.width>=44&&b.height>=44&&b.x>=0&&b.x+b.width<=width&&
  b.y>=area.y&&b.y+b.height<=area.y+area.height,JSON.stringify({width,b,area}));
 for(const s of ['#play','#leave'])assert.ok((await page.locator(s).boundingBox()).height>=44);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
 assert.equal(await frame.locator('#game').isVisible(),true);
}
function safe(seq){
 assert.ok(seq.every((s,i)=>s.room==='hall'&&s.hp===100&&!s.collision&&
   (!i||Math.abs(s.x-seq[i-1].x)<=7&&Math.abs(s.foot-seq[i-1].foot)<=8)),
  JSON.stringify(seq.filter((s,i)=>s.room!=='hall'||s.hp!==100||s.collision||
   i&&(Math.abs(s.x-seq[i-1].x)>7||Math.abs(s.foot-seq[i-1].foot)>8)).slice(0,5)));
}
async function hold(page,code,fn){
 await page.keyboard.down(code);
 try{return await fn();}finally{await page.keyboard.up(code);}
}
const move=(page,f,key,n)=>hold(page,key,()=>ticks(f,n));
async function enterKeyboard(page,f,start,dest){
 await f.locator('#hitButton').focus();
 return hold(page,'ArrowRight',async()=>{
  const lead=await ticks(f,start);assert.equal(lead.at(-1).context,'lineSlide');
  await page.keyboard.press('KeyE');
  const trail=[];
  for(let i=0;i<80;i++){const s=await last(f,1);trail.push(s);if(s.x>=dest)break;}
  safe([...lead,...trail]);assert.ok(trail.some(s=>s.h===10&&s.slide));
  assert.ok(trail.at(-1).x>=dest,JSON.stringify(trail.at(-1)));
  return trail.at(-1);
 });
}
async function retreat(page,f,origin){
 const out=[];
 const attempt=jump=>hold(page,'ArrowLeft',async()=>{
  if(jump)await page.keyboard.press('ArrowUp');
  for(let i=0;i<100;i++){
   const s=await last(f,1);out.push(s);
   if(s.x<origin&&s.h===16&&!s.slide)break;
   if(s.context==='lineSlide'&&s.h===16&&s.ground)await page.keyboard.press('KeyE');
  }
 });
 await attempt(false);
 const retried=out.at(-1).x>=origin||out.at(-1).h!==16;
 if(retried)await attempt(true);
 safe(out);
 const end=out.at(-1);
 assert.ok(end.x<origin&&end.h===16&&!end.slide,JSON.stringify(end));
 assert.equal((await read(f)).sources,0);
 return {retried,end};
}
async function touchLow(page,f){
 const session=await page.context().newCDPSession(page);
 const point=async(s,id)=>{
  const loc=f.locator(s);await loc.scrollIntoViewIfNeeded();
  const b=await loc.boundingBox();return {id,x:b.x+b.width/2,y:b.y+b.height/2};
 };
 const action=await point('#journeyAction',2),right=await point('[data-key="right"]',1);
 const send=(type,touchPoints=[])=>session.send('Input.dispatchTouchEvent',{type,touchPoints});
 await send('touchStart',[right]);
 const lead=await ticks(f,10);assert.equal(lead.at(-1).context,'lineSlide');
 await send('touchStart',[right,action]);
 const through=await ticks(f,34);safe([...lead,...through]);
 await send('touchEnd');assert.equal((await read(f)).sources,0);
 const low=through.at(-1);
 assert.ok(through.some(s=>s.h===10&&s.slide&&s.lower));
 assert.ok(low.x>=210&&low.h===16&&low.lower&&!low.upper);
 const events=await f.evaluate(()=>lowInput);
 assert.ok(events.some(e=>e[0]==='pointerdown'&&e[1]==='touch'&&e[2]));
 return low;
}
async function upper(page,f){
 await f.locator('#hitButton').focus();
 await move(page,f,'ArrowRight',7);await ticks(f,10);await page.keyboard.press('Space');
 const arched=await move(page,f,'ArrowRight',24),settle=await ticks(f,31);safe([...arched,...settle]);
 const s=settle.at(-1);
 assert.ok(s.foot===90&&s.h===16&&s.upper&&!s.lower);
 return s;
}
async function stockNormal(page,host){
 await page.goto(host+'/index.html?scene=adventure');
 await page.locator('#combatHUD').waitFor({state:'visible'});
 return {title:await page.title(),hp:await page.locator('#playerHP').textContent(),
  route:await page.locator('#objective').textContent(),data:await raw(page)};
}
function localFailClosed(){
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'low-route-fingerprint-'));
 try{
  for(const n of fs.readdirSync(root).filter(n=>n==='index.html'||/\.(js|css)$/.test(n))){
   fs.copyFileSync(path.join(root,n),path.join(tmp,n));
  }
  const trial=path.join(tmp,'experiments/low-route');fs.mkdirSync(trial,{recursive:true});
  fs.copyFileSync(path.join(__dirname,'serve.cjs'),path.join(trial,'serve.cjs'));
  fs.appendFileSync(path.join(tmp,'index.html'),'\n');
  assert.throws(()=>require(path.join(trial,'serve.cjs')).start(),/runtime differs/);
 }finally{fs.rmSync(tmp,{recursive:true,force:true});}
}
(async()=>{
 localFailClosed();
 const host=await start({test:true}),productionMode=await start();
 const browser=await chromium.launch({headless:true,ignoreDefaultArgs:[
  '--disable-web-security','--disable-site-isolation-trials',
  '--disable-features=AudioServiceOutOfProcess,IsolateOrigins,site-per-process'
 ]}),proof={};
 try{
  for(const asset of ['index.html','expedition.js','expedition-ui.js','expedition.css']){
   const response=await fetch(host.url+'/'+asset);
   assert.deepEqual(Buffer.from(await response.arrayBuffer()),fs.readFileSync(path.join(root,asset)),asset);
  }
  const response=await fetch(host.url+'/low-route/frame?mode=clear&weapon=blade');
  assert.equal(response.headers.get('content-security-policy'),"sandbox allow-scripts; frame-ancestors 'self'");
  assert.equal(response.headers.get('cache-control'),'no-store');
  const defaultApp=fs.readFileSync(path.join(root,'index.html'),'utf8');
  assert.doesNotMatch(defaultApp,/\/low-route|lowRouteProbe/);
  for(const route of ['/low-route/frame?mode=foreign&weapon=blade','/low-route/frame?mode=clear&weapon=blade&scene=adventure']){
   assert.equal((await fetch(host.url+route)).status,400);
  }
  assert.equal((await fetch(host.url+'/experiments/low-route/trial.js')).status,404);
  const prodSource=await (await fetch(productionMode.url+'/low-route/frame?mode=clear&weapon=blade')).text();
  assert.match(prodSource,/setupLowRoute\("clear","blade",false\)/);
  for(const [width,values] of [[320,{}],[390,old]]){
   const c=await context(browser,width),b=await context(browser,width),page=await c.newPage(),control=await b.newPage(),errors=[];
   page.on('pageerror',e=>{errors.push(e.message);console.error('experiment page error',e.message);});
   try{
    await page.goto(host.url+'/low-route');await seed(page,values);
    await control.goto(host.url+'/low-route');await seed(control,values);
    let frame=await boot(page);await bounds(page,frame,width);
    const low=width===320?await touchLow(page,frame):await enterKeyboard(page,frame,10,215);
    assert.ok(low.lower&&!low.upper&&low.h===16);
    assert.deepEqual(await raw(page),values);
    const abandoned=frame;await page.locator('#play').tap();
    frame=await (await page.locator('#arena iframe').elementHandle()).contentFrame();await ready(frame);
    assert.ok(abandoned.isDetached());assert.ok(!(await read(frame)).lower&&!(await read(frame)).upper);
    const high=await upper(page,frame);
    assert.deepEqual(await raw(page),values);

    frame=await boot(page,'fallen',width===320?'blade':'boostHammer');
    const suspended=await read(frame);assert.deepEqual(suspended.slab,[227,99,239,106,104]);
    const bay=await enterKeyboard(page,frame,10,217);
    assert.deepEqual(bay.slab,[227,104,239,111,104]);assert.equal(bay.h,16);
    if(width===320){
     await frame.locator('#hitButton').tap();
     assert.equal((await read(frame)).hit,true);
    }else{
     await page.keyboard.press('KeyG');
     assert.equal((await read(frame)).boost,true);
    }
    const physicalAttack=await ticks(frame,50);safe(physicalAttack);
    const fallenRetreat=await retreat(page,frame,161);
    assert.deepEqual(await raw(page),values);

    frame=await boot(page,'restricted','boostHammer');
    const boundary=await enterKeyboard(page,frame,10,303);
    assert.deepEqual([boundary.x,boundary.h,boundary.room,boundary.entry],[303,16,'hall',false]);
    await page.keyboard.press('KeyG');
    assert.equal((await read(frame)).boost,true);
    const halt=await ticks(frame,50);safe(halt);
    assert.ok(halt.every(s=>s.x<=303&&s.saved==='hall'));
    const deniedRetreat=await retreat(page,frame,272);
    assert.deepEqual(await raw(page),values);

    if(width===390){
     frame=await boot(page,'clear','flamethrower');
     await frame.locator('#hitButton').focus();
     for(const key of ['KeyF','KeyG']){
      await hold(page,key,async()=>{assert.equal((await read(frame)).flame,true);await ticks(frame,6);});
      assert.equal((await read(frame)).flame,false);
     }
    }
    await page.locator('#leave').tap();assert.equal(await page.locator('#arena iframe').count(),0);
    assert.equal(await page.locator('#mode').evaluate(e=>e===document.activeElement),true);
    assert.deepEqual(await raw(page),values);

    const direct=await c.newPage();
    await direct.goto(host.url+'/low-route/frame?mode=clear&weapon=blade');await ready(direct.mainFrame());
    await inspectOpaque(direct.mainFrame());
    const fromDirect=await read(direct.mainFrame());
    assert.deepEqual([fromDirect.room,fromDirect.hp,fromDirect.x,fromDirect.saved],['hall',100,130,'hall']);
    await direct.keyboard.press('KeyI');
    assert.equal(await direct.locator('#expeditionDialog').isVisible(),false);
    await direct.close();
    assert.deepEqual(await raw(page),values);
    const after=await stockNormal(page,host.url),without=await stockNormal(control,host.url);
    assert.deepEqual(after,without);
    assert.equal(after.hp,width===320?'HP 100/100':'HP 78/100');
    assert.deepEqual(errors,[]);
    proof[width]={low,high,fallen:fallenRetreat,denied:deniedRetreat,opaque:fromDirect.hp===100,
     normal:{identical:true,hp:after.hp,priorKeys:Object.keys(values)}};
   }finally{await c.close();await b.close();}
  }
  // The actual non-test launcher must not expose the read/advance probe.
  const live=await browser.newPage({viewport:{width:850,height:844}});
  try{
   await live.goto(productionMode.url+'/low-route');
   await live.locator('#play').click();
   const f=await (await live.locator('#arena iframe').elementHandle()).contentFrame();
   await f.locator('#hitButton').waitFor({state:'visible'});
   assert.equal(await f.evaluate(()=>typeof window.lowRouteProbe),'undefined');
   await f.locator('#hitButton').focus();
   await hold(live,'ArrowRight',async()=>{
    await f.waitForFunction(()=>document.querySelector('#contextPreview').textContent.includes('低い通路へ'),null,{timeout:5500});
    await live.keyboard.press('KeyE');
    await f.waitForFunction(()=>document.querySelector('#lowPracticeStatus').value.includes('床 済'),null,{timeout:5500});
   });
   proof.uninstrumentedLauncher=true;
  }finally{await live.close();}
  console.log(JSON.stringify(proof,null,2));
 }finally{await browser.close();await productionMode.close();await host.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
