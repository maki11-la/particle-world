'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {createHash}=require('node:crypto');
const {chromium}=require('playwright'),{start}=require('./serve.cjs');

const widthModes=[[320,'touch'],[390,'touch'],[960,'keyboard']]
 .filter(([w])=>!process.env.ART002_WIDTH||Number(process.env.ART002_WIDTH)===w);
const normal='/low-route',opt='/low-route?avatar=courier';
const prior={
 'particle-world-expedition-v1':'private-save-canary',
 'particle-world:keyboard-v1':'{"left":"KeyH"}',
 'particle-world:touch-move-v1':'stick',
 'art002-canary':'保持🔸',
};
const stock=fs.readFileSync(path.resolve(__dirname,'../../index.html'));
const sha=s=>createHash('sha256').update(s).digest('hex');
const raw=page=>page.evaluate(()=>Object.fromEntries(Object.keys(localStorage).sort().map(k=>[k,localStorage.getItem(k)])));
const read=f=>f.evaluate(()=>lowRouteProbe.read());
const art=(f,draw=false)=>f.evaluate(draw=>typeof lowRouteProbe.avatarPlan==='function'?
 (draw?lowRouteProbe.avatarFrame():lowRouteProbe.avatarPlan()):null,draw);
const ready=f=>f.waitForFunction(()=>!!window.lowRouteProbe,null,{polling:25,timeout:5500});
const next=f=>f.evaluate(()=>lowRouteProbe.advance(1)[0]);
const denial={origin:'null',read:'SecurityError',write:'SecurityError',parent:'SecurityError'};
const imgHash=f=>f.evaluate(()=>document.querySelector('#game').toDataURL()).then(sha);

async function launch(page,url,variant,weapon,mode='clear'){
 await page.goto(url+(variant?opt:normal));
 await page.evaluate(seed=>{for(const [k,v] of Object.entries(seed))localStorage.setItem(k,v);},prior);
 await page.locator('#mode').selectOption(mode);
 await page.locator('#weapon').selectOption(weapon);
 await page.locator('#play').click();
 const frame=await page.locator('#arena iframe').elementHandle();
 const src=await frame.getAttribute('src');
 assert.equal(src.includes('avatar=courier'),variant);
 assert.equal(await frame.getAttribute('sandbox'),'allow-scripts');
 const f=await frame.contentFrame();
 await ready(f);
 assert.deepEqual(await f.evaluate(()=>lowRouteProbe.isolation()),denial);
 assert.equal(await f.evaluate(()=>typeof lowRouteProbe.avatarFrame),variant?'function':'undefined');
 assert.equal((await read(f)).tick,0);
 return f;
}
async function gesture(page,f,device){
 const axis=f.locator('[data-key="right"]'),act=f.locator('#journeyAction'),atk=f.locator('#hitButton');
 if(device==='touch'){
  await axis.scrollIntoViewIfNeeded();
  const point=async(loc,id)=>{
   const b=await loc.boundingBox();
   assert.ok(b&&b.width>=44&&b.height>=44);
   return {id,x:b.x+b.width/2,y:b.y+b.height/2};
  };
  const [right,action,hit]=await Promise.all([point(axis,1),point(act,2),point(atk,3)]);
  const cdp=await page.context().newCDPSession(page),down=(...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints});
  return {run:()=>down(right),enter:()=>down(right,action),attack:()=>down(right,hit),
   clear:()=>cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})};
 }
 await atk.focus();
 return {
  run:()=>page.keyboard.down('ArrowRight'),
  enter:()=>page.keyboard.press('KeyE'),
  attack:()=>page.keyboard.down('KeyF'),
  clear:async()=>{await page.keyboard.up('KeyF');await page.keyboard.up('ArrowRight');}
 };
}
async function pair(browser,url,width,device,variant,{weapon='blade',strike=false,mode='clear',stall=false}={}){
 const c=await browser.newContext({viewport:{width,height:device==='touch'?844:765},
  screen:{width,height:device==='touch'?844:765},hasTouch:device==='touch',isMobile:device==='touch',deviceScaleFactor:1});
 const errors=[],timeline=[],visual=[],hashes={};
 try{
  await c.addInitScript(()=>{window.requestAnimationFrame=()=>1;Math.random=()=>.4;window.realSources=[];
   for(const t of ['keydown','keyup','pointerdown','pointerup'])window.addEventListener(t,e=>{
    if(e.isTrusted&&(e.code||e.pointerType==='touch'))realSources.push([t,e.code||e.pointerType]);
   },true);
  });
  const page=await c.newPage();page.on('pageerror',e=>errors.push(e.message));
  const f=await launch(page,url,variant,weapon,mode);
  const g=await gesture(page,f,device);
  const step=async()=>{
   const {game,paint:p}=await f.evaluate(()=>{
    const game=lowRouteProbe.advance(1)[0];
    return {game,paint:lowRouteProbe.avatarPlan?.()??null};
   });
   timeline.push(game);visual.push(p);
   if(p){
    if(p.kind!=='stock'){
     assert.equal(p.h,game.h);assert.equal(p.foot,game.foot);
     assert.ok(p.ground&&!game.hit&&!game.flame&&!game.fired,JSON.stringify(p));
    }
    if(p.blocked){assert.notEqual(p.kind,'exit');assert.notEqual(p.kind,'enter');}
    if(p.h<16)assert.notEqual(p.kind,'exit');
    if(p.kind==='exit')assert.deepEqual([p.h,p.blocked,p.slide],[16,false,false]);
   }
   return {game,p};
  };
  await g.run();
  let s;
  for(let i=0;i<10;i++)s=await step();
  assert.equal(s.game.context,'lineSlide');
  await g.enter();
  let last,stallEvidence=null;
  for(let i=0;i<60;i++){
   const {game,p}=await step();
   last=game;
   if(p&&['enter','low','exit'].includes(p.kind)&&!hashes[p.kind]&&(!strike||p.kind!=='exit')){
    if(p.kind==='enter'&&p.frame===13||p.kind==='low'&&game.x>=166||p.kind==='exit'&&p.frame===44){
     const actual=await art(f,true);
     assert.deepEqual([actual.kind,actual.frame],[p.kind,p.frame]);
     assert.equal((await art(f,true)).frame,p.frame,'drawing twice at one tick cannot advance pose');
     assert.ok(actual.open>0&&actual.head>=actual.top-.001&&actual.bottom===actual.foot,JSON.stringify(actual));
     visual[visual.length-1]=actual;
     hashes[p.kind]=await imgHash(f);
     if(process.env.ART002_SHOTS&&!strike&&!stall){
      const loc=f.locator('#game');
      await loc.screenshot({path:path.join(process.env.ART002_SHOTS,`art-${width}-${p.kind}.png`),scale:'css'});
      const raster=await loc.evaluate((canvas,{x,y})=>{
       const zoom=document.createElement('canvas');zoom.width=288;zoom.height=208;
       const ctx=zoom.getContext('2d');ctx.imageSmoothingEnabled=false;
       ctx.drawImage(canvas,Math.floor(x)-18,Math.floor(y)-24,36,26,0,0,288,208);
       return zoom.toDataURL().split(',')[1];
      },{x:actual.screenX,y:actual.foot});
      fs.writeFileSync(path.join(process.env.ART002_SHOTS,`crop-${width}-${p.kind}.png`),Buffer.from(raster,'base64'));
     }
    }
   }
   if(strike&&i===13)await g.attack();
   if(stall&&i===16){
    assert.ok(last.slide&&last.h===10);
    await g.clear();
    const old=last;
    for(let j=0;j<45;j++){
     const idle=await step();
     assert.deepEqual([idle.game.x,idle.game.foot,idle.game.h,idle.game.slide],
                      [old.x,old.foot,10,true]);
     if(idle.p)assert.deepEqual([idle.p.kind,idle.p.blocked],['stock',true]);
     last=idle.game;
    }
    if(variant)assert.equal((await art(f,true)).kind,'stock');
    stallEvidence={from:old.tick,to:last.tick,x:last.x,height:last.h};
    await g.run();
   }
   if(!strike&&last.x>=228)break;
   if(strike&&i===22)break;
  }
  await g.clear();
  const final=await read(f);
  assert.equal(final.sources,0);
  if(variant){
   assert.equal((await art(f)).kind,'stock','release always leaves no stuck cosmetic motion');
   assert.equal(new Set(Object.values(hashes)).size,Object.values(hashes).length);
  }
  if(!strike){
   assert.equal(last.lower,true,'existing floor pickup is unchanged');
   if(variant)assert.deepEqual(Object.keys(hashes),['enter','low','exit']);
  }else{
   assert.ok(timeline.some(x=>weapon==='flamethrower'?x.flame:x.hit),'real attack happened');
   if(variant)assert.ok(timeline.every((x,i)=>!(x.hit||x.flame||x.fired)||visual[i].kind==='stock'));
  }
  const sources=await f.evaluate(()=>realSources);
  assert.ok(sources.some(s=>device==='touch'?s[0]==='pointerdown'&&s[1]==='touch':s[0]==='keydown'&&s[1]==='KeyE'));
  await page.locator('#leave').click();
  assert.equal(await page.locator('#arena iframe').count(),0);
  assert.deepEqual(await raw(page),prior);
  assert.deepEqual(errors,[]);
  return {timeline,visual,hashes,sources,stallEvidence};
 }finally{await c.close();}
}
function renderEvidence(p){
 return Object.fromEntries(['enter','low','exit','stock'].map(kind=>[kind,
  p.visual.flatMap((x,i)=>x?.kind===kind?[[p.timeline[i].tick,p.timeline[i].x,x.h,x.frame??null,x.blocked,x.why??null,x.head??null]]:[])]));
}
(async()=>{
 const h=await start({test:true}),live=await start();
 try{
  assert.equal(sha(Buffer.from(await (await fetch(live.url+'/')).arrayBuffer())),sha(stock));
  const df=await fetch(live.url+'/low-route/frame?mode=clear&weapon=blade');
  assert.equal((await df.text()).includes('mountLowRouteAvatar'),false);
  const preview=await fetch(live.url+'/low-route/frame?mode=clear&weapon=blade&avatar=courier');
  assert.equal(preview.headers.get('Content-Security-Policy'),"sandbox allow-scripts; frame-ancestors 'self'");
  assert.match(await preview.text(),/mountLowRouteAvatar/);
  assert.equal((await fetch(live.url+'/low-route/frame?mode=clear&weapon=blade&avatar=unknown')).status,400);
  assert.equal((await fetch(live.url+'/low-route/avatar-poses.json')).status,404);
  const proof={};
  for(const [width,device] of widthModes){
   const Browser=await chromium.launch({headless:true});
   try{
   const optRun=await pair(Browser,h.url,width,device,true);
   const baseline=await pair(Browser,h.url,width,device,false);
   assert.deepEqual(optRun.timeline,baseline.timeline,'all gameplay snapshots must match default rendering exactly');
   const clear=renderEvidence(optRun);
   assert.ok(clear.low.some(row=>row[4]===true));
   assert.ok(clear.exit[0][1]>=210);
   proof[width]={device,clear,hashes:optRun.hashes,combat:{}};
   if(width===390){
    const a=await pair(Browser,h.url,width,device,true,{stall:true});
    const b=await pair(Browser,h.url,width,device,false,{stall:true});
    assert.deepEqual(a.timeline,b.timeline);
    proof[width].stall=a.stallEvidence;
   }
   for(const weapon of width===960?['blade','boostHammer','flamethrower']:['flamethrower']){
    const opts={weapon,strike:true};
    const withArt=await pair(Browser,h.url,width,device,true,opts);
    const withStock=await pair(Browser,h.url,width,device,false,opts);
    assert.deepEqual(withArt.timeline,withStock.timeline,'weapon action and terrain consequences unchanged');
    proof[width].combat[weapon]={
     hits:withArt.timeline.filter(s=>s.hit).length,flame:withArt.timeline.filter(s=>s.flame).length,
     stock:withArt.visual.filter(s=>s.kind==='stock').length,matchingState:true};
   }
   }finally{await Browser.close();}
  }
  const liveBrowser=await chromium.launch({headless:true});
  const user=await liveBrowser.newPage({viewport:{width:780,height:840}});
  try{
   await user.goto(live.url+opt);await user.locator('#play').click();
   const f=await (await user.locator('#arena iframe').elementHandle()).contentFrame();
   await f.locator('#hitButton').waitFor({state:'visible'});
   assert.equal(await f.evaluate(()=>typeof window.lowRouteProbe),'undefined','normal preview has no test hooks');
   await f.locator('#hitButton').focus();await user.keyboard.down('ArrowRight');
   await f.waitForFunction(()=>document.querySelector('#contextPreview').textContent.includes('低い通路へ'),null,{timeout:4000});
   await user.keyboard.press('KeyE');
   await f.waitForFunction(()=>document.querySelector('#lowPracticeStatus').value.includes('床 済'),null,{timeout:5000});
   await user.keyboard.up('ArrowRight');
  }finally{await liveBrowser.close();}
  console.log(JSON.stringify({proof,productionIndexIdentical:true,frameIsolation:denial},null,2));
 }finally{await live.close();await h.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
