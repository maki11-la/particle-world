const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
const M=require('../expedition.js');

const archive='旧遺失物庫',factory='旧組立工場',width=M.terrainWidth;
const home={room:'archive',x:250,y:96},part={side:1,kind:'floor',material:'wood'};
const storage=[{id:'factory-roof-before',base:'charm',rarity:0,level:1,affixes:[]}];
const oldHole=1086+112*width,oldFatigue=1087+112*width,oldRoofHole=969+76*width;

function saveFixture(open){
 const s=M.fresh();
 if(open){
  Object.assign(s.world,{home,parts:[part],storage});
  s.world.polity.owners.factory='maintenance';
 }
 s.checkpoint={room:open?'archive':'factory',hp:92,archiveOpen:open,rooms:[
  {id:'hall',hp:[0,0],drops:[],wall:[]},{id:'workshop',hp:[0,0,0],drops:[],wall:[]},
  open?{id:'archive',hp:[],drops:[],wall:[]}:{id:'factory',hp:[60],drops:[],wall:[]}
 ]};
 assert.ok(M.readSave(JSON.stringify(s)));
 return s;
}
function setup(page,initial){
 return page.addInitScript(({initial,key})=>{
  requestAnimationFrame=f=>(window.roofFrame=f,0);
  Math.random=()=>.4;
  if(!sessionStorage.getItem('seed-first-factory-roof')){
   sessionStorage.setItem('seed-first-factory-roof','1');
   localStorage.setItem(key,JSON.stringify(initial));
  }
 },{initial,key:'particle-world-expedition-v1'});
}
function driver(page){
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 const install=()=>run(`window.fRoof=()=>({room:adventure.room,x:p.x,y:p.y,foot:p.y+p.h,view:expViewPixel,
  on:grounded(),vertical:vy,collision:rectOccupied(p.x,p.y),context:shownContext?.kind,blocked,
  swing:!!activeSwing&&activeSwing===window.fRoofSwing,age:activeSwing?.age});`);
 const pos=()=>run('fRoof()');
 const press=code=>page.keyboard.press(code);
 const steps=n=>run(`(()=>{
  const real=performance.now;let ms=0;performance.now=()=>ms+=.05;
  try{return Array.from({length:${n}},()=>{roofFrame(last+17);return fRoof()})}
  finally{performance.now=real}
 })()`);
 const settled=async n=>(await steps(n)).at(-1);
 const walk=async(code,n)=>{
  await page.keyboard.down(code);
  try{return await steps(n)}finally{await page.keyboard.up(code)}
 };
 const safe=states=>assert.ok(states.every(s=>!s.collision),JSON.stringify(states.filter(s=>s.collision)));
 async function travel(x,range=1){
  let s=await pos();
  if(Math.abs(x-s.x)<=range)return s;
  const right=s.x<x,code=right?'KeyD':'KeyA',target=()=>right?s.x>=x-range:s.x<=x+range;
  let stalls=0;
  await page.keyboard.down(code);
  try{
   for(let n=0;n<190&&!target();n++){
    const before=s;s=await settled(1);safe([s]);
    assert.equal(s.room,before.room,'walking the original floor does not change rooms');
    stalls=s.x===before.x?stalls+1:0;
    if(stalls>=2&&s.on){await press('Space');stalls=0;}
   }
  }finally{await page.keyboard.up(code)}
  assert.ok(target()&&Math.abs(s.x-x)<=range+3,JSON.stringify(s));
  return s;
 }
 async function climb(key,x){
  const from=await pos();
  assert.ok(from.foot>=110&&from.foot<=112&&from.on,JSON.stringify(from));
  await press('Space');
  const first=await settled(10);assert.ok(!first.on&&first.vertical<0&&first.foot<93);
  await press('Space');
  const second=await settled(6);assert.ok(second.foot<76&&second.vertical<first.vertical);
  safe(await walk(key,16));
  const landed=await settled(43);
  assert.ok(landed.room===from.room&&Math.abs(landed.x-x)<=3&&landed.foot===76&&landed.on,JSON.stringify(landed));
  return landed;
 }
 const saved=()=>run('Expedition.readSave(localStorage.getItem(saveKey))');
 const known=name=>run(`expeditionMapInfo().areas.find(entry=>entry.name===${JSON.stringify(name)})`);
 return {run,install,pos,press,steps,settled,walk,safe,travel,climb,saved,known};
}
function continuity(c,path,from,to){
 c.safe(path);
 const first=path.findIndex(s=>s.room===to);
 assert.ok(first>0,JSON.stringify(path));
 const previous=path[first-1],now=path[first];
 assert.equal(previous.room,from);
 assert.ok(!now.on&&!previous.on&&now.vertical>previous.vertical&&now.vertical>0&&now.y>=previous.y);
 assert.ok(Math.abs(now.x-previous.x)<=4&&Math.abs(now.y-previous.y)<=5);
 assert.ok(Math.abs(now.view-previous.view)<34,'no camera reset on the falling region transition');
 return now;
}
function geometry(c){
 return c.run(`(()=>{
  const cells=(lo,hi,top,bed)=>Array.from({length:hi-lo},(_,i)=>Array.from({length:bed-top},(_,j)=>get(lo+i,top+j)));
  return [cells(921,924,76,112),cells(937,940,76,112),cells(924,937,74,77),
   get(921,112),get(937,112),cellarPresent(Expedition.map.allRooms.find(r=>r.id==='ruin')),
   expeditionRegionAt(1240,96,'factory')];
 })()`);
}

async function concealed(page,url){
 const c=driver(page);
 await setup(page,saveFixture(false));
 await page.goto(url+'/?scene=adventure');await c.install();
 assert.deepEqual([(await c.pos()).room,(await c.pos()).x],['factory',955]);
 await c.travel(988);
 await c.climb('KeyA',956);
 assert.deepEqual(await c.run('expeditionPlane().regions.map(r=>r.id)'),['factory','lab','ruin']);
 assert.equal(await c.known(archive),undefined);
 await c.press('Space');await c.settled(23);
 const attempt=await c.walk('KeyA',27);c.safe(attempt);
 assert.ok(attempt.every(s=>s.x>=930&&s.room==='factory'),JSON.stringify(attempt));
 assert.equal(attempt.at(-1).x,930,'unseen Archive is a real movement bound even above the roof');
 assert.equal(await c.run('traceProjectile(946,55,911,55).blocked'),true);
 assert.equal((await c.saved()).checkpoint.rooms.some(r=>r.id==='archive'),false);
 assert.deepEqual([await c.run('profile.shards'),await c.run('adventure.archiveOpen')],[0,false]);
}

async function legal(page,url){
 const c=driver(page);
 await setup(page,saveFixture(true));
 await page.goto(url+'/?scene=adventure');await c.install();
 // Generate an old damaged snapshot as input, not a bridge or change to
 // either seam. Import uses the ordinary, validated v1 format.
 assert.equal(await c.run(`(()=>{
  const s=Expedition.readSave(localStorage.getItem(saveKey)),t=captureTerrain();
  t.fixed.push([${oldHole},1,0]);t.fixed.sort((a,b)=>a[0]-b[0]);
  t.damage.push([${oldFatigue},.375]);t.damage.sort((a,b)=>a[0]-b[0]);
  const roof=t.bodies.find(b=>b.runs.some(([i,n,m])=>i<=${oldRoofHole}&&${oldRoofHole}<i+n&&m===4));
  if(!roof)return false;
  roof.runs=roof.runs.flatMap(([i,n,m])=>i>${oldRoofHole}||i+n<=${oldRoofHole}?
   [[i,n,m]]:[[i,${oldRoofHole}-i,m],[${oldRoofHole}+1,i+n-${oldRoofHole}-1,m]].filter(r=>r[1]));
  const legacy=Expedition.readSave(JSON.stringify({...s,world:{...s.world,terrain:t}}));
  return !!legacy&&importProfile(legacy);
 })()`),true);
 const owns=()=>c.run(`[profile.world.home,profile.world.parts,profile.world.storage,
  Array.from(intactBody(profile.world.parts[0]).cells,i=>a[i]),a[${oldHole}],cellDamage(${oldFatigue}),a[${oldRoofHole}]]`);
 const privateSnapshot=[home,[part],storage,Array(10).fill(4),0,.375,0];
 assert.deepEqual(await owns(),privateSnapshot);
 const stock=await geometry(c);
 assert.ok(stock[0].flat().every(m=>m===2)&&stock[1].flat().every(m=>m===2)&&stock[2].flat().every(m=>m===0));
 assert.deepEqual(stock.slice(3),[2,2,true,'lab'],'old ground and courtyard unchanged with the Lab on the normal shared plane');
 assert.deepEqual([(await c.pos()).room,(await c.pos()).x],['archive',677]);
 await c.travel(875);
 let roof=await c.climb('KeyD',907);
 assert.match(await page.locator('#objective').textContent(),/屋根の隙間を跳ぶと旧組立工場へ/);
 assert.deepEqual(await c.known(factory),{name:factory,visited:false});
 const before=await c.saved();

 // Changing an existing lawful restriction while against the seam never
 // enters, pays for, or fabricates a visit to the other room.
 await c.run('profile.world.polity.relation=-30');
 assert.equal(await c.run("visitorLaw('factory','enter')"),false);
 assert.equal(await c.known(factory),undefined);
 await c.press('Space');await c.settled(23);
 const locked=await c.walk('KeyD',23);c.safe(locked);
 assert.ok(locked.every(s=>s.x+7<=930&&s.room==='archive'),JSON.stringify(locked));
 assert.equal(locked.at(-1).x,923);
 assert.equal(await c.run("adventure.states.has('factory')"),false);
 assert.deepEqual((await c.saved()).checkpoint.rooms,before.checkpoint.rooms);
 await c.travel(910);
 roof=await c.settled(12);assert.ok(roof.on&&roof.foot===76,JSON.stringify(roof));

 await c.run('profile.world.polity.relation=24');
 await c.press('Space');await c.settled(22);
 await c.press('KeyF');
 assert.equal(await c.run('window.fRoofSwing=activeSwing;!!fRoofSwing'),true);
 const arriving=continuity(c,await c.walk('KeyD',23),'archive','factory');
 assert.ok(arriving.swing&&arriving.age>1,'preserves the live actual melee swing while falling');
 const arrived=await c.settled(38);
 assert.ok(arrived.on&&arrived.foot===76,JSON.stringify(arrived));
 assert.deepEqual(await c.known(factory),{name:factory,visited:true});
 let durable=await c.saved();
 assert.equal(durable.checkpoint.room,'factory');
 assert.deepEqual(durable.checkpoint.rooms.filter(r=>r.id==='factory').map(r=>r.spawnIds),[['factory.east']]);
 assert.deepEqual([durable.xp,durable.shards,durable.inventory],[before.xp,before.shards,before.inventory]);

 // Walk off the original roof, fall to the physical Factory ground,
 // then climb its real west roof and return without either original door.
 await c.travel(988);
 const down=await c.steps(31);c.safe(down);
 assert.ok(down.at(-1).foot===112&&down.at(-1).on&&down.at(-1).room==='factory',JSON.stringify(down.at(-1)));
 roof=await c.climb('KeyA',956);
 await c.press('Space');await c.settled(22);
 continuity(c,await c.walk('KeyA',24),'factory','archive');
 await c.settled(39);
 assert.equal((await c.saved()).checkpoint.room,'archive');
 assert.deepEqual(await geometry(c),stock,'the original roof gaps and pillars are not rewritten by visiting either side');
 assert.deepEqual(await owns(),privateSnapshot);
 await page.reload();await c.install();
 assert.deepEqual([(await c.pos()).room,(await c.pos()).x,(await c.pos()).y],['archive',677,96]);
 assert.deepEqual(await owns(),privateSnapshot);
 assert.deepEqual(await geometry(c),stock);
 assert.deepEqual((await c.saved()).world.terrain.width,width);

 // The real old room entrance is a guaranteed retreat when Factory and
 // Workshop are restricted, and must remain a distinct portal.
 await c.run('profile.world.polity.relation=-30');
 assert.deepEqual(await c.run("['hall','workshop','factory'].map(id=>visitorLaw(id,'enter'))"),[true,false,false]);
 assert.equal((await c.pos()).context,'door');
 await c.press('KeyE');
 assert.deepEqual([(await c.pos()).room,(await c.pos()).x],['hall',132]);
 assert.deepEqual(await owns(),privateSnapshot);
}

(async()=>{
 const h=await harness(),errors=[];
 try{
  h.page.on('pageerror',e=>errors.push(e.message));await concealed(h.page,h.url);
  const mobile=await h.browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  mobile.on('pageerror',e=>errors.push(e.message));await legal(mobile,h.url);
  assert.deepEqual(errors,[]);
  console.log('PASS MAP-018 Factory roof: both climbs from the original 1F, falling live attack on returnable shared edge, discovery and jurisdiction, unaltered v1 terrain and Hall escape');
 }finally{await h.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
