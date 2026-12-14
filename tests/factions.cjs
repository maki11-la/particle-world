const assert=require('node:assert/strict');
const M=require('../expedition.js');
const {harness}=require('./harness.cjs');
function model(){
 const s=M.fresh(),w=s.world,out=()=>M.factionReport(w);
 const first=out();
 assert.deepEqual(first.factions.map(f=>[f.id,f.leader,f.territories]),[['station','ナギ',['旅客ホール']],['maintenance','イオ',['保守工房']]]);
 assert.deepEqual(first.relation,{between:['station','maintenance'],value:24,state:'cooperate'});
 assert.equal(first.territories.find(r=>r.room==='archive').owner,null);
 const hall=w.ecology.regions.find(r=>r.id==='hall');
 hall.food=10;
 const supplied=out().factions[0];
 hall.food=0;
 const hungry=out().factions[0];
 assert.ok(hungry.economy<supplied.economy&&hungry.governance<supplied.governance);
 w.facility.objects=[{room:'hall',available:10,total:100}];
 const damaged=out().factions[0];
 assert.ok(damaged.governance<hungry.governance);
 assert.ok(damaged.security<hungry.security);
 w.facility.objects=[];
 w.polity.relation=-41;
 assert.equal(out().relation.state,'hostile');
 assert.deepEqual(M.readSave(JSON.stringify(s)).world.polity,w.polity);
 const legacy=JSON.parse(JSON.stringify(s));delete legacy.world.polity;
 assert.deepEqual(M.readSave(JSON.stringify(legacy)).world.polity,M.fresh().world.polity);
 for(const mutate of [v=>v.world.polity.owners.hall='unknown',v=>v.world.polity.leaders.station='workshop.technician',v=>v.world.polity.relation=101,v=>delete v.world.polity.owners.archive]){
  const bad=JSON.parse(JSON.stringify(s));mutate(bad);
  assert.equal(M.readSave(JSON.stringify(bad)),null);
 }
 w.polity.owners.hall=null;
 assert.deepEqual(out().factions[0].territories,[]);
 assert.equal(out().factions[0].governance,0);
}
(async()=>{
 model();
 const h=await harness(),page=h.page,errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 try{
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;});
  await page.setViewportSize({width:390,height:844});await page.goto(h.url+'/?scene=adventure');
  const ui=page.getByText('地域の勢力',{exact:true});
  await page.locator('#packOpen').click();
  await ui.click();
  const station=page.getByRole('region',{name:'駅の共同体',exact:true});
  assert.ok(await station.getByText('指導者 ナギ ｜ 住民の話し合い',{exact:true}).isVisible());
  assert.ok(await station.getByText('支配地域：旅客ホール',{exact:true}).isVisible());
  assert.ok(await page.getByText('駅の共同体 と 保守班：協力（24）',{exact:true}).isVisible());
  assert.ok(await page.getByText('旧遺失物庫：中立',{exact:true}).isVisible());
  await page.getByRole('button',{name:'編集を閉じる',exact:true}).click();
  const before=await run('facilityReport().polity.factions[0]');
  const after=await run(`(()=>{
   for(let x=7;x<20;x++)for(let y=87;y<112;y++)put(x,y,0);
   rebuild();
   Expedition.changeRegionalFood(profile.world,'hall',-100000);
   const f=facilityReport().polity.factions[0];
   profile.world.polity.relation=5;persistProfile();
   return f;
  })()`);
  assert.ok(after.governance<before.governance&&after.economy<=before.economy,'physical damage and scarcity lower local governance');
  await page.reload();
  await page.locator('#packOpen').click();await ui.click();
  assert.ok(await page.getByText('駅の共同体 と 保守班：中立（5）',{exact:true}).isVisible());
  assert.deepEqual(errors,[]);
  console.log('PASS CIV-001: factions, rulers, neutral territory, measured governance, diplomacy, migration, reload and mobile view');
 }finally{await h.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
