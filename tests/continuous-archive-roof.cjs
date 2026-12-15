const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
const M=require('../expedition.js');

const legacy=M.fresh(),home={room:'workshop',x:126,y:96};
const part={side:1,kind:'floor',material:'wood'};
const stored={id:'roof-old-keepsake',base:'charm',level:1,rarity:0,affixes:[]};
Object.assign(legacy.world,{home,parts:[part],storage:[stored]});
// A valid existing law scenario. Revoke only the relation to test a
// permission change in flight; production has no new political rule.
legacy.world.polity.owners.archive='maintenance';
legacy.checkpoint={room:'workshop',hp:100,rooms:[
 {id:'hall',hp:[0,0],wall:[],drops:[]},{id:'workshop',hp:[0,0,0],wall:[],drops:[]}
]};
assert.ok(M.readSave(JSON.stringify(legacy)));
(async()=>{
 const h=await harness(),page=h.page,errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 const key=code=>page.keyboard.press(code);
 const save=()=>run('Expedition.readSave(localStorage.getItem(saveKey))');
 const state=()=>run('roofState()');
 const frames=n=>run(`(()=>{
  const current=performance.now;let time=0;performance.now=()=>time+=.05;
  try{return Array.from({length:${n}},()=>{roofFrame(last+17);return roofState()})}
  finally{performance.now=current}
 })()`);
 async function walk(code,n){
  await page.keyboard.down(code);try{return await frames(n)}finally{await page.keyboard.up(code)}
 }
 const own=()=>run(`(()=>{
  const base=profile.world,body=intactBody(base.parts[0]);
  return [base.home,base.parts,base.storage,Array.from(body.cells).map(i=>a[i]),get(410,112)];
 })()`);
 const stock=()=>run(`(()=>{
  const supports=[611,612,613,627,628,629],beam=[];
  for(const x of supports)for(let y=76;y<=109;y++)beam.push(get(x,y));
  const gap=[];
  for(let x=614;x<=626;x++)for(let y=74;y<=76;y++)gap.push(get(x,y));
  return {beam,gap,anchors:supports.map(x=>groups.find(b=>b.id===owner[x+101*W])?.foundation?.length||0)};
 })()`);
 const seen=()=>run("expeditionMapInfo().areas.find(r=>r.name==='旧遺失物庫')");
 const latest=async n=>(await frames(n)).at(-1);
 async function stand(x){ // Fixture starting station, not path traversal.
  await run(`p.x=${x};p.y=96;p.dir=1;vy=xrem=yrem=0;adventure.moveTap=null;refreshExpeditionContext()`);
 }
 async function climb(){
  await stand(565);
  const ground=await state();
  assert.deepEqual([ground.room,ground.x,ground.y,ground.on,ground.context],['workshop',565,96,true,'jump']);
  await key('KeyE');
  const jump=await latest(10);
  assert.ok(!jump.on&&!jump.airJump&&jump.y<96&&jump.vy<0,JSON.stringify(jump));
  await key('KeyE');
  const double=await latest(6);
  assert.ok(double.airJump&&double.y<jump.y,'a second real context input gains enough roof clearance');
  const climb=await walk('KeyD',16);
  assert.ok(climb.some(p=>p.x>=574&&p.y+p.h<76),'the body actually clears the roof edge');
  const land=await latest(46);
  assert.deepEqual([land.room,land.x,land.y,land.on],['workshop',597,60,true],'the body stands on y76 without a lift');
 }
 async function explicit(x,want){
  await stand(x);await key('KeyE');
  assert.equal((await state()).room,want);
 }
 function continuous(path,from,to,falling=false){
  const i=path.findIndex(p=>p.room===to);
  assert.ok(i>0,JSON.stringify(path));
  const a=path[i-1],b=path[i];
  assert.equal(a.room,from);
  assert.ok(Math.abs(a.x-b.x)<=4&&Math.abs(a.y-b.y)<=5,JSON.stringify([a,b]));
  assert.ok(Math.abs(a.view-b.view)<34,'the shared view does not snap while the actor crosses the roof');
  assert.ok(!a.on&&!b.on);
  if(falling)assert.ok(a.vy>0&&b.vy>a.vy&&b.y>=a.y,'fall acceleration continues through region selection');
  return b;
 }

 try{
  await page.setViewportSize({width:390,height:844});
  await page.addInitScript(source=>{
   window.requestAnimationFrame=f=>(window.roofFrame=f,0);
   Math.random=()=>.4;
   if(location.search.includes('archiveRoofFixture'))localStorage.setItem('particle-world-expedition-v1',JSON.stringify(source));
  },legacy);
  await page.goto(h.url+'/?scene=adventure&archiveRoofFixture=1');
  // A later reload must use the emitted primary and not the seed.
  await page.evaluate(()=>history.replaceState(null,'','/?scene=adventure'));
  const hook=`window.roofState=()=>({room:adventure.room,x:p.x,y:p.y,h:p.h,on:grounded(),vy,view:expViewPixel,
   airJump:adventure.airJump,context:shownContext?.kind,attack:!!activeSwing&&activeSwing===window.roofSwing,
   attackAge:activeSwing?.age,shards:profile.shards,claimed:adventure.cacheTaken,open:adventure.archiveOpen,
   visible:adventure.states.has('archive')});`;
  await run(hook);
  const pillars=await stock();
  assert.ok(pillars.beam.every(m=>m===2)&&pillars.gap.every(m=>m===0)&&pillars.anchors.every(n=>n>0));
  // Persist an ordinary v1 damage delta alongside the preexisting privately
  // built floor. The roof probe does not cut or install anything in the exit.
  await run("put(410,112,0);persistProfile()");
  const oldTerrain=await save(),owned=[home,[part],[stored],Array(10).fill(4),0];
  assert.deepEqual(await own(),owned);
  assert.deepEqual([oldTerrain.world.terrain.version,oldTerrain.world.terrain.width,oldTerrain.world.terrain.height],[1,M.terrainWidth,M.terrainHeight]);
  assert.equal(oldTerrain.checkpoint.archiveOpen,false);
  await page.reload();await run(hook);
  assert.deepEqual(await own(),owned);
  assert.deepEqual(await stock(),pillars);

  await run(`window.roofPaints=[];const old=ExpeditionView.drawExpeditionBackdrop;
   ExpeditionView.drawExpeditionBackdrop=(...args)=>{roofPaints.push(args[1].id);return old(...args)}`);
  await climb();await walk('KeyD',3);await key('KeyE');
  const hidden=await walk('KeyD',19);
  assert.ok(hidden.every(p=>p.room==='workshop'&&p.x+7<=620));
  assert.equal(hidden.at(-1).x,613,'unknown section is not physically reachable even in the air');
  assert.equal(await run('traceProjectile(607,56,642,56).blocked'),true,'hidden optional terrain is not reachable by a clear roof shot');
  assert.equal(await seen(),undefined);
  assert.equal(await run("roofPaints.includes('archive')"),false,'the hidden area is not drawn through the roof view');
  assert.deepEqual([(await state()).visible,(await state()).shards,(await state()).claimed],[false,0,false]);
  assert.equal((await save()).checkpoint.rooms.some(r=>r.id==='archive'),false);

  // Unlock via the original Hall rear wall and real F attacks, not a new
  // jump gate flag, a direct room load, or a cache pickup.
  await explicit(383,'hall');
  for(let i=0;i<5&&!(await state()).open;i++){
   await stand(117);await key('KeyF');await frames(55);
  }
  assert.equal((await state()).open,true,'ordinary attacks expose the original concealed passage');
  const discovered=await save();
  assert.equal(discovered.checkpoint.archiveOpen,true);
  assert.equal(discovered.checkpoint.rooms.some(r=>r.id==='archive'),false);
  assert.deepEqual(await seen(),{name:'旧遺失物庫',visited:false});
  await explicit(73,'workshop');await climb();
  assert.match(await page.locator('#objective').textContent(),/屋根の隙間を跳ぶと旧遺失物庫へ/);

  // Current permissions can change while the physical body is straddling.
  await walk('KeyD',3);await key('KeyE');
  const edge=(await walk('KeyD',4)).at(-1);
  assert.ok(edge.room==='workshop'&&edge.x>613&&edge.x<620,JSON.stringify(edge));
  await run('profile.world.polity.relation=-30;adventure.moveTap=null');
  assert.equal(await run("visitorLaw('archive','enter')"),false);
  const refused=await walk('KeyD',4);
  assert.ok(refused.every(p=>p.room==='workshop'&&p.x===edge.x),'new authority stops a partially entered body');
  await walk('KeyA',7);
  assert.ok((await state()).x<edge.x,'the actor can always retreat out of the same opening');
  await latest(46);
  assert.equal(await seen(),undefined,'a currently forbidden, never visited room is not listed through the new edge');
  await run('profile.world.polity.relation=24;adventure.moveTap=null');
  let mark=await state();
  if(mark.x<602){
   // One held direction, not repeated taps (which correctly initiate a dash).
   await page.keyboard.down('KeyD');
   try{for(let n=0;n<10&&mark.x<602;n++)mark=await latest(1)}
   finally{await page.keyboard.up('KeyD')}
  }
  mark=await latest(3);
  assert.ok(mark.room==='workshop'&&mark.on&&mark.x>=602&&mark.x<=609,JSON.stringify(mark));

  await run(`window.roofWrites=[];const write=writeSave;
   writeSave=next=>{roofWrites.push(next.checkpoint?.room);return write(next)}`);
  await key('KeyE');
  const apex=await latest(24);
  assert.deepEqual([apex.room,apex.x],['workshop',mark.x],'jump in place before starting the falling crossing');
  await key('KeyF');await run('window.roofSwing=activeSwing');
  const path=await walk('KeyD',15),arrival=continuous(path,'workshop','archive',true);
  assert.ok(arrival.attack&&arrival.attackAge>0&&arrival.open,'the same real F attack continues during a falling crossing');
  assert.deepEqual(await run('roofWrites'),['archive']);
  assert.deepEqual(await seen(),{name:'旧遺失物庫',visited:true});
  assert.deepEqual([(await state()).shards,(await state()).claimed],[0,false],'discovery or physical entry never awards the cache');
  let standing=await latest(45);
  assert.ok(standing.room==='archive'&&standing.on&&standing.y===60&&standing.x>=627&&standing.x<662,JSON.stringify(standing));
  await key('KeyE');continuous(await walk('KeyA',24),'archive','workshop');
  assert.deepEqual(await run('roofWrites'),['archive','workshop']);
  assert.deepEqual(await stock(),pillars,'the traversal preserves both original pillar groups and empty roof gap');
  assert.deepEqual(await own(),owned);
  assert.equal((await save()).checkpoint.room,'workshop');

  // Enter again by the unchanged old secret passage, then confirm that the
  // old save/reload and emergency return do not depend on the new roof.
  await explicit(383,'hall');await explicit(132,'archive');
  await run('profile.world.polity.relation=-30;persistProfile()');
  await page.reload();await run(hook);
  assert.equal((await state()).room,'archive');
  assert.equal(await run("visitorLaw('workshop','enter')"),false);
  assert.deepEqual(await stock(),pillars);
  assert.deepEqual(await own(),owned);
  assert.equal(await run("expNearestDoor()?.to"),'hall');
  await key('KeyE');
  assert.equal((await state()).room,'hall','the original private exit is a safe fallback under changed policy');
  assert.equal((await save()).checkpoint.archiveOpen,true);
  assert.deepEqual([(await state()).shards,(await state()).claimed],[0,false]);

  await run('profile.world.polity.relation=24');
  await explicit(73,'workshop');await explicit(592,'factory');
  const factoryDoor=await state();
 assert.deepEqual([factoryDoor.room,factoryDoor.x,factoryDoor.y],['factory',955,96],
  'the original Workshop door keeps its exact Factory arrival, even once the roofs share a plane');
 assert.deepEqual(await run("expeditionPlane().regions.map(r=>r.id)"),['hall','workshop','archive','factory','lab','ruin']);
 assert.deepEqual(await run("expeditionPlane('trial').regions.map(r=>r.id)"),['trial',...M.frontierRooms.map(r=>r.id)],
  'the trial and newly generated frontier remain a separate plane from the original station');
  assert.deepEqual(await own(),owned);
  assert.deepEqual(errors,[]);
  console.log('PASS third-region roof: actual two-stage context climb from 1F, concealed then legal roof jumps both ways, falling attack, no early rewards, preserved v1 terrain, safe legacy portals');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
