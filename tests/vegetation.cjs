const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
const M=require('../expedition.js');
const fresh=()=>M.fresh().world,step=(w,n)=>{assert.ok(M.advanceClock(w.clock,'workshop',n));return M.settleEcology(w)};
const a=fresh(),b=fresh(),period=M.vegetationPeriod;
const base=M.vegetationReport(a);
// The forest and wetland regenerate twice as fast as the other frontier regions.
const frontierRates=[1,2,1,1,2,1,1,1,1];
const afterTwoPeriods=[17,7,28,5,8,11,3,...frontierRates.map(rate=>12+2*rate)];
assert.deepEqual(base.map(r=>[r.biomass,r.capacity,r.regrowth]),[[18,32,1],[5,12,1],[24,48,2],[3,8,1],[4,14,2],[9,28,1],[1,6,1],...frontierRates.map(rate=>[12,24,rate])]);
assert.equal(M.harvestVegetation(a,'hall'),3);assert.equal(a.materials.wood,3);
assert.equal(M.harvestVegetation(a,'hall',100),15);assert.equal(a.materials.wood,18);
assert.equal(M.harvestVegetation(a,'hall'),0);
assert.equal(step(a,period-1),0);assert.equal(step(a,1),9+frontierRates.reduce((sum,rate)=>sum+rate,0));
assert.equal(a.ecology.regions[0].biomass,1);
assert.equal(M.settleEcology(a),0);
assert.equal(M.harvestVegetation(a,'hall'),1);
assert.equal(a.materials.wood,19);
a.materials.wood=999998;assert.equal(M.harvestVegetation(a,'archive'),1);
assert.equal(M.harvestVegetation(a,'archive'),0);
assert.equal(M.harvestVegetation(a,'unknown'),0);
assert.equal(M.harvestVegetation(a,'archive',-1),0);
const c=fresh();step(c,period*2+7);step(c,period*3-7);step(b,period*5);assert.deepEqual(c.ecology,b.ecology);
for(const r of a.ecology.regions){r.prey=0;r.predators=0;}
step(a,period*1000000);assert.deepEqual(M.vegetationReport(a).map(r=>r.biomass),[32,12,48,8,14,28,6,...frontierRates.map(()=>24)]);assert.equal(M.settleEcology(a),0);
const saved=M.fresh();saved.world=a;assert.deepEqual(M.readSave(JSON.stringify(saved)),saved);
for(const mutate of [e=>e.at=-1,e=>e.at=a.clock.ticks+1,e=>e.regions[0].biomass=33,e=>e.regions[0].biomass=-1,e=>e.regions[1].id='hall']){
 const bad=JSON.parse(JSON.stringify(saved));mutate(bad.world.ecology);assert.equal(M.readSave(JSON.stringify(bad)),null);
}
const old=JSON.parse(JSON.stringify(saved));delete old.world.ecology;const migrated=M.readSave(JSON.stringify(old));assert.ok(migrated);assert.equal(migrated.world.ecology.at,a.clock.ticks);assert.equal(M.settleEcology(migrated.world),0);
(async()=>{const h=await harness(),page=h.page,errors=[];page.on('pageerror',e=>errors.push(e.message));const run=code=>page.evaluate(code=>window.__test.run(code),code);
try{
 await page.addInitScript(()=>{window.requestAnimationFrame=()=>1});
 await page.setViewportSize({width:390,height:844});await page.goto(h.url+'/?scene=adventure');
 assert.equal(await run("gamePaused=true;gatherVegetation()"),0,'uncleared region');
 await run("for(const e of enemies)defeatEnemy(e);expeditionStep()");
 await page.locator('#packOpen').evaluate(el=>el.click());
 assert.ok(await page.getByText('植生・自然資源',{exact:true}).isVisible());
 await page.getByRole('button',{name:'植生から木材を採取（最大3）',exact:true}).evaluate(el=>el.click());
 assert.deepEqual(await run("[profile.world.ecology.regions[0].biomass,profile.world.materials.wood]"),[15,3]);
 await run("expEnter('workshop');Expedition.advanceClock(profile.world.clock,'workshop',Expedition.vegetationPeriod*2);persistProfile()");
 assert.deepEqual(await run("profile.world.ecology.regions.map(r=>r.biomass)"),afterTwoPeriods);
 await page.reload();
 assert.deepEqual(await run("gamePaused=true;[profile.world.ecology.regions.map(r=>r.biomass),profile.world.materials.wood]"),[afterTwoPeriods,3]);
 await run("expEnter('hall');persistProfile();Expedition.settleEcology(profile.world)");
 assert.deepEqual(await run("[profile.world.ecology.regions.map(r=>r.biomass),profile.world.materials.wood]"),[afterTwoPeriods,3]);
 await run("expeditionInit();gamePaused=true");
 assert.deepEqual(await run("profile.world.ecology.regions.map(r=>r.biomass)"),afterTwoPeriods);
 assert.deepEqual(errors,[]);
 console.log('PASS LAND-001: regional capacity, harvest conservation, depletion, regeneration from zero, away time, batch equivalence, bounded long gap, UI, save/reload/revisit, legacy migration');
}finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
