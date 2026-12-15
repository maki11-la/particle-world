const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
const Expedition=require('../expedition.js');
const key='particle-world-expedition-v1';
const width=390;
const roomId='frontier8';
const seeds=[1423022631,123456789];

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
  async function reachRoom(id){
   let cur=await state(),stuck=0;
   for(let i=0;i<210;i++){
    if(cur.room===id)return cur;
    const prev=cur;cur=await move('KeyD',8);
    stuck=prev.wx===cur.wx?stuck+1:0;
    if(stuck>=2){
     await move('KeyA',14);cur=await tick(25);
     if(cur.on){await press('Space');await tick(10);await press('Space');cur=await move('KeyD',36)}
     else{await press('Space');cur=await move('KeyD',20)}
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
   const cave=await tick(34);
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
  await page.reload();await sync();
  assert.equal((await state()).room,roomId);
  assert.equal((await save()).world.frontierGeneration,2);
  assert.equal((await save()).world.frontierSeed,seed);
  assert.deepEqual(await caveRow(),opened,'player-made opening persists');
  assert.deepEqual(await built(),builtBefore,'flag and floor are still intact');
  await descend();await escape();
  assert.deepEqual(errs,[]);
  console.log('PASS seeded cave: open enter ore contact escape build reload revisit', {
    seed,lip:shaft.x,floor:chamber.floor,seam:seam.x,oreContact,enteredAt:cave.foot,returnedAt:upper.foot,built:builtBefore.home
  });
 }finally{await h.close()}
}
(async()=>{for(const seed of process.argv.length>2?process.argv.slice(2).map(Number):seeds)await scenario(seed)})().catch(e=>{console.error(e);process.exitCode=1});
