const assert=require('node:assert/strict');
const M=require('../expedition.js');
const period=M.vegetationPeriod;
const fresh=()=>M.fresh().world;
const baseWorld=()=>{const w=fresh();w.home={room:'workshop',x:0,y:0};return w;};
const region=(w,id)=>w.ecology.regions.find(r=>r.id===id);
const report=(w,id)=>M.economyReport(w).find(r=>r.room===id);
const step=(w,hours)=>{assert.ok(M.advanceClock(w.clock,'workshop',hours*period));M.settleEcology(w);};
const stock=r=>r.food*1000+r.foodCarry;

// Regional stock starts empty and reports one reused food field for every
// region. Only owned bases create daily demand; unowned regions are sources.
const w=baseWorld(),start=report(w,'workshop');
assert.equal(start.bases,1);
assert.equal(start.dailyDemand,3000);
assert.equal(start.foodMilli,0);
assert.equal(start.shortage,0);
assert.equal(start.shortageLimit,M.shortageLimit);
assert.equal(start.dailyProduction,12*(start.dayRate+start.nightRate));
assert.equal(report(w,'hall').dailyDemand,0);
assert.equal(report(w,'hall').bases,0);

// Production and consumption use the same milli-unit stock. One hour keeps a
// fraction; the completed ration day subtracts exactly one demand.
step(w,1);
assert.deepEqual([region(w,'workshop').food,region(w,'workshop').foodCarry],[0,start.dayRate]);
const expected=start.dailyProduction-start.dailyDemand;
step(w,23);
assert.equal(stock(region(w,'workshop')),expected);
assert.equal(region(w,'workshop').shortage,0);
assert.equal(region(w,'hall').food*1000+region(w,'hall').foodCarry,report(w,'hall').dailyProduction,'remote production adds once');
assert.equal(region(w,'archive').food*1000+region(w,'archive').foodCarry,report(w,'archive').dailyProduction);
const settled=JSON.stringify(w.ecology);
M.settleEcology(w);
assert.equal(JSON.stringify(w.ecology),settled,'no duplicate accounting without elapsed time');
assert.equal(M.changeRegionalFood(w,'workshop',0),0);
assert.equal(M.changeRegionalFood(w,'unknown',5),0);
assert.equal(M.changeRegionalFood(w,'workshop',1.5),0);

// The single bounded mutation clamps at both ends and reports the real change.
assert.equal(M.changeRegionalFood(w,'workshop',2500),2500);
assert.deepEqual([region(w,'workshop').food,region(w,'workshop').foodCarry],[23,260]);
assert.equal(M.changeRegionalFood(w,'workshop',-1000),-1000);
const beforeEmpty=stock(region(w,'workshop'));
assert.equal(M.changeRegionalFood(w,'workshop',-M.shortageLimit*2),-beforeEmpty);
assert.equal(stock(region(w,'workshop')),0);
assert.equal(M.changeRegionalFood(w,'workshop',M.shortageLimit*2),M.shortageLimit);
assert.equal(stock(region(w,'workshop')),M.shortageLimit);

// A region without production cannot feed its base: stock clamps at zero and
// only the unmet part is recorded as shortage.
const shortage=baseWorld();region(shortage,'workshop').farmArea=0;
const demand=report(shortage,'workshop').dailyDemand;
step(shortage,24);
assert.equal(stock(region(shortage,'workshop')),0);
assert.equal(region(shortage,'workshop').shortage,demand);
step(shortage,48);
assert.equal(region(shortage,'workshop').shortage,demand*3);
assert.equal(region(shortage,'workshop').food,0);
const partial=baseWorld(); region(partial,'workshop').farmArea=0;
region(partial,'workshop').food=1;
step(partial,24);
assert.equal(stock(region(partial,'workshop')),0);
assert.equal(region(partial,'workshop').shortage,demand-1000,'only the unmet remainder is short');

// 73 hours split per hour must equal one batch, including day/night rates,
// ration boundaries and the millial fraction.
const a=baseWorld(),b=baseWorld();
step(a,73);for(let i=0;i<73;i++)step(b,1);
assert.deepEqual(a.ecology,b.ecology);

// Large gaps use the closed form but still match differently partitioned
// batches. The stock saturates below the cap by exactly one daily ration.
const c=baseWorld(),d=baseWorld();
step(c,999999999);step(d,333333333);step(d,666666666);
assert.deepEqual(c.ecology,d.ecology);
const saturated=report(c,'workshop').foodMilli;
assert.ok(saturated>=M.shortageLimit-demand&&saturated<=M.shortageLimit,'steady stock stays within one ration of the cap');
assert.equal(region(c,'workshop').shortage,0);

// Shortage accumulation saturates instead of overflowing, and a partition
// that ends mid-day cannot double count the crossing ration.
const e=baseWorld(),f=baseWorld();
for(const x of [e,f])region(x,'workshop').farmArea=0;
step(e,1000000000);step(f,333333333);step(f,666666667);
assert.deepEqual(e.ecology,f.ecology);
assert.equal(region(e,'workshop').shortage,M.shortageLimit);
assert.equal(stock(region(e,'workshop')),0);

// Save round-trip keeps the produced, consumed and short stock, and settling
// again after reload does not replay the elapsed interval.
const saved=M.fresh();saved.world.home={room:'archive',x:0,y:0};
region(saved.world,'archive').farmArea=0;
step(saved.world,50);
assert.ok(region(saved.world,'archive').shortage>0);
const restored=M.readSave(JSON.stringify(saved));
assert.deepEqual(restored,saved);
assert.equal(M.settleEcology(restored.world),0);
assert.deepEqual(restored,saved,'reload after settle does not re-consume');
assert.equal(report(restored.world,'archive').food,region(saved.world,'archive').food);

// Old saves have no shortage field and migrate to the fresh default. Corrupt
// values, including a non-integer or an out-of-range counter, are rejected.
const legacy=M.fresh();for(const r of legacy.world.ecology.regions)delete r.shortage;
assert.deepEqual(M.readSave(JSON.stringify(legacy)),M.fresh());
for(const value of [-1,1.5,M.shortageLimit+1]){
 const bad=JSON.parse(JSON.stringify(saved));bad.world.ecology.regions[0].shortage=value;
 assert.equal(M.readSave(JSON.stringify(bad)),null);
}
for(const value of [true,'0',{},[]]){
 const bad=JSON.parse(JSON.stringify(saved));bad.world.ecology.regions[0].shortage=value;
 assert.equal(M.readSave(JSON.stringify(bad)),null);
}
assert.equal(M.readSave(JSON.stringify(M.fresh())).world.ecology.regions.every(r=>r.shortage===0),true);

console.log('PASS TRADE-001: regional production, consumption, fractional stock, shortage clamp, split/batch time, save/reload, validation and no duplicate accounting',JSON.stringify({dayProduction:start.dailyProduction,demand,stockAfterDay:expected}));
