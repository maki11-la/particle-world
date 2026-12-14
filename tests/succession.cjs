const assert=require('node:assert/strict');
const M=require('../expedition.js');
const {harness}=require('./harness.cjs');
function model(){
 const save=M.fresh(),w=save.world,run={archiveOpen:false,states:new Map([['hall',{cleared:true}],['workshop',{cleared:false}]])};
 const merchant=w.residents.people[0],hall=w.ecology.regions.find(r=>r.id==='hall');
 hall.food=0;hall.foodCarry=0;merchant.hunger=85;
 const hour=()=>{M.advanceClock(w.clock,'hall',M.vegetationPeriod);return M.settleLeadership(w,run);};
 for(let i=0;i<5;i++)assert.equal(hour(),0);
 assert.equal(w.polity.leaders.station,'hall.trader');
 assert.equal(hour(),1);
 const change=w.polity.leadership.records[0];
 assert.deepEqual([change.previous,change.successor,change.policy,change.cause],['hall.trader','station.quartermaster','ration','shortage']);
 assert.ok(!M.residentReport(w).some(r=>r.id==='hall.trader'));
 assert.equal(M.factionReport(w).factions[0].leader,'備蓄係ユキ');
 assert.equal(hour(),0);
 assert.equal(w.polity.leadership.records.length,1);
 run.archiveOpen=true;hall.food=5;
 assert.equal(M.supplyReport(w,run).capacity,0,'ration policy reserves extra food locally');
 const raw=JSON.stringify(save);
 assert.deepEqual(M.readSave(raw).world.polity,w.polity);
 const broken=JSON.parse(raw);broken.world.polity.leaders.station='hall.trader';
 assert.equal(M.readSave(JSON.stringify(broken)),null,'leader and succession record must agree');
 const old=M.fresh();delete old.world.polity.leadership;
 assert.deepEqual(M.readSave(JSON.stringify(old)).world.polity.leadership.records,[]);
 for(const [relation,policy] of [[24,'recovery'],[0,'security']]){
  const state=M.fresh().world,staff=state.ecology.regions.find(r=>r.id==='workshop');
  staff.food=8;state.polity.relation=relation;
  state.facility.objects=[{room:'workshop',available:1,total:20}];
  for(let i=0;i<6;i++){M.advanceClock(state.clock,'hall',M.vegetationPeriod);M.settleLeadership(state,run);}
  assert.deepEqual(state.polity.leadership.records.map(x=>[x.faction,x.policy,x.cause]),[['maintenance',policy,'danger']]);
  assert.equal(M.lawDecision(state,'workshop',null,'enter').allowed,policy!=='security');
 }
}
(async()=>{
 model();
 const h=await harness(),page=h.page,errors=[];
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;});
  await page.setViewportSize({width:390,height:844});await page.goto(h.url+'/?scene=adventure');
  await run(`(()=>{
   for(const e of enemies)defeatEnemy(e);expeditionStep();
   for(const r of profile.world.ecology.regions){r.farmArea=0;r.food=0;r.foodCarry=0}
   profile.world.residents.people[0].hunger=90;
   for(let i=0;i<6;i++){Expedition.advanceClock(profile.world.clock,adventure.room,Expedition.vegetationPeriod);expeditionStep();}
   persistProfile();
  })()`);
  assert.equal(await run("profile.world.polity.leaders.station"),'station.quartermaster');
  await page.reload();
  assert.equal(await run("profile.world.polity.leadership.records.length"),1);
  await page.locator('#packOpen').click();
  await page.getByText('地域の勢力',{exact:true}).click();
  assert.ok(await page.getByText('駅の共同体：ナギの死亡後、備蓄係ユキが継承（備蓄・配給優先）',{exact:true}).isVisible());
  assert.ok(await page.getByText('政策：備蓄・配給優先',{exact:true}).isVisible());
  assert.deepEqual(errors,[]);
  console.log('PASS CIV-004: sustained risk, policy-dependent succession, actual hourly update, bounded history, legacy/reload and mobile UI');
 }finally{await h.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
