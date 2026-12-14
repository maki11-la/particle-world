const assert=require('node:assert/strict');
const M=require('../expedition.js');
const {harness}=require('./harness.cjs');

function model(){
 const save=M.fresh(),w=save.world,run={archiveOpen:false,states:new Map([['hall',{cleared:false}],['workshop',{cleared:false}]])};
 const stock=id=>w.ecology.regions.find(r=>r.id===id),trader=()=>M.residentReport(w).find(r=>r.id==='hall.trader');
 const step=()=>{M.advanceClock(w.clock,'hall',M.vegetationPeriod);M.settleResidents(w,run);};
 stock('archive').food=8;stock('workshop').food=8;stock('hall').food=8;
 step();step();
 assert.equal(trader().room,'hall','unsafe destination and closed secret passage both block evacuation');
 assert.equal(trader().pressure,2);
 run.archiveOpen=true;
 step();
 assert.deepEqual([trader().room,trader().action,trader().lastMove,trader().moves],['archive','evacuate','danger',1]);
 assert.equal(M.settleResidents(w,run),0);
 assert.equal(trader().moves,1);
 assert.deepEqual(M.settlementReport(w,run).find(r=>r.room==='archive'),{room:'archive',name:'旧遺失物庫',population:1,refugees:1,settled:0,returned:0});
 step();step();step();
 assert.ok(trader().settled,'a safe supplied refuge becomes settled');
 assert.equal(trader().room,'archive');
 run.states.get('hall').cleared=true;
 step();
 assert.deepEqual([trader().room,trader().lastMove,trader().moves],['hall','return',2]);
 step();step();step();
 assert.equal(M.settlementReport(w,run).find(r=>r.room==='hall').returned,1,'settled arrivals rebuild local occupancy');
 assert.deepEqual(M.readSave(JSON.stringify(save)).world.residents,w.residents);
 const old=JSON.parse(JSON.stringify(save));
 for(const person of old.world.residents.people)for(const k of ['room','pressure','stable','moves','lastMove'])delete person[k];
 assert.deepEqual(M.residentReport(M.readSave(JSON.stringify(old)).world).map(r=>r.room),['hall','workshop']);
 const invalid=JSON.parse(JSON.stringify(save));invalid.world.residents.people[0].room='nowhere';
 assert.equal(M.readSave(JSON.stringify(invalid)),null);
 const hungry=M.fresh(),h=hungry.world,rr={states:new Map([['hall',{cleared:true}],['workshop',{cleared:true}]])};
 h.ecology.regions.find(r=>r.id==='hall').food=0;
 h.ecology.regions.find(r=>r.id==='workshop').food=10;
 for(let i=0;i<3;i++){M.advanceClock(h.clock,'hall',M.vegetationPeriod);M.settleResidents(h,rr);}
 assert.deepEqual(M.residentReport(h).filter(r=>r.lastMove).map(r=>[r.room,r.lastMove,r.action]),[['workshop','shortage','evacuate']]);
}

(async()=>{
 model();
 const h=await harness(),page=h.page,errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 try{
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;});
  await page.setViewportSize({width:390,height:844});await page.goto(h.url+'/?scene=adventure');
  const hour=()=>run('Expedition.advanceClock(profile.world.clock,adventure.room,Expedition.vegetationPeriod);expeditionStep()');
  await run("profile.world.ecology.regions.find(r=>r.id==='workshop').food=6");
  await hour();await hour();
  assert.equal(await run("profile.world.residents.people[0].room"),'hall');
  await run('p.x=73;p.y=96;refreshExpeditionContext()');
  await page.keyboard.press('e');
  assert.equal(await run('adventure.room'),'workshop');
  await run('for(const e of enemies)defeatEnemy(e);expeditionStep()');
  await hour();
  assert.deepEqual(await run("(()=>{const x=profile.world.residents.people[0];return [x.room,x.action,x.moves]})()"),['workshop','evacuate',1]);
  await run('persistProfile()');await page.reload();
  assert.equal(await run("profile.world.residents.people[0].moves"),1);
  await page.locator('#packOpen').click();
  await page.getByText('住民の暮らし',{exact:true}).click();
  assert.ok(await page.getByText('保守工房：住民 2、受け入れ 1、定住 0',{exact:true}).isVisible());
  const resident=page.getByRole('region',{name:'ナギ',exact:true});
  assert.ok(await resident.getByText('直近の転居：危険 ｜ 累計 1回',{exact:true}).isVisible());
  assert.deepEqual(errors,[]);
  console.log('PASS LIFE-002: route-gated danger and shortage relocation, refuge settlement, recovery/return, occupancy, save/reload and UI');
 }finally{await h.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
