const assert=require('node:assert/strict');
const E=require('../expedition.js');
const {harness}=require('./harness.cjs');

(async()=>{
 const h=await harness(),{page}=h;
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 const key='particle-world-expedition-v1',region='frontier6',seed=E.frontierSeed;
 const fixture=E.fresh();
 fixture.inventory.push({id:'earned-shotgun',base:'shotgun',rarity:0,level:1,affixes:[]});
 fixture.equipped.weapon='earned-shotgun';
 fixture.world.materials={wood:3,metal:0};
 fixture.checkpoint={room:'frontier4',hp:100,archiveOpen:true,rooms:[{id:'frontier4',hp:[],wall:[],drops:[]}]};
 assert.ok(E.readSave(JSON.stringify(fixture)));
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const state=()=>run('window.qaPilot()');
 const press=k=>page.keyboard.press(k);
 const tick=async n=>{
  const samples=await run(`(()=>{
   const start=performance.now();let reads=0;
   performance.now=()=>start+(.1*reads++);
   try{return Array.from({length:${n}},()=>{sim();return window.qaPilot()})}
   finally{delete performance.now}
  })()`);
  assert.ok(samples.every(s=>!s.intersects&&!s.result),JSON.stringify(samples.filter(s=>s.intersects||s.result).slice(0,4)));
  return samples.at(-1);
 };
 async function move(k,frames){await page.keyboard.down(k);try{return await tick(frames)}finally{await page.keyboard.up(k)}}
 async function reach(room,x,dir=1,batch=8){
  const to=dir>0?'KeyD':'KeyA',away=dir>0?'KeyA':'KeyD';let cur=await state(),stuck=0;
  for(let i=0;i<260;i++){
   if(cur.room===room&&(dir>0?cur.x>=x:cur.x<=x))return cur;
   const before=cur;cur=await move(to,batch);stuck=cur.wx===before.wx?stuck+1:0;
   if(stuck<3)continue;
   await move(away,14);cur=await tick(25);
   if(cur.on){await press('Space');await tick(10);await press('Space');cur=await move(to,36);}
   else{await press('Space');cur=await move(to,20);}
   stuck=0;
  }
  assert.fail('Could not reach '+room+' '+x+': '+JSON.stringify(cur));
 }
 const install=()=>run(`window.qaPilot=()=>({room:adventure.room,x:p.x-expRoomBase(),wx:p.x,y:p.y,
  foot:p.y+p.h,w:p.w,on:grounded(),dir:p.dir,intersects:rectOccupied(p.x,p.y),result:battle.result,
  pilot:adventure.frontierPilot?{resident:adventure.frontierPilot.resident,loads:adventure.frontierPilot.loads,
   evictions:adventure.frontierPilot.evictions,pinned:adventure.frontierPilot.pinned,materializedCells:adventure.frontierPilot.materializedCells}:null});`);
 const raw=()=>page.evaluate(key=>localStorage.getItem(key),key);
 const live=()=>run(`(()=>{
  const p=adventure.frontierPilot,base=expRoomBase(Expedition.frontierRooms[6]),notch=base+160+103*W;
  const within=i=>i>=p.y0*W&&i<p.y1*W&&i%W>=p.x0&&i%W<p.x1;
  const bodies=groups.filter(b=>b.cells.some(within)).map(b=>{
   const i=b.cells[0],s=b.rigid;
   return {i,x:i%W-base,y:i/W|0,m:b.materials[0],size:b.cells.length,
    owner:cellOwner(i),below:[cellMaterial(i+W),cellOwner(i+W)],rest:s?.rest,velocity:[s?.vx,s?.vy,s?.omega]};
  });
  const archive=p.archive?{
   bodies:p.archive.singletons.map(b=>[b.cells[0],b.materials[0]]),
   scarCount:p.archive.sessionBonds.length,damageCount:p.archive.sessionDamage.length
  }:null;
  return {notch,notchMaterial:cellMaterial(notch),resident:p.resident,loads:p.loads,evictions:p.evictions,pinned:p.pinned,bodies,archive};
 })()`);
 const materialAt=i=>run(`cellMaterial(${i})`);
 try{
  await page.setViewportSize({width:390,height:844});
  await page.addInitScript(({key,fixture})=>{
   window.requestAnimationFrame=()=>0;Math.random=()=>.4;
   if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(fixture));
  },{key,fixture});
  await page.goto(h.url+'/?scene=adventure');await install();
  const far=await state();assert.equal(far.room,'frontier4');
  assert.ok(!far.pilot.resident);
  await reach('frontier5',302,1,1);await reach(region,0,1,1);await reach(region,143,1,2);
  const firingAt=await tick(16);
  assert.deepEqual([firingAt.x,firingAt.foot,firingAt.dir,firingAt.on],[143,108,1,true]);
  const pristine=await live();assert.equal(pristine.notchMaterial,2);
  assert.deepEqual(pristine.bodies,[]);
  for(let i=0;i<8;i++)await press('KeyX');
  assert.equal(await run('Math.round(gunbladeAim()*180/Math.PI)'),40);
  await press('KeyG');await tick(46);
  const shot=await run('bulletMarks.at(-1)');
  assert.deepEqual([shot.x,shot.y,shot.room],[4190,103,region]);
  // Wait for angular as well as linear rest; rest ticks alone do not make it safe to park.
  let settled=await live();
  const still=b=>b?.rest>=6&&b.velocity.every((v,i)=>Math.abs(v)<[.015,.05,.0005][i]);
  for(let i=0;i<20&&(settled.bodies.length!==1||!still(settled.bodies[0]));i++){
   await tick(12);settled=await live();
  }
  assert.deepEqual([settled.notchMaterial,settled.bodies.length],[0,1],JSON.stringify(settled));
  const original=settled.bodies[0],bodySample=q=>[q.i,q.m,q.size,...q.below];
  assert.ok(original.rest>=6&&original.owner>0&&original.below[0]>0&&original.below[1]===0,JSON.stringify(original));
  assert.ok(still(original),'only a fully settled body may retire: '+JSON.stringify(original));
  await reach('frontier5',286,-1);await reach('frontier4',286,-1);
  const firstCold=await live();
  assert.ok(!firstCold.resident&&firstCold.evictions===1&&!firstCold.pinned,JSON.stringify(firstCold));
  assert.deepEqual(firstCold.archive.bodies,[[original.i,original.m]]);
  assert.ok(firstCold.archive.damageCount>0&&firstCold.archive.scarCount>0);
  assert.equal(await materialAt(original.i),0,'the resting body really leaves the collision raster');
  await reach('frontier5',0);
  const firstWarm=await live();
  assert.ok(firstWarm.resident&&firstWarm.loads===2&&!firstWarm.archive,JSON.stringify(firstWarm));
  assert.equal(firstWarm.notchMaterial,0);
  assert.deepEqual(firstWarm.bodies.map(bodySample),[bodySample(original)]);
  assert.ok(firstWarm.bodies[0].owner>0);
  await reach('frontier4',286,-1);
  const secondCold=await live();
  assert.ok(!secondCold.resident&&secondCold.evictions===2,JSON.stringify(secondCold));
  await page.reload();await install();
  const decoded=E.readSave(await raw());assert.ok(decoded);
  assert.equal(decoded.world.frontierSeed,seed);
  assert.equal((await state()).room,'frontier4');
  assert.deepEqual([decoded.world.terrain.version,decoded.world.terrain.width,decoded.world.terrain.height],[1,4960,164]);
  const rawFixed=i=>decoded.world.terrain.fixed.find(([at,n])=>at<=i&&i<at+n)?.[2]??0;
  assert.equal(rawFixed(settled.notch),0,'the canonical above-ground default is air, not a regenerated pillar');
  assert.equal(rawFixed(settled.notch+1),2,'the adjacent original fixed stone is still encoded');
  assert.ok(decoded.world.terrain.bodies.some(b=>b.runs.some(([i,n,m])=>i<=original.i&&original.i<i+n&&m===original.m)),
   'canonical save records the actual resting fragment as a rigid body');
  await reach('frontier5',302,1,1);const crossed=await reach(region,0,1,1);
  assert.equal(crossed.foot,112);
  await reach(region,141,1,2);
  const returned=await live();
  assert.equal(returned.notchMaterial,0);
  assert.deepEqual(returned.bodies.map(bodySample),[bodySample(original)]);
  assert.ok(returned.bodies[0].owner>0);
  assert.deepEqual(errors,[]);
  console.log('PASS real upper notch and settled stone leave the raster and return through ordinary travel and save',{firingAt,shot,notch:settled.notch,original,firstCold,secondCold,returned});
 }finally{await h.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
