const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness(),page=h.page,errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 const prepare=(playerX=155)=>run(`(()=>{
  expeditionInit();for(let x=90;x<220;x++){for(let y=65;y<112;y++)put(x,y,0);for(let y=112;y<H;y++)put(x,y,2,0);}rebuild();enemies=[enemies[0]];Object.assign(enemies[0],enemyKinds.scout,{kind:'scout'});
  const e=enemies[0];e.x=112;e.y=97;e.factionStance='neutral';
  p.x=${playerX};p.y=96;p.dir=-1;playerInv=playerStun=0;
 })()`);
 const wall=(top)=>run("for(let x=126;x<131;x++)for(let y="+top+";y<112;y++)put(x,y,4);rebuild()");
 const gap=(end)=>run("for(let x=126;x<"+end+";x++)for(let y=112;y<H;y++)put(x,y,0);rebuild()");
 const track=n=>run(`(()=>{
  const e=enemies[0];let min=e.y,max=e.y,hop=false,biggest=0,through=false;
  for(let i=0;i<${n};i++){
   const old=e.x;tick++;combatStep();
   min=Math.min(min,e.y);max=Math.max(max,e.y);biggest=Math.max(biggest,Math.abs(e.x-old));
   hop ||= !!e.terrainHop;through ||= enemyTerrain(e.x,e.y,e.w,e.h);
  }
  return {x:e.x,y:e.y,min,max,hop,biggest,through,mode:e.state,first:e.terrainProbeAt??null};
 })()`);
 try{
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;Math.random=()=>.4});
  await page.goto(h.url+'/?scene=adventure&terrain=classic&seed=10');
  await prepare();await wall(104);
  const over=await track(54);
  assert.ok(over.hop&&over.min<=88&&over.x>=133,JSON.stringify(over));
  assert.ok(over.biggest<=2&&!over.through,'the normal body solver carries the vault without phasing or teleporting');
  assert.equal(over.max,97);

  await prepare();await wall(109);
  const step=await track(54);
  assert.ok(!step.hop&&step.x>=133&&!step.through,'a small step still uses the established grounded movement');

  await prepare();await wall(76);
  const stuck=await track(90);
  assert.ok(!stuck.hop&&stuck.x<=118&&!stuck.through&&stuck.first>0,'tall obstacles safely stop the local search');
  // Run the game's material-cut operation across the exact obstructing
  // strip. The enemy chooses an open route when its real grid changes.
  const freed=await run(`(()=>{
   for(let x=126;x<131;x++)cutLine(x,94,x,111,2);
   rebuild();
   return !enemyTerrain(126,97,5,15);
  })()`);
  assert.equal(freed,true,'the cut opens the body-height route');
  const resumed=await track(60);
  assert.ok(!resumed.hop&&resumed.x>131&&!resumed.through,'opening the lane resumes normal walking');

  await prepare();await wall(104);
  await run("for(let x=110;x<131;x++)put(x,94,2);rebuild()");
  const ceiling=await track(70);
  assert.ok(!ceiling.hop&&ceiling.x<=118&&ceiling.min===97,'a low ceiling makes the same vault non-viable');

  await prepare();await gap(136);
  const short=await track(63);
  assert.ok(short.hop&&short.x>137&&short.y===97&&short.max===97&&!short.through,JSON.stringify(short));
  await prepare(200);await gap(176);
  const long=await track(120);
  assert.ok(!long.hop&&long.x<=118&&long.max===97&&!long.through,'an unsupported landing makes the enemy stop before the drop');

  await prepare();await wall(104);
  await run("Object.assign(enemies[0],enemyKinds.elite,{kind:'elite'})");
  const elite=await track(70);
  assert.ok(!elite.hop&&elite.x<=118,'the special elite keeps its own movement rules');

  await prepare();await wall(104);
  await run("for(let i=0;i<40&&!enemies[0].terrainHop;i++){tick++;combatStep()}");
  assert.equal(await run('!!enemies[0].terrainHop'),true);
  const before=await run('enemies[0].x');
  await run(`(()=>{
   const e=enemies[0],source={v:{kind:'sword',actorPower:1},origin:{x:e.x-2,y:e.y+4},dir:-1,hitOwners:new Set()};
   if(!hitEnemy(source,e,{x:e.x+2,y:e.y+4,speed:1.25,ux:-1,uy:0}))throw Error('legal interruption missed');
   tick++;combatStep();
  })()`);
  assert.equal(await run("enemies[0].state==='stun'&&!enemies[0].terrainHop&&enemies[0].x<="+before),true,
   'ordinary combat interruption cancels voluntary motion, not ballistic physics');
  assert.equal(await run('procgenClear()'),false);
  assert.deepEqual(errors,[]);
  console.log('PASS CBT-006: natural short step, verified vault/landing, physical cut reevaluation, blocked wall/ceiling and long drop, special and combat separation');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
