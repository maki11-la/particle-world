const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness();const run=code=>h.page.evaluate(code=>window.__test.run(code),code);
 try{
  await h.page.goto(h.url+'/?scene=adventure&terrain=classic');
  await h.page.keyboard.press('f');await h.page.waitForTimeout(100);
  await run('gamePaused=true;strongFeel=true;window.heard=[];const real=playSound;playSound=(t,o)=>{heard.push(o);lastSoundAt=-1;return real(t,o)}');
  const sound=async w=>run(`heard=[];lastSoundAt=-1;swingSound(6,6,${w});heard[0]`);
  const light=await sound("'light'"),heavy=await sound("'heavy'"),plain=await sound('undefined');
  assert.ok(light.hz>heavy.hz&&light.len<heavy.len&&light.volume<heavy.volume,'light is higher, shorter, quieter');
  assert.ok(heavy.ring<light.ring&&heavy.tail<heavy.ring,'heavy rings low and falls');
  assert.deepEqual([plain.hz,plain.volume],[2600,.195],'other sounds unchanged');
  const pause=async args=>run(`hitPause=0;const e={hp:50};feelHit(e,e.hp,${args});hitPause`);
  assert.equal(await pause('false,1,false'),0,'light hit does not stop');
  assert.equal(await pause('false,1,true'),1,'heavy hit stops one tick');
  assert.equal(await pause('true,1'),1,'critical default stays heavy');
  // Real melee path: an ordinary swing is light, a finisher is heavy.
  const melee=finisher=>run(`(()=>{enemies=[{id:${finisher?2:1},kind:'guard',...enemyKinds.guard,x:120,y:78,max:300,hp:300,state:'approach',timer:30,vx:0,vy:0,remX:0,remY:0,dir:1,attackDir:1}];
   heard=[];lastSoundAt=-1;hitPause=0;const random0=random;random=()=>.999;const e=enemies[0],q={x:122,y:80,speed:1.25};
   const landed=hitEnemy({v:{kind:'sword',actorPower:10},finisher:${finisher},hitOwners:new Set(),origin:{x:122,y:80},dir:1},e,q);random=random0;
   return {landed,hitPause,hz:heard.map(o=>o.hz)}})()`);
  const a=await melee(false),b=await melee(true);
  assert.ok(a.landed&&b.landed);
  assert.deepEqual([a.hitPause,a.hz.includes(3400),b.hitPause,b.hz.includes(1100)],[0,true,1,true]);
  await h.page.waitForTimeout(600); // let earlier voices end; synthesis is capped
  const breaking=await run(`(()=>{const e=enemies[0]={...enemies[0],id:3,hp:300,state:'approach',posture:undefined};delete e.postureUntil;let n=0,r;
   while(!ExpeditionCombat.postureBroken(e,tick)&&n<20){heard=[];lastSoundAt=-1;hitPause=0;const random0=random;random=()=>.999;
    hitEnemy({v:{kind:'sword',actorPower:5},hitOwners:new Set(),origin:{x:122,y:80},dir:1},e,{x:122,y:80,speed:1.25});random=random0;n++;r={hitPause,hz:heard.map(o=>o.hz)}}
   return {...r,n,broken:ExpeditionCombat.postureBroken(e,tick)}})()`);
  assert.ok(breaking.broken&&breaking.n>1,'posture breaks after several light hits');
  assert.deepEqual([breaking.hitPause,breaking.hz.includes(1100)],[1,true],'the breaking hit is heavy');
  console.log('PASS hit weight: distinct light/heavy sound, pause only on heavy; feel on device unverified');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});