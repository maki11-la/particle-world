const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
const M=require('../expedition.js');

const home={room:'archive',x:250,y:96},piece={side:1,kind:'floor',material:'wood'};
const storage=[{id:'old-east-roofs',base:'charm',rarity:0,level:1,affixes:[]}];
const pilot={wear:2,stopped:true};
const empty=(id,hp,rest={})=>({id,hp,drops:[],wall:[],...rest});
function fixture(room,variant=0){
 const s=M.fresh();
 Object.assign(s.world,{routeVariant:variant,home,parts:[piece],storage,
  serviceRoute:{id:variant?'fire':'outage',restored:false}});
 s.checkpoint={room,hp:97,rooms:[empty('hall',[0,0]),empty('workshop',[0,0,0]),empty('factory',[0]),
  empty('lab',[0],{labDefense:pilot}),empty('ruin',[0])]};
 assert.ok(M.readSave(JSON.stringify(s)));
 return s;
}
async function driver(page,url,room,variant=0){
 const primary='particle-world-expedition-v1';
 await page.addInitScript(({primary,seed})=>{
  window.requestAnimationFrame=()=>0;Math.random=()=>.4;
  if(!sessionStorage.getItem('map018-east-roofs')){
   sessionStorage.setItem('map018-east-roofs','1');localStorage.setItem(primary,JSON.stringify(seed));
  }
 },{primary,seed:fixture(room,variant)});
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 const open=async()=>{
  await page.goto(url+'/?scene=adventure');
  await run(`window.eastPos=()=>({room:adventure.room,x:p.x,y:p.y,foot:p.y+p.h,ground:grounded(),vy,
   collision:rectOccupied(p.x,p.y),block:blocked,door:shownContext?.door?.to,action:shownContext?.kind,
   attack:!!activeSwing&&activeSwing===window.eastSwing});`);
 };
 await open();
 const pos=()=>run('eastPos()');
 const frames=n=>run(`Array.from({length:${n}},()=>{sim();return eastPos()})`);
 const settle=async n=>(await frames(n)).at(-1);
 const press=k=>page.keyboard.press(k);
 const tap=()=>page.locator('#journeyAction').tap();
 const save=()=>run('Expedition.readSave(localStorage.getItem(saveKey))');
 const safe=p=>assert.ok(p.every(s=>!s.collision),JSON.stringify(p.filter(s=>s.collision)));
 async function held(k,fn){
  await page.keyboard.down(k);
  try{return await fn()}finally{await page.keyboard.up(k)}
 }
 const walk=(k,n)=>held(k,async()=>{const path=await frames(n);safe(path);return path});
 async function travel(x,tolerance=1){
  let s=await pos();
  if(Math.abs(s.x-x)<=tolerance)return s;
  const east=s.x<x,key=east?'KeyD':'KeyA',target=()=>east?s.x>=x-tolerance:s.x<=x+tolerance;
  let stalled=0;
  await page.keyboard.down(key);
  try{
   for(let n=0;n<130&&!target();n++){
    const previous=s;s=await settle(1);safe([s]);assert.equal(s.room,previous.room);
    stalled=previous.x===s.x?stalled+1:0;
    if(stalled>=3&&s.ground){await press('Space');stalled=0;}
   }
  }finally{await page.keyboard.up(key)}
  assert.ok(target()&&Math.abs(s.x-x)<=tolerance+2,JSON.stringify(s));
  return s;
 }
 async function double(first=15,second=5){
  const before=await pos();
  assert.ok(before.ground,JSON.stringify(before));
  await press('Space');const jump=await settle(first);
  await press('Space');const secondJump=await settle(second);
  assert.ok(!jump.ground&&secondJump.foot<jump.foot&&secondJump.vy<0,JSON.stringify([before,jump,secondJump]));
  return secondJump;
 }
 async function roof(k){
  const before=await pos();assert.ok(before.foot>=110&&before.foot<=112&&before.ground,JSON.stringify(before));
  await double(10,6);await walk(k,16);
  const atop=await settle(39);assert.equal(atop.room,before.room);
  assert.ok(atop.foot===76&&atop.ground,JSON.stringify(atop));
  return atop;
 }
 async function door(want,x){
  assert.equal((await pos()).door,want);
  await press('KeyE');
  assert.deepEqual([(await pos()).room,(await pos()).x], [want,x]);
 }
 const rooms=()=>run('expeditionPlane().regions.map(r=>r.id)');
 const protectedState=()=>run(`(()=>{
  const t=captureTerrain(profile.world.removed,true),windowBody=(x,y=111)=>groups.find(b=>b.cells.includes(x+y*W));
  const stable=[1231,1247,1541,1557].map(x=>{
   const g=windowBody(x);return [g?.foundation?.length,Array.from({length:34},(_,i)=>get(x,76+i))];
  });
  const r=Expedition.map.allRooms.find(r=>r.id==='ruin'),c=r.cellar;
  const lane=Array.from({length:c.east-c.west+1},(_,x)=>Array.from({length:25},(_,y)=>get(1550+c.west+x,106+y)));
  return [W,H,stable,lane,Array.from(intactBody(profile.world.parts[0]).cells,i=>a[i]),profile.world.home,profile.world.storage,
   t.bodies.filter(b=>b.fixture&&['lab.instrument','factory.pallet','ruin.box'].includes(b.fixture))];
 })()`);
 return {pos,run,open,frames,settle,press,tap,save,safe,held,walk,travel,double,roof,door,rooms,protectedState};
}
function crossed(path,source,target){
 const i=path.findIndex(s=>s.room===target);
 assert.ok(i>0,JSON.stringify(path));
 const a=path[i-1],b=path[i];
 assert.ok(a.room===source&&!a.ground&&!b.ground&&a.vy>0&&b.vy>a.vy&&b.y>=a.y,JSON.stringify([a,b]));
 assert.ok(Math.abs(b.x-a.x)<=4&&b.y-a.y<=5);
 return b;
}
async function arc(g,direction,{prior=22,attack=false,len=24}={}){
 await g.press('Space');await g.settle(prior);
 if(attack){
  // Use actual held movement to aim the ordinary attack, not game state.
  await g.walk(direction,1);
  await g.press('KeyF');
  assert.equal(await g.run('window.eastSwing=activeSwing;!!eastSwing'),true);
 }
 return g.walk(direction,len);
}
async function hopAcross(g,direction,to,{attackAfter=0}={}){
 const from=(await g.pos()).room,path=[];
 await g.double();
 await g.held(direction,async()=>{
  if(attackAfter){
   path.push(...await g.frames(attackAfter));
   await g.press('KeyF');
   assert.equal(await g.run('window.eastSwing=activeSwing;!!eastSwing'),true);
  }
  for(let i=0;i<18;i++){
   path.push(...await g.frames(4));
   const last=path.at(-1);
   if(last.room===to&&last.ground&&last.foot===76)break;
  }
 });
 g.safe(path);
 const first=crossed(path,from,to);
 if(attackAfter)assert.equal(first.attack,true,'the actual input-driven attack persists into the next area');
 const landing=path.at(-1);
 assert.ok(landing.room===to&&landing.ground&&landing.foot===76,JSON.stringify(landing));
 return landing;
}
const surface=async(g,x,foot)=>{
 await g.travel(x);const p=await g.settle(44);
 assert.ok(p.ground&&p.foot===foot,JSON.stringify(p));
 return p;
};

async function factoryLab(page,url){
 const g=await driver(page,url,'lab');
 assert.deepEqual(await g.rooms(),['factory','lab','ruin'],'normal Lab link is independent of Archive discovery');
 const original=await g.protectedState();
 assert.ok(original[2].every(([feet,stone])=>feet===11&&stone.every(m=>m===2)));
 await g.door('factory',1200);
 await surface(g,1185,112);await g.roof('KeyD');
 await g.run("profile.world.polity.owners.lab='maintenance';profile.world.polity.relation=-30");
 const blocked=await arc(g,'KeyD');
 assert.ok(blocked.every(s=>s.room==='factory'&&s.x+7<=1240));
 assert.equal(blocked.at(-1).block,'立入制限');
 await surface(g,1217,76);
 await g.run('profile.world.polity.relation=24');
 const allowed=await arc(g,'KeyD',{attack:true});
 assert.ok(crossed(allowed,'factory','lab').attack);
 await surface(g,1317,112);await g.roof('KeyA');
 await surface(g,1264,76);
 await g.run("profile.world.polity.owners.factory='maintenance';profile.world.polity.relation=-30");
 const westBlocked=await arc(g,'KeyA');
 assert.ok(westBlocked.every(s=>s.room==='lab'&&s.x>=1240));
 assert.equal(Math.min(...westBlocked.map(s=>s.x)),1240);
 assert.equal(await g.run("visitorLaw('factory','enter')"),false);
 // A denied shortcut leaves the player on the Lab side of a real gap.
 // Drop to its existing lower support, then use two real jumps to retreat.
 const gap=await g.settle(42);
 assert.ok(gap.room==='lab'&&gap.x===1240&&gap.ground&&gap.foot>=110,JSON.stringify(gap));
 await g.double(10,6);await g.walk('KeyD',15);
 const safeRoof=await g.settle(40);
 assert.ok(safeRoof.room==='lab'&&safeRoof.foot===76&&safeRoof.ground,JSON.stringify(safeRoof));
 await surface(g,1264,76);
 await g.run('profile.world.polity.relation=24');
 crossed(await arc(g,'KeyA'),'lab','factory');
 assert.equal((await g.save()).checkpoint.room,'factory');
 assert.deepEqual(await g.protectedState(),original);
 // Actual rehydration keeps the old pilot's distinct wear/HP ledger and its
 // uncredited stop, including while resuming the other room.
 await g.open();
 const s=await g.save();
 assert.deepEqual([(await g.pos()).room,(await g.pos()).x],['factory',955]);
 assert.deepEqual(s.checkpoint.rooms.find(r=>r.id==='lab').labDefense,pilot);
 assert.deepEqual(s.checkpoint.rooms.find(r=>r.id==='lab').hp,[0]);
 assert.deepEqual([s.xp,s.inventory,s.shards,s.world.serviceRoute],[0,[],0,{id:'outage',restored:false}]);
 assert.deepEqual(await g.protectedState(),original);
}

async function ruin(page,url,variant){
 const g=await driver(page,url,'ruin',variant),original=await g.protectedState();
 if(variant){
  assert.deepEqual(await g.rooms(),['lab','ruin']);
  await g.door('factory',1200);
  assert.deepEqual(await g.rooms(),['factory']);
  await surface(g,1185,112);await g.roof('KeyD');
  const closed=await arc(g,'KeyD');
  assert.ok(closed.every(s=>s.room==='factory'&&s.x+7<=1240));
  assert.equal(closed.at(-1).x,1233);
  await surface(g,1185,112);await surface(g,1200,112);
  await g.door('ruin',1578);
  // Reverse's physical Lab crossing remains valid in both directions even
  // though its two old portal endpoints are not the ends of this roof.
  await surface(g,1603,106);
  await hopAcross(g,'KeyA','lab');
 }
 else await g.door('lab',1511);
 await surface(g,1496,112);
 await hopAcross(g,'KeyD','ruin',{attackAfter:22});
 if(!variant){
  await g.settle(22);await surface(g,1574,76);
  await g.run("profile.world.polity.owners.lab='maintenance';profile.world.polity.relation=-30");
  const onlyRuin=await arc(g,'KeyA');
  assert.ok(onlyRuin.every(s=>s.room==='ruin'&&s.x>=1550));
  assert.equal(Math.min(...onlyRuin.map(s=>s.x)),1550);
  const gap=await g.settle(38);
  assert.ok(gap.room==='ruin'&&gap.x===1550&&gap.ground&&gap.foot>=110,JSON.stringify(gap));
  await g.double(10,6);await g.walk('KeyD',15);
  const back=await g.settle(36);assert.ok(back.room==='ruin'&&back.ground&&back.foot===76,JSON.stringify(back));
  await g.run("profile.world.polity.owners.lab=null;profile.world.polity.relation=24");
 }
 await surface(g,1604,106);
 await hopAcross(g,'KeyA','lab');
 if(!variant){
  await g.run("profile.world.polity.owners.ruin='maintenance';profile.world.polity.relation=-30");
  const onlyLab=await arc(g,'KeyD');
  assert.ok(onlyLab.every(s=>s.room==='lab'&&s.x+7<=1550));
  assert.equal(onlyLab.at(-1).block,'立入制限');
  await surface(g,1525,76);
  await g.run("profile.world.polity.owners.ruin=null;profile.world.polity.relation=24");
 }
 assert.deepEqual(await g.protectedState(),original);
 const s=await g.save();
 assert.deepEqual([s.checkpoint.room,s.world.routeVariant,s.xp,s.shards,s.inventory],
  ['lab',variant,0,0,[]]);
 assert.deepEqual(s.checkpoint.rooms.find(r=>r.id==='lab').labDefense,pilot);
 if(variant){
  await surface(g,1496,112);await surface(g,1511,112);
  await g.door('trial',1888);
  assert.deepEqual(await g.rooms(),['trial',...Array.from({length:9},(_,i)=>'frontier'+i)]);
  await g.door('lab',1511);
 }else{
  // The existing roof is not a hidden floor. A real starter shot chips a
  // piece, the actual rigid solver separates it, and regular save retains it.
  const span=()=>g.run(`(()=>{
   const b=groups.find(g=>g.foundation?.includes(1541+111*W));
   return [b.cells.length,Array.from(b.foundation).sort((a,b)=>a-b)];
  })()`);
  assert.ok((await g.pos()).foot===76);
  // Approach once from the west so facing is gained by normal movement,
  // not by a duplicate right tap that would start a real dash.
  await surface(g,1519,76);await surface(g,1530,76);
  assert.equal(await g.run('p.dir'),1);
  const beforeShot=await span();
  for(let i=0;i<14;i++)await g.press('KeyX');
  let afterShot=beforeShot,shots=[];
  for(let i=0;i<3&&afterShot[0]>=beforeShot[0];i++){
   await g.press('KeyG');await g.settle(43);
   afterShot=await span();shots.push([await g.pos(),afterShot[0]]);
  }
  assert.ok(afterShot[0]<beforeShot[0],'a real starter attack separated physical roof cells: '+JSON.stringify(shots));
  assert.deepEqual(afterShot[1],beforeShot[1],'the normal shot did not regenerate or teleport the foundation');
  await surface(g,1496,112);await surface(g,1511,112);
  await g.door('ruin',1578);
  // Return through the existing portal to make the saved geometry available
  // at the original Lab spawn after reloading, with no repair or regenerate.
  await g.door('lab',1511);
  await g.open();
  assert.deepEqual(await span(),afterShot);
  assert.deepEqual([(await g.pos()).room,(await g.pos()).x],['lab',1266]);
 }
}

(async()=>{
 const h=await harness(),errors=[];
 try{
  const phone=()=>h.browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  const live=await phone();live.on('pageerror',e=>errors.push(e.message));await factoryLab(live,h.url);await live.close();
  const normal=h.page;normal.on('pageerror',e=>errors.push(e.message));await ruin(normal,h.url,0);await normal.close();
  const reverse=await phone();reverse.on('pageerror',e=>errors.push(e.message));await ruin(reverse,h.url,1);
  assert.deepEqual(errors,[]);
  console.log('PASS connected eastern roofs: Factory–Lab only on normal itinerary, Lab–Ruin in both, original geometry and v1 pilot, real damage, legacy portals and separate Trial');
 }finally{await h.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
