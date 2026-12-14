const assert=require('node:assert/strict');
const Expedition=require('../expedition.js');
const {harness}=require('./harness.cjs');

const east=['hall','workshop','archive','factory','lab','ruin'];
const journey=[...east,...east.slice(0,-1).reverse()];
const borders={hall:0,workshop:310,archive:620,factory:930,lab:1240,ruin:1550};
const checkpoint=Expedition.fresh();
checkpoint.world.routeVariant=0;
checkpoint.world.serviceRoute={id:'outage',restored:false};
checkpoint.checkpoint={room:'hall',hp:100,archiveOpen:true,
 rooms:Object.entries({hall:[0,0],workshop:[0,0,0],factory:[0],lab:[0],ruin:[0]})
  .map(([id,hp])=>({id,hp,wall:[],drops:[]}))};
assert.ok(Expedition.readSave(JSON.stringify(checkpoint)));

(async()=>{
 const h=await harness(),{page}=h;
 const errors=[],visits=[],crossings=[];
 let current,leg='Hall start';
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 const press=key=>page.keyboard.press(key);
 const initial='particle-world-expedition-v1';
 const state='({room:adventure.room,x:p.x,y:p.y,w:p.w,foot:p.y+p.h,on:grounded(),vy,blocked,occupied:rectOccupied(p.x,p.y),tick})';
 page.on('pageerror',e=>errors.push(e.message));
 function observe(s){
  assert.equal(s.occupied,false,leg+': body embedded: '+JSON.stringify(s));
  if(!current)visits.push(s.room);
  else {
   assert.equal(s.tick,current.tick+1,leg+': no skipped or reset simulation step');
   assert.ok(Math.abs(s.x-current.x)<=4&&Math.abs(s.y-current.y)<=12,
    leg+': world coordinate discontinuity: '+JSON.stringify([current,s]));
   if(s.room!==current.room){
    assert.equal(s.room,journey[visits.length],leg+': unexpected room');
    const edge=Math.max(borders[s.room],borders[current.room]);
    const crossing=s.x>current.x?s.x-edge:edge-s.x-s.w;
    assert.ok(crossing>=0&&crossing<=3,leg+': selection must occur when the whole body clears the physical boundary');
    assert.ok(Math.abs(s.y-current.y)<=5,leg+': height cannot snap across a seam');
    crossings.push([current.room,s.room,current.x,s.x,s.foot]);visits.push(s.room);
   }
  }
  return current=s;
 }
 async function step(count=1){
  const path=await run(`(()=>{
   const prior=performance.now;let t=0;performance.now=()=>t+=.05;
   try{return Array.from({length:${count}},()=>{sim();return ${state}})}
   finally{performance.now=prior;}
  })()`);
  for(const sample of path)observe(sample);
  return current;
 }
 async function held(key,fn){
  await page.keyboard.down(key);
  try{return await fn()}finally{await page.keyboard.up(key)}
 }
 const move=(key,n)=>held(key,()=>step(n));
 async function travel(x,{leap=false}={}){
  const direction=x>=current.x?1:-1,key=direction>0?'KeyD':'KeyA';
  const reached=()=>direction*(current.x-x)>=-1;
  if(reached())return current;
  let stationary=0,air=0;
  await held(key,async()=>{
   for(let n=0;n<280&&!reached();n++){
    const before=current;await step();
    stationary=before.x===current.x?stationary+1:0;
    if(current.on)air=0;
    else air++;
    if(stationary>=3&&current.on){await press('Space');stationary=0;}
    if(leap&&air===10)await press('Space');
   }
  });
  assert.ok(reached()&&Math.abs(current.x-x)<=3,leg+': unreachable x='+x+' at '+JSON.stringify(current));
  return current;
 }
 async function surface(x,foot,opts){
  await travel(x,opts);await step(46);
  assert.ok(current.on&&current.foot===foot,leg+': missing footing at '+x+' '+JSON.stringify(current));
 }
 async function double(){
  assert.ok(current.on,leg+': jump must begin from real solid ground '+JSON.stringify(current));
  await press('Space');await step(10);
  assert.ok(!current.on&&current.vy<0,leg+': no first step of jump');
  await press('Space');await step(6);
  assert.ok(!current.on&&current.vy<0&&current.foot<76,leg+': second jump has not reached the roof');
 }
 async function highJump(height){
  assert.ok(current.on,leg+': high jump must begin on a real floor');
  await press('Space');await step(18);await press('Space');await step(12);
  assert.ok(current.foot<height,leg+': high jump does not clear the scaffold: '+JSON.stringify(current));
 }
 async function roof(key){
  const room=current.room;
  await double();await move(key,16);await step(43);
  assert.ok(current.room===room&&current.on&&current.foot===76,leg+': roof approach '+JSON.stringify(current));
 }
 async function gap(key,to,{fromGround=false}={}){
  const from=current.room;
  if(fromGround)await double();
  else {await press('Space');await step(22);}
  await held(key,async()=>{
   for(let i=0;i<18&&(current.room!==to||!current.on||current.foot!==76);i++)await step(4);
  });
  assert.ok(current.room===to&&current.on&&current.foot===76,
   leg+': blocked '+from+' -> '+to+' at '+JSON.stringify(current));
 }
 try{
  await page.addInitScript(({initial,checkpoint})=>{
   window.requestAnimationFrame=()=>0;
   Math.random=()=>.4;
   localStorage.setItem(initial,JSON.stringify(checkpoint));
  },{initial,checkpoint});
  await page.goto(h.url+'/?scene=adventure');
  observe(await run(state));
  // Pre-cleared defenders and an already-discovered Archive isolate the route.
  // Neither position nor terrain is scripted. From here on the only player
  // actions are physical A/D and Space; no E, explicit doors, reload or restore.
  assert.deepEqual([current.room,current.x,current.foot],['hall',25,112]);

  leg='Hall -> Workshop surface';
  await travel(337,{leap:true});
  leg='Workshop -> Archive roof';
  await surface(565,112,{leap:true});await roof('KeyD');await surface(602,76);
  await gap('KeyD','archive');

  leg='Archive -> Factory roof';
  await surface(875,112,{leap:true});await roof('KeyD');await surface(910,76);
  await gap('KeyD','factory');

  leg='Factory -> Lab roof';
  await surface(1185,112,{leap:true});await roof('KeyD');await surface(1217,76);
  await gap('KeyD','lab');

  leg='Lab -> Ruin roof';
  await travel(1375,{leap:true});await step(45);
  await highJump(63);await travel(1420);await step(44);
  assert.ok(current.on&&current.foot===63,'Lab scaffold roof '+JSON.stringify(current));
  await surface(1496,112,{leap:true});
  await gap('KeyD','ruin',{fromGround:true});
  assert.deepEqual(visits,east);
  let durable=await run('Expedition.readSave(localStorage.getItem(saveKey))');
  assert.equal(durable?.checkpoint.room,'ruin');
  assert.equal(durable.checkpoint.rooms.some(r=>r.id==='trial'),false);

  leg='Ruin -> Lab roof';
  await surface(1574,76);await gap('KeyA','lab');

  leg='Lab -> Factory roof';
  await travel(1434,{leap:true});await step(44);
  await highJump(63);await travel(1396);await step(44);
  assert.ok(current.on&&current.foot===63,'Lab return scaffold roof '+JSON.stringify(current));
  await surface(1317,112,{leap:true});await roof('KeyA');await surface(1264,76);
  await gap('KeyA','factory');

  leg='Factory -> Archive roof';
  // Ascend above the original full-height westbound scaffold support
  // before moving sideways; jumping beneath the overhang hits its soffit.
  await travel(1068,{leap:true});await step(44);
  await highJump(68);await travel(1048);await step(43);
  assert.ok(current.on&&current.foot<=68,'Factory return scaffold roof '+JSON.stringify(current));
  await surface(988,112,{leap:true});await roof('KeyA');await surface(954,76);
  await gap('KeyA','archive');

  leg='Archive -> Workshop roof';
  await surface(681,112,{leap:true});await roof('KeyA');await surface(644,76);
  await gap('KeyA','workshop');

  leg='Workshop -> Hall surface';
  await travel(273,{leap:true});await step(42);
  assert.ok(current.room==='hall'&&current.on);
  assert.deepEqual(visits,journey);
  durable=await run('Expedition.readSave(localStorage.getItem(saveKey))');
  assert.equal(durable?.checkpoint.room,'hall');
  assert.deepEqual(durable.checkpoint.rooms.map(r=>r.id).sort(),east.slice().sort());
  assert.deepEqual([durable.xp,durable.shards,durable.inventory,durable.checkpoint.cacheTaken],[0,0,[],false]);
  assert.deepEqual(errors,[]);
  console.log('PASS one continuous out-and-back journey',JSON.stringify({visits,crossings,final:current}));
 }catch(e){
  console.error('Journey trace',JSON.stringify({leg,visits,crossings,last:current}));
  throw e;
 }finally{await h.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
