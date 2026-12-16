'use strict';
const assert=require('node:assert/strict'),{harness}=require('./harness.cjs');
const expected=(x,sign)=>[[x,94],[x,92],[x,90],[x,88],[x+2*sign,88],
 [x+4*sign,88],[x+6*sign,88],[x+7*sign,88]];

async function exercise(page,h,{manual=false}={}){
 const go=code=>page.evaluate(value=>__test.run(value),code);
 if(manual)await page.addInitScript(()=>{requestAnimationFrame=()=>1;});
 await page.goto(h.url+'/?scene=play-lab');
 const controls=page.getByText('実験・区画・武器を選ぶ',{exact:true});
 manual?await controls.click():await controls.tap();
 await page.locator('#playLabPreset').selectOption('ledge-mantle');
 const open=page.getByRole('button',{name:'実験を開く'});
 manual?await open.click():await open.tap();
 if(manual)await go('p.x=169;p.dir=-1;snapExpeditionView();refreshExpeditionContext()');
 const sign=manual?-1:1,x=manual?169:150;
 const edge=manual?168.5:157.5,corner={x:edge,y:104};
 assert.equal(await page.locator('#contextPreview').textContent(),'段差を越える');
 if(process.env.PW_MANTLE_BRIDGE_ONLY!=='1')
  assert.ok(await go("typeof ParkourVaultMotion?.sample==='function'"),'release must deliver a real authoring asset');
 await go(`(()=>{
  const old=sim;
  window.mantleTrace={frames:[],pressed:null};
  window.mantleSnap=()=>{
   const state=expeditionMantlePose(),q=characterJoints(),original=characterJointsOriginal();
   return {tick,xy:[p.x,p.y],grounded:grounded(),state,occupied:rectOccupied(p.x,p.y),
    art:typeof ParkourVaultMotion!=='undefined',hand:q.hand,stockHand:original.hand,
    other:q.other,hip:q.hip,stockHip:original.hip,
    footSolid:['front','back','frontKnee','backKnee','frontToe','backToe'].some(k=>
     q[k]&&solidAt(Math.floor(q[k].x),Math.floor(q[k].y)))};
  };
  sim=()=>{old();mantleTrace.frames.push(mantleSnap());};
  addEventListener('pointerdown',e=>{
   if(e.target.closest?.('#journeyAction'))mantleTrace.pressed={trusted:e.isTrusted,type:e.pointerType,xy:[p.x,p.y],tick};
  },true);
 })()`);
 if(manual){
  await page.keyboard.press('KeyE');
  assert.deepEqual((await go('mantleSnap()')).xy,[x,96],'context key schedules without moving');
  await go('for(let i=0;i<8;i++)sim()');
 }else{
  const context=page.locator('#journeyAction');
  await context.scrollIntoViewIfNeeded();
  const bounds=await context.boundingBox();
  assert.ok(bounds&&bounds.x>=0&&bounds.x+bounds.width<=390,'phone context button is reachable');
  await context.tap();
  await page.waitForFunction(()=>mantleTrace.frames.some(f=>f.xy[0]===157&&f.xy[1]===88&&!f.state));
 }
 const trace=await go('mantleTrace'),first=trace.frames.findIndex(f=>f.xy[1]===94),frames=trace.frames.slice(first,first+8);
 if(!manual)assert.deepEqual([trace.pressed.trusted,trace.pressed.type,trace.pressed.xy],[true,'touch',[x,96]]);
 assert.deepEqual(frames.map(f=>f.xy),expected(x,sign),'exact pre-existing accepted one-cell path, two cells per tick');
 assert.ok(frames.every(f=>!f.occupied),'no body passes through terrain');
 assert.deepEqual(frames.slice(0,-1).map(f=>f.state?.phase),['rise','rise','rise','cross','cross','cross','cross']);
 assert.ok(frames.slice(0,-1).every(f=>f.state.dir===sign&&f.state.anchor.x===edge&&f.state.anchor.y===104));
 assert.ok(frames.some(f=>f.state?.plant===1)&&frames[0].state.plant<.1&&frames[6].state.plant<.25,
  'reach, lock to the real top corner, then release');
 assert.ok(frames.at(-1).grounded&&!frames.at(-1).state,'no pose after safe landing');
 for(const f of frames){
  assert.deepEqual(f.hand,f.stockHand,'the held weapon never changes its real grip');
  if(f.art){
   assert.equal(f.footSolid,false,'rendered toes and knees stay outside ledge masonry');
   if(f.state?.plant===1)assert.deepEqual(f.other,corner,'free rendered palm exactly at actual support');
  }
 }
 if(frames.some(f=>f.art))
  assert.ok(frames.some(f=>f.state&&Math.hypot(f.hip.x-f.stockHip.x,f.hip.y-f.stockHip.y)>.5),'real sampled body differs from the old generic lift');
 console.log(JSON.stringify({mode:manual?'left-real-E':'right-trusted-touch',pressed:trace.pressed,
  art:frames[0].art,poses:frames.map(f=>({xy:f.xy,phase:f.state?.phase,t:f.state?.t,plant:f.state?.plant,other:f.other}))}));
 if(manual){
  await page.emulateMedia({reducedMotion:'reduce'});
  await go('p.x=169;p.y=96;p.dir=-1;vy=xrem=yrem=0;refreshExpeditionContext()');
  await page.keyboard.press('KeyE');await go('sim();sim();');
  assert.ok(await go('expeditionMantlePose()'),'new explicit press still starts with reduced motion');
  const quiet=await go('mantleSnap()');
  assert.deepEqual(quiet.hip,quiet.stockHip,'reduced motion skips the authored pose without changing traversal');
  await go('put(171,90,2,0);sim()');
  assert.equal(await go('expeditionMantlePose()'),null,'interposed real terrain ends the visual pose as well as the route');
  assert.equal(await go('rectOccupied(p.x,p.y)'),false,'no correction snap through new obstruction');
  await go('for(let i=0;i<35;i++)sim()');
  assert.deepEqual(await go('[p.x,p.y,grounded()]'),[169,96,true],'unmodified gravity returns to safe floor');
 }
}
(async()=>{
 const h=await harness(),errors=[];
 try{
  const mobile=await h.browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  for(const page of [mobile,h.page])page.on('pageerror',e=>errors.push(e.message));
  await exercise(mobile,h);
  await exercise(h.page,h,{manual:true});
  assert.deepEqual(errors,[]);
  console.log('PASS real right touch and left E mantle, planted hand state and original collision path');
 }finally{await h.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
