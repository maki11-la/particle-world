const assert=require('node:assert/strict');
const M=require('../expedition.js');
const {harness}=require('./harness.cjs');

function legacySave(relation){
 const save=M.fresh();
 const world=save.world;
 M.advanceClock(world.clock,'hall',M.vegetationPeriod*8);
 M.settleResidents(world,null,true);
 world.polity.relation=relation;
 delete world.polity.leadership;
 return save;
}
async function exercise(page,url,{relation,policy,successor,name,allowed}){
 const run=code=>page.evaluate(source=>window.__test.run(source),code);
 const room=()=>run('adventure.room');
 const hint=page.locator('#contextPreview');
 const policyView=()=>run(`(()=>{
  const w=profile.world,report=Expedition.factionReport(w);
  return {owner:Expedition.territoryOwner(w,'workshop'),leader:w.polity.leaders.maintenance,
   areas:report.factions.find(f=>f.id==='maintenance').territories,
   law:['enter','trade','work'].map(action=>Expedition.lawDecision(w,'workshop',null,action).allowed),
   relation:w.polity.relation,organization:w.polity.assembly.events.map(e=>e.kind)};
 })()`);
 const history=()=>run('profile.world.polity.leadership.records');
 const hours=n=>run(`(()=>{
  const c=profile.world.clock,period=Expedition.vegetationPeriod;
  for(let i=0;i<${n};i++){Expedition.advanceClock(c,adventure.room,period-c.ticks%period);expeditionStep();}
 })()`);
 async function door(){
  await run('p.x=expRoomBase()+73;p.y=96;p.dir=1;vy=xrem=yrem=0;playerStun=0;cancelPlayerAttack();refreshExpeditionContext()');
  const label=await hint.textContent();
  await page.keyboard.press('KeyE');
  return {label,room:await room()};
 }
 const guard=()=>run(`(()=>{
  const base=expRoomBase(),e=enemies.find(e=>e.spawnId==='workshop.west');
  p.x=base+86;p.y=96;p.dir=1;vy=xrem=yrem=0;
  e.x=base+107;e.y=97;e.state='approach';e.attackFlash=0;e.vx=e.vy=e.remX=e.remY=0;
  for(const other of enemies)if(other!==e)other.x=base+280;
  sim();
  return {spawn:e.spawnId,owner:e.owner,hp:e.hp,stance:e.factionStance,mode:e.state,wind:e.wind,timer:e.timer};
 })()`);
 await page.addInitScript(save=>{
  window.requestAnimationFrame=()=>0;Math.random=()=>.4;
  const key='particle-world-expedition-v1';
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(save));
 },legacySave(relation));
 await page.goto(url+'/?scene=adventure');
 assert.deepEqual(await run(`[profile.world.polity.leadership.hour,profile.world.polity.leadership.pressure.maintenance,
   profile.world.polity.leadership.records.length,profile.world.polity.affiliation]`),[8,0,0,null],
  'legacy legal state is migrated at the current hour without inventing a past succession');
 const before=await policyView();
 assert.deepEqual(before,{owner:'maintenance',leader:'workshop.technician',areas:['保守工房'],
  law:[true,true,true],relation,organization:[]});
 await hours(2);
 assert.deepEqual(await history(),[],'normal conditions do not manufacture a leader change');
 assert.deepEqual(await policyView(),before);
 const entry=await door();
 assert.match(entry.label,/保守通路・西.*移動/);assert.equal(entry.room,'workshop');
 const guardBefore=await guard();
 assert.deepEqual(guardBefore,{spawn:'workshop.west',owner:'security',hp:43,stance:'neutral',mode:'wind',wind:24,timer:24});

 const fixture=await run(`(()=>{
  const w=profile.world,t=w.residents.people.find(x=>x.id==='workshop.technician');
  t.hunger=0;w.ecology.regions.find(r=>r.id==='workshop').food=8;
  // Exercise the normal facility observation and hourly simulation after
  // a controlled terrain loss, not a fabricated event or changed relation.
  for(const asset of adventure.facilityAssets.filter(x=>x.room==='workshop'))
   for(const i of asset.cells.keys())put(i%W,Math.floor(i/W),0);
  rebuild();observeFacility();
  return [t.room,Expedition.facilityRates(w.facility).find(r=>r.room==='workshop').rate,
   adventure.states.get('workshop').cleared];
 })()`);
 assert.deepEqual(fixture,['workshop',0,false]);
 await hours(3);assert.deepEqual(await history(),[]);
 assert.ok(await run('persistProfile()'));
 await page.reload();
 assert.equal(await room(),'workshop');
 assert.equal(await run('profile.world.polity.leadership.pressure.maintenance'),3);
 assert.deepEqual(await history(),[]);
 await hours(2);assert.deepEqual(await history(),[]);
 await hours(1);
 const events=await history();
 assert.deepEqual(events,[{faction:'maintenance',previous:'workshop.technician',successor,
  policy,cause:'danger',at:16*M.vegetationPeriod}]);
 const after=await policyView();
 assert.deepEqual(after,{...before,leader:successor,law:[allowed,allowed,allowed]},
  'the same territory keeps its owner; actual visitor permissions follow the successor’s policy');
 // Audit, not a new gameplay rule: the current guard uses affiliation,
 // reputation and relation, not the leader or their access policy.
 const guardAfter=await guard();
 assert.deepEqual(guardAfter,guardBefore,'guard stance and live wind-up are not connected to succession policy');
 assert.deepEqual(await run('profile.world.polity.events'),[],'no fabricated hostility or faction reaction');

 await page.locator('#packOpen').click();
 await page.getByText('地域の勢力',{exact:true}).click();
 const area=page.getByRole('region',{name:'保守班',exact:true});
 assert.ok(await area.getByText(new RegExp('指導者 '+name)).isVisible());
 assert.ok(await area.getByText('支配地域：保守工房',{exact:true}).isVisible());
 assert.ok(await page.getByText(new RegExp('保守工房の法域：'+(allowed?'開放':'制限')+'.*来訪者の通行 '+(allowed?'可':'不可'))).isVisible());
 await page.getByRole('button',{name:'編集を閉じる',exact:true}).click();

 assert.equal((await door()).room,'hall','a visitor can always retreat to the hall');
 const reentry=await door();
 assert.equal(reentry.room,allowed?'workshop':'hall');
 assert.match(reentry.label,allowed?/保守通路・西.*移動/:/立入制限/);
 if(allowed)assert.equal((await door()).room,'hall');
 await run("p.x=298;p.y=96;p.dir=1;dash=vy=xrem=yrem=0;adventure.moveTap=null;playerStun=0;for(const e of enemies)e.x=100");
 await page.keyboard.down('KeyD');
 try{await run('for(let i=0;i<14;i++)sim()')}finally{await page.keyboard.up('KeyD')}
 assert.equal(await room(),allowed?'workshop':'hall','the physical walking seam uses the same policy as the explicit door');
 if(!allowed)assert.equal(await run('p.x+p.w'),310);
 await hours(2);await run('persistProfile()');await page.reload();
 assert.deepEqual(await history(),events,'waiting, departing, returning and reloading do not replay a succession');
 assert.deepEqual(await policyView(),after);
 assert.deepEqual(await run('[profile.world.polity.events.length,profile.world.polity.assembly.events.length]'),[0,0]);
 return {policy,entry:allowed,guard:'unchanged',succession:events.length};
}
(async()=>{
 const h=await harness(),errors=[],summary=[];
 try{
  const cases=[
   {relation:0,policy:'security',successor:'maintenance.warden',name:'警備係ソラ',allowed:false},
   {relation:24,policy:'recovery',successor:'maintenance.delegate',name:'調整役ハル',allowed:true},
  ];
  for(const [i,config] of cases.entries()){
   const page=i?await h.browser.newPage({viewport:{width:390,height:844}}):h.page;
   page.on('pageerror',e=>errors.push(e.message));
   summary.push(await exercise(page,h.url,config));
   if(i)await page.close();
  }
  assert.deepEqual(errors,[]);
  console.log('PASS QA-005: real doors/walking border, security vs recovery, legacy/reload deduplication; guard sensitivity to succession is not connected',JSON.stringify(summary));
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
