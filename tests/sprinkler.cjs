const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness(),errors=[];
 h.page.on('pageerror',e=>errors.push(e.message));
 const run=code=>h.page.evaluate(code=>window.__test.run(code),code);
 try{
  await h.page.goto(h.url+'/?scene=adventure');
  const result=await run(`(()=>{
   expeditionInit();gamePaused=true;expEnter('workshop');
   const x=expRoomBase()+156, i=x+106*W,far=x-100+106*W;
   igniteAt(x,106);if(!burning.has(i))throw Error('fixture failed to ignite');
   heat.set(far,.9);
   const [near,air,away]=enemies;
   near.x=x-6;near.y=112-near.h;near.burnUntil=90;
   air.x=x;air.y=68;away.x=x+60;
   expeditionStep();const triggered=adventure.spray;
   for(let k=0;k<14;k++){tick++;expeditionStep();}
   draw();
   const check=[triggered,burning.has(i),heat.get(i),heat.get(far),near.state,air.state,away.state,near.burnUntil];
   for(let k=0;k<200;k++){tick++;expeditionStep();}
   p.x=x-3;p.y=96;expeditionInteract();persistProfile();
   return [...check,adventure.spray];
  })()`);
  assert.deepEqual(result,[179,false,.08,.9,'stun','approach','approach',0,0]);
  await h.page.reload();
  assert.deepEqual(await run('[adventure.room,adventure.spray]'),['workshop',0]);
  assert.equal(await run('expeditionInit();expEnter("workshop");p.x=expRoomBase()+153;expeditionInteract();adventure.spray'),180);
  assert.deepEqual(errors,[]);
  console.log('PASS sprinkler: fire trigger, local cooling, grounded stun, empty tank, reset and manual use');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
