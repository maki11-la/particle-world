const assert=require('node:assert/strict');
const M=require('../expedition.js');
const {harness}=require('./harness.cjs');
function model(){
 const s=M.fresh(),w=s.world,run={archiveOpen:false,states:new Map([['hall',{cleared:true}]])};
 for(const r of w.ecology.regions)r.farmArea=0;
 const from=w.ecology.regions.find(r=>r.id==='hall'),to=w.ecology.regions.find(r=>r.id==='archive');
 from.food=9;from.foodCarry=250;to.food=0;
 function hour(n=1){M.advanceClock(w.clock,'hall',M.vegetationPeriod*n);return M.settleSupply(w,run);}
 assert.equal(hour(),0,'closed route moves nothing');
 run.archiveOpen=true;
 assert.equal(M.settleSupply(w,run),0,'opening never replays the blocked departure');
 assert.equal(hour(),2000);
 assert.deepEqual([from.food,from.foodCarry,to.food],[7,250,2]);
 assert.equal(M.settleSupply(w,run),0,'same hour is not duplicated');
 run.states.get('hall').cleared=false;
 assert.equal(hour(),0,'hostile origin blocks an unlocked route');
 assert.equal(M.supplyReport(w,run).status,'unsafe');
 run.states.get('hall').cleared=true;
 assert.equal(hour(20),2000,'an artificial time jump does not catch up missed delivery windows');
 assert.equal(M.supplyReport(w,run).status,'supplied');
 M.changeRegionalFood(w,'archive',-4000);
 M.changeRegionalFood(w,'hall',-1000);
 assert.equal(M.supplyReport(w,run).status,'partial');
 assert.equal(hour(),250,'fractional surplus moves without draining the local reserve');
 assert.equal(M.supplyReport(w,run).status,'no_stock');
 assert.deepEqual([from.food,from.foodCarry,to.food,to.foodCarry,w.supply.total],[4,0,0,250,4250]);
 assert.equal(hour(),0);
 assert.deepEqual(M.readSave(JSON.stringify(s)).world.supply,w.supply);
 const legacy=JSON.parse(JSON.stringify(s));
 delete legacy.world.supply;
 const migrated=M.readSave(JSON.stringify(legacy));
 assert.equal(M.settleSupply(migrated.world,run),0,'legacy loads do not backfill old hours');
 const invalid=JSON.parse(JSON.stringify(s));invalid.world.supply.hour++;
 assert.equal(M.readSave(JSON.stringify(invalid)),null);
}
(async()=>{
 model();
 const h=await harness(),page=h.page,errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 try{
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;});
  await page.setViewportSize({width:390,height:844});
  await page.goto(h.url+'/?scene=adventure');
  await run(`(()=>{
   for(const enemy of enemies)defeatEnemy(enemy);
   expeditionStep();
   for(const r of profile.world.ecology.regions){r.farmArea=0;r.food=r.id==='hall'?9:0;r.foodCarry=0}
  })()`);
  const hour=()=>run('Expedition.advanceClock(profile.world.clock,adventure.room,Expedition.vegetationPeriod-profile.world.clock.ticks%Expedition.vegetationPeriod);expeditionStep();Expedition.supplyReport(profile.world,adventure)');
  assert.equal((await hour()).status,'locked');
  const blocked=await hour();
  assert.equal(blocked.total,0);
  // The merchant ate one legitimate ration during the closed interval.
  // Measure shipment conservation from the actual pre-departure stock.
  assert.equal(await run("profile.world.residents.people.find(r=>r.id==='hall.trader').action"),'eat');
  assert.equal(blocked.source+blocked.target,8500);
  assert.equal(await run(`(()=>{
   for(let i=0;i<5&&!adventure.archiveOpen;i++){
    p.x=117;p.y=96;p.dir=1;expeditionQuickAttack();endAction('hit');
    for(let j=0;j<60;j++)sim();
   }
   return adventure.archiveOpen;
  })()`),true,'use the existing breakable passage');
  await run('p.x=132;p.y=96');
  await page.keyboard.press('e');
  assert.equal(await run('adventure.room'),'archive');
  const sent=await hour();
  assert.equal(sent.total,2000);
  assert.equal(sent.gap,2000);
  // A newly arrived evacuee may eat at either endpoint in this hour.
  // Shipping itself still cannot create or consume regional stock.
  const endpointMeals=await run("profile.world.residents.people.filter(r=>r.action==='eat'&&['hall','archive'].includes(r.room)).length");
  assert.equal(sent.source+sent.target,blocked.source+blocked.target-500*endpointMeals);
  await run('persistProfile()');
  await page.reload();
  assert.deepEqual(await run('[adventure.room,adventure.archiveOpen,profile.world.supply.total]'),['archive',true,2000]);
  assert.equal(await run('Expedition.settleSupply(profile.world,adventure)'),0);
  await page.locator('#packOpen').click();
  assert.ok(await page.getByText('食料配送',{exact:true}).isVisible());
  assert.ok(await page.getByText('旅客ホール → 旧遺失物庫 ｜ 運行中',{exact:true}).isVisible());
  await page.getByRole('button',{name:'編集を閉じる',exact:true}).click();
  await run('expeditionInit()');
  const stopped=await hour();
  assert.equal(stopped.status,'locked');
  assert.equal(stopped.total,2000,'new closed expedition retains stock but does not ship');
  assert.deepEqual(errors,[]);
  console.log('PASS TRADE-003: real door, hourly transfer, closure/reopening, partial shortage, no duplication, legacy/reload and mobile status');
 }finally{await h.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
