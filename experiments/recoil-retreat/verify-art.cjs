'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const {chromium}=require('playwright');
const {start}=require('./serve.cjs');

const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const provenance={repo:'599e14cbe8233d8e71cf9fe5a7b0c7cd6b3b5866',clip:hash(fs.readFileSync(path.join(__dirname,'brace-motion.json')))};
const shots=process.env.ART002_SHOTS;
if(shots)fs.mkdirSync(shots,{recursive:true});
const modes=[['supported','supported'],['stock','stock'],['loose','loose'],['wall','wall'],['air','supported'],['other','supported']];
const loc=f=>f.evaluate(()=>retreatProbe.read());
const advance=(f,n)=>f.evaluate(n=>retreatProbe.advance(n),n);
async function open(browser,url,name,mode,art){
 const p=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:1}),errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript(()=>{
  requestAnimationFrame=()=>1;Math.random=()=>.4;window.inputs=[];
  for(const evt of ['keydown','keyup','pointerdown','pointerup'])window.addEventListener(evt,e=>{
   if(e.code==='KeyF'||e.code==='Space'||e.target.closest?.('#hitButton'))inputs.push([evt,e.code||e.pointerType,e.isTrusted]);
  },true);
 });
 let frame=p.mainFrame();
 if(name==='other'){
  // The different gear is selected at fixture startup, never in the
  // production game or via altered attack handling.
  await p.goto(url+'/trial/frame?mode=supported&fixture=blade'+(art?'&art=1':''));
 }else{
  await p.goto(url+'/trial');
  assert.equal(await p.locator('#art').isChecked(),false,'each try starts with a real opt-in');
  if(art)await p.locator('#art').check();
  await p.locator('#mode').selectOption(mode);
  await p.locator('#play').tap();
  frame=await (await p.locator('iframe').elementHandle()).contentFrame();
 }
 await frame.waitForFunction(()=>!!window.retreatProbe,undefined,{polling:100,timeout:6000});
 assert.equal(await frame.locator('#game').isVisible(),true);
 return {p,frame,errors};
}

async function run(browser,url,name,mode,art){
 const {p,frame,errors}=await open(browser,url,name,mode,art);
 const result={snapshots:[],timeline:[]};
 try{
  await advance(frame,104);
  const ready=await loc(frame);
  assert.deepEqual([ready.x,ready.y,ready.on,ready.hp],[145,96,true,100]);
  assert.equal(ready.launcher==='boost',name!=='other');
  await frame.locator('#hitButton').focus();
  if(name==='air'){
   await p.keyboard.press('Space');
   await advance(frame,5);
   assert.equal((await loc(frame)).on,false);
  }
  await p.keyboard.press('KeyF');
  assert.notEqual((await loc(frame)).swing,null,'a trusted F starts the regular weapon, not animation data');
  const captures=name==='supported'?[['wind',3],['contact',3],['recoil',6]]:[['wind',3],['contact',3],['after',12]];
  const capture=async label=>{
   const rendered=await frame.evaluate(()=>retreatProbe.pixels());
   const physical=await frame.evaluate(()=>retreatProbe.physics());
   const state=await loc(frame);
   const area=await frame.locator('#game').boundingBox();
   assert.ok(area&&rendered.held,'the stock held tool was actually drawn');
   const image=await p.screenshot({clip:area,animations:'disabled'});
   if(shots&&name==='supported')fs.writeFileSync(path.join(shots,label+'-'+(art?'blender':'stock')+'.png'),image);
   result.snapshots.push({label,rendered,state,physicsHash:hash(JSON.stringify(physical)),imageHash:hash(image)});
  };
  for(const [label,n] of captures){
   result.timeline.push(...await advance(frame,n));
   await capture(label);
  }
  if(name==='supported'){
   let s=await loc(frame);
   for(let i=0;i<30&&!(s.on&&s.y>96);i++){
    s=(await advance(frame,1))[0];result.timeline.push(s);
   }
   assert.ok(s.on&&s.y===103,'lower ground is the measured stock result');
   await capture('landed');
   result.timeline.push(...await advance(frame,10));
   await capture('settled');
  }else{
   result.timeline.push(...await advance(frame,25));
   await capture('settled');
  }
  assert.deepEqual(errors,[]);
  assert.equal(await frame.evaluate(()=>retreatProbe.isolation().origin),'null');
  const inputs=await frame.evaluate(()=>window.inputs);
  assert.ok(inputs.some(e=>e[0]==='keydown'&&e[1]==='KeyF'&&e[2]));
  if(name==='air')assert.ok(inputs.some(e=>e[0]==='keydown'&&e[1]==='Space'&&e[2]));
  if(name!=='other')assert.deepEqual(await p.evaluate(()=>Object.entries(localStorage)),[]);
  return result;
 }finally{await p.close();}
}

(async()=>{
 const host=await start({test:true}),freshBrowser=()=>chromium.launch({headless:true,ignoreDefaultArgs:[
  '--disable-web-security','--disable-site-isolation-trials','--disable-features=AudioServiceOutOfProcess,IsolateOrigins,site-per-process'
 ]});
 const verdict={provenance,lanes:{}};
 try{
  const normal=await(await fetch(host.url+'/?art=1')).text();
  assert.equal(normal,fs.readFileSync(path.join(__dirname,'../../index.html'),'utf8'),'not even an opt-in query modifies the normal page');
  const select=process.env.ART002_CASES?.split(',');
  const lanes=select?modes.filter(([name])=>select.includes(name)):modes;
  assert.ok(lanes.length&&(!select||lanes.length===select.length));
  for(const [name,mode] of lanes){
   const compare=async art=>{
    const browser=await freshBrowser();
    try{return await run(browser,host.url,name,mode,art);}finally{await browser.close();}
   };
   const a=await compare(false),b=await compare(true);
   assert.deepEqual(a.timeline,b.timeline,name+': observed game state at every simulated tick');
   for(const [i,b0] of b.snapshots.entries()){
    const a0=a.snapshots[i],edited=name==='supported'&&['contact','recoil','landed'].includes(b0.label);
    assert.equal(a0.label,b0.label);
    assert.equal(a0.physicsHash,b0.physicsHash,name+': unchanged terrain, root/velocity, pins and footprint');
    assert.deepEqual(a0.rendered.held,b0.rendered.held,name+': identical actual drawHeldTool transform, hands, and pixels');
    if(edited)assert.notEqual(a0.imageHash,b0.imageHash,'rendered frame must visibly change: '+b0.label);
    else assert.equal(a0.imageHash,b0.imageHash,name+': exact stock rendering '+b0.label);
    if(edited){
     assert.equal(b0.rendered.motion.phase,b0.label);
     assert.equal(b0.rendered.motion.on,b0.state.on);
     if(b0.label==='landed')assert.deepEqual([b0.rendered.motion.landTick,b0.state.y,b0.rendered.motion.frame],[b0.state.tick,103,18]);
     if(b0.label==='contact')assert.equal(b0.rendered.motion.contactTick,b0.state.braced.tick);
    }else assert.equal(b0.rendered.motion.phase,'stock');
   }
   if(name==='supported'){
    assert.ok(b.timeline.some(s=>s.braced?.applied));
    assert.equal(b.timeline.at(-1).hp,100);
   }else assert.ok(b.snapshots.every(({rendered})=>rendered.motion.phase==='stock'));
   verdict.lanes[name]=b.snapshots.map(b0=>({label:b0.label,frame:b0.rendered.motion.phase,marker:b0.rendered.motion.frame??null,
    tick:b0.state.tick,x:b0.state.x,y:b0.state.y,grounded:b0.state.on,contact:b0.state.braced?.tick??null,held:b0.rendered.held.weapon,physicsHash:b0.physicsHash,imageHash:b0.imageHash}));
  }
  console.log(JSON.stringify(verdict,null,2));
 }finally{await host.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
