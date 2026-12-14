'use strict';
const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
const M=require('../expedition.js');

const saveName='particle-world-expedition-v1';
const fid='factory.east',lid='lab.mid',rid='ruin.east';
const region=(id,hp)=>({id,hp,drops:[],wall:[]});
const witness={kind:'reaction',actor:'guard:factory',faction:'station',stance:'wary',at:0};
function seed(mode){
 const s=M.fresh(),reverse=['reverseShot','reverseRuin','eliteWind','door'].includes(mode);
 let here='factory';
 let rooms=[region('factory',[0])];
 if(mode==='unvisited'||mode==='door'){
  if(mode==='door')rooms=[region('factory',[60]),region('ruin',[34])];
 }else if(['reverseRuin','eliteWind','eliteDoor'].includes(mode)){
  here=mode==='reverseRuin'?'lab':'ruin';
  rooms=[region('lab',[0]),region('ruin',[mode==='reverseRuin'?1:34])];
  rooms[0].labDefense={wear:2,stopped:true};
 }else{
  rooms.push(region('lab',[['labShot','reverseShot','device'].includes(mode)?1:30]));
  if(mode==='bossWind')rooms[0].hp=[126];
 }
 s.world.routeVariant=reverse?1:0;
 s.checkpoint={room:here,hp:100,archiveOpen:false,rooms};
 if(['harpoon','door'].includes(mode)){
  const item={id:'legacy-anchor',base:'harpoon',level:1,rarity:0,affixes:[]};
  s.inventory.push(item);s.equipped.weapon=item.id;
 }
 if(['device','unvisited','revoked'].includes(mode)){
  const p=s.world.polity;
  Object.assign(p.owners,{factory:'station',lab:'maintenance'});
  Object.assign(p.reputation,{station:-25,maintenance:21});
  p.reactions['guard:factory']='wary';p.events=[witness];
 }
 assert.ok(M.readSave(JSON.stringify(s)),'valid 2170-cell-era checkpoint/slot data');
 return s;
}
const modes=['fall','harpoon','labShot','reverseShot','reverseRuin','unvisited','device','revoked','bossWind','eliteWind','door','eliteDoor'];
const seeds=Object.fromEntries(modes.map(v=>[v,seed(v)]));
const record=(s,id)=>s?.checkpoint?.rooms.find(r=>r.id===id);
const guardOnly=events=>events.filter(e=>e.actor.startsWith('guard:'));
const counts=s=>[s.xp,s.kills,s.credit,s.gear.length,s.shards];

(async()=>{
 const h=await harness(),failures=[],errors=[];
 let page=h.page;
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 const key=code=>page.keyboard.press(code);
 const now=()=>run('rail018State()');
 const sim=n=>run('rail018Frames('+n+')');
 const saved=()=>run('Expedition.readSave(localStorage.getItem(saveKey))');
 const raw=()=>run('JSON.parse(localStorage.getItem(saveKey))');
 const regionX=id=>run('expRoomBase(Expedition.map.allRooms.find(r=>r.id==='+JSON.stringify(id)+'))');
 const stand=(x,y=60,dir=1)=>run('rail018Stand('+[x,y,dir].join(',')+')');
 const local=(x,y=96,dir=1)=>run('rail018Stand(expRoomBase()+'+[x,y,dir].join(',')+')');
 const hold=async(code,n)=>{await page.keyboard.down(code);try{return await sim(n)}finally{await page.keyboard.up(code)}};
 const placeActor=(id,spawn,x,y,stance='recover')=>
  run('rail018PlaceActor('+[id,spawn,x,y,stance].map(v=>JSON.stringify(v)).join(',')+')');
 async function lane(label,fn){
  try{await fn();console.log('PASS '+label)}
  catch(e){failures.push(e);console.error('FAIL '+label+': '+e.message)}
 }
 async function init(){
  await run('('+(()=>{
   const actor=(room,spawn)=>adventure.states.get(room)?.enemies.find(e=>e.spawnId===spawn);
   const view=(room,id)=>{
    const e=actor(room,id);
    return e?{id:e.spawnId,hp:e.hp,x:e.x,y:e.y,state:e.state,timer:e.timer,
     glyph:ExpeditionCombat.attackTell(e).glyph,side:e.attackDir,pulse:!!e.usePulse}:null;
   };
   window.rail018PlaceActor=(room,spawn,x,y,stance)=>{
    // Test starting pose only. The actual stored slot/HP and its native
    // attack logic are unchanged; no synthetic hit/hold/telegraph or enemy.
    const e=actor(room,spawn);
    if(!e)throw Error('Missing already visited actor '+spawn);
    Object.assign(e,{x,y,state:stance,timer:stance==='approach'?0:1000,vx:0,vy:0,remX:0,remY:0});
    window.rail018ActorRef=e;
    return view(room,spawn);
   };
   window.rail018Stand=(x,y,dir)=>{
    p.x=x;p.y=y;p.dir=dir;vy=xrem=yrem=recoil=dash=0;playerInv=playerStun=0;
    refreshExpeditionContext();
    return rail018State();
   };
   window.rail018State=()=>({tick,room:adventure.room,x:p.x,y:p.y,vy,on:grounded(),collides:rectOccupied(p.x,p.y),
    left:!!keys.left,right:!!keys.right,sameF:!!activeSwing&&activeSwing===window.rail018Swing,age:activeSwing?.age??null,
    sameG:!!gameRockets[0]&&gameRockets[0]===window.rail018Round,roundX:gameRockets[0]?.x??null,
    fired:!!adventure.fireDone,marks:bulletMarks.map(b=>[b.x,b.enemy?.spawnId??null]),
    boss:view('factory','factory.east'),invader:view('lab','lab.mid'),elite:view('ruin','ruin.east'),
    sameEnemy:!!window.rail018ActorRef&&[...adventure.states.values()].some(s=>s.enemies.includes(window.rail018ActorRef)),
    pulse:!!adventure.labPulse?.wind,device:adventure.states.get('lab')?.labDefense??null,
    health:battle.hp,xp:profile.xp,kills:battle.cleared,credit:adventure.rewarded.size,
    gear:profile.inventory.map(i=>i.id),shards:profile.shards,guard:profile.world.polity.events.filter(e=>e.actor.startsWith('guard:')),
    discovered:[...adventure.states.keys()],recovery:recoveryMessage});
   window.rail018Frames=n=>{
    const native=performance.now;let elapsed=0;performance.now=()=>elapsed+=.05;
    try{return Array.from({length:n},()=>{sim();return rail018State()})}finally{performance.now=native}
   };
  }).toString()+')()');
 }
 async function open(mode){
  await page.close();
  page=await h.browser.newPage({viewport:{width:390,height:844}});
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(({saveName,s})=>{
   requestAnimationFrame=()=>1;
   let n=117;Math.random=()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);
   if(new URLSearchParams(location.search).has('rail018')){
    localStorage.removeItem(saveName+'-backup');localStorage.setItem(saveName,JSON.stringify(s));
   }
  },{saveName,s:seeds[mode]});
  await page.goto(h.url+'/?scene=adventure&rail018='+mode);
  await page.evaluate(()=>history.replaceState(null,'','/?scene=adventure'));
  await init();
  return now();
 }
 function actualCross(path,from,to){
  const i=path.findIndex(p=>p.room===to);
  assert.ok(i>0,from+'→'+to+' must cross through ordinary D/A: '+JSON.stringify(path.map(s=>[s.room,s.x,s.y])));
  const prev=path[i-1],next=path[i];
  assert.deepEqual([...new Set(path.map(s=>s.room))],[from,to]);
  assert.ok(!prev.on&&!next.on&&prev.vy>0&&next.vy>prev.vy,'the same falling actor accelerates through the boundary');
  assert.ok(path.every((s,i)=>!s.collides&&(!i||Math.abs(s.x-path[i-1].x)<=4&&Math.abs(s.y-path[i-1].y)<=5)));
  return [prev,next];
 }
 async function jump(){
  assert.equal(await run('shownContext?.kind'),'jump','use the actual stock roof context');
  await key('KeyE');await sim(24);
 }
 async function aim(){
  await page.getByRole('slider',{name:'射撃の照準',exact:true}).evaluate(el=>{
   el.value='0';el.dispatchEvent(new Event('input',{bubbles:true}));
  });
  assert.equal(await run('manualRangedAim()'),0);
 }
 async function shoot(){
  await aim();await key('KeyG');
  const path=await sim(7);
  assert.ok(path.some(s=>s.fired),'real stock G fired');
  return path.at(-1);
 }
 async function door(x,to){
  await local(x);
  assert.deepEqual(await run('[shownContext?.kind,shownContext?.door?.to]'),['door',to]);
  await key('KeyE');assert.equal((await now()).room,to);
 }

 try{
  await lane('normal Factory–Lab: real falling F survives x1240 without a Hall discovery',async()=>{
   await open('fall');
   const edge=await regionX('lab');assert.equal(edge,1240);
   assert.equal((await saved()).checkpoint.archiveOpen,false);
   assert.ok(await run('(()=>{for(let x=1234;x<=1246;x++)for(let y=74;y<=76;y++)if(solidAt(x,y))return false;return solidAt(1233,76)&&solidAt(1247,76)})()'),
    'use only the opposing stock roofs and the original thirteen-cell gap');
   await stand(edge-17);await jump();await key('KeyF');
   assert.ok(await run('!!(window.rail018Swing=activeSwing)'));
   const [,entry]=actualCross(await hold('KeyD',16),'factory','lab');
   assert.ok(entry.sameF&&entry.right&&entry.age>0,'same F object and D input, not a new swing');
   const ground=(await sim(42)).at(-1);
   assert.deepEqual([ground.room,ground.y,ground.on],['lab',60,true]);
  });

  await lane('G traveling anchor survives the actual Factory–Lab region change',async()=>{
   await open('harpoon');
   const edge=await regionX('lab');
   await stand(edge-7);await jump();await aim();await key('KeyG');
   assert.ok(await run("!!(window.rail018Round=gameRockets[0])"),'real G launched on the visible shared plane');
   const [before,after]=actualCross(await hold('KeyD',9),'factory','lab');
   assert.ok(before.sameG&&after.sameG&&after.roundX>before.roundX,'in-flight G is neither cancelled nor relaunched');
   assert.deepEqual(counts(after),[0,1,1,1,0],'an empty anchor flight adds no player rewards');
  });

  for(const [mode,to,foe,active,variant,priorKills] of [
   ['labShot','lab',lid,'factory',0,1],['reverseRuin','ruin',rid,'lab',1,0]
  ])await lane('physical G kill credits the correct region: '+active+'→'+to+' (variant '+variant+')',async()=>{
   await open(mode);const edge=await regionX(to);
   assert.equal((await saved()).world.routeVariant,variant);
   assert.equal((await saved()).checkpoint.archiveOpen,false);
   const target=await placeActor(to,foe,edge+25,61);
   assert.deepEqual([target.id,target.hp],[foe,1]);
   await stand(edge-21);
   const hit=await shoot(),actor=to==='lab'?hit.invader:hit.elite;
   assert.equal(hit.room,active,'do not first change regions to obtain the kill');
   assert.equal(actor.hp,0,'G should physically meet the existing other-side actor: '+JSON.stringify(hit.marks));
   assert.deepEqual(counts(hit),[1,priorKills+1,priorKills+1,0,0]);
   if(to==='lab')assert.equal(hit.device,null,'ordinary player hit does not get marked as device damage');
   const primary=await raw();
   assert.equal(primary.checkpoint.room,active);
   assert.deepEqual(record(primary,active).drops,[]);
   const owner=record(primary,to);
   assert.deepEqual([owner.spawnIds,owner.hp,owner.drops.length],[[foe],[0],1]);
   assert.ok(owner.drops[0].x>=0&&owner.drops[0].x<M.map.width);
   const id=owner.drops[0].item.id;
   assert.equal(record(await saved(),to).drops[0].item.id,id,'strict primary parse accepts the actual owning slot');
   await sim(24);await shoot();
   assert.deepEqual([(await saved()).xp,record(await saved(),to).drops.length],[1,1]);
   await page.reload();await init();
   const after=await now();
   assert.deepEqual([after.room,after.recovery,counts(after)],[active,'',[1,priorKills+1,priorKills+1,0,0]]);
   assert.equal(record(await saved(),to).drops[0].item.id,id);
  });

  await lane('reverse route still excludes x1240 even for a known Lab combatant',async()=>{
   await open('reverseShot');const edge=await regionX('lab');
   assert.equal((await saved()).world.routeVariant,1);
   await placeActor('lab',lid,edge+25,61);
   await stand(edge-21);
   const rejected=await shoot();
   assert.equal(rejected.invader.hp,1);
   assert.deepEqual(counts(rejected),[0,1,1,0,0]);
   await sim(16);await jump();
   const stopped=await hold('KeyD',20);
   assert.ok(stopped.every(s=>s.room==='factory'&&s.x+7<=edge));
  });

  await lane('real G never creates an unvisited Lab roster, reward, or guard observation',async()=>{
   await open('unvisited');const edge=await regionX('lab');
   await stand(edge-21);
   const before=await now(),result=await shoot();
   assert.deepEqual(result.discovered,before.discovered);
   assert.equal(result.invader,null);
   assert.equal(record(await saved(),'lab'),undefined);
   assert.deepEqual(counts(result),counts(before));
   assert.deepEqual(result.guard,[witness]);
  });

  await lane('Lab device grants nothing after physical Factory approach, visit and reload',async()=>{
   await open('device');const edge=await regionX('lab');
   await stand(edge-17);
   const before=await now();
   assert.deepEqual([counts(before),before.guard,before.invader.hp],[[0,1,1,0,0],[witness],1]);
   // Known Lab actor is in range of the real native device, but the observer
   // is still in Factory and has given no input that deals any damage.
   await sim(90);
   const off=(await now());
   assert.deepEqual([off.invader.hp,off.device,off.pulse,off.guard],[1,null,false,[witness]]);
   await jump();
   actualCross(await hold('KeyD',16),'factory','lab');
   await sim(40);
   // Watch the normal lab interior from actual walking, then let the
   // existing AI resolve; no attack, hand-authored damage, or portal.
   await hold('KeyD',32);
   for(let i=0;i<32&&!(await now()).device?.stopped;i++)await sim(4);
   const finish=await now();
   assert.deepEqual([finish.room,finish.device?.stopped,finish.invader?.hp,counts(finish)],['lab',true,0,[0,1,1,0,0]]);
   assert.ok(finish.x>=edge+65,'observer actually moved from the roof toward the Lab interior');
   assert.equal(finish.guard.length,2);
   assert.deepEqual(finish.guard[0],witness);
   assert.deepEqual({...finish.guard[1],at:0},{kind:'reaction',actor:'guard:lab',faction:'maintenance',stance:'friendly',at:0},
    'legitimate visit records the reaction exactly once, not when preloaded');
   const lab=record(await saved(),'lab');
   assert.deepEqual([lab.spawnIds,lab.hp,lab.drops,lab.labDefense.stopped],[[lid],[0],[],true]);
   await page.reload();await init();
   const after=await now();
   assert.deepEqual([after.room,after.recovery,after.device?.stopped,counts(after),after.guard],['lab','',true,[0,1,1,0,0],finish.guard]);
   assert.deepEqual(record(await saved(),'lab').drops,[]);
  });

  await lane('while straddling x1240, a revoked Lab permission stops entry but permits retreat',async()=>{
   await open('revoked');const edge=await regionX('lab');
   await stand(edge-11);await jump();
   const mark=(await hold('KeyD',4)).at(-1);
   assert.ok(mark.room==='factory'&&mark.x>edge-7&&mark.x<edge,'permitted partial crossing actually straddles the seam: '+JSON.stringify([mark.room,mark.x]));
   await run('profile.world.polity.relation=-30;adventure.moveTap=null');
   assert.equal(await run("visitorLaw('lab','enter')"),false);
   const denied=await hold('KeyD',4);
   assert.ok(denied.every(s=>s.room==='factory'&&s.x===mark.x));
   const back=await hold('KeyA',8);
   assert.ok(back.at(-1).x<edge-7&&back.at(-1).room==='factory');
   assert.deepEqual(back.at(-1).guard,[witness],'denied entry never manufactures or duplicates guard history');
  });

  for(const [mode,from,to,id,edgeId,offset,actorX,actorY,dir,input,glyph] of [
   ['bossWind','factory','lab',fid,'lab',-17,-42,48,1,'KeyD','bossSweep'],
   ['eliteWind','ruin','lab',rid,'ruin',18,39,61,-1,'KeyA','pulse']
  ])await lane('real '+glyph+' holds its identity and timer when the player crosses '+from+'→'+to,async()=>{
   await open(mode);const edge=await regionX(edgeId);
   await placeActor(from,id,edge+actorX,actorY,'approach');
   await stand(edge+offset,60,dir);await sim(1);
   const actorSlot=mode==='bossWind'?'boss':'elite';
   const initial=(await now())[actorSlot];
   assert.deepEqual([initial.id,initial.state,initial.glyph],[id,'wind',glyph]);
   assert.ok(initial.timer>=40);
   await jump();
   if(mode==='eliteWind'){
    await key('KeyF');
    assert.ok(await run('!!(window.rail018Swing=activeSwing)'));
   }
   const [old,next]=actualCross(await hold(input,15),from,to);
   if(mode==='eliteWind')assert.ok(old.sameF&&next.sameF&&next.age>old.age,'real F also survives x1550 in the reverse route');
   const actor=next[actorSlot],prev=old[actorSlot];
   assert.ok(next.sameEnemy,'the real active encounter object did not get rebuilt/relabelled');
   assert.deepEqual([actor.id,actor.state,actor.glyph,actor.side,actor.pulse],[id,'wind',glyph,initial.side,initial.pulse]);
   assert.ok(actor.timer>0&&actor.timer<=prev.timer&&actor.timer<initial.timer,'same tell, not a restarted or reset attack');
  });

  await lane('reverse true Factory→Ruin portal skips Lab and still resets live G and boss tell',async()=>{
   await open('door');
   assert.equal((await saved()).world.routeVariant,1);
   await local(172);await sim(1);
   assert.deepEqual([(await now()).boss.state,(await now()).boss.glyph],['wind','bossStomp']);
   await local(270,96,-1);
   await aim();await key('KeyG');
   assert.ok((await now()).roundX!==null,'real G harpoon in flight at the actual entrance');
   assert.deepEqual(await run('[shownContext?.kind,shownContext?.door?.to]'),['door','ruin']);
   await key('KeyE');
   const result=await now();
   assert.equal(result.room,'ruin');
   assert.equal(result.roundX,null);
   assert.equal(result.boss.id,fid);
   assert.deepEqual([result.boss.state,result.boss.timer],['approach',0]);
   assert.equal(record(await saved(),'lab'),undefined,'reverse door must not silently create an intermediate Lab visit');
   await key('KeyE');assert.equal((await now()).room,'factory','reciprocal reverse E returns straight to Factory');
  });

  await lane('opposite-plane Ruin→Trial actual E still resets the elite pulse',async()=>{
   await open('eliteDoor');await local(232,96,-1);await sim(1);
   assert.deepEqual([(await now()).elite.id,(await now()).elite.state,(await now()).elite.glyph],[rid,'wind','pulse']);
   await door(264,'trial');
   const result=await now();
   assert.deepEqual([result.elite.id,result.elite.state,result.elite.timer,result.elite.pulse],[rid,'approach',0,false]);
   await key('KeyE');assert.equal((await now()).room,'ruin');
  });

  assert.deepEqual(errors,[]);
  if(failures.length)throw new AggregateError(failures,failures.length+' rail combat acceptance check(s) failed');
 }finally{await h.close()}
})().catch(e=>{console.error(e.message);if(!e.errors)console.error(e);process.exitCode=1});
