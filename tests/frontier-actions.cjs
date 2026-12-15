const assert=require('node:assert/strict');
const E=require('../expedition.js');
const {harness}=require('./harness.cjs');

(async()=>{
 const h=await harness(),{page}=h;
 const run=s=>page.evaluate(s=>window.__test.run(s),s);
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const state=()=>run('({room:adventure.room,x:p.x-expRoomBase(),y:p.y,on:grounded(),dir:p.dir})');
 const tick=async n=>{await run('for(let i=0;i<'+n+';i++)sim()');return state()};
 const key=async(k,n)=>{await page.keyboard.down(k);try{return await tick(n)}finally{await page.keyboard.up(k)}};
 const press=k=>page.keyboard.press(k);
 async function reach(room,x,d=1){
  const toward=d>0?'KeyD':'KeyA',away=d>0?'KeyA':'KeyD';
  let cur=await state(),stuck=0;
  for(let i=0;i<260;i++){
   if(cur.room===room&&(d>0?cur.x>=x:cur.x<=x))return cur;
   const prev=cur;
   cur=await key(toward,8);
   stuck=cur.room===prev.room&&cur.x===prev.x?stuck+1:0;
   if(stuck>=2){
    await key(away,14);cur=await tick(25);
    if(cur.on){
     await press('Space');await tick(10);await press('Space');cur=await key(toward,36);
    }else{await press('Space');cur=await key(toward,20)}
    stuck=0;
   }
  }
  assert.fail('Could not reach '+room+' '+x+': '+JSON.stringify(cur));
 }
 try{
  // Start from the regular trial entrance with building materials already earned.
  const save=E.fresh();save.world.materials={wood:3,metal:0};
  save.checkpoint={room:'trial',hp:100,archiveOpen:true,rooms:[{id:'trial',hp:[],wall:[],drops:[]},{id:'hall',hp:[0,0],wall:[],drops:[]},{id:'workshop',hp:[0,0,0],wall:[],drops:[]}]};
  assert.ok(E.readSave(JSON.stringify(save)));
  await page.setViewportSize({width:390,height:844});
  await page.addInitScript(save=>{
   window.requestAnimationFrame=()=>0;Math.random=()=>.4;
   const key='particle-world-expedition-v1';
   if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(save))
  },save);
  await page.goto(h.url+'/?scene=adventure');
  assert.equal((await state()).room,'trial');
  // Build on the eastern flat shelf, far from the deliberately
  // fractured central tree. Distinguish persistence from new collisions.
  await reach('frontier0',277);
  let at=await tick(24);
  for(let n=0;n<18&&at.room==='frontier0'&&(at.x<287||at.x>290);n++){
   at=await key(at.x<287?'KeyD':'KeyA',1);
   at=await tick(16);
  }
  assert.equal(at.room,'frontier0');
  assert.ok(at.x>=287&&at.x<=290&&at.on,JSON.stringify(at));
  const button=name=>page.getByRole('button',{name,exact:true});
  await page.locator('#packOpen').click();
  assert.ok(await button('ここに設置').isEnabled());
  await button('ここに設置').click();
  assert.ok(await button('床を設置（木材 1）').isEnabled());
  await button('床を設置（木材 1）').click();
  await press('Escape');
  const inspect=()=>run('({home:profile.world.home,stock:profile.world.materials,parts:profile.world.parts.map(t=>[t.kind,!!intactBody(t)])})');
  const built=await inspect();

  assert.equal(built.home.room,'frontier0');
  assert.deepEqual(built.parts,[['floor',true]]);
  assert.equal(built.stock.wood,2);
  // Attack the second tree, out of reach of our own new floor. No
  // terrain or player position changes are made by the fixture.
  await reach('frontier0',79,-1);await tick(18);
  const near=(await state()).x;
  await key('KeyD',Math.max(1,Math.ceil((87-near)/2)));await tick(18);
  const terrain=()=>run('(()=>{const base=expRoomBase(Expedition.frontierRooms[0]);return Array.from({length:48*48},(_,i)=>{const j=base+82+i%48+(69+Math.floor(i/48))*W;return [a[j],owner[j]]})})()');
  const before=await terrain();
  await press('KeyF');await tick(45);
  const after=await terrain();
  const holes=before.flatMap(([m,owner],i)=>m&&owner===0&&!after[i][0]?[i]:[]);
  assert.ok(holes.some(i=>before[i][0]===4),'at least one generated wood cell removed');
  assert.ok(holes.some(i=>before[i][0]===2),'at least one generated ground cell removed');
  assert.deepEqual(await inspect(),built);
  // Save via the game's pagehide handler. Walk back across the boundary
  // from the real checkpoint and revisit the frontier without using doors.
  await page.reload();
  assert.equal((await state()).room,'frontier0');
  assert.deepEqual(await inspect(),built);
  const restored=await terrain();
  assert.ok(holes.every(i=>restored[i][0]===0),'damaged terrain survives reload');
  await key('KeyA',22);
  assert.equal((await state()).room,'trial');
  await reach('frontier0',0);
  assert.deepEqual(await inspect(),built);
  const revisited=await terrain();
  // Gravity continues across this boundary. Debris can occupy excavated
  // cells again without resurrecting the original fixed tree or ground.
  assert.ok(holes.every(i=>revisited[i][1]!==0||revisited[i][0]!==before[i][0]),
   'all removed fixed tree/ground cells stay removed, even where debris settles');
  await reach('frontier0',268);
  assert.deepEqual(await inspect(),built,'physically approach intact eastern floor after reload');
  assert.deepEqual(errors,[]);
  console.log('PASS frontier walk, flag, floor, tree and terrain attack, reload and return',built,holes.length);
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
