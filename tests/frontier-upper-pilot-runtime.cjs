const assert=require('node:assert/strict');
const E=require('../expedition.js');
const {harness}=require('./harness.cjs');

(async()=>{
 const h=await harness(),{page}=h;
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 const key='particle-world-expedition-v1',region='frontier6',seed=E.frontierSeed;
 const plan=E.generateFrontier(seed,6),[pillarX,pillarY]=plan.rects[0];
 const fixture=E.fresh();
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
 const construction=()=>run('({home:profile.world.home,stock:profile.world.materials,parts:profile.world.parts.map(p=>[p.kind,!!intactBody(p)])})');
 const read=(x,y)=>run(`(()=>{const x=expRoomBase(Expedition.frontierRooms[6])+${x},y=${y},i=x+y*W;return {m:cellMaterial(i),owner:cellOwner(i),d:cellDamage(i)};})()`);
 const sampleDig=()=>run(`(()=>{const base=expRoomBase(Expedition.frontierRooms[6]),out=[];
  for(let y=91;y<118;y++)for(let x=126;x<184;x++){const i=base+x+y*W;out.push({x,y,m:cellMaterial(i),owner:cellOwner(i),d:cellDamage(i)});}
  return out;
 })()`);
 const requirePilot=process.env.PILOT_BASELINE!=='1';

 try{
  await page.setViewportSize({width:390,height:844});
  await page.addInitScript(({key,fixture})=>{
   window.requestAnimationFrame=()=>0;Math.random=()=>.4;
   if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(fixture));
  },{key,fixture});
  await page.goto(h.url+'/?scene=adventure');await install();
  const far=await state();assert.equal(far.room,'frontier4');
  assert.ok(!far.intersects&&far.on);
  if(requirePilot)assert.ok(far.pilot&&!far.pilot.resident&&far.pilot.loads===0,JSON.stringify(far));
  const viewFromFar=await read(pillarX,pillarY);
  if(requirePilot)assert.deepEqual((await state()).pilot,far.pilot,'cold diagnostic lookup does not advance simulation or load a region');
  let warm=await reach('frontier5',0,1,1), untouchedPark=null;
  if(requirePilot){
   assert.ok(warm.pilot.resident&&warm.pilot.loads===1&&warm.pilot.materializedCells>100,JSON.stringify(warm));
   assert.equal(viewFromFar.m,0,'the unvisited obstacle is absent from the live material raster');
   const leftAgain=await reach('frontier4',304,-1,1);
   untouchedPark=leftAgain.pilot;
   assert.ok(!untouchedPark.resident&&untouchedPark.evictions===1,JSON.stringify(leftAgain));
   assert.equal((await read(pillarX,pillarY)).m,0,'pristine obstacle can leave the live raster again');
   warm=await reach('frontier5',0,1,1);
   assert.ok(warm.pilot.resident&&warm.pilot.loads===2,JSON.stringify(warm));
  }
  assert.deepEqual(await read(pillarX,pillarY),{m:2,owner:0,d:0},
   'the pilot fixed obstacle exists before the player crosses the near seam');
  // Both room transitions use actual walk/jump input, not an expEnter call.
  const beforeSeam=await reach('frontier5',302,1,1);
  assert.equal(beforeSeam.room,'frontier5');
  const seamView=await run(`(()=>{
   for(let i=0;i<40;i++)drawWithCamera(1,1000/60);
   const wx=expRoomBase(Expedition.frontierRooms[6])+${pillarX},viewX=wx-expViewPixel;
   return [${pillarY-1},${pillarY}].map(y=>({x:viewX,y:y-expViewYPixel,m:get(wx,y),
    rgba:[...g.getImageData(viewX,y-expViewYPixel,1,1).data]}));
  })()`);
  assert.ok(seamView.every(q=>q.x>=0&&q.x<264&&q.y>=0&&q.y<132&&q.rgba[3]===255),JSON.stringify(seamView));
  assert.deepEqual(seamView.map(q=>q.m),[0,2]);
  assert.notDeepEqual(seamView[0].rgba,seamView[1].rgba,'F6 already renders actual obstruction while player is still in F5');

  const first=await reach(region,0,1,1);
  assert.ok(first.x<=2&&first.foot===112,JSON.stringify(first));
  let site=first;
  while(site.room===region&&site.x<3)site=await move('KeyD',1);
  assert.ok(site.room===region&&site.x<=8&&site.on&&site.foot===112,JSON.stringify(site));
  const button=name=>page.getByRole('button',{name,exact:true});
  await page.locator('#packOpen').click();
  assert.ok(await button('ここに設置').isEnabled());await button('ここに設置').click();
  await button('床を設置（木材 1）').click({timeout:3000});await press('Escape');
  const built=await construction();
  assert.deepEqual(built.parts,[['floor',true]]);
  assert.equal(built.home.room,region);assert.equal(built.home.y+16,112);assert.equal(built.stock.wood,2);
  const approach=await reach(region,143,1,2);await tick(18);
  const firingAt=await state();
  assert.ok(firingAt.on&&firingAt.dir===1&&firingAt.x>=141&&firingAt.x<160,JSON.stringify({approach,firingAt}));
  const pristine=await sampleDig();
  assert.ok(pristine.some(q=>q.m===2&&q.owner===0));
  for(let i=0;i<12;i++)await press('KeyX');
  const aim=await run('Math.round(gunbladeAim()*180/Math.PI)');
  assert.equal(aim,60);
  await press('KeyG');await tick(45);
  const shots=await run('bulletMarks.filter(m=>m.room==="frontier6").slice(-2)');
  assert.ok(shots.length>0,'normal gunblade shot hits seeded frontier terrain');
  await press('KeyF');await tick(42);
  const dug=await sampleDig();
  const holes=pristine.flatMap((q,i)=>q.m!==0&&q.owner===0&&!dug[i].m?[q]:[]);
  const damaged=dug.filter((q,i)=>q.d>0&&pristine[i].d!==q.d);
  assert.ok(holes.length>0,JSON.stringify({firingAt,aim,shots,damaged:damaged.slice(0,20)}));
  assert.ok(damaged.length>0);
  assert.deepEqual(await construction(),built);
  await reach('frontier5',286,-1);await reach('frontier4',286,-1);const left=await tick(20);
  assert.equal(left.room,'frontier4');
  if(requirePilot)assert.ok(left.pilot?.resident&&left.pilot.pinned,'edited terrain and construction must not be dropped while far');
  assert.deepEqual(await construction(),built);
  const parked=await sampleDig();
  const absent=holes.filter(q=>!parked.find(b=>q.x===b.x&&q.y===b.y).m);
  assert.ok(absent.length>0,'new excavation survives the departure before saving');
  await page.reload();await install();
  const boot=await state();assert.equal(boot.room,'frontier4');
  const decoded=E.readSave(await raw());assert.ok(decoded);
  assert.equal(decoded.world.frontierSeed,seed);
  const saved=decoded.world.terrain;
  assert.deepEqual([saved.version,saved.width,saved.height],[1,4960,164]);
  assert.ok(!Object.hasOwn(saved,'frontierPilot')&&!Object.hasOwn(saved,'banks'));
  assert.deepEqual(await construction(),built);
  const restored=await sampleDig();
  assert.ok(absent.every(q=>!restored.find(b=>q.x===b.x&&q.y===b.y).m),'the same open cells survive normal pagehide/reload');
  await reach('frontier5',292);
  const again=await reach(region,0,1,1);
  assert.ok(again.foot===112&&again.x<=2,JSON.stringify(again));
  await reach(region,142,1,2);
  assert.deepEqual(await construction(),built);
  const returned=await sampleDig();
  assert.ok(holes.every(q=>{const b=returned.find(r=>r.x===q.x&&r.y===q.y);return b.owner!==0||b.m!==q.m}),
   'the original fixed terrain does not reappear after physical revisit');
  assert.deepEqual(errors,[]);
  console.log('PASS upper pilot: real west approach/first seam, build, dig, far reload and return',
   {far,untouchedPark,warm,first,viewFromFar,seamView,firingAt,shots,holes:holes.length,absent:absent.length,damaged:damaged.length,left,boot,again,built});
 }finally{await h.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
