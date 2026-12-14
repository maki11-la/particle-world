'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),path=require('node:path');
const {chromium}=require('playwright');
const {files,bytes}=require('./manifest.cjs');
const source=process.argv[2]??path.join(__dirname,'../..'),root='/particle-world/',lab=root+'experiments/temporary-tack-play/';
const ext={'html':'text/html; charset=utf-8','js':'text/javascript; charset=utf-8','css':'text/css; charset=utf-8'};
const assets=new Map(files.map(f=>[root+f,bytes(source,f)]));
const authored=new Map([[lab,fs.readFileSync(__dirname+'/index.html')],[lab+'launch.js',fs.readFileSync(__dirname+'/launch.js')]]);
const canary={'particle-world-expedition-v1':'synthetic primary','particle-world-expedition-v1-backup':'synthetic backup','particle-world:touch-move-v1':'stick'};
async function start(tamper=false){
 const log=[];
 const server=http.createServer((req,res)=>{
  const route=new URL(req.url,'http://localhost').pathname;
  log.push({route,cookie:req.headers.cookie,referer:req.headers.referer});
  let data=assets.get(route)||authored.get(route);
  if(!data){res.writeHead(404);return res.end();}
  if(tamper&&route===root+'expedition.css')data=Buffer.concat([data,Buffer.from(' ')]);
  res.writeHead(200,{'Content-Type':ext[route.split('.').at(-1)]??ext.html,
   'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'});
  res.end(data);
 });
 await new Promise(done=>server.listen(0,'127.0.0.1',done));
 return {url:'http://127.0.0.1:'+server.address().port,log,close:()=>new Promise(res=>server.close(res))};
}
const status=f=>f.locator('#temporaryTackStatus');
const attach=async p=>{
 await p.locator('#play').tap();
 const frame=p.locator('#arena iframe');
 await frame.waitFor();
 assert.equal(await frame.getAttribute('sandbox'),'allow-scripts');
 assert.equal(await frame.getAttribute('src'),null);
 const child=await (await frame.elementHandle()).contentFrame();
 await status(child).waitFor();
 await p.waitForFunction(()=>document.getElementById('play').textContent==='やり直す');
 assert.equal(child.url(),'about:srcdoc');
 return child;
};
const snapshot=p=>p.evaluate(()=>Object.fromEntries(Object.entries(localStorage)));
const hit=async f=>{
 await f.locator('#hitButton').tap();
 await status(f).getByText('棚を仮止めした。点検位置へ進むか、もう一度打って外す。',{exact:true}).waitFor({timeout:7000});
};
(async()=>{
 const host=await start(),bad=await start(true);
 const browser=await chromium.launch({headless:true,executablePath:process.env.PW_CHROMIUM});
 try{
  const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  await context.addInitScript(()=>{
   Math.random=()=>.4;window.demoTrusted=0;
   window.addEventListener('pointerdown',e=>{if(e.isTrusted&&e.pointerType==='touch'&&e.target.closest('#hitButton'))demoTrusted++;},true);
  });
  await context.addCookies([{url:host.url,name:'pw_fake_cookie',value:'synthetic-secret'}]);
  const page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(host.url+lab);
  await page.evaluate(s=>{for(const [k,v] of Object.entries(s))localStorage.setItem(k,v)},canary);
  assert.equal((await page.locator('iframe').count()),0);
  assert.equal(host.log.filter(x=>assets.has(x.route)).length,0,'never loads or runs campaign bytes before opt-in');
  const f=await attach(page);
  assert.equal(await f.evaluate(()=>typeof tackProbe),'undefined');
  const initial=await status(f).textContent();
  await f.evaluate(()=>new Promise(resolve=>{let left=60;function idle(){if(--left)requestAnimationFrame(idle);else resolve();}requestAnimationFrame(idle);}));
  assert.equal(await status(f).textContent(),initial);
  const bounds=await f.locator('#hitButton').boundingBox();
  assert.ok(bounds.width>=44&&bounds.height>=44&&bounds.x>=0&&bounds.x+bounds.width<=390&&bounds.y+bounds.height<=844,JSON.stringify(bounds));
  const reads=await f.evaluate(async(url)=>{
   const inspect=fn=>{try{fn();return 'access';}catch(e){return e.name;}};
   let network;
   try{await fetch(url);network='access'}catch(e){network=e.name;}
   return {origin:self.origin,save:inspect(()=>window.localStorage.length),session:inspect(()=>window.sessionStorage.length),
    settingsWrite:inspect(()=>window.localStorage.setItem('particle-world:touch-move-v1','changed')),idb:inspect(()=>indexedDB.open('sandbox-test')),
    cookie:inspect(()=>document.cookie),parent:inspect(()=>parent.document.body),network};
  },host.url+root+'index.html');
  assert.deepEqual(reads,{origin:'null',save:'SecurityError',session:'SecurityError',settingsWrite:'SecurityError',idb:'SecurityError',cookie:'SecurityError',parent:'SecurityError',network:'TypeError'});
  await hit(f);
  assert.equal(await f.evaluate(()=>demoTrusted),1);
  const again=await attach(page);
  assert.ok(f.isDetached());
  assert.match(await status(again).textContent(),/待機中/);
  await hit(again);
  assert.equal(await again.evaluate(()=>demoTrusted),1);
  await page.locator('#leave').tap();
  assert.ok(again.isDetached());
  await page.reload();
  assert.equal(await page.locator('iframe').count(),0);
  assert.deepEqual(await snapshot(page),canary);
  const fetched=host.log.filter(x=>assets.has(x.route));
  assert.deepEqual(fetched.map(v=>v.route).sort(),[...assets.keys()].sort());
  assert.ok(fetched.every(x=>!x.cookie&&!x.referer),'only credential-free opt-in asset requests, no network by the child');
  for(const route of [lab+'frame',lab+'frame.html',lab+'arena.json']){
   assert.equal((await page.request.get(host.url+route)).status(),404);
  }
  const same=await page.request.get(host.url+root+'index.html');
  assert.deepEqual(await same.body(),assets.get(root+'index.html'));
  assert.deepEqual(errors,[]);
  const second=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  await second.goto(bad.url+lab);
  await second.locator('#play').tap();
  await second.getByText('固定した試験データを確認できないため開始しません。',{exact:true}).waitFor();
  assert.equal(await second.locator('iframe').count(),0);
  console.log(JSON.stringify({engine:browser.version(),width:390,bounds,reads,assets:fetched.length,explicitOptIn:true,childNoRequests:true,nativeTouchTwoStarts:true,retryAndLeave:true,savedCanariesUnchanged:true,noFrameRoute:true,primaryPageIdentical:true,corruptAssetFailsClosed:true}));
 }finally{await browser.close();await host.close();await bad.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
