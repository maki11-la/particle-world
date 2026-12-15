const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
const M=require('../expedition.js');
const fresh=()=>M.fresh().world,P=M.vegetationPeriod;
const step=(w,h)=>{assert.ok(M.advanceClock(w.clock,'workshop',h*P));return M.settleEcology(w);};
const stocks=w=>M.wildlifeReport(w).map(r=>[r.biomass,r.prey,r.predators]);
// All nine frontier regions start with two grazers and no predators.
const frontier=(biomass,prey)=>Array.from({length:9},()=>[biomass,prey,0]);
const initial=fresh();assert.deepEqual(stocks(initial),[[18,4,1],[5,2,0],[24,6,2],[3,1,0],[4,0,0],[9,2,0],[1,0,0],...frontier(12,2)]);
step(initial,23);assert.deepEqual(stocks(initial),[[32,4,1],[12,2,0],[48,6,2],[8,1,0],[14,0,0],[28,2,0],[6,0,0],...frontier(24,2)]);
step(initial,1);assert.deepEqual(stocks(initial),[[28,4,1],[10,3,0],[42,6,2],[7,1,0],[14,0,0],[26,3,0],[6,0,0],...frontier(22,3)]);
step(initial,24);assert.deepEqual(stocks(initial),[[28,4,1],[9,4,0],[42,6,2],[7,1,0],[14,0,0],[25,4,0],[6,0,0],...frontier(21,4)]);
assert.equal(M.settleEcology(initial),0);
const breeding=fresh();breeding.ecology.regions[2].prey=12;breeding.ecology.regions[2].predators=1;
step(breeding,24);assert.deepEqual(stocks(breeding)[2],[36,12,2]);
const famine=fresh();step(famine,23);const r=famine.ecology.regions[0];r.biomass=0;r.soilDamage=25;r.ash=0;
step(famine,1);assert.deepEqual(stocks(famine)[0],[0,0,0]);
step(famine,2400);assert.deepEqual(stocks(famine)[0],[32,0,0],'extinction does not spontaneously reverse');
const shortage=fresh();step(shortage,23);const q=shortage.ecology.regions[2];q.biomass=1;q.soilDamage=25;q.ash=0;
step(shortage,1);assert.deepEqual(stocks(shortage)[2],[0,0,1],'one fed predator survives');step(shortage,24);assert.equal(shortage.ecology.regions[2].predators,0);
const a=fresh(),b=fresh();for(const w of [a,b]){M.burnVegetation(w,'hall',18);M.irrigateFarm(w,'archive',30);}
const gross=step(a,997);let splitGross=0;for(let n=0;n<997;n++)splitGross+=step(b,1);
assert.equal(gross,splitGross);assert.deepEqual(a.ecology,b.ecology);
const t=performance.now();const long=step(a,1000000000),ms=performance.now()-t;
let partition=step(b,333333333)+step(b,666666667);assert.equal(long,partition);assert.deepEqual(a.ecology,b.ecology);
const saved=M.fresh();saved.world=a;assert.deepEqual(M.readSave(JSON.stringify(saved)),saved);
for(const [k,v] of [['prey',9],['predators',3],['prey',-1],['predators',1.5]]){const bad=JSON.parse(JSON.stringify(saved));bad.world.ecology.regions[0][k]=v;assert.equal(M.readSave(JSON.stringify(bad)),null);}
const legacy=M.fresh();for(const r of legacy.world.ecology.regions){delete r.prey;delete r.predators;}assert.deepEqual(M.readSave(JSON.stringify(legacy)),M.fresh());
(async()=>{const h=await harness(),page=h.page,errors=[];page.on('pageerror',e=>errors.push(e.message));const run=code=>page.evaluate(code=>window.__test.run(code),code);
try{
 await page.addInitScript(()=>{window.requestAnimationFrame=()=>1});
 await page.setViewportSize({width:390,height:844});await page.goto(h.url+'/?scene=adventure');
 await run("gamePaused=true;expEnter('workshop');Expedition.advanceClock(profile.world.clock,'workshop',24*Expedition.vegetationPeriod);persistProfile()");
 assert.deepEqual(await run("Expedition.wildlifeReport(profile.world).map(r=>[r.biomass,r.prey,r.predators])"),[[28,4,1],[10,3,0],[42,6,2],[7,1,0],[14,0,0],[26,3,0],[6,0,0],...frontier(22,3)]);
 const snap=await run("JSON.stringify(profile.world.ecology)");await page.reload();
 assert.equal(await run("gamePaused=true;JSON.stringify(profile.world.ecology)"),snap);
 await run("expEnter('hall');persistProfile();Expedition.settleEcology(profile.world)");
 assert.equal(await run("JSON.stringify(profile.world.ecology)"),snap,'no repeated grazing');
 await page.locator('#packOpen').evaluate(el=>el.click());
 assert.ok(await page.getByText('動物・食物連鎖',{exact:true}).isVisible());
 assert.ok(await page.getByText(/旅客ホール：小動物 4\/8.*捕食動物 1\/2/).isVisible());
 assert.deepEqual(errors,[]);
 console.log('PASS LAND-004: grazing, breeding, predation, starvation, extinction, remote updates, exact batch equivalence and gross growth, save/revisit, legacy validation, mobile UI',JSON.stringify({initial:stocks(fresh()),afterDay:[[28,4,1],[10,3,0],[42,6,2],[7,1,0],[14,0,0],[26,3,0],[6,0,0],...frontier(22,3)],billionHoursMs:ms}));
}finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
