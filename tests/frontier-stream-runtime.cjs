const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
const Expedition=require('../expedition.js');
const key='particle-world-expedition-v1';
const width=390;
const roomId='frontier8';
const seed=1423022631;
const REGION_W=Expedition.map.width;

async function scenario(seed){
 const h=await harness(),{page}=h,errs=[];
 page.on('pageerror',e=>errs.push(e.message));
 const run=s=>page.evaluate(s=>window.__test.run(s),s);
 const fixture=Expedition.fresh();
 fixture.world.frontierGeneration=2;
 fixture.world.frontierSeed=seed;
 fixture.world.materials={wood:3,metal:0};
 fixture.checkpoint={room:'frontier7',hp:100,archiveOpen:true,rooms:[{id:'frontier7',hp:[],wall:[],drops:[]}]};
 assert.ok(Expedition.readSave(JSON.stringify(fixture)));
 try{
  await page.setViewportSize({width,height:844});
  await page.addInitScript(({key,fixture})=>{window.requestAnimationFrame=()=>0;Math.random=()=>.4;
    if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(fixture));
  },{key,fixture});
  await page.goto(h.url+'/?scene=adventure');
  const sync=()=>run(`window.qavery=()=>({room:adventure.room,x:p.x-expRoomBase(),wx:p.x,y:p.y,
     foot:p.y+p.h,w:p.w,h:p.h,dir:p.dir,on:grounded(),overlay:rectOccupied(p.x,p.y),
     result:battle.result,ctx:shownContext?.kind});
    window.qaTerrain=(x1,x2,y1,y2)=>{const base=expRoomBase(Expedition.frontierRooms.find(r=>r.id===${JSON.stringify(roomId)}));return Array.from({length:y2-y1+1},(_,dy)=>
      Array.from({length:x2-x1+1},(_,dx)=>get(base+x1+dx,y1+dy)))};
  `);
  await sync();
  const state=()=>run('qavery()');
  const sample=async n=>{
   const stamps=await run(`Array.from({length:${n}},()=>{sim();return qavery()})`);
   assert.ok(stamps.every(s=>!s.overlay&&!s.result),JSON.stringify(stamps.find(s=>s.overlay||s.result)));
   return stamps;
  };
  const tick=async n=>(await sample(n)).at(-1);
  const press=k=>page.keyboard.press(k);
  const move=async(k,n)=>{
   await page.keyboard.down(k);
   try{return await tick(n)}finally{await page.keyboard.up(k)}
  };
  async function reachRoom(id,dir=1,test=()=>true){
   const toward=dir>0?'KeyD':'KeyA',away=dir>0?'KeyA':'KeyD';
   let cur=await state(),stuck=0;
   for(let i=0;i<210;i++){
    if(cur.room===id&&test(cur))return cur;
    const prev=cur;cur=await move(toward,8);
    stuck=prev.wx===cur.wx?stuck+1:0;
    if(stuck>=2){
     await move(away,14);cur=await tick(25);
     if(cur.on){await press('Space');await tick(10);await press('Space');cur=await move(toward,36)}
     else{await press('Space');cur=await move(toward,20)}
     stuck=0;
    }
   }
   assert.fail('No crossing into '+id+': '+JSON.stringify(cur));
  }
  async function approach(x,tolerance=1){
   let prev,cur=await state(),stuck=0;
   for(let i=0;i<180;i++){
    if(cur.room===roomId&&Math.abs(cur.x-x)<=tolerance)return cur;
    assert.equal(cur.room,roomId);
    const dx=x-cur.x,k=dx<0?'KeyA':'KeyD';
    prev=cur;cur=await move(k,Math.min(8,Math.max(1,Math.floor(Math.abs(dx)/2))));
    cur=await tick(16);
    stuck=prev.wx===cur.wx?stuck+1:0;
    if(stuck>=4){await press('Space');cur=await move(k,Math.min(8,Math.max(1,Math.floor(Math.abs(dx)/2))));stuck=0;}
   }
   assert.fail('Cannot approach x'+x+': '+JSON.stringify(cur));
  }
  const terrain=(x1,x2,y1,y2)=>run('qaTerrain('+[x1,x2,y1,y2]+')');
  const save=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
  assert.equal((await state()).room,'frontier7');
  const entered=await reachRoom(roomId);
  assert.equal(entered.foot,112);
  assert.equal((await save()).world.frontierSeed,seed);
  assert.equal((await save()).world.frontierGeneration,2);
  const plan=Expedition.generateTerraceAddon(seed);
  const {shaft,chamber,seam,timber}=plan;
  const caveRow=()=>terrain(shaft.x,shaft.x+shaft.width-1,shaft.roofY,shaft.roofY).then(rows=>rows[0]);
  assert.deepEqual(await caveRow(),[1,1,1,1,1,1,0,0,0,0,0,0]);
  assert.ok((await terrain(seam.x,seam.x+seam.w-1,seam.y,seam.y+seam.h-1)).flat().every(c=>c===6));
  assert.ok((await terrain(timber.x,timber.x+timber.w-1,timber.y,timber.y+timber.h-1)).flat().every(c=>c===4));
  const button=text=>page.getByRole('button',{name:text,exact:true});
  let buildHome=await approach(1,1);
  assert.ok(buildHome.on&&buildHome.foot===112);
  await page.locator('#packOpen').click();
  assert.ok(await button("ここに設置").isEnabled(),JSON.stringify(await run("homeOptions()")));
  await button('ここに設置').click();
  await button('床を設置（木材 1）').click({timeout:3000});
  await press('Escape');
  const built=()=>run('({home:profile.world.home,wood:profile.world.materials.wood,parts:profile.world.parts.map(p=>[p.kind,p.side,!!intactBody(p)])})');
  const builtBefore=await built();
  assert.ok(builtBefore.home.x+builtBefore.home.y>0);
  assert.deepEqual(builtBefore.parts,[['floor',1,true]]);
  assert.equal(builtBefore.wood,2);
  const preAim=await approach(shaft.x-21,1);
  const aim=await move('KeyD',Math.round((shaft.x-15-preAim.x)/2));
  assert.equal(aim.dir,1);
  assert.ok(Math.abs(aim.x-(shaft.x-15))<=1,JSON.stringify(aim));
  await tick(20);
  for(let i=0;i<12;i++)await press('KeyX');
  await press('KeyG');await tick(40);
  const opened=await caveRow();
  const gap=a=>a.join('').indexOf('0000000');

  assert.equal(gap(opened),0,'one standard shot opens enough of the lip: '+JSON.stringify({seed,aim,opened,mark:await run('bulletMarks.at(-1)')}));
  const openingMark=await run('bulletMarks.at(-1)');
  assert.equal(openingMark.y,shaft.roofY);
  assert.ok(openingMark.x>=4650+shaft.x-1&&openingMark.x<4650+shaft.x+6);
  async function descend(){
   await approach(shaft.x,1);
   let cave=await tick(34);
   if(cave.foot<chamber.floor-3){await approach(shaft.x+2,1);cave=await tick(34);}
   assert.ok(cave.on&&cave.foot>=chamber.floor-3&&cave.y>=chamber.ceiling,JSON.stringify(cave));
   assert.ok(cave.x>=chamber.x0&&cave.x+cave.w<=chamber.x1,JSON.stringify(cave));
   return cave;
  }
  async function escape(){
   const start=await state();
   assert.ok(start.x>=shaft.x&&start.x+start.w<=shaft.x+shaft.width,JSON.stringify(start));
   await press('Space');await tick(11);
   await press('Space');await tick(6);
   await move('KeyA',8);
   const top=await tick(38);
   assert.ok(top.on&&top.foot<=shaft.roofY+1,JSON.stringify(top));
   return top;
  }
  const cave=await descend();
  if(cave.dir!==-1){await move('KeyA',1);await tick(16);}
  assert.equal((await state()).dir,-1,'aim at the left-side iron seam');
  for(let j=0;j<4;j++)await press('KeyX');
  await press('KeyG');await tick(40);
  const oreContact=await run('bulletMarks.slice(-1).map(({x,y})=>[x-expRoomBase(),y,get(x,y),cellDamage(x+y*W)])[0]');
  assert.ok(oreContact[0]>=seam.x&&oreContact[0]<seam.x+seam.w&&oreContact[1]===seam.y&&oreContact[2]===6&&oreContact[3]>0,JSON.stringify({seed,cave,oreContact}));
  const upper=await escape();
  const resident=()=>run('({resident:adventure.terraceChunk?.resident,loads:adventure.terraceChunk?.loads,evictions:adventure.terraceChunk?.evictions,pinned:adventure.terraceChunk?.pinned})');
  const debris=()=>run(`(()=>{
    const q=adventure.terraceChunk;let live=0;
    for(let y=q.y0;y<q.y1;y++)for(let i=y*W+q.x0;i<y*W+q.x1;i++)if(owner[i]>0)live++;
    return {live,cold:q.archive?.bodies?.length??0};
  })()`);
  const backing=()=>run('damageBacking()');
  const hotBacking=await backing();
  const activeDebris=await debris();
  assert.ok(activeDebris.live>0,'ordinary break left solid fragments');
  const current=await resident();
  assert.equal(current.resident,true);
  assert.ok(current.loads>=1);
  const cavitySample=()=>terrain(chamber.x0+1,chamber.x0+5,chamber.ceiling+2,chamber.ceiling+4);
  const oreMaterial=()=>terrain(seam.x,seam.x+seam.w-1,seam.y,seam.y+seam.h-1);
  const oreDamage=()=>run(`cellDamage(expRoomBase(Expedition.frontierRooms[8])+${oreContact[0]}+${oreContact[1]}*W)`);
  const impactedOre=await oreDamage();
  assert.equal(impactedOre,oreContact[3]);
  const openCavity=await cavitySample();
  assert.ok(openCavity.flat().every(m=>m===0),'live rock cavity comes from procedural base');
  const exposedOre=await oreMaterial();
  assert.ok(exposedOre.flat().every(m=>m===6),'registered resource is physically in collision raster');

  // No teleport: west across two visible seams, to more than a whole
  // room away from the near boundary of the mine.
  await reachRoom('frontier6',-1,s=>s.x<=REGION_W-9);
  await tick(40);
  const parked=await state(),evicted=await resident();
  assert.equal(evicted.resident,false,JSON.stringify({parked,evicted}));
  assert.ok(evicted.evictions>current.evictions,JSON.stringify({current,evicted}));
  assert.notDeepEqual(await cavitySample(),openCavity,'inactive working raster has no materialized mine air');
  assert.notDeepEqual(await oreMaterial(),exposedOre,'inactive working raster has no materialized ore');
  assert.equal(await oreDamage(),0,'inactive working raster has no live ore damage');
  const coldBacking=await backing();
  assert.ok(coldBacking.activeTiles<hotBacking.activeTiles&&coldBacking.bytes<hotBacking.bytes,JSON.stringify({coldBacking,hotBacking}));
  const sleeping=await debris();
  assert.equal(sleeping.live,0,'inactive working raster has no live rigid fragments');
  assert.ok(sleeping.cold>0,'rigid fragments are archived rather than discarded');
  assert.deepEqual(await built(),builtBefore);

  // Also exercise hot re-entry in the same played session, rather than
  // letting an earlier checkpoint hide loss during de-materialization.
  await reachRoom('frontier7');
  const rehydrated=await resident();
  assert.equal(rehydrated.resident,true);
  assert.ok(rehydrated.loads>evicted.loads);
  assert.deepEqual(await debris(),{live:sleeping.cold,cold:0},'warmed chunks restore rigid fragments to the solver');
  assert.deepEqual(await caveRow(),opened,'same-session return recovers the opening');
  assert.deepEqual(await cavitySample(),openCavity);
  assert.deepEqual(await oreMaterial(),exposedOre);
  assert.equal(await oreDamage(),impactedOre,'ore damage returns with the chunk');
  await reachRoom('frontier6',-1,s=>s.x<=REGION_W-9);
  await tick(32);
  assert.equal((await resident()).resident,false);
  // Reload far from the cave, not merely a hot re-entry. The load must
  // not eagerly instantiate the distant mine, but it must retain edits.
  await page.reload();await sync();
  assert.equal((await state()).room,'frontier6');
  const reloadedFar=await resident();
  assert.equal(reloadedFar.resident,false);
  const savedColdBacking=await backing();
  const savedSleeping=await debris();
  assert.ok(savedSleeping.live===0&&savedSleeping.cold>0,'new page reads rigid debris into a cold archive');
  assert.notDeepEqual(await cavitySample(),openCavity);
  const saved=await save();
  assert.equal(saved.world.frontierGeneration,2);
  assert.equal(saved.world.frontierSeed,seed);

  await reachRoom('frontier7');
  assert.equal((await resident()).resident,true,'approach preloads mine before entering its room');
  assert.deepEqual(await debris(),{live:savedSleeping.cold,cold:0},'cold save restores real fragments, not loose or missing cells');
  await reachRoom(roomId);
  assert.deepEqual(await cavitySample(),openCavity,'seeded empty cavity comes back byte-for-byte');
  assert.deepEqual(await oreMaterial(),exposedOre,'generated ore is not lost while inactive');
  assert.equal(await oreDamage(),impactedOre,'normal save persisted ore damage across cold reload');
  assert.deepEqual(await caveRow(),opened,'normal attack opened standing space persisted far-away reload');
  assert.deepEqual(await built(),builtBefore,'flag, intact build and material balance persist');
  await descend();await escape();
  assert.deepEqual(errs,[]);
  console.log('PASS stream loaded, distant raw eviction, far reload, physical return and dig/build persistence', {
    seed,spawn:'frontier7',analyzed:roomId,parked,got:current,evicted,rehydrated,reloadedFar,reentered:await resident(),
    debris:[activeDebris,sleeping,savedSleeping],pages:[hotBacking,coldBacking,savedColdBacking,await backing()],oreContact,enteredAt:cave.foot,returnedAt:upper.foot,built:builtBefore.home
  });
 }finally{await h.close()}
}
scenario(seed).catch(e=>{console.error(e);process.exitCode=1});
