const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
const M=require('../expedition.js');

function fixture(weapon=null,visited=true){
 const save=M.fresh();
 const rooms=[{id:'hall',hp:[0,0],wall:[],drops:[]}];
 if(visited)rooms.push({id:'workshop',hp:[1,0,0],wall:[],drops:[]});
 save.checkpoint={room:'hall',hp:100,rooms};
 if(weapon){save.inventory=[{id:'plane-weapon',base:weapon,rarity:0,level:1,affixes:[]}];save.equipped.weapon='plane-weapon'}
 assert.ok(M.readSave(JSON.stringify(save)));
 return save;
}
(async()=>{
 const h=await harness(),page=h.page,errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 const key=code=>page.keyboard.press(code);
 const stage=(x,target=null)=>run(`(()=>{
  p.x=${x};p.y=96;p.dir=1;vy=xrem=yrem=0;cam=46;snapExpeditionView();
  const t=adventure.states.get('workshop')?.enemies[0];
  if(t&&${target}!==null){t.x=${target};t.y=96}
  refreshExpeditionContext();
 })()`);
 const frames=n=>run(`(()=>{
  const out=[],native=performance.now;let clock=0;performance.now=()=>clock+=.05;
  try{for(let i=0;i<${n};i++){
   planeFrame(last+17);
   out.push({room:adventure.room,x:p.x,y:p.y,view:expViewPixel,
    sameSwing:!!activeSwing&&activeSwing===window.testSwing,age:activeSwing?.age,
    left:!!keys.left,right:!!keys.right,air:adventure.airJump,round:gameRockets[0]?.x});
  }}finally{performance.now=native}
  return out;
 })()`);
 const walk=async(code,n)=>{await page.keyboard.down(code);try{return await frames(n)}finally{await page.keyboard.up(code)}};
 const room=()=>run('adventure.room');
 const durable=()=>run('Expedition.readSave(localStorage.getItem(saveKey))');
 const start=async(name=null)=>page.goto(h.url+'/?scene=adventure'+(name?'&planeFixture='+name:''));
 try{
  await page.setViewportSize({width:390,height:844});
  await page.addInitScript(saves=>{
   window.requestAnimationFrame=f=>(window.planeFrame=f,0);
   Math.random=()=>.4;
   const name=new URLSearchParams(location.search).get('planeFixture');
   if(Object.hasOwn(saves,name))localStorage.setItem('particle-world-expedition-v1',JSON.stringify(saves[name]));
  },{blade:fixture(),harpoon:fixture('harpoon'),unvisited:fixture(null,false)});

  await start('blade');
  assert.deepEqual(await run(`['hall','workshop','archive','factory'].map(id=>
   [id,expeditionPlane(id).regions.map(r=>r.id),expeditionRegions.get(id).lo])`),
   [['hall',['hall','workshop'],0],['workshop',['hall','workshop'],310],['archive',['archive'],620],['factory',['factory','lab','ruin'],930]]);
  await stage(307,353);
  const initial=await durable();
  assert.equal(initial.checkpoint.room,'hall');
  await run(`window.crossWrites=[];const nativeWrite=writeSave;
   writeSave=next=>{crossWrites.push(next.checkpoint?.room);return nativeWrite(next)}`);
  await key('KeyF');
  assert.equal(await run('window.testSwing=activeSwing;!!testSwing'),true);
  const crossed=await walk('KeyD',8),first=crossed.findIndex(s=>s.room==='workshop');
  assert.ok(first>0,'one real movement input crosses the boundary');
  const prior=crossed[first-1],after=crossed[first];
  assert.ok(prior.sameSwing&&after.sameSwing&&after.age>prior.age,'the exact live attack survives, instead of replaying or cancelling');
  assert.ok(after.right&&after.x>=310&&after.x-prior.x<=3&&after.y===96,'same velocity and geometry; no room teleport or new keydown');
  assert.ok(Math.abs(after.view-prior.view)<30,'the visible camera does not snap during the crossing');
  assert.deepEqual(await run('crossWrites'),['workshop']);
  const afterCross=await durable();
  assert.equal(afterCross.checkpoint.room,'workshop');
  assert.deepEqual(afterCross.checkpoint.rooms.map(r=>[r.id,r.hp,r.spawnIds]),
   initial.checkpoint.rooms.map(r=>[r.id,r.hp,r.spawnIds]));
  assert.equal(afterCross.world.terrain?.width??M.terrainWidth,M.terrainWidth,'v1 raster expands without moving old XY positions');
  await start();
  assert.equal(await room(),'workshop','normal reload uses the established room checkpoint');

  // At the actual seam, the nearby material solver also uses the plane.
  // A small real moving body is a controlled terrain fixture, not a draw.
  await start('unvisited');
  await stage(295);
  await run(`(()=>{
   const id=groups.reduce((n,b)=>Math.max(n,b.id),0)+1;
   for(let x=306;x<309;x++)for(let y=102;y<105;y++)put(x,y,4,id);
   rebuild();
   const body=groups.find(b=>b.cells.includes(306+102*W));body.vx=3.2;
   window.seamBody=body.id;
  })()`);
  await frames(12);
  assert.equal(await run('groups.some(b=>b.id===seamBody&&b.cells.some(i=>i%W>=310))'),true);
  assert.equal(await room(),'hall','the rigid body crossed without an artificial visit');

  // Visited combat target across the physical border. The shooter never
  // enters the target room in this part, and attribution must still be local.
  await start('blade');
  await stage(306,352);
  assert.deepEqual(await run('drawWithCamera(1,0);[...g.getImageData(354-expViewPixel,102,1,1).data]'),
   [179,109,66,255],'a visible same-plane target is painted before the player enters its region');
  await run('for(let y=97;y<109;y++)put(335,y,6,0)');
  assert.deepEqual(await run('let hit=traceProjectile(308,102,354,102);[hit.x,!!hit.e]'),[335,false]);
  await run('for(let y=97;y<109;y++)put(335,y,0,0)');
  assert.equal(await run('traceProjectile(308,102,354,102).e.spawnId'),'workshop.west');
  await key('KeyG');
  await frames(9);
  assert.equal(await room(),'hall');
  let shot=await durable();
  const shotHall=shot.checkpoint.rooms.find(r=>r.id==='hall'),shotWorkshop=shot.checkpoint.rooms.find(r=>r.id==='workshop');
  assert.equal(shot.xp,1);
  assert.deepEqual(shotHall.drops,[],'off-room reward must never be filed under the shooter’s room');
  assert.deepEqual(shotWorkshop.hp,[0,0,0]);
  assert.equal(shotWorkshop.drops.length,1);
  assert.equal(await run('adventure.states.get("workshop").cleared'),true);
  const dropId=shotWorkshop.drops[0].item.id;
  await frames(28);await key('KeyG');await frames(7);
  assert.equal((await durable()).xp,1,'a second shot cannot award the same kill');
  await start();
  assert.equal(await room(),'hall');
  assert.deepEqual(await run("[profile.xp,adventure.states.get('workshop').cleared,adventure.states.get('workshop').drops[0].item.id]"),[1,true,dropId]);
  await stage(309);
  await walk('KeyD',5);
  assert.equal(await room(),'workshop');
  assert.deepEqual(await run('[profile.xp,enemies.some(e=>e.hp>0),adventure.drops[0].item.id]'),[1,false,dropId]);

  await start('unvisited');
  await stage(306);
  await key('KeyG');await frames(9);
  assert.deepEqual(await run("[adventure.states.has('workshop'),profile.xp,adventure.room]"),[false,0,'hall']);
  assert.equal((await durable()).checkpoint.rooms.length,1,'a shot does not fabricate a visit or populate checkpoint actor slots');
  assert.equal(await run('traceProjectile(609,60,633,60).blocked'),true,'the next packed strip is a separate physical plane');

  // The original harpoon is a true time-of-flight projectile. Preserve it
  // across the logical seam, then still clear it through an explicit door.
  await start('harpoon');
  await stage(309,429);
  await key('KeyG');
  const launched=await run('window.testRound=gameRockets[0];[testRound.room,testRound.x]');
  assert.equal(launched[0],'hall');
  const flight=await walk('KeyD',3);
  assert.equal(flight[0].room,'workshop');
  assert.ok(flight[0].round>launched[1]&&flight.at(-1).round>flight[0].round);
  assert.equal(await run('gameRockets[0]===testRound'),true);
  await run("p.x=expRoomBase()+282;p.y=96;p.dir=1;refreshExpeditionContext()");
  assert.equal(await run('shownContext.door.to'),'factory');
  await key('KeyE');
  assert.equal(await room(),'factory');
  assert.equal(await run('gameRockets.length'),0,'separate-plane portals still clear old transient projectiles');
  assert.equal((await durable()).checkpoint.room,'factory');
  assert.deepEqual(errors,[]);
  console.log('PASS MAP-017 runtime slice: real no-reset melee and harpoon crossing, visited cross-region attribution by owning region, reload, no fabricated visit, separate entrance');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
