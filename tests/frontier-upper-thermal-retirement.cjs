const assert=require('node:assert/strict');
const E=require('../expedition.js');
const {harness}=require('./harness.cjs');

(async()=>{
 const h=await harness(),{page}=h;
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 const key='particle-world-expedition-v1',region='frontier6',seed=E.frontierSeed;
 const plan=E.generateFrontier(seed,6),[pillarX,pillarY]=plan.rects[0];
 const fixture=E.fresh();
 fixture.inventory.push({id:'earned-heater',base:'flamethrower',rarity:0,level:1,affixes:[]});
 fixture.equipped.weapon='earned-heater';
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
 const observe=()=>run(`(()=>{
  const p=adventure.frontierPilot;
  const within=i=>i>=p.y0*W&&i<p.y1*W&&i%W>=p.x0&&i%W<p.x1;
  const collar=i=>i>=(p.y0-1)*W&&i<(expeditionViewHeight+1)*W&&i%W>=p.x0-1&&i%W<p.x1+1;
  const bonds=[...bondScars].map(([k,d])=>[Math.floor(k/N),k%N,d])
    .filter(([i,j])=>within(i)&&within(j)).sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
  return {resident:p.resident,loads:p.loads,evictions:p.evictions,pinned:p.pinned,bonds,
   archive:p.archive?{bonds:p.archive.sessionBonds.slice().sort((a,b)=>a[0]-b[0]||a[1]-b[1]),cells:p.archive.materializedCells}:null,
   heat:[...heat.keys()].filter(collar).length,flame:[...flameAir.keys()].filter(collar).length,molten:[...molten.keys()].filter(collar).length,
   owner:groups.filter(g=>g.cells.some(collar)).length};
 })()`);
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
  assert.deepEqual((await observe()).bonds,[]);
  for(let i=0;i<5;i++)await press('KeyX');
  assert.equal(await run('Math.round(flameAngle()*180/Math.PI)'),25);
  await move('KeyG',180);
  const fired=await observe();
  assert.ok(fired.heat>0&&fired.bonds.length>0,'ordinary flame leaves actual thermal scars');
  let settled=await observe();
  for(let i=0;i<24&&(settled.heat||settled.flame||settled.molten);i++){
   await tick(60);settled=await observe();
  }
  assert.deepEqual([settled.owner,settled.heat,settled.flame,settled.molten],[0,0,0,0],JSON.stringify(settled));
  assert.ok(settled.bonds.length>0&&settled.bonds.every(([i,j,d])=>i>=4030&&j-i===4960&&d>0&&d<1),JSON.stringify(settled));
  await reach('frontier5',286,-1);await reach('frontier4',286,-1);
  const firstCold=await observe();
  assert.ok(!firstCold.resident&&firstCold.evictions===1&&!firstCold.pinned,JSON.stringify(firstCold));
  assert.deepEqual(firstCold.bonds,[],'bond map no longer carries a retired region');
  assert.deepEqual(firstCold.archive.bonds,settled.bonds,'cold archive retains exact unquantized thermal wear');
  await reach('frontier5',0);const firstWarm=await observe();
  assert.ok(firstWarm.resident&&firstWarm.loads===2&&!firstWarm.archive,JSON.stringify(firstWarm));
  assert.deepEqual(firstWarm.bonds,settled.bonds,'reapproach restores exact in-memory bond differences');
  await reach('frontier4',286,-1);
  const secondCold=await observe();
  assert.ok(!secondCold.resident&&secondCold.evictions===2,JSON.stringify(secondCold));
  await page.reload();await install();
  const decoded=E.readSave(await raw());assert.ok(decoded);
  assert.equal(decoded.world.frontierSeed,seed);
  assert.deepEqual([decoded.world.terrain.version,decoded.world.terrain.width,decoded.world.terrain.height],[1,4960,164]);
  const quantize=bonds=>bonds.map(([i,j,d])=>[i,j,Math.round(d*1000)/1000]).filter(x=>x[2]);
  const expected=quantize(settled.bonds),ids=new Set(expected.map(p=>p.slice(0,2).join(':')));
  assert.deepEqual(decoded.world.terrain.bonds.filter(p=>ids.has(p.slice(0,2).join(':'))),expected);
  assert.equal((await state()).room,'frontier4');
  await reach('frontier5',302,1,1);await reach(region,0,1,1);await reach(region,143,1,2);
  assert.deepEqual((await observe()).bonds,expected,'ordinary re-entry retains only canonical save quantization');
  assert.deepEqual(errors,[]);
  console.log('PASS actual thermal wear retires, warms exactly, and persists through far checkpoint reopen',{firingAt,
   firedScars:fired.bonds.length,firedHeat:fired.heat,settled,firstCold,secondCold,expected});
 }finally{await h.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
