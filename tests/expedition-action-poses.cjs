'use strict';
const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
const capture=process.env.CAPTURE_PREFIX,baseline=!!process.env.SOURCE_REV;
(async()=>{
 const h=await harness(),p=await h.browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true}),errors=[];
 const run=code=>p.evaluate(code=>window.__test.run(code),code);
 p.on('pageerror',e=>errors.push(e.message));
 try{
  await p.addInitScript(()=>{Math.random=()=>.4;window.requestAnimationFrame=()=>0});
  await p.goto(h.url+'/?scene=adventure&terrain=classic&seed=10');
  await run(`(()=>{
   window.poseFixture=(base,dir=1,parry=false)=>{
    expeditionInit();profile.inventory=[{id:'motion-test',base,level:1,rarity:0,affixes:[]}];
    profile.equipped.weapon='motion-test';applyEquipment();cam=0;
    for(let x=55;x<175;x++){for(let y=40;y<112;y++)put(x,y,0);for(let y=112;y<H;y++)put(x,y,2,0);}rebuild();
    p.x=parry?73:dir>0?96:112;p.y=96;p.dir=dir;playerInv=playerStun=0;
    const e=enemies[0];enemies=[e];window.poseTarget=e;
    Object.assign(e,{x:parry?84:p.x+dir*18,y:112-e.h,hp:200,max:200,
      state:parry?'wind':'stun',timer:parry?2:180,stun:parry?0:180,attackDir:-dir,dir:-dir,vx:0,vy:0,remX:0,remY:0});
    refreshExpeditionContext();
   };
   window.poseView=()=>{
    cam=0;draw();const q=characterJoints(),s=activeSwing,raw=typeof characterJointsOriginal==='function'?characterJointsOriginal():q;
    const round=n=>Math.round(n*100)/100,local=k=>[round((q[k].x-p.x)*q.dir),round(q[k].y-p.y)];
    const point=posePoint(q.s,{lx:0,ly:0},q.pose,q.o);
    const tx=JSON.stringify(profile),left=stackStamp;characterJoints();characterJoints();
    return {
     tick,dir:q.dir,prep:s?.prepAge??null,prepCap:s?.prep??null,age:s?.age??null,recover:s?.recover??null,
     hit:!!s?.hit,backgroundHits:adventure.states.get(adventure.room).wall.size,counter:counterActive(),guard:adventure.parryUntil>tick,
     charge:chargeTicks,ground:grounded(),
     hp:battle.hp,target:poseTarget.hp,x:round(p.x),y:round(p.y),
     hand:[round(q.hand.x),round(q.hand.y)],follows:point.x===q.hand.x&&point.y===q.hand.y,
     held:JSON.stringify([q.pose,q.o])===JSON.stringify([raw.pose,raw.o])&&q.other.x===raw.other.x&&q.other.y===raw.other.y,
     appearance:JSON.stringify(profile)===tx&&left===stackStamp,
     body:[local('hip'),local('shoulder'),local('head'),local('front'),local('back')],
     visibleChange:JSON.stringify([q.head,q.shoulder,q.hip])!==JSON.stringify([raw.head,raw.shoulder,raw.hip])
    };
   };
   window.poseStep=(n,combatOnly=false)=>{
    const now=performance.now;let ms=0;performance.now=()=>++ms*.05;
    try{for(let i=0;i<n;i++){if(combatOnly){tick++;combatStep();}else sim();}}finally{performance.now=now}
    return poseView();
   };
  })()`);
  const captures=[];
  const shot=async(name)=>{if(capture&&!captures.includes(name)){captures.push(name);await p.screenshot({path:capture+'-'+name+'.png'});}};
  const attacks={};
  for(const [base,dir] of [['boostHammer',1],['blade',1],['boostHammer',-1]]){
   await run(`poseFixture('${base}',${dir})`);
   await p.keyboard.press('KeyF');
   const frames=[],label=base+(dir<0?'-left':'');
   for(let i=0;i<36;i++){
    const row=await run('poseStep(1)');
    frames.push(row);
    if(base==='blade'?row.age===2:row.prep===3&&row.age===0)await shot(label+'-wind');
    if(row.hit)await shot(label+'-hit');
    if(row.recover)await shot(label+'-recover');
   }
   assert.ok(frames.every(x=>x.backgroundHits===0),label+' ignores invisible backdrop tiles');
   assert.ok(frames.some(x=>x.hit&&x.target<200),label+' real hit');
   assert.ok(frames.some(x=>x.recover),label+' recovery');
   assert.ok(frames.every(x=>x.held&&x.follows&&x.appearance),label+' no frozen/shifted weapon hand or state mutation');
   assert.ok(frames.some(x=>x.dir===dir));
   if(!baseline)assert.ok(frames.filter(x=>x.visibleChange).length>3,label+' rig moves distinctly');
   attacks[label]=frames;
  }
  const wind=attacks.boostHammer.find(x=>x.prep===3&&x.age===0);
  const through=attacks.boostHammer.find(x=>x.hit);
  assert.ok(wind&&through&&wind.target===200,'no phantom hit in windup');
  if(!baseline){
   const blade=attacks.blade.find(x=>x.hit);
   assert.ok(through.body[0][1]>blade.body[0][1]+.65,'heavy strike visibly compresses more than blade');
   const braced=attacks.boostHammer.filter(x=>x.prep===x.prepCap&&x.prepCap>0&&!x.recover&&x.ground);
   assert.ok(braced.some(x=>Math.abs(x.body[3][1]-15.1)<.05&&Math.abs(x.body[4][1]-15.1)<.05),'boot soles stay on existing supports');
  }
  await run("poseFixture('boostHammer',1,true)");
  assert.equal(await run('shownContext.kind'),'defense');
  const hp=await run('battle.hp');
  await p.locator('#journeyAction').tap();
  const parry=[];
  for(let i=0;i<18;i++){
   const row=await run('poseStep(1,true)');
   parry.push(row);
   if(i===0)await shot('counter-guard');
   if(i===3)await shot('counter-return');
   if(i===8)await shot('counter-recover');
  }
  assert.ok(parry.some(x=>x.counter&&x.target<200));
  assert.ok(parry.every(x=>x.hp===hp&&x.held&&x.follows));
  assert.equal(parry.at(-1).counter,false);
  await run("poseFixture('boostHammer',1)");
  await p.keyboard.down('KeyF');
  let charged;
  try{
   for(let i=0;i<15;i++){
    const row=await run('poseStep(5)');
    if(row.charge>10){charged=row;break;}
   }
   if(charged)await shot('charge');
  }finally{await p.keyboard.up('KeyF');}
  assert.ok(charged?.charge>10,'real hold enters existing charge path');
  assert.ok(charged.held&&charged.follows&&charged.appearance);
  await p.emulateMedia({reducedMotion:'reduce'});
  await run("poseFixture('boostHammer',1)");
  await p.keyboard.press('KeyF');
  const reduced=await run('poseStep(4)');
  assert.ok(reduced.held&&reduced.follows&&reduced.target===200);
  // Existing ground checks prevent the visual brace from manufacturing
  // a grounded foot when the same attack is performed during a jump.
  await run("poseFixture('boostHammer',1)");
  await p.keyboard.press('Space');
  await run('poseStep(4)');
  await p.keyboard.press('KeyF');
  await run('poseStep(2)');
  const air=await run(`(()=>{
   const q=characterJoints(),raw=typeof characterJointsOriginal==='function'?characterJointsOriginal():q;
   return {air:!grounded(),same:q.front.x===raw.front.x&&q.front.y===raw.front.y&&q.back.x===raw.back.x&&q.back.y===raw.back.y};
  })()`);
  assert.deepEqual(air,{air:true,same:true});
  const ms=await run(`(()=>{for(let i=0;i<16;i++)draw();const ms=[];for(let j=0;j<5;j++){
   const start=performance.now();for(let i=0;i<24;i++)draw();ms.push((performance.now()-start)/24);
  }ms.sort((a,b)=>a-b);return ms[2]})()`);
  const contactSig=Object.fromEntries(Object.entries(attacks).map(([label,rows])=>[label,
   [rows.findIndex(x=>x.target<200),rows.findIndex(x=>x.recover),rows.at(-1).target,
    rows.find(x=>x.target<200).hand,rows.at(-1).x]]));
  assert.deepEqual(errors,[]);
  console.log('PASS expedition action posing',JSON.stringify({contactSig,
   counter:[parry.findIndex(x=>x.counter),parry.findIndex(x=>x.target<200),parry.at(-1).target],
   charge:charged.charge,readability:{wind:wind.body,through:through.body},ms}));
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
