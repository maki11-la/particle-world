'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright'),{start}=require('./serve.cjs');
const root=path.resolve(__dirname,'../..');
const iso={origin:'null',read:'SecurityError',write:'SecurityError',parent:'SecurityError'};
const read=frame=>frame.evaluate(()=>fulcrumProbe.read());
const allStorage=page=>page.evaluate(()=>Object.fromEntries(Object.keys(localStorage).map(k=>[k,localStorage.getItem(k)])));
async function ready(frame){await frame.waitForFunction(()=>!!window.fulcrumProbe,null,{polling:30,timeout:6500});}
async function context(browser,width){
 const c=await browser.newContext({viewport:{width,height:850},deviceScaleFactor:1,isMobile:true,hasTouch:true});
 await c.addInitScript(()=>{
  requestAnimationFrame=()=>1;Math.random=()=>.4;
  window.fulcrumInputs=[];
  for(const type of ['pointerdown','pointerup','keydown','keyup'])window.addEventListener(type,e=>{
   if(e.target.closest?.('[data-key],#journeyAction')||e.code)
    fulcrumInputs.push([e.type,e.pointerType||e.code,e.target.id||e.target.dataset?.key||'',e.isTrusted]);
  },true);
 });
 return c;
}
async function boot(page,url,mode='moving'){
 await page.goto(url+'/moving-fulcrum/frame?mode='+mode);await ready(page.mainFrame());
 await page.locator('#journeyAction').focus();return page.mainFrame();
}
function controls(page,frame,touch){
 let session,points;
 const tick=n=>frame.evaluate(n=>fulcrumProbe.advance(n),n);
 const selectors={r:'[data-key="right"]',l:'[data-key="left"]',E:'#journeyAction'};
 const buttons={r:'ArrowRight',l:'ArrowLeft',E:'KeyE'};
 return {
  async route(plan){
   const out=[];
   for(const part of plan.split(' ')){
    if(part==='E'){
     if(touch)await frame.locator(selectors.E).tap();else await page.keyboard.press(buttons.E);
     continue;
    }
    const match=/^([rlw])(\d+)$/.exec(part);assert.ok(match);
    const [,kind,n]=match;
    if(kind==='w'){out.push(...await tick(+n));continue;}
    if(touch){
     session??=await page.context().newCDPSession(page);
     points??={};
     if(!points[kind]){
      const loc=frame.locator(selectors[kind]);await loc.scrollIntoViewIfNeeded();
      const b=await loc.boundingBox();points[kind]={id:1,x:b.x+b.width/2,y:b.y+b.height/2};
     }
     await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[points[kind]]});
    }else await page.keyboard.down(buttons[kind]);
    try{out.push(...await tick(+n))}
    finally{
     if(touch)await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
     else await page.keyboard.up(buttons[kind]);
    }
   }
   assert.equal((await read(frame)).sources,0,'native releases must not latch controls');
   return out;
  }
 };
}
function safe(states){
 assert.ok(states.every((s,i)=>s.room==='hall'&&s.h===16&&s.hp===100&&!s.collision&&
  (!i||(Math.abs(s.x-states[i-1].x)<=4&&Math.abs(s.foot-states[i-1].foot)<=8))),
  JSON.stringify(states.filter((s,i)=>s.room!=='hall'||s.h!==16||s.hp!==100||s.collision||
   (i&&(Math.abs(s.x-states[i-1].x)>4||Math.abs(s.foot-states[i-1].foot)>8))).slice(0,3)));
}
const short='E r33 E l19 E l24 w14';
const fixed='r25 E r16 E w14 r15 w22 l11 E l28 E l34 w12';
const summarize=states=>({first:states[0],onBoard:states.find(s=>s.ground&&s.under>0),
 fixedDeck:states.find(s=>s.ground&&s.foot===48&&s.x>=218),basin:states.find(s=>s.ground&&s.foot===130),
 cargo:states.find(s=>s.cargo),last:states.at(-1)});
async function ride(control){
 const states=await control.route(short);safe(states);
 const proof=summarize(states),{onBoard,last}=proof;
 assert.ok(onBoard?.under>=4&&onBoard.slab[0]>=175&&onBoard.foot===81);
 assert.equal(proof.fixedDeck,undefined);
 assert.ok(proof.cargo&&last.ground&&last.x<150&&last.foot===24);
 return proof;
}
async function opposite(control,w=''){
 const states=await control.route(w+fixed);safe(states);
 const proof=summarize(states);
 assert.ok(proof.fixedDeck&&proof.fixedDeck.under===0&&proof.cargo&&proof.last.foot===24);
 assert.equal(proof.onBoard,undefined,'fixed deck detour never needs the loose object');
 return proof;
}
(async()=>{
 const host=await start({test:true}),browser=await chromium.launch({headless:true,ignoreDefaultArgs:['--disable-web-security','--disable-site-isolation-trials','--disable-features=AudioServiceOutOfProcess,IsolateOrigins,site-per-process']}),evidence={};
 try{
  for(const filename of ['index.html','expedition.js','expedition-ui.js','expedition.css']){
   const response=await fetch(host.url+'/'+filename);assert.equal(response.status,200);
   assert.deepEqual(Buffer.from(await response.arrayBuffer()),fs.readFileSync(path.join(root,filename)));
  }
  assert.equal((await fetch(host.url+'/moving-fulcrum/frame?x=bad')).status,400);
  assert.equal((await fetch(host.url+'/moving-fulcrum/frame?mode=moving&mode=moving')).status,400);
  assert.match((await fetch(host.url+'/moving-fulcrum/frame')).headers.get('content-security-policy'),/sandbox allow-scripts/);
  const c=await context(browser,390),page=await c.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  try{
   await page.goto(host.url+'/moving-fulcrum');
   const save={'particle-world-expedition-v1':'unchanged origin canary\u2603','particle-world:screen-shake':'off'};
   await page.evaluate(s=>{for(const [k,v] of Object.entries(s))localStorage.setItem(k,v)},save);
   await page.locator('#play').tap();
   const iframe=page.locator('#arena iframe');
   const frame=await (await iframe.elementHandle()).contentFrame();await ready(frame);
   assert.equal(await iframe.getAttribute('sandbox'),'allow-scripts');
   assert.deepEqual(await frame.evaluate(()=>fulcrumProbe.isolation()),iso);
   const iframeBox=await iframe.boundingBox();
   for(const selector of ['#journeyAction','[data-key="left"]','[data-key="right"]']){
    const b=await frame.locator(selector).boundingBox();assert.ok(b&&b.width>=44&&b.height>=44&&b.x>=0&&b.x+b.width<=390&&b.y>=iframeBox.y&&b.y+b.height<=iframeBox.y+iframeBox.height,JSON.stringify({selector,b,iframeBox}));
   }
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),390);
   evidence.touch=await ride(controls(page,frame,true));
   const touch=await frame.evaluate(()=>fulcrumInputs);
   assert.ok(touch.some(e=>e[0]==='pointerdown'&&e[1]==='touch'&&e[2]==='journeyAction'&&e[3]));
   for(const side of ['left','right'])assert.ok(touch.some(e=>e[0]==='pointerdown'&&e[1]==='touch'&&e[2]===side&&e[3]));
   assert.match(await frame.locator('#fulcrumStatus').textContent(),/回収しました/);
   if(process.env.PW_FULCRUM_SCREEN)await page.screenshot({path:process.env.PW_FULCRUM_SCREEN});
   await page.locator('#play').tap();
   const reset=await (await iframe.elementHandle()).contentFrame();await ready(reset);
   assert.ok(frame.isDetached());
   assert.deepEqual(await read(reset),{tick:0,x:129,foot:112,v:0,h:16,ground:true,collision:false,hp:100,room:'hall',cargo:false,context:'jump',sources:0,under:0,slab:[150,81,175,111,806]});
   await page.locator('#leave').tap();assert.ok(reset.isDetached());
   assert.equal(await iframe.count(),0);assert.deepEqual(await allStorage(page),save);

   // This host keeps native parent storage separate even when the URL is opened directly.
   let f=await boot(page,host.url);
   assert.deepEqual(await f.evaluate(()=>fulcrumProbe.isolation()),iso);
   evidence.keyboard=await ride(controls(page,f,false));
   evidence.delayed=await (async()=>{
    f=await boot(page,host.url);
    const tr=await controls(page,f,false).route('w30 r5 E r33 E l23 E l30 w14');safe(tr);
    const proof=summarize(tr);assert.ok(proof.onBoard?.x>=209&&proof.cargo&&proof.last.foot===24);
    return proof;
   })();
   f=await boot(page,host.url);
   const failed=await controls(page,f,false).route('w480 '+short);
   safe(failed);evidence.missed=summarize(failed);
   assert.ok(evidence.missed.last.slab[1]>81&&!evidence.missed.cargo&&!evidence.missed.onBoard&&evidence.missed.last.foot===112);
   f=await boot(page,host.url);evidence.fixedLate=await opposite(controls(page,f,false),'w260 ');
   assert.ok(evidence.fixedLate.last.tick>evidence.keyboard.last.tick);

   // Ablation 1: same cells, mass, shape and collision. Only initial velocity
   // omitted; the connection remains there after a deliberately late attempt.
   f=await boot(page,host.url,'stationary');
   const still=await controls(page,f,false).route('w120 E r17 w20 E w19 E l19 w24');safe(still);
   assert.ok(still.every(s=>s.slab[0]===150&&s.slab[1]===81));
   evidence.stationary=summarize(still);
   assert.ok(evidence.stationary.onBoard&&evidence.stationary.cargo&&evidence.stationary.last.foot===24);

   // Ablation 2: the exact early moving-route inputs do not reach the left
   // balcony if the load-bearing body is absent. The stock detour still does.
   f=await boot(page,host.url,'absent');
   const empty=await controls(page,f,false).route(short);safe(empty);evidence.absent=summarize(empty);
   assert.ok(!evidence.absent.cargo&&!evidence.absent.onBoard&&empty.every(s=>s.slab===null));
   f=await boot(page,host.url,'absent');evidence.absentFixed=await opposite(controls(page,f,false));

   f=await boot(page,host.url);
   const out=await controls(page,f,false).route('w480 r25 E r16 r31 w40 E l15 E l55 w35');safe(out);
   evidence.retreat=summarize(out);
   assert.ok(evidence.retreat.basin?.x>245&&evidence.retreat.last.x<150&&evidence.retreat.last.foot===112&&evidence.retreat.last.hp===100);
   assert.deepEqual(errors,[]);
   await page.goto(host.url+'/moving-fulcrum');assert.deepEqual(await allStorage(page),save);
  }finally{await c.close();}
  if(process.env.PW_FULCRUM_TRACE)fs.writeFileSync(process.env.PW_FULCRUM_TRACE,JSON.stringify(evidence,null,2)+'\n');
  console.log('PASS: trusted 390px touch, keyboard, late/early load bearing, two ablations, fixed route, basin retreat, retry/exit and sandbox');
 }finally{await browser.close();await host.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
