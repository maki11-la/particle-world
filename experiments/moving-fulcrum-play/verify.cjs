'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {execFileSync}=require('node:child_process'),{start}=require('./test-host.cjs'),{assemble}=require('./build.cjs');
const {chromium,webkit}=require('playwright');
const ROOT=path.resolve(__dirname,'../..');
const BASE='714955041778e74d4e97aaf6d1762251a3f034a7';
const BODY=fs.readFileSync(path.join(__dirname,'arena.json'),'utf8');
const TEST=JSON.parse(BODY);
const key='particle-world-expedition-v1',normalSave={[key]:'campaign sentinel: 生',[key+'-backup']:'another sentinel','particle-world:touch-move-v1':'stick'};
const denied={origin:'null',local:'SecurityError',write:'SecurityError',session:'SecurityError',parent:'SecurityError',parentDocument:'SecurityError',idb:'SecurityError'};
const clock=new Date('2026-12-14T12:00:00.000Z');
const state=f=>f.locator('#fulcrumStatus').textContent();
const save=p=>p.evaluate(()=>Object.fromEntries(Object.keys(localStorage).map(k=>[k,localStorage.getItem(k)])));
const expectWin=async f=>assert.match(await state(f),/荷物を回収しました/);
const expectFresh=async f=>assert.doesNotMatch(await state(f),/荷物を回収しました/);
const controls={E:'#journeyAction',r:'[data-key="right"]',l:'[data-key="left"]'};
const keys={E:'KeyE',r:'ArrowRight',l:'ArrowLeft'};
async function isolated(f){
 const result=await f.evaluate(k=>{
  const read=fn=>{try{fn();return 'unexpected access';}catch(e){return e.name;}};
  return {origin:self.origin,local:read(()=>window.localStorage.getItem(k)),write:read(()=>window.localStorage.setItem(k,'changed')),
   session:read(()=>window.sessionStorage.setItem(k,'changed')),parent:read(()=>parent.localStorage.getItem(k)),
   parentDocument:read(()=>parent.document.body),idb:read(()=>indexedDB.open(k))};
 },key);
 assert.deepEqual(result,denied);return result;
}
async function open(p,touch){
 const play=p.locator('#play');
 await (touch?play.tap():play.click());
 const loc=p.locator('#arena iframe');
 await loc.waitFor({state:'visible',timeout:5000});
 assert.equal(await loc.getAttribute('sandbox'),'allow-scripts');assert.equal(await loc.getAttribute('src'),null);
 const f=await (await loc.elementHandle()).contentFrame();
 await f.locator('#fulcrumStart').waitFor({state:'visible',timeout:6000});
 await p.waitForFunction(()=>document.querySelector('#play').textContent==='やり直す',null,{polling:40,timeout:5000});
 assert.equal(f.url(),'about:srcdoc');
 assert.equal(await f.evaluate(()=>window.fulcrumProbe),undefined,'no test probe in shipped bytes');
 return f;
}
async function watchRAF(frame){
 await frame.evaluate(()=>{
  window.pwObservedFrame=null;
  const capture=t=>{pwObservedFrame=t;requestAnimationFrame(capture)};
  requestAnimationFrame(capture);
 });
}
async function runAction(p,f,touch){
 const start=await f.evaluate(()=>pwObservedFrame);
 assert.ok(Number.isFinite(start));
 const simInterval=1000/60;
 let ticks=0;
 // Play the real packaged RAF loop. Align the external browser clock to
 // completed frames, not to Playwright RPC latency or a simulated move.
 const wait=async n=>{
  ticks+=n;const limit=start+ticks*simInterval;
  let current=await f.evaluate(()=>({now:performance.now(),raf:pwObservedFrame}));
  if(current.raf<limit-1e-5)await p.clock.runFor(Math.max(1,Math.ceil(limit-current.now)));
  current=await f.evaluate(()=>({now:performance.now(),raf:pwObservedFrame}));
  for(let count=0;current.raf<limit-1e-5&&count<22;count++){
   await p.clock.runFor(1);current.raf=await f.evaluate(()=>pwObservedFrame);
  }
  assert.equal(Math.floor((current.raf-start+1e-5)/simInterval),ticks,'expected the next completed stock RAF tick boundary');
 };
 const go=async(k,n)=>{await p.keyboard.down(keys[k]);try{await wait(n);}finally{await p.keyboard.up(keys[k]);}};
 const cdp=touch?await p.context().newCDPSession(p):null,points={};
 const capture=async k=>{
  if(!points[k]){
   const b=await f.locator(controls[k]).boundingBox();points[k]={id:1,x:b.x+b.width/2,y:b.y+b.height/2};
  }
  return points[k];
 };
 const move=async(k,n)=>{
  if(!touch)return go(k,n);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[await capture(k)]});
  try{await wait(n);}finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
 };
 const action=async()=>touch?f.locator(controls.E).tap():p.keyboard.press(keys.E);
 return {move,action,wait,done:async()=>{if(cdp)await cdp.detach();}};
}
async function startTrial(f,touch){
 const btn=f.locator('#fulcrumStart');
 await (touch?btn.tap():btn.click());await btn.waitFor({state:'detached'});
 if(!touch)await f.locator(controls.E).focus();
}
async function layout(p,f,width,height,ready){
 const area=await p.locator('#arena iframe').boundingBox(),viewport=await p.evaluate(()=>[innerWidth,innerHeight,document.documentElement.scrollWidth]);
 assert.equal(viewport[2],width);
 const rects={};
 const selectors=ready?[...Object.values(controls),'#fulcrumStart']:[...Object.values(controls)];
 for(const s of selectors){
  const b=await f.locator(s).boundingBox();rects[s]=b;
  assert.ok(b&&b.width>=44&&b.height>=44&&b.x>=0&&b.x+b.width<=width+.1&&b.y>=area.y&&b.y+b.height<=height+.1&&b.y+b.height<=area.y+area.height+.1,
   JSON.stringify({width,height,s,b,area,viewport}));
 }
 const canvas=await f.locator('#game').boundingBox();
 assert.ok(canvas&&canvas.width>=180&&canvas.height>=90);
 return {rects,canvas,area};
}
async function short(c){
 await c.action();await c.move('r',33);
 await c.action();await c.move('l',19);
 await c.action();await c.move('l',24);await c.wait(14);
}
async function long(c){
 await c.wait(260);
 await c.move('r',25);
 await c.action();await c.move('r',16);await c.action();await c.wait(14);
 await c.move('r',15);await c.wait(22);await c.move('l',11);
 await c.action();await c.move('l',28);await c.action();await c.move('l',34);await c.wait(12);
}
async function scenario(browser,host,width,height,{touch,route='',landscape=false,webEngine}){
 const c=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,isMobile:true,hasTouch:true});
 await c.addInitScript(()=>{
  Math.random=()=>.4;
  window.pwNative=[];
  for(const kind of ['pointerdown','keydown'])window.addEventListener(kind,e=>{
   const el=e.target.closest?.('button');
   if(el||e.code)pwNative.push([e.type,e.pointerType||e.code,el?.id||el?.dataset.key||'',e.isTrusted]);
  },true);
 });
 const p=await c.newPage(),errors=[],requests=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.on('request',r=>requests.push({url:r.url(),headers:r.headers()}));
 try{
  await p.clock.install({time:clock});await p.clock.pauseAt(new Date(+clock+1000));
  // Exercise the usual project Pages slash redirect.
  await p.goto(host.url+host.lab.slice(0,-1));
  assert.equal(p.url(),host.url+host.lab);
  await p.evaluate(v=>{for(const [k,s] of Object.entries(v))localStorage.setItem(k,s)},normalSave);
  await c.addCookies([{url:host.url,name:'origin_cookie_canary',value:'not-needed-by-lab'}]);
  assert.ok(!requests.some(r=>r.url.endsWith('/arena.json')),'nothing is loaded before opt-in');
  const expectedPacket=p.waitForRequest(r=>r.url().endsWith('/arena.json'));
  const f=await open(p,touch);
  const packet=await expectedPacket,headers=await packet.allHeaders();
  assert.equal(headers.cookie,undefined,'static packet fetch is credential-free');
  assert.equal(headers.referer,undefined);
  const boxes=await layout(p,f,width,height,true);
  const isolatedResult=await isolated(f);
  assert.equal(await f.locator('#journeyAction').evaluate(e=>!!e.closest('[inert]')),true);
  const statusBefore=await state(f);
  // No invisible timing pressure while the phone is still initializing or
  // the player is reading the controls. Start owns the one visible transition.
  if(route)await watchRAF(f);
  await p.clock.runFor(2200);
  assert.equal(await state(f),statusBefore);
  const rejected=await f.evaluate(async url=>{
   try{await fetch(url);return false;}catch{return true;}
  },host.url+host.prefix+'index.html');
  assert.equal(rejected,true);
  assert.match(await f.locator('meta[http-equiv=Content-Security-Policy]').getAttribute('content'),/connect-src 'none'/);
  assert.ok(requests.every(r=>!r.url.endsWith('index.html')),'the child cannot request the real campaign');
  await startTrial(f,touch);
  await layout(p,f,width,height,false);
  assert.equal(await f.locator('#journeyAction').evaluate(e=>!!e.closest('[inert]')),false);
  if(route){
   const runner=await runAction(p,f,touch&&webEngine!=='webkit');
   try{await (route==='short'?short(runner):long(runner));await expectWin(f)}finally{await runner.done();}
  }else{
   if(touch)await f.locator(controls.E).tap();
   else await p.keyboard.press('KeyE');
   await p.clock.runFor(250);
  }
  const native=await f.evaluate(()=>pwNative);
  if(touch)assert.ok(native.some(e=>e[0]==='pointerdown'&&e[1]==='touch'&&e[2]==='fulcrumStart'&&e[3]));
  if(touch&&route&&webEngine!=='webkit'){
   for(const control of ['journeyAction','left','right'])assert.ok(native.some(e=>e[0]==='pointerdown'&&e[1]==='touch'&&e[2]===control&&e[3]),JSON.stringify(native));
  }else if(route)assert.ok(native.some(e=>e[0]==='keydown'&&e[1]==='KeyE'&&e[3]));
  else if(touch)assert.ok(native.some(e=>e[0]==='pointerdown'&&e[1]==='touch'&&e[2]==='journeyAction'&&e[3]));
  if(process.env.PW_PHONE_SCREEN_DIR)await p.screenshot({path:path.join(process.env.PW_PHONE_SCREEN_DIR,`phone-${webEngine}-${width}-${touch?'touch':'key'}-${route||'layout'}.png`)});
  const previous=f;
  const again=await open(p,touch);
  assert.ok(previous.isDetached());await expectFresh(again);
  assert.deepEqual(await isolated(again),denied);
  await (touch?p.locator('#leave').tap():p.locator('#leave').click());
  assert.ok(again.isDetached());assert.equal(await p.locator('#arena iframe').count(),0);
  assert.equal(await p.locator('#play').evaluate(el=>el===document.activeElement),true);
  assert.deepEqual(await save(p),normalSave);
  assert.ok(requests.filter(r=>r.url.endsWith('/arena.json')).length===1,'retry reuses verified bytes, not browser storage');
  assert.deepEqual(errors,[]);
  const input=touch?(route&&webEngine==='webkit'?'touch start + keyboard':route?'touch':'touch layout/action'):'keyboard';
  return {width,height,landscape,route,input,webEngine,version:browser.version(),isolation:isolatedResult,native,boxes,last:route?'cargo':'layout'};
 }finally{await c.close();}
}
async function direct(browser,host){
 const p=await browser.newPage();
 try{
  await p.goto(host.url+host.lab+'arena.json');
  assert.deepEqual(await p.evaluate(()=>({game:!!document.querySelector('canvas'),code:typeof window.Expedition,scripts:document.scripts.length})),
   {game:false,code:'undefined',scripts:0});
  const swapped=await start({jsonAsHtml:true});
  try{
   await p.goto(swapped.url+swapped.lab+'arena.json');
   assert.deepEqual(await p.evaluate(()=>({game:!!document.querySelector('canvas'),code:typeof window.Expedition,scripts:document.scripts.length})),
    {game:false,code:'undefined',scripts:0});
  }finally{await swapped.close();}
  const tampered=await start({tampered:true});
  try{
   await p.goto(tampered.url+tampered.lab);await p.locator('#play').click();
   await p.waitForFunction(()=>/確認できませんでした/.test(document.querySelector('#status').textContent));
   assert.equal(await p.locator('#arena iframe').count(),0);
  }finally{await tampered.close();}
  assert.equal((await fetch(host.url+host.lab+'frame.html')).status,404,'no executable direct frame URL');
 }finally{await p.close();}
}
(async()=>{
 assert.equal(TEST.base,BASE);assert.ok(!BODY.includes('<'));
 const rebuilt=assemble();assert.equal(rebuilt.data,BODY);
 assert.equal(rebuilt.script,fs.readFileSync(path.join(__dirname,'launch.js'),'utf8'));
 const wantKit=process.env.PW_PHONE_WEBKIT==='1',host=await start();
 const options={headless:true};
 if(wantKit&&process.env.PW_WEBKIT_EXECUTABLE)options.executablePath=process.env.PW_WEBKIT_EXECUTABLE;
 const browser=await (wantKit?webkit:chromium).launch(options),evidence=[];
 try{
  for(const f of ['index.html','expedition.js','expedition-ui.js','expedition.css']){
   const canonical=execFileSync('git',['show',BASE+':'+f],{cwd:ROOT,maxBuffer:4*1024*1024});
   assert.deepEqual(fs.readFileSync(path.join(ROOT,f)),canonical);
   assert.deepEqual(Buffer.from(await (await fetch(host.url+host.prefix+f)).arrayBuffer()),canonical);
  }
  const mode=wantKit?'webkit':'chromium';
  await direct(browser,host);
  for(const [width,height,touch,route] of [[390,844,true,'short'],[320,640,true,'long'],[690,320,true,''],[390,844,false,'short']]){
   const result=await scenario(browser,host,width,height,{touch,route,landscape:width>height,webEngine:mode});
   evidence.push(result);console.log(mode,width,height,result.input,route||'layout','PASS');
  }
 }finally{await browser.close();await host.close();}
 if(process.env.PW_PHONE_TRACE)fs.writeFileSync(process.env.PW_PHONE_TRACE,JSON.stringify(evidence,null,2)+'\n');
})().catch(e=>{console.error(e);process.exitCode=1});
