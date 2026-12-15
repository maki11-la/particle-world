'use strict';
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const E=require('../expedition.js');
const {harness}=require('./harness.cjs');
const baseline=process.env.SOURCE_REV,capture=process.env.CAPTURE_PREFIX;
const fixture=E.fresh();
fixture.inventory.push({id:'thermal-proof',base:'flamethrower',rarity:0,level:1,affixes:[]});
fixture.equipped.weapon='thermal-proof';
fixture.checkpoint={room:'workshop',hp:100,archiveOpen:true,rooms:[{id:'workshop',hp:[0,0,0],wall:[],drops:[]}]};
(async()=>{
 const h=await harness(),p=h.page,errors=[],run=code=>p.evaluate(code=>window.__test.run(code),code);
 p.on('pageerror',e=>errors.push(e.message));
 try{
  await p.setViewportSize({width:390,height:844});
  await p.addInitScript(f=>{
   Math.random=()=>.4;window.requestAnimationFrame=()=>0;
   if(!localStorage.getItem('particle-world-expedition-v1'))localStorage.setItem('particle-world-expedition-v1',JSON.stringify(f));
  },fixture);
  if(baseline){
   const body=execFileSync('git',['show',baseline+':expedition-environment.js'],{encoding:'utf8'});
   await p.route('**/expedition-environment.js?*',r=>r.fulfill({contentType:'text/javascript',body}));
  }
  await p.goto(h.url+'/?scene=adventure');
  await run(`p.x=expRoomBase()+125;p.y=112-p.h;p.dir=1;cam=expRoomBase()+22;
  setRangedAim(0);
  window.envState=()=>({spray:adventure.spray,air:flameAir.size,smoke:smokeFX.length,steam:steamFX.length,fire:burning.size,packets:adventure.flamePackets?.length||0});
  window.envFrames=n=>{const now=performance.now;let ms=0;performance.now=()=>++ms*.05;try{for(let k=0;k<n;k++)sim()}finally{performance.now=now;}return envState();};
  window.envView=()=>{cam=expRoomBase()+22;draw();return envState()};
  `);
  const frame=async name=>{await run('envView()');if(capture)await p.screenshot({path:capture+'-'+name+'.png'});};
  await frame('idle');
  await p.keyboard.down('KeyF');
  let before,active,covered;
  try{
   for(let i=0;i<45;i++){
    const state=await run('envFrames(2)');
    if(!before&&state.air>3&&state.packets>2){before=state;await frame('fire');}
    if(!active&&state.spray>0&&state.spray<162&&state.steam>0){active=state;await frame('spray');break;}
   }
  }finally{await p.keyboard.up('KeyF');}
  assert.ok(before?.air&&active?.spray,'actual weapon ignites bench and the sprinkler reacts: '+JSON.stringify({before,active,now:await run('envState()')}));
  await run('envFrames(220)');
  assert.equal((await run('envState()')).spray,0,'spray expires just as in the original run');
  // The Hall has no sprinkler. Put a real flame on the original wooden
  // crate so gas density can be observed independently of the spray.
  await run(`(()=>{
   expEnter('hall');p.x=128;p.dir=1;cam=41;
   const crate=expRoom().objects.find(o=>o.id==='hall.case');
   const x=crate.x,y=112-Expedition.furniture[crate.type].height;
   for(let dx=0;dx<6;dx++)if(get(x+dx,y)===4)igniteAt(x+dx,y);
   envFrames(34);cam=42;draw();
  })()`);
  assert.ok((await run('envState()')).smoke>0,'original crate smoke rises after ignition');
  if(capture)await p.screenshot({path:capture+'-smoke.png'});
  covered=await run(`(()=>{
   const state=()=>JSON.stringify([tick,rngState,adventure.spray,[...flameAir],[...burning],smokeFX,steamFX,adventure.waterDrops,profile]);
   const prev=state();draw();let smokePixels=null;
   if(typeof drawExpeditionSmoke==='function'){
    const width=V,height=H,byte=(i,data)=>data[i*4];
    const withSmoke=g.getImageData(0,0,width,height).data,drawSmoke=drawExpeditionSmoke;
    drawExpeditionSmoke=()=>{};try{draw()}finally{drawExpeditionSmoke=drawSmoke}
    const without=g.getImageData(0,0,width,height).data;
    let air=0,solid=0;
    for(let i=0;i<width*height;i++){
     if(byte(i,withSmoke)===byte(i,without)&&withSmoke[i*4+1]===without[i*4+1])continue;
     if(solidAt(cam+i%width,Math.floor(i/width)))solid++;else air++;
    }
    smokePixels={air,solid};draw();
   }
   return {same:state()===prev,smokePixels};
  })()`);
  assert.ok(covered.same,'rendering does not change the simulated weather or save');
  if(!baseline){
   assert.ok(covered.smokePixels.air>0,'visible smoke occupies real air');
   assert.equal(covered.smokePixels.solid,0,'smoke silhouette cannot paint over solid cover');
  }
  const ms=await run(`(()=>{const totals=[];for(let j=0;j<5;j++){
   const start=performance.now();for(let i=0;i<28;i++)draw();totals.push((performance.now()-start)/28)}
   totals.sort((a,b)=>a-b);return totals[2]})()`);
  assert.deepEqual(errors,[]);
  console.log('PASS live fire, sprinkler, restrained smoke and unchanged state '+JSON.stringify({before,active,covered,ms}));
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
