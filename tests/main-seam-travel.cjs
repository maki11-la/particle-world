const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness(),page=h.page,errors=[];
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 page.on('pageerror',e=>errors.push(e.message));
 const stand=(x)=>run(`p.x=${x};p.y=96;vy=yrem=xrem=recoil=dash=0;playerInv=playerStun=0`);
 const frames=n=>run(`(()=>{
  const result=[];for(let i=0;i<${n};i++){frameSeam(last+17);result.push([adventure.room,p.x,p.y,expViewPixel,dash]);}
  return result;
 })()`);
 async function walk(key,n){
  await page.keyboard.down(key);try{return await frames(n)}finally{await page.keyboard.up(key)}
 }
 const location=()=>run('[adventure.room,p.x,p.y]');
 try{
  await page.addInitScript(()=>{window.requestAnimationFrame=fn=>{window.frameSeam=fn;return 1};Math.random=()=>.4});
  await page.setViewportSize({width:390,height:844});await page.goto(h.url+'/?scene=adventure');
  await stand(281);
  await run(`(()=>{
   cam=46;snapExpeditionView();
   for(const e of enemies)e.x=100;
   const [scout]=enemies;scout.hp=21;
   adventure.states.get('hall').wall.set('11:4',1);
   adventure.states.get('hall').survey=1;
   adventure.shortcutOpen=true;adventure.archiveOpen=true;
   window.seamWrites=[];window.seamPaints=new Set();
   const write=writeSave,paint=ExpeditionView.drawExpeditionBackdrop;
   writeSave=next=>{seamWrites.push(next.checkpoint?.room);return write(next)};
   ExpeditionView.drawExpeditionBackdrop=(ctx,room,...args)=>{seamPaints.add(room.id);return paint(ctx,room,...args)};
  })()`);
  const east=await walk('KeyD',31),west=await walk('KeyA',31);
  assert.equal(east.at(-1)[0],'workshop');assert.equal(west.at(-1)[0],'hall');
  const firstEast=east.find(row=>row[0]==='workshop');
  const firstWest=west.find(row=>row[0]==='hall');
  assert.ok(firstEast[1]>=310&&firstEast[1]<=312);
  assert.ok(firstWest[1]+7<=310&&firstWest[1]+7>=308);
  assert.ok([...east,...west].every(row=>row[2]===96));
  for(const path of [east,west])for(let i=1;i<path.length;i++){
   assert.ok(Math.abs(path[i][1]-path[i-1][1])<=4,'no coordinate teleport on foot');
   assert.ok(Math.abs(path[i][3]-path[i-1][3])<30,'the canvas scroll does not snap between regions');
  }
  assert.deepEqual(await run('seamWrites.slice()'),['workshop','hall'],'exactly one checkpoint per completed crossing');
  assert.deepEqual(await run('[...seamPaints].sort()'),['hall','workshop'],'both backgrounds are composited across the seam');
  const rooms=await run(`(()=>{
   const {checkpoint,world}=Expedition.readSave(localStorage.getItem(saveKey));
   const hall=checkpoint.rooms.find(r=>r.id==='hall'),shop=checkpoint.rooms.find(r=>r.id==='workshop');
   return [checkpoint.room,hall.hp[0],hall.spawnIds[0],hall.survey,shop.survey,
    hall.wall,checkpoint.archiveOpen,checkpoint.shortcutOpen,W,world.polity.owners,world.clock.regions.every(r=>r.waterAt<=world.clock.ticks),
    [301,302,303,317,318,319].every(x=>owner[x+91*W]===0&&a[x+91*W]===6)];
  })()`);
  assert.equal(rooms[0],'hall');assert.deepEqual(rooms.slice(1,3),[21,'hall.west']);
  assert.ok((rooms[3]&1)&&(rooms[3]&512));assert.ok(rooms[4]&1);
  assert.deepEqual(rooms.slice(5,9),[[['11:4',1]],true,true,require('../expedition.js').terrainWidth]);
  assert.equal(rooms[9].hall,'station');assert.equal(rooms[9].workshop,'maintenance');
  assert.deepEqual(rooms.slice(10),[true,true]);

  async function dashAcross(key,from,want){
   await stand(from);await run('adventure.moveTap=null');
   await page.keyboard.press(key);
   await page.keyboard.down(key);
   try{
    assert.ok(await run('dash>0'),'double tap activates the existing dash');
    const samples=await frames(7),newRoom=samples.find(row=>row[0]===want);
    assert.ok(newRoom&&newRoom[4]>0,'dash keeps its remaining duration at the seam');
    assert.ok(Math.abs(newRoom[1]-from)<=24,'no dash teleport or reload');
   }finally{await page.keyboard.up(key)}
  }
  await dashAcross('KeyD',301,'workshop');
  await frames(23); // keep the real dash cooldown between directions
  await dashAcross('KeyA',316,'hall');
  assert.deepEqual(await run('seamWrites.slice()'),['workshop','hall','workshop','hall']);

  await run('profile.world.polity.relation=-30');await stand(299);
  await walk('KeyD',22);
  assert.deepEqual(await location(),['hall',303,96],'the player cannot enter disallowed territory even by the walking link');
  assert.equal(await run("adventure.states.get('workshop').enemies[0].spawnId"),'workshop.west');
  await run("expEnter('workshop');for(const e of enemies)e.x=470");await stand(326);await walk('KeyA',23);
  assert.equal((await location())[0],'hall','legal retreat remains possible in the other direction');
  await run('profile.world.polity.relation=24');
  await stand(301);await run('adventure.moveTap=null');await walk('KeyD',2);
  const straddled=await location();
  assert.ok(straddled[0]==='hall'&&straddled[1]>303&&straddled[1]<310);
  await run('profile.world.polity.relation=-30;adventure.moveTap=null');
  await walk('KeyD',8);assert.deepEqual(await location(),straddled,'revoked permission prevents completing a partial crossing');
  await walk('KeyA',5);assert.ok((await location())[1]<straddled[1],'revocation never traps a straddling player');
  await run('profile.world.polity.relation=24');

  await run(`(()=>{
   p.x=309;p.y=94;adventure.airJump=true;adventure.parryReady=tick+17;
   if(!tryMoveGrid(1,0))throw Error('no airborne seam');
  })()`);
  assert.deepEqual(await run('[adventure.room,adventure.airJump,adventure.parryReady-tick]'),['workshop',true,17],
   'crossing does not grant another air jump or reset the active defense recharge');
  await run("expEnter('hall')");
  assert.deepEqual(await run('[adventure.airJump,adventure.parryReady]'),[false,0],'the explicit door retains its reset');

  // MOVE-001 can ascend onto the current room's leading ledge, but not
  // treat an out-of-room landing or a denied border as a climb path.
  await run(`(()=>{
   // Give the synthetic ledge headroom without changing the production
   // canopy geometry whose destruction is tested below.
   window.saveSeamFixture=captureTerrain();
   for(const b of groups.filter(b=>b.foundation?.some(i=>[301+90*W,317+90*W].includes(i))))
    for(const i of b.cells)put(i%W,Math.floor(i/W),0);
   for(const x of [301,302,303,317,318,319])put(x,91,0);
   for(const e of enemies){e.state='recover';e.timer=999;}
   profile.world.polity.relation=-30;
   for(let x=303;x<319;x++)for(let y=104;y<112;y++)put(x,y,2,0);
   rebuild();adventure.moveTap=null;
  })()`);
  await stand(296);await run('p.dir=1;refreshExpeditionContext()');
  assert.equal(await run('shownContext.kind'),'ledge');
  await page.keyboard.press('KeyE');await frames(12);
  assert.deepEqual(await location(),['hall',303,88],'the supported ledge fits on this side of the border');
  await walk('KeyD',12);
  assert.deepEqual(await location(),['hall',303,88],'climbing a lip cannot bypass the jurisdiction check');
  await stand(296);await run('p.dir=1;refreshExpeditionContext()');
  await page.keyboard.press('KeyE');await frames(2);
  await run(`for(let x=303;x<319;x++)for(let y=104;y<112;y++)put(x,y,0);rebuild()`);
  await frames(24);
  assert.deepEqual(await location(),['hall',296,96],'a ledge losing its footing near the seam cannot move the player over the border');
  await run('profile.world.polity.relation=24;adventure.moveTap=null;restoreTerrain(saveSeamFixture,saveSeamFixture)');

  await stand(275);
  const soundMount=await run(`(()=>{
   for(const e of enemies){e.state='recover';e.timer=999;}
   for(let i=0;i<400;i++)sim();
   return [301,302,303,317,318,319].every(x=>a[x+91*W]===6&&owner[x+91*W]===0)&&
    groups.some(b=>b.foundation?.includes(301+90*W))&&groups.some(b=>b.foundation?.includes(317+90*W));
  })()`);
  assert.equal(soundMount,true,'normally loaded steel mounts and frames do not collapse on their own');

  // Sever the actual original rear-plane mount, wait for the unsupported
  // frame to fall into the lane, then verify the legacy door is still usable.
  await stand(271);
  assert.equal(await run("groups.some(b=>b.foundation?.includes(301+90*W))"),true);
  await run('cutLine(301,91,303,91,1)');await frames(32);
  assert.equal(await run("groups.some(b=>b.foundation?.includes(301+90*W))"),false,'there is no floating anchor after support removal');
  assert.ok(await run("groups.some(b=>!b.foundation?.length&&b.cells.some(i=>i%W>=288&&i%W<=310&&Math.floor(i/W)>=96&&Math.floor(i/W)<112))"),'fallen material really occupies the passage');
  await stand(281);await walk('KeyD',34);
  assert.equal((await location())[0],'hall','the movement hook does not push through a collapsed solid frame');
  await stand(73);await run('p.dir=1;refreshExpeditionContext()');await page.keyboard.press('KeyE');
  assert.equal((await location())[0],'workshop','the existing explicit door remains a fallback');

  // A v1 save can still contain the pre-opening pillar and unrelated damage.
  await run(`(()=>{
   profile.world.terrain=null;expeditionInit();const x=301;
   const id=owner[x+89*W];
   for(let xx=x;xx<x+3;xx++)for(let y=91;y<112;y++)put(xx,y,2,id);
   rebuild();const b=groups.find(b=>b.id===owner[x+101*W]);b.foundation=[x+111*W,x+1+111*W,x+2+111*W];
   put(233,112,0);persistProfile();
  })()`);
  await page.reload();
  assert.deepEqual(await run("[adventure.room,a[301+103*W],a[233+112*W],profile.world.terrain.version,W]"),['hall',2,0,1,require('../expedition.js').terrainWidth]);
  await stand(281);await walk('KeyD',27);
  assert.equal((await location())[0],'hall','loading does not erase an old structural obstruction to make a shortcut');
  await stand(73);await run('p.dir=1;refreshExpeditionContext()');await page.keyboard.press('KeyE');
  assert.equal((await location())[0],'workshop','old saved terrain still supports door travel');
  await page.reload();
  assert.deepEqual(await run("[adventure.room,a[301+103*W],a[233+112*W]]"),['workshop',2,0]);
  assert.deepEqual(errors,[]);
  console.log('PASS MAP-014: walk/dash both ways, dual background, room/save ownership, law, real support collapse and legacy door');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
