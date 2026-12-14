const assert=require('node:assert/strict');
const M=require('../expedition.js');
const {harness}=require('./harness.cjs');
function model(){
 const s=M.fresh(),w=s.world,run={states:new Map([['hall',{cleared:true}],['workshop',{cleared:false}]])};
 const hall=w.ecology.regions.find(r=>r.id==='hall');
 function hour(n=1){M.advanceClock(w.clock,'hall',M.vegetationPeriod*n);return M.settleResidents(w,run)}
 const view=()=>M.residentReport(w);
 assert.deepEqual(view().map(r=>[r.name,r.job,r.room]),[['ナギ','商人','hall'],['イオ','整備士','workshop']]);
 assert.ok(view().every(r=>r.faction&&r.home&&r.workplace&&r.portrait.hairColor));
 assert.equal(hour(),2);
 assert.deepEqual(view().map(r=>r.action),['trade','shelter']);
 run.states.get('workshop').cleared=true;hall.food=5;hall.foodCarry=250;
 hour();
 assert.equal(view()[0].action,'eat');
 assert.deepEqual([hall.food,hall.foodCarry],[4,750]);
 assert.equal(M.settleResidents(w,run),0);
 assert.deepEqual([hall.food,hall.foodCarry],[4,750]);
 const worker=w.residents.people[1];
 worker.hunger=0;worker.fatigue=0;
 hour();
 assert.equal(view()[1].action,'work');
 hall.food=0;hall.foodCarry=0;w.residents.people[0].hunger=70;
 hour();
 assert.equal(view()[0].action,'seek_food');
 run.states.get('hall').cleared=false;
 hour();
 assert.equal(view()[0].action,'shelter');
 run.states.get('hall').cleared=true;
 hour(6);
 worker.hunger=0;worker.fatigue=40;
 hour();
 assert.equal(view()[1].action,'rest');
 assert.equal(M.readSave(JSON.stringify(s)).world.residents.hour,w.residents.hour);
 const old=JSON.parse(JSON.stringify(s));delete old.world.residents;
 const migrated=M.readSave(JSON.stringify(old)).world;
 assert.equal(M.settleResidents(migrated,run),0,'legacy saves never retroactively feed or work');
 const bad=JSON.parse(JSON.stringify(s));bad.world.residents.people[1].id=bad.world.residents.people[0].id;
 assert.equal(M.readSave(JSON.stringify(bad)),null);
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
  await run('for(const enemy of enemies)defeatEnemy(enemy);expeditionStep();Expedition.advanceClock(profile.world.clock,adventure.room,Expedition.vegetationPeriod);expeditionStep();persistProfile()');
  const state=await run('profile.world.residents');
  assert.equal(state.people[0].action,'trade');
  assert.equal(state.people[0].workHours,1);
  assert.equal(state.people[1].action,'shelter');
  await page.locator('#packOpen').click();
  await page.getByText('住民の暮らし',{exact:true}).click();
  const resident=page.getByRole('region',{name:'ナギ',exact:true});
  assert.ok(await resident.getByText('行動：店番 ｜ 空腹 28 / 疲労 8',{exact:true}).isVisible());
  await resident.getByRole('button',{name:'ナギの立ち絵',exact:true}).click();
  await resident.locator('[data-ready] canvas').waitFor();
  assert.ok(await resident.getByRole('img',{name:'ナギの立ち絵',exact:true}).isVisible());
  await page.reload();
  assert.deepEqual(await run('profile.world.residents'),state);
  assert.equal(await run('Expedition.settleResidents(profile.world,adventure)'),0);
  assert.deepEqual(errors,[]);
  console.log('PASS LIFE-001: resident roles, work/trade/rest/eat/seek/shelter, stock use, migration, reload and shared portrait');
 }finally{await h.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
