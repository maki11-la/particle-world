const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness(),errors=[];
 h.page.on('pageerror',e=>errors.push(e.message));
 const run=code=>h.page.evaluate(code=>window.__test.run(code),code);
 try{
  await h.page.goto(h.url+'/?scene=adventure');
  const fixture=`window.lightBench=()=>{
  const zone=expRoom().sprinkler,x=expRoomBase()+zone.x;
  // Props can cover the centre of the workbench. Find real exposed wood
  // inside the spray, independently of the manual interaction position.
  const bench=expRoom().objects.find(o=>o.type==='workbench');
  const {width,height}=Expedition.furniture[bench.type];
  const left=expRoomBase()+bench.x,y=112-height-(bench.raise||0);
  const fuel=Array.from({length:width},(_,k)=>left+k)
   .find(px=>Math.abs(px-x)<=zone.radius&&a[px+y*W]===4&&exposedFuel(px+y*W));
  if(fuel===undefined)throw Error('no exposed workbench wood in spray zone');
  const i=fuel+y*W;
  igniteAt(fuel,y);if(!burning.has(i))throw Error('exposed wood failed to ignite');
  return i;
  }`;
  await run(fixture);
  const result=await run(`(()=>{
   expeditionInit();gamePaused=true;expEnter('workshop');
   const zone=expRoom().sprinkler,x=expRoomBase()+zone.x,far=x-100+106*W;
   const i=window.lightBench();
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
  await run(fixture);
  const away=await run(`(()=>{
   expeditionInit();gamePaused=true;expEnter('workshop');
   window.lightBench();
   expeditionStep();
   expEnter('hall');
   const hallHeat=70+85*W;heat.set(hallHeat,.9);
   const notices=feel.notices.length;
   for(let i=0;i<80;i++){tick++;expeditionStep()}
   persistProfile();
   return [adventure.spray,burning.size,heat.get(hallHeat),steamFX.length,
    feel.notices.length-notices,enemies.some(e=>e.sprinklerStunned)];
  })()`);
  assert.deepEqual(away,[99,0,.9,0,0,false]);
  await h.page.reload();
  assert.deepEqual(await run(`(()=>{
   gamePaused=true;
   const before=adventure.spray;
   for(let i=0;i<before;i++){tick++;expeditionStep()}
   expEnter('workshop');
   return [before>0&&before<=99,adventure.spray,ExpeditionEnvironment.activate(adventure)];
  })()`),[true,0,false]);
  await run(fixture);
  assert.deepEqual(await run(`(()=>{
   expeditionInit();gamePaused=true;expEnter('workshop');
   window.lightBench();expeditionStep();expEnter('hall');
   for(let k=0;k<80;k++)sim();
   return [adventure.spray,burning.size];
  })()`),[99,0]);
  assert.deepEqual(errors,[]);
  console.log('PASS sprinkler: fire trigger, local cooling, grounded stun, empty tank, reset and manual use');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
