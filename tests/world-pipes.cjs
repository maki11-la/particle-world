const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
const M=require('../expedition.js');

// --- Node-side: state shape, validation, flow matrix, save round trip ---
assert.deepEqual(M.freshPipeState({id:'flood',restored:false}),
 {version:1,air:1,supplyOpen:true,ruptured:[],flood:1,leak:0});
assert.deepEqual(M.freshPipeState({id:'flood',restored:true}),
 {version:1,air:0,supplyOpen:true,ruptured:[],flood:0,leak:0});
assert.deepEqual(M.freshPipeState({id:'outage',restored:false}),
 {version:1,air:0,supplyOpen:true,ruptured:[],flood:0,leak:0});
assert.equal(M.pipeFlow({supplyOpen:true,air:1,ruptured:[]}),'none');
assert.equal(M.pipeFlow({supplyOpen:true,air:0,ruptured:[]}),'full');
assert.equal(M.pipeFlow({supplyOpen:true,air:0,ruptured:['drain']}),'weak');
assert.equal(M.pipeFlow({supplyOpen:false,air:0,ruptured:[]}),'none');
assert.equal(M.pipeFlow(null),'none');
{
 const w=M.fresh();
 assert.deepEqual(w.world.pipeState,{version:1,air:0,supplyOpen:true,ruptured:[],flood:0,leak:0});
 w.world.pipeState={version:1,air:0,supplyOpen:false,ruptured:['drain'],flood:.4,leak:.7};
 assert.deepEqual(M.readSave(JSON.stringify(w)).world.pipeState,w.world.pipeState);
 // A pre-pipe save (no pipeState field) loads with route-derived defaults.
 const old=M.fresh();delete old.world.pipeState;
 assert.deepEqual(M.readSave(JSON.stringify(old)).world.pipeState,
  {version:1,air:0,supplyOpen:true,ruptured:[],flood:0,leak:0});
 const oldFlood=M.fresh();delete oldFlood.world.pipeState;
 oldFlood.world.serviceRoute={id:'flood',restored:false};
 assert.deepEqual(M.readSave(JSON.stringify(oldFlood)).world.pipeState,
  {version:1,air:1,supplyOpen:true,ruptured:[],flood:1,leak:0});
 for(const bad of [
  {version:2,air:0,supplyOpen:true,ruptured:[],flood:0,leak:0},
  {version:1,air:1.5,supplyOpen:true,ruptured:[],flood:0,leak:0},
  {version:1,air:0,supplyOpen:1,ruptured:[],flood:0,leak:0},
  {version:1,air:0,supplyOpen:true,ruptured:['nope'],flood:0,leak:0},
  {version:1,air:0,supplyOpen:true,ruptured:['drain','drain'],flood:0,leak:0},
  {version:1,air:0,supplyOpen:true,ruptured:[],flood:-.1,leak:0}]){
  const r=M.fresh();r.world.pipeState=bad;
  assert.equal(M.readSave(JSON.stringify(r)),null,JSON.stringify(bad));
 }
 const net=M.pipeNetworkFor('flood');
 assert.equal(net.room,'workshop');
 assert.equal(M.pipeNetworkFor('outage'),null);
 assert.ok(net.edges.some(e=>e.id===net.apexEdge&&e.shape==='cap'));
}

(async()=>{
 const h=await harness(),page=h.page,errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 const press=()=>page.keyboard.press('KeyE');
 const state=()=>run(`(()=>({route:adventure.serviceRoute.id,restored:adventure.serviceRoute.restored,
  air:profile.world.pipeState.air,flood:profile.world.pipeState.flood,leak:profile.world.pipeState.leak,
  supplyOpen:profile.world.pipeState.supplyOpen,ruptured:profile.world.pipeState.ruptured.slice(),
  room:adventure.room}))()`);
 const cells=()=>run(`(()=>{const net=Expedition.pipeNetworks[0],base=expRoomBase(Expedition.map.allRooms.find(r=>r.id==='workshop'));
  let total=0,present=0;const seen=new Set();
  for(const e of net.edges)for(const [x,y,w,hh] of e.cells)for(let dy=0;dy<hh;dy++)for(let dx=0;dx<w;dx++){
   const i=base+x+dx+(y+dy)*W;if(seen.has(i))continue;seen.add(i);total++;if(cellMaterial(i)===6)present++;}
  return {total,present,ratio:present/total}})()`);
 const freshFloodRun=async()=>{
  // Seed via init script: a plain removeItem+reload loses to the game's
  // persist-on-hide during unload.
  await run(`sessionStorage.setItem('__wp_fresh','1');0`);
  await page.reload();
  await page.waitForFunction(()=>window.__test&&window.__test.run('!!adventure'));
  await run(`startNextExpedition();0`);
  assert.deepEqual(await state(),{route:'flood',restored:false,air:1,flood:1,leak:0,supplyOpen:true,ruptured:[],room:'hall'});
 };
 const enter=async(room,x)=>{await run(`expEnter('${room}',${x});for(const e of enemies)defeatEnemy(e);expeditionStep();0`)};
 const waitState=async(check,what)=>{
  for(let k=0;k<150;k++){const s=await state();if(check(s))return s;await page.waitForTimeout(100);}
  assert.fail(what+': '+JSON.stringify(await state()));
 };
 try{
  await page.addInitScript(()=>{
   const doctored=sessionStorage.getItem('__wp_save');
   if(doctored){
    sessionStorage.removeItem('__wp_save');
    for(const key of Object.keys(localStorage))if(key.startsWith('particle-world-'))localStorage.setItem(key,doctored);
   }
   if(sessionStorage.getItem('__wp_fresh')){
    sessionStorage.removeItem('__wp_fresh');
    for(const key of Object.keys(localStorage))if(key.startsWith('particle-world-'))localStorage.removeItem(key);
   }
  });
  await page.goto(h.url+'/?scene=adventure');
  await page.waitForFunction(()=>window.__test&&window.__test.run('!!adventure'));

  // --- Scenario A: initial flood, inspect, bleed valve, drainage ---
  await freshFloodRun();
  const c0=await cells();
  assert.ok(c0.ratio>.95,'pipe blueprint mostly present (rest is furniture overlap): '+JSON.stringify(c0));
  assert.equal(await run(`adventure.pipePresent`),true);
  await enter('trial',59);
  await press();
  assert.equal((await state()).room,'trial','flooded tunnel door must not let the player through');
  assert.match(await run(`battle.notice`),/浸水/);
  await enter('workshop',150);
  await run(`p.x=expRoomBase()+130;p.y=96;refreshExpeditionContext();0`);
  const label=await run(`shownContext&&shownContext.label`);
  assert.match(label,/エアロック/,'apex inspect label names the air lock');
  await press();
  assert.equal((await state()).air,0,'bleed valve clears the air lock');
  assert.match(await run(`battle.notice`),/空気抜き/);
  await waitState(s=>s.restored&&s.flood===0,'drainage restores the route');
  await enter('trial',59);
  await press();
  assert.equal((await state()).room,'ruin','drained tunnel door leads through');

  // --- Scenario B: knock the apex loose from the workbench ---
  await freshFloodRun();
  await enter('workshop',150);
  await run(`p.x=expRoomBase()+154;p.y=90;vy=0;0`);
  await page.waitForFunction(()=>window.__test.run('grounded()'));
  await page.keyboard.down('KeyW');
  await page.keyboard.press('KeyF');
  await page.waitForFunction(()=>window.__test.run('profile.world.pipeState.air===0'),{timeout:15000});
  await page.keyboard.up('KeyW');
  const afterHit=await state();
  assert.equal(afterHit.air,0,'a solid hit on the apex releases the trapped air');
  // In this engine a full swing is not a light tap: the wave keeps
  // fracturing the weakened span and the apex section tears out within
  // a second. Air escapes either way (damage-only knock or rupture),
  // which is the design's costly variant of the knock remedy.
  await waitState(s=>s.restored,'drainage after the knock restores the route');

  // --- Scenario C: pump at the control-room door (existing route in) ---
  await freshFloodRun();
  await enter('ruin',59);
  await press();
  const pumped=await state();
  assert.deepEqual([pumped.restored,pumped.air,pumped.flood],[true,0,0],'pump pressurizes the line and drains at once');
  await press();
  assert.equal((await state()).room,'trial','pump-restored door leads through');

  // --- Scenario D: rupture, leak, shutoff valve ---
  await freshFloodRun();
  await enter('workshop',150);
  // Smash a span of the fall leg out of existence. (A plain cut in a
  // floor-resting section leaves the severed piece lying in place,
  // which the presence scan correctly cannot tell from intact.)
  await run(`(()=>{const base=expRoomBase();for(let x=166;x<=168;x++)for(let y=95;y<=108;y++){const i=base+x+y*W;setCellMaterial(i,0);setCellOwner(i,0);setCellDamage(i,0);}rebuild();return 0})()`);
  await page.waitForFunction(()=>window.__test.run(`profile.world.pipeState.ruptured.includes('fall')`),{timeout:15000});
  await page.waitForFunction(()=>window.__test.run('profile.world.pipeState.leak>.25'),{timeout:15000});
  let dropsSeen=false;
  for(let k=0;k<20&&!dropsSeen;k++){
   dropsSeen=await run(`(adventure.waterDrops||[]).length>0`);
   if(!dropsSeen)await page.waitForTimeout(100);
  }
  assert.ok(dropsSeen,'a ruptured charged line spills water drops in the workshop');
  await run(`p.x=expRoomBase()+124;p.y=96;refreshExpeditionContext();0`);
  assert.equal(await run(`shownContext&&shownContext.pipePoint`),'supply');
  await press();
  assert.equal((await state()).supplyOpen,false,'supply valve closes');
  const leakAtClose=(await state()).leak;
  await page.waitForTimeout(1200);
  const leakAfter=(await state()).leak;
  assert.ok(leakAfter<leakAtClose,'closing the supply valve stops and recedes the leak: '+leakAtClose+' -> '+leakAfter);

  // --- Scenario E: save / reload keeps pipe and flood state ---
  await run(`persistProfile();0`);
  const before=await state();
  await page.reload();
  await page.waitForFunction(()=>window.__test&&window.__test.run('!!adventure'));
  const after=await state();
  assert.deepEqual(
   {air:after.air,flood:after.flood,supplyOpen:after.supplyOpen,restored:after.restored},
   {air:before.air,flood:before.flood,supplyOpen:before.supplyOpen,restored:before.restored},
   'pipe state survives reload');
  assert.ok(after.ruptured.includes('fall'),'the rupture survives reload');
  const c1=await cells();
  assert.ok(c1.present<c0.present,'the cut pipe stays cut after reload');
  // A pre-pipe save (field absent) loads with defaults and stays playable.
  // Built from a pristine profile so the check is about the save format,
  // not about the wrecked terrain above. Written via the init script:
  // the running game would otherwise persist its live state over a
  // doctored save before the reload.
  await run(`(()=>{const data=Expedition.fresh();data.world.serviceRoute={id:'flood',restored:false};delete data.world.pipeState;sessionStorage.setItem('__wp_save',JSON.stringify(data));return 0})()`);
  await page.reload();
  await page.waitForFunction(()=>window.__test&&window.__test.run('!!adventure'));
  const legacy=await state();
  assert.deepEqual([legacy.route,legacy.air,legacy.flood,legacy.supplyOpen],['flood',1,1,true],
   'pre-pipe save derives the flooded default state');

  // --- Scenario F: per-step cost, pipe room vs plain room ---
  await freshFloodRun();
  const bench=async room=>{
   await enter(room,room==='workshop'?150:100);
   return run(`(()=>{const t0=performance.now();for(let k=0;k<300;k++)expeditionStep();return (performance.now()-t0)/300})()`);
  };
  const hallMs=await bench('hall'),workshopMs=await bench('workshop');
  console.log(`STEP COST hall=${hallMs.toFixed(3)}ms workshop=${workshopMs.toFixed(3)}ms`);
  assert.ok(workshopMs<hallMs*2+.5,'pipe room step cost stays in the same band as a plain room');

  assert.deepEqual(errors,[]);
  console.log('PASS world-pipes: graph state machine, air lock (valve/knock/pump), rupture leak + shutoff, flood visuals state, save round trip, legacy save, step cost');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
