'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),path=require('node:path');
const {chromium}=require('playwright'),{BASE,bytes,files}=require('./manifest.cjs');
const source=process.argv[2]??path.join(__dirname,'../..'),output=process.argv[3];
const prefix='/particle-world/',lab=prefix+'experiments/temporary-tack-play/';
const assets=new Map(files.map(f=>[prefix+f,bytes(source,f)]));
const own=new Map([[lab,fs.readFileSync(path.join(__dirname,'index.html'))],[lab+'launch.js',fs.readFileSync(path.join(__dirname,'launch.js'))]]);
const fake={'particle-world-expedition-v1':'unmodified seed canary','particle-world:touch-move-v1':'stick'};
const menu={play:'#play',leave:'#leave'};
const game={left:'[data-key="left"]',right:'[data-key="right"]',attack:'#hitButton',context:'#journeyAction',
 canvas:'#game',state:'#temporaryTackStatus'};
const marker='#arena iframe';
const save=p=>p.evaluate(()=>Object.fromEntries(Object.entries(localStorage)));
const active=p=>p.evaluate(()=>document.activeElement?.tagName);
const text=f=>f.locator(game.state).textContent();
const events=f=>f.evaluate(()=>window.tackObserved.slice());
const pageRAF=(frame,count)=>frame.evaluate(n=>new Promise(done=>{
 const step=()=>--n>0?requestAnimationFrame(step):done();requestAnimationFrame(step);
}),count);
const canStart=s=>/待機中/.test(s);
const latched=f=>f.locator(game.state).getByText(/棚を仮止めした/).waitFor({timeout:7000});

async function start({delayAsset=false}={}){
 const log=[];
 let release;
 const pending=new Promise(done=>{release=done;});
 const server=http.createServer(async(req,res)=>{
  const route=new URL(req.url,'http://127.0.0.1').pathname;
  log.push({route,cookie:req.headers.cookie,referer:req.headers.referer});
  if(delayAsset&&route===prefix+'index.html')await pending;
  const value=own.get(route)||assets.get(route);
  if(!value)return res.writeHead(404).end();
  const ext=route.split('.').at(-1);
  const type=ext==='js'?'text/javascript; charset=utf-8':ext==='css'?'text/css; charset=utf-8':'text/html; charset=utf-8';
  res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'});
  res.end(value);
 });
 await new Promise(done=>server.listen(0,'127.0.0.1',done));
 const url='http://127.0.0.1:'+server.address().port;
 return {url,log,release,close:()=>new Promise(done=>{release();server.close(done);})};
}
async function ready(page){
 const loc=page.locator(marker);await loc.waitFor({state:'visible'});
 const frame=await (await loc.elementHandle()).contentFrame();
 assert.equal(await loc.getAttribute('sandbox'),'allow-scripts');
 assert.equal(await loc.getAttribute('src'),null);
 await frame.locator(game.state).waitFor();
 await page.waitForFunction(()=>document.querySelector('#play').textContent==='やり直す');
 assert.equal(frame.url(),'about:srcdoc');
 assert.equal(await frame.evaluate(()=>typeof window.tackProbe),'undefined');
 assert.equal(await frame.evaluate(()=>self.origin),'null');
 return frame;
}
const inside=(b,w,h,owner=null)=>!!b&&b.x>=0&&b.y>=0&&b.x+b.width<=w+.1&&b.y+b.height<=h+.1&&
 (!owner||(b.x>=owner.x-.1&&b.y>=owner.y-.1&&b.x+b.width<=owner.x+owner.width+.1&&b.y+b.height<=owner.y+owner.height+.1));
async function geometry(p,f,w,h){
 const iframe=await p.locator(marker).boundingBox(),rects={};
 for(const [k,selector] of Object.entries(game)){
  const b=await f.locator(selector).boundingBox();rects[k]=b;
  assert.ok(inside(b,w,h,iframe),JSON.stringify({w,h,k,b,iframe}));
  if(!['canvas','state'].includes(k))assert.ok(b.height>=44&&b.width>=44,JSON.stringify({w,h,k,b}));
 }
 for(const [k,selector] of Object.entries(menu)){
  const b=await p.locator(selector).boundingBox();rects[k]=b;
  assert.ok(inside(b,w,h)&&b.width>=44&&b.height>=44,JSON.stringify({w,h,k,b}));
 }
 assert.deepEqual(await p.evaluate(()=>[scrollX,scrollY,document.documentElement.scrollWidth]),[0,0,w]);
 assert.deepEqual(await f.evaluate(()=>[scrollX,scrollY]),[0,0]);
 return {iframe,rects};
}
function touch(p,session){
 const at=async selector=>{
  const b=await p.locator(selector).boundingBox();assert.ok(b);
  return {id:9,x:b.x+b.width/2,y:b.y+b.height/2};
 };
 const down=pt=>session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[pt]});
 const up=()=>session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 const tap=async pt=>{await down(pt);await up();};
 return {at,down,up,tap};
}
async function inert(f,frames=20){
 const before=await text(f);assert.ok(canStart(before),before);
 await pageRAF(f,frames);
 assert.equal(await text(f),before);
 assert.deepEqual((await events(f)).filter(e=>['pointerdown','keydown'].includes(e[0])),[]);
 return before;
}
async function observe(context){
 await context.addInitScript(()=>{
  window.tackObserved=[];
  for(const kind of ['pointerdown','pointerup','keydown'])addEventListener(kind,e=>{
   const button=e.target.closest?.('button');
   tackObserved.push([e.type,e.pointerType||e.code||'',button?.id||button?.dataset.key||'',e.isTrusted]);
  },true);
 });
}
async function scenario(b,host,w,h){
 const c=await b.newContext({viewport:{width:w,height:h},hasTouch:true,isMobile:true,deviceScaleFactor:1});
 await observe(c);
 const p=await c.newPage(),cdp=await c.newCDPSession(p),T=touch(p,cdp),errors=[],requests=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.on('request',r=>requests.push(new URL(r.url()).pathname));
 try{
  await p.goto(host.url+lab);
  await p.evaluate(s=>{for(const [k,v] of Object.entries(s))localStorage.setItem(k,v)},fake);
  assert.equal((await p.locator(marker).count()),0);
  assert.deepEqual(requests.filter(r=>assets.has(r)),[]);
  await T.down(await T.at(menu.play));
  await pageRAF(p.mainFrame(),12);
  assert.equal(await p.locator(marker).count(),0);
  assert.deepEqual(requests.filter(r=>assets.has(r)),[]);
  await T.up();
  let f=await ready(p);
  const before=await inert(f),layout=await geometry(p,f,w,h);
  if(process.env.PW_STATIC_SCREEN)await p.screenshot({path:path.join(process.env.PW_STATIC_SCREEN,'static-'+w+'-ready.png')});

  let old=f;
  await T.down(await T.at(menu.play));
  await inert(f,12);
  assert.ok(!old.isDetached(),'retry touch-down cannot enter or remove the frame before ordinary activation');
  await T.up();
  f=await ready(p);assert.ok(old.isDetached());
  await inert(f);
  await geometry(p,f,w,h);
  let r=await f.locator(game.attack).boundingBox();
  const gameTouch={id:9,x:r.x+r.width/2,y:r.y+r.height/2};
  await T.tap(gameTouch);
  await latched(f);
  const actual=await events(f);
  assert.deepEqual(actual.filter(e=>e[0]==='pointerdown'),[['pointerdown','touch','hitButton',true]]);
  await pageRAF(f,48); // Let ordinary falling splinters settle.
  r=await f.locator(game.right).boundingBox();
  await T.down({id:9,x:r.x+r.width/2,y:r.y+r.height/2});
  try{await f.locator(game.state).getByText(/下の点検位置に着いた/).waitFor({timeout:7000});}
  finally{await T.up();}
  await geometry(p,f,w,h);
  const progressed=await text(f);
  const afterMove=await events(f);
  assert.ok(afterMove.some(e=>e[0]==='pointerdown'&&e[1]==='touch'&&e[2]==='right'&&e[3]));
  if(process.env.PW_STATIC_SCREEN)await p.screenshot({path:path.join(process.env.PW_STATIC_SCREEN,'static-'+w+'-passage.png')});

  old=f;await T.tap(await T.at(menu.play));
  f=await ready(p);assert.ok(old.isDetached());await inert(f);
  const box=await f.locator(game.attack).boundingBox();
  const stale={id:9,x:box.x+box.width/2,y:box.y+box.height/2};
  await T.down(await T.at(menu.leave));
  await inert(f,12);assert.ok(!f.isDetached());
  await T.up();
  await p.locator(marker).waitFor({state:'detached',timeout:4000});
  assert.ok(f.isDetached());assert.equal(p.frames().length,1);
  assert.equal(await p.locator(menu.play).evaluate(e=>e===document.activeElement),true);
  const noFrame=await p.locator(marker).count();assert.equal(noFrame,0);
  await T.tap(stale); // Tap the old game address after removal. No receiver remains.
  await p.keyboard.press('KeyF');
  await pageRAF(p.mainFrame(),12);
  assert.equal(p.frames().length,1);assert.equal(await p.locator(marker).count(),0);
  assert.deepEqual(await save(p),fake);
  assert.deepEqual(errors,[]);
  const fetches=requests.filter(r=>assets.has(r)).sort();
  assert.deepEqual(fetches,[...assets.keys()].sort(),'one credential-free static assembly; retry uses cache, not a new child request');
  return {w,h,layout,before,progressed,native:afterMove,noShellPointerInChild:true,oldFrameDetached:true,staleTouchNoFrame:true,exitFocus:await active(p)};
 }finally{await c.close();}
}
async function desktop(b,host){
 const c=await b.newContext({viewport:{width:1080,height:820}});
 await observe(c);
 try{
  const p=await c.newPage();await p.goto(host.url+lab);
  await p.locator(menu.play).click();
  const f=await ready(p);await inert(f);
  await p.locator(menu.play).focus();await p.keyboard.press('KeyF');
  await inert(f,12);
  let taps=0;
  while(await active(p)!=='IFRAME'&&taps++<9)await p.keyboard.press('Tab');
  assert.equal(await active(p),'IFRAME','ordinary tab navigation can transfer focus into the isolated trial');
  await p.keyboard.press('KeyF');await latched(f);
  assert.ok((await events(f)).some(e=>e[0]==='keydown'&&e[1]==='KeyF'&&e[3]));
  await p.locator(menu.leave).click();assert.ok(f.isDetached());
  return {tabSteps:taps,isolatedFocus:true,keyF:true,exited:true};
 }finally{await c.close();}
}
async function canceled(b,host){
 const c=await b.newContext({viewport:{width:320,height:640},isMobile:true,hasTouch:true});
 try{
  const p=await c.newPage();await p.goto(host.url+lab);
  await p.locator(menu.play).tap();
  await p.waitForFunction(()=>document.querySelector('#status').textContent==='確認中…');
  assert.equal(await p.locator(marker).count(),0);
  await p.locator(menu.leave).tap();
  host.release();
  await pageRAF(p.mainFrame(),36);
  assert.equal(await p.locator(marker).count(),0);assert.equal(p.frames().length,1);
  assert.equal(await p.locator(menu.play).textContent(),'試験を開始');
  return {assemblyCanceled:true,lateFrame:false};
 }finally{await c.close();}
}
(async()=>{
 const host=await start(),delayed=await start({delayAsset:true});
 const browser=await chromium.launch({headless:true,executablePath:process.env.PW_CHROMIUM});
 const proof={base:BASE,engine:browser.version(),sizes:[]};
 try{
  for(const [w,h] of [[320,640],[390,844],[690,320]]){
   const result=await scenario(browser,host,w,h);proof.sizes.push(result);
   console.log('PASS',w,h,'native touch, full layout, real passage, inert shell and detached frame');
  }
  proof.desktop=await desktop(browser,host);console.log('PASS desktop explicit opt-in and native keyboard');
  proof.delayed=await canceled(browser,delayed);console.log('PASS exit during static asset load, no late frame');
  assert.ok(host.log.filter(r=>assets.has(r.route)).every(r=>!r.cookie&&!r.referer));
  const baseline=await fetch(host.url+prefix+'index.html');
  assert.deepEqual(Buffer.from(await baseline.arrayBuffer()),assets.get(prefix+'index.html'));
 }finally{await browser.close();await host.close();await delayed.close();}
 if(output)fs.writeFileSync(output,JSON.stringify(proof,null,2)+'\n');
})().catch(e=>{console.error(e);process.exitCode=1});
