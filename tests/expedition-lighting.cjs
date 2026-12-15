'use strict';
const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness(),p=h.page,run=code=>p.evaluate(code=>window.__test.run(code),code),errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 try{
  await p.setViewportSize(process.env.DESKTOP?{width:1280,height:800}:{width:390,height:844});
  await p.addInitScript(()=>{Math.random=()=>.4;window.requestAnimationFrame=()=>0});
  await p.goto(h.url+'/?scene=adventure');
  await run('p.x=8;p.dir=1;cam=0;draw()');
  await run(`window.measureLights=()=>{
   const shader=ExpeditionView.drawOccludedLights,stat=()=>[tick,rngState,stackStamp,JSON.stringify(profile),p.x,p.y];
   const prior=JSON.stringify(stat());let probes=0;
   ExpeditionView.drawOccludedLights=(ctx,key,lights,cam,stamp,occludes,reduced)=>
    shader(ctx,key,lights.filter(l=>l.kind==='ceiling'),cam,stamp,(...p)=>{probes++;return occludes(...p)},reduced);
   const read=()=>[...g.getImageData(29,74,10,21).data];
   try{
    draw();const lit=read(),firstProbes=probes;
    draw();const cache=probes-firstProbes;
    ExpeditionView.drawOccludedLights=()=>{};
    draw();const base=read();
    const gains=base.filter((_,i)=>i%4===0).map((v,i)=>lit[i*4]-v);
    return {max:Math.max(...gains),mean:gains.reduce((a,b)=>a+b,0)/gains.length,cache,probes,roof:!!get(33,62),unchanged:JSON.stringify(stat())===prior};
   }finally{ExpeditionView.drawOccludedLights=shader;draw();}
  }`);
  const blocked=await run('measureLights()');
  if(process.env.CAPTURE_PREFIX)await p.screenshot({path:process.env.CAPTURE_PREFIX+'-blocked.png'});
  for(let i=0;i<12;i++)await p.keyboard.press('KeyZ');
  for(let i=0;i<12;i++){
   // Test holds position after recoil; normal shots alone remove the roof.
   await run('p.x=8;p.dir=1;vy=recoil=xrem=yrem=0');
   await p.keyboard.press('KeyG');
   await run('(()=>{const now=performance.now;let clock=0;performance.now=()=>++clock*.05;try{for(let k=0;k<24;k++)sim()}finally{performance.now=now}})()');
  }
  const clear=await run('measureLights()');
  if(process.env.CAPTURE_PREFIX)await p.screenshot({path:process.env.CAPTURE_PREFIX+'-opened.png'});
  assert.ok(blocked.roof&&!clear.roof,'regular gunblade shots open the actual hall roof');
  assert.ok(blocked.unchanged&&clear.unchanged,'drawing changes neither save, time nor geometry stamp');
  assert.ok(blocked.mean<2,'solid roof casts a shadow on the real scene: '+JSON.stringify(blocked));
  assert.ok(clear.mean>blocked.mean+.65&&clear.max>blocked.max+12,'breaking the cover admits light in the actual canvas: '+JSON.stringify(clear));
  assert.equal(clear.cache,0,'same-frame draw reuses all occlusion polygons');
  assert.ok(clear.probes<=13000,'bounded ceiling visibility sampling');
  const flame=await run(`(()=>{
   expEnter('workshop');
   const x=expRoomBase()+146,y=106;put(x,y,4,0);igniteAt(x,y);
   const drawLights=ExpeditionView.drawOccludedLights;let count=0;
   ExpeditionView.drawOccludedLights=(...args)=>{count=args[2].filter(l=>l.kind==='flame').length;return drawLights(...args)};
   try{draw();return {count,burning:burning.has(x+y*W)}}finally{ExpeditionView.drawOccludedLights=drawLights;}
  })()`);
  assert.deepEqual(flame,{count:1,burning:true});
  assert.deepEqual(errors,[]);
  console.log('PASS expedition lighting',JSON.stringify({blocked,clear}));
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
