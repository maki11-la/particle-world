'use strict';
const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
const M=require('../expedition.js');

const key='particle-world-expedition-v1',bossId='factory.east',eliteId='ruin.east';
const record=(id,hp)=>({id,hp,wall:[],drops:[]});
function fixture(name){
 const s=M.fresh(),knownArchive=!['concealed','elite','doors'].includes(name);
 const here=name==='elite'?'ruin':['concealed','doors','wind'].includes(name)?'factory':'archive';
 const hp=['lethal','cap','cover'].includes(name)?1:name==='doors'?60:126;
 s.checkpoint={room:here,hp:100,archiveOpen:knownArchive,rooms:here==='ruin'?
  [record('lab',[30]),record('ruin',[34])]:
  [...(knownArchive?[record('archive',[])]:[]),record('factory',[hp])]};
 if(name==='cap')s.inventory=Array.from({length:M.inventoryLimit},(_,i)=>({id:'roof-cap-'+i,base:'coat',rarity:0,level:1,affixes:[]}));
 if(name==='denied'){s.world.polity.owners.factory='maintenance';s.world.polity.relation=-30;}
 assert.ok(M.readSave(JSON.stringify(s)),'an ordinary, stable v1 save is the only pre-seed');
 return s;
}
const names=['lethal','cap','cover','wind','fall','concealed','denied','doors','elite'];
const seeded=Object.fromEntries(names.map(n=>[n,fixture(n)]));
const room=(s,id)=>s?.checkpoint?.rooms.find(r=>r.id===id);

(async()=>{
 const h=await harness(),errors=[],failures=[];
 let page=h.page;
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 const keypress=code=>page.keyboard.press(code);
 const frames=n=>run('roof018Frames('+n+')');
 const sample=()=>run('roof018Sample()');
 const save=()=>run('Expedition.readSave(localStorage.getItem(saveKey))');
 const raw=()=>run('JSON.parse(localStorage.getItem(saveKey))');
 const gripAim=()=>page.getByRole('slider',{name:'射撃の照準',exact:true}).evaluate(el=>{
  el.value='0';el.dispatchEvent(new Event('input',{bubbles:true}));
 });
 const stand=(x,y=60,dir=1)=>run('roof018Stand('+[x,y,dir].join(',')+')');
 const stockHome=(local,y=96,dir=1)=>run('roof018Stand(expRoomBase()+'+local+','+y+','+dir+')');
 const boss=()=>run("roof018Actor('factory','factory.east')");
 const movement=async(code,n)=>{
  await page.keyboard.down(code);try{return await frames(n)}finally{await page.keyboard.up(code)}
 };
 async function lane(name,test){
  try{await test();console.log('PASS '+name)}
  catch(error){failures.push(error);console.error('FAIL '+name+': '+error.message)}
 }
 async function modules(){
  await run('('+(()=>{
   window.roof018Edge=expRoomBase(Expedition.map.allRooms.find(r=>r.id==='factory'));
   window.roof018Stand=(x,y,dir)=>{
    // Position the fixture before actual actions; never invoke a door,
    // room switch, damage, reward, or projectile dispatcher from the test.
    p.x=x;p.y=y;p.dir=dir;vy=xrem=yrem=recoil=dash=0;playerInv=playerStun=0;
    refreshExpeditionContext();
    return roof018Sample();
   };
   const actor=(id,spawn)=>adventure.states.get(id)?.enemies.find(e=>e.spawnId===spawn);
   window.roof018Actor=(id,spawn)=>{
    const e=actor(id,spawn);
    return e&&{id:e.spawnId,hp:e.hp,x:e.x,y:e.y,state:e.state,timer:e.timer,
     kind:e.bossAttack??null,dir:e.attackDir,glyph:ExpeditionCombat.attackTell(e).glyph,pulse:!!e.usePulse};
   };
   window.roof018Boss=(relative,pose='recover')=>{
    const e=actor('factory','factory.east');
    if(!e)throw Error('Expected loaded canonical factory.east, not a synthetic enemy');
    Object.assign(e,{x:roof018Edge+relative,y:76-e.h,state:pose,timer:pose==='approach'?0:1000,vx:0,vy:0,remX:0,remY:0});
    return roof018Actor('factory','factory.east');
   };
   window.roof018Sample=()=>({
    tick,x:p.x,y:p.y,vy,on:grounded(),insideSolid:rectOccupied(p.x,p.y),
    room:adventure.room,dir:p.dir,left:!!keys.left,right:!!keys.right,fire:!!adventure.fireDone,
    hp:battle.hp,kills:battle.cleared,credits:adventure.rewarded.size,xp:profile.xp,
    inv:profile.inventory.length,shards:profile.shards,notice:recoveryMessage,
    attack:activeSwing?.age??null,sameSwing:!!activeSwing&&activeSwing===window.roof018Swing,
    boss:roof018Actor('factory','factory.east'),
    hits:bulletMarks.map(b=>[b.x,b.y,b.enemy?.spawnId??null])});
   window.roof018Frames=n=>{
    const now=performance.now;let clock=0;performance.now=()=>clock+=.05;
    try{return Array.from({length:n},()=>{sim();return roof018Sample()})}finally{performance.now=now}
   };
  }).toString()+')()');
 }
 async function open(name){
  // One renderer/context per independent lane. Each real reload still uses
  // that lane's original primary and backup, never a fresh test fixture.
  await page.close();
  page=await h.browser.newPage({viewport:{width:390,height:844}});
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(({key,seed})=>{
   requestAnimationFrame=()=>1;
   let n=117;Math.random=()=>((n=(Math.imul(1664525,n)+1013904223)>>>0)/4294967296);
   if(new URLSearchParams(location.search).has('roof018')){
    localStorage.removeItem(key+'-backup');localStorage.setItem(key,JSON.stringify(seed));
   }
  },{key,seed:seeded[name]});
  await page.goto(h.url+'/?scene=adventure&roof018='+name);
  // Reloads verify the actual primary written by the game, not the seed.
  await page.evaluate(()=>history.replaceState(null,'','/?scene=adventure'));
  await modules();
  return run('roof018Edge');
 }
 async function cross(from,to,key,endLimit=15){
  const path=await movement(key,endLimit);
  const first=path.findIndex(s=>s.room===to);
  assert.ok(first>0,from+'→'+to+' must walk the actual roof seam: '+JSON.stringify(path.map(s=>[s.room,s.x,s.y,Math.round(s.vy*100)/100])));
  assert.deepEqual([...new Set(path.map(s=>s.room))],[from,to],'no artificial room jump');
  const a=path[first-1],b=path[first];
  assert.ok(path.every((s,i)=>!s.insideSolid&&(!i||Math.abs(s.x-path[i-1].x)<=4&&Math.abs(s.y-path[i-1].y)<=5)),'normal one-cell collision; no snap or wall clipping');
  assert.ok(!a.on&&!b.on&&a.vy>0&&b.vy>a.vy&&b.y>=a.y,'signed fall/velocity continue through X region selection');
  return [a,b,path];
 }
 async function fire(){
  await gripAim();
  assert.equal(await run('manualRangedAim()'),0,'real aim slider controls the ordinary shot');
  await keypress('KeyG');
  const f=await frames(7);
  assert.ok(f.some(s=>s.fire),'the stock G really discharged');
  return f.at(-1);
 }
 async function door(local,to){
  await stockHome(local);
  assert.deepEqual(await run('[shownContext?.kind,shownContext?.door?.to]'),['door',to]);
  await keypress('KeyE');
  assert.equal((await sample()).room,to);
 }

 try{
  await lane('stock roof gap calibration, concealed gate, and legal retreat',async()=>{
   const edge=await open('concealed');
   assert.equal(await run('adventure.archiveOpen'),false);
   assert.ok(await run("(()=>{for(let i=roof018Edge-6;i<=roof018Edge+6;i++)for(let y=74;y<=76;y++)if(solidAt(i,y))return false;return solidAt(roof018Edge-7,76)&&solidAt(roof018Edge+7,76)})()"),
    'new route is tested against the original 13-cell gap, not a synthetic bridge');
   await stand(edge+16,60,-1);
   await keypress('KeyE');await frames(24);
   const path=await movement('KeyA',18);
   assert.ok(path.every(s=>s.room==='factory'&&s.x>=edge),'unrevealed Archive stays closed even to an airborne body');
   assert.equal((await save()).checkpoint.rooms.some(r=>r.id==='archive'),false);
   assert.equal(await run('traceProjectile(roof018Edge+15,67,roof018Edge-15,67).blocked'),true);
   await door(25,'workshop');
  });

  await lane('ordinary E and F fall across the Archive / Factory roof, no new terrain or aerial move',async()=>{
   const edge=await open('fall');
   await stand(edge-17);
   assert.equal((await sample()).on,true,'Archive body starts on the stock y76 roof');
   assert.equal(await run('shownContext?.kind'),'jump');
   await keypress('KeyE');await frames(24);
   await keypress('KeyF');
   assert.equal(await run('!!(window.roof018Swing=activeSwing)'),true,'stock attack really started');
   const [,entry]=await cross('archive','factory','KeyD');
   assert.ok(entry.sameSwing&&entry.right,'same F object and same physical D press survive selection');
   const rest=(await frames(45)).at(-1);
   assert.deepEqual([rest.room,rest.y,rest.on],['factory',60,true],'original roof, not a coordinate teleport, catches the body');
   assert.ok(rest.x>=edge+7);
  });

  await lane('visible solid cover still takes the actual shot before the boundary target',async()=>{
   const edge=await open('cover');
   await run('roof018Boss(25)');
   await stand(edge-21);
   const allowed=await run("visitorLaw('factory','enter')");
   assert.equal(allowed,true);
   // Isolated shield, fixed into the real ground below the right roof.
   // The separate open-shot case never installs any added pixels.
   await run('for(let y=52;y<112;y++)put(roof018Edge+12,y,6,0);rebuild()');
   const stroke=await fire();
   assert.equal(stroke.room,'archive');
   assert.equal(stroke.boss.hp,1);
   assert.equal(stroke.xp,0);
   assert.ok(stroke.hits.some(([x,y,id])=>x===edge+12&&y>=52&&y<76&&!id),
    'real G must reach the actual steel cover instead of vanishing at an invisible plane bound: '+JSON.stringify(stroke.hits));
   assert.equal(room(await save(),'factory').drops.length,0);
  });

  for(const mode of ['lethal','cap'])await lane('one ordinary cross-seam kill files into the Factory ledger ('+mode+')',async()=>{
   const edge=await open(mode);
   const staged=await run('roof018Boss(25)');
   assert.deepEqual([staged.id,staged.hp],[bossId,1],'the existing v1 spawn slot supplied the wounded target');
   const before=await sample(),count=mode==='cap'?M.inventoryLimit:0;
   assert.equal(before.inv,count);
   await stand(edge-21);
   const shot=await fire();
   assert.equal(shot.room,'archive','no physical entry before this kill');
   assert.equal(shot.boss.hp,0,'the same loaded physical target in Factory must be hit through the revealed open edge: '+JSON.stringify(shot.hits));
   assert.deepEqual([shot.kills,shot.credits,shot.xp,shot.inv,shot.shards],[1,1,1,count,0]);
   const p=await raw();
   assert.equal(p.checkpoint.room,'archive');
   assert.deepEqual(room(p,'archive').drops,[],'never put foreign-loot offsets in the active room');
   assert.deepEqual(room(p,'factory').spawnIds,[bossId]);
   assert.deepEqual(room(p,'factory').hp,[0]);
   assert.equal(room(p,'factory').drops.length,1);
   const original=room(p,'factory').drops[0];
   assert.ok(original.x>=0&&original.x<M.map.width,'persist local coordinate in canonical owning slot');
   const clean=await save();
   assert.equal(room(clean,'factory').drops[0].item.id,original.item.id,'primary passes strict validation, not only JSON parse');
   await frames(29);await fire();
   assert.deepEqual([(await save()).xp,room(await save(),'factory').drops.length],[1,1]);
   await page.reload();await modules();
   const reloaded=await sample();
   assert.deepEqual([reloaded.room,reloaded.notice,reloaded.kills,reloaded.credits,reloaded.xp,reloaded.inv,reloaded.shards],['archive','',1,1,1,count,0]);
   const savedRoom=room(await save(),'factory');
   assert.deepEqual([savedRoom.spawnIds,savedRoom.hp,savedRoom.drops.map(d=>d.item.id)],[[bossId],[0],[original.item.id]]);
  });

  await lane('the already-issued real boss tell stays intact across a walk, not a true entrance',async()=>{
   const edge=await open('wind');
   await run("roof018Boss(25,'approach')");
   await stand(edge+16,60,-1);await frames(1);
   const wind=await boss();
   assert.deepEqual([wind.id,wind.state,wind.kind,wind.glyph],[bossId,'wind','sweep','bossSweep']);
   assert.ok(wind.timer>40,'stock AI, not a manufactured attack flag, selected the tell');
   assert.equal(await run('shownContext?.kind'),'jump');
   await keypress('KeyE');await frames(24);
   const [oldSide,newSide]=await cross('factory','archive','KeyA',15);
   assert.deepEqual([newSide.boss.id,newSide.boss.state,newSide.boss.kind,newSide.boss.glyph,newSide.boss.dir],
    [bossId,'wind',wind.kind,wind.glyph,wind.dir]);
   assert.ok(newSide.boss.timer>0&&newSide.boss.timer<=oldSide.boss.timer&&newSide.boss.timer<wind.timer,
    'an uninterrupted tell is neither reset nor restarted at full duration; off-room update policy is not prescribed');
   assert.deepEqual([newSide.hp,newSide.kills],[100,0]);
  });

  await lane('closed Factory law still bars the same physical path',async()=>{
   const edge=await open('denied');
   assert.equal(await run("visitorLaw('factory','enter')"),false);
   await stand(edge-17);await keypress('KeyE');await frames(24);
   const path=await movement('KeyD',19);
   assert.ok(path.every(s=>s.room==='archive'&&s.x+7<=edge),'admission is an actual body check, not just map label concealment');
   const exit=await movement('KeyA',7);
   assert.ok(exit.at(-1).x<path.at(-1).x,'retreat to already entered Archive is still available');
  });

  await lane('real distant Factory / Workshop and Lab entrances still clear the transient tell',async()=>{
   await open('doors');
   await stockHome(172);await frames(1);
   const strike=await boss();
   assert.deepEqual([strike.id,strike.state,strike.kind,strike.glyph],[bossId,'wind','stomp','bossStomp']);
   await door(25,'workshop');
   const reset=await boss();
   assert.deepEqual([reset.id,reset.hp,reset.state,reset.timer],[bossId,60,'approach',0]);
   await keypress('KeyE');assert.equal((await sample()).room,'factory');
   assert.equal((await boss()).state,'approach');
   await door(270,'lab');
   await keypress('KeyE');assert.equal((await sample()).room,'factory');
   await door(270,'lab');await door(271,'ruin');
   await keypress('KeyE');assert.equal((await sample()).room,'lab');
  });

  await lane('the actual Ruin elite pulse still resets on its distant Lab door',async()=>{
   await open('elite');
   await stockHome(232,96,-1);await frames(1);
   const e=await run("roof018Actor('ruin','ruin.east')");
   assert.deepEqual([e.id,e.state,e.pulse,e.glyph],[eliteId,'wind',true,'pulse']);
   await door(28,'lab');
   const gone=await run("roof018Actor('ruin','ruin.east')");
   assert.deepEqual([gone.id,gone.hp,gone.state,gone.timer,gone.pulse],[eliteId,34,'approach',0,false]);
   await keypress('KeyE');assert.equal((await sample()).room,'ruin');
  });

  assert.deepEqual(errors,[],'no uncaught browser errors');
  if(failures.length)throw new AggregateError(failures,failures.length+' MAP-018 combat acceptance check(s) failed');
 }finally{await h.close()}
})().catch(error=>{console.error(error.message);if(!error.errors)console.error(error);process.exitCode=1});
