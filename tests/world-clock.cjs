const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
const M=require('../expedition.js');
const clock=M.fresh().world.clock;
const frontierIds=Array.from({length:9},(_,i)=>'frontier'+i);
const remote=ticks=>frontierIds.map(()=>[0,ticks,0]);
assert.equal(M.worldTime(0).label,'Day 1 08:00');
assert.equal(M.worldTime(600*60).phase,'night');
assert.equal(M.worldTime(960*60).label,'Day 2 00:00');
assert.equal(M.worldTime(1320*60).phase,'day');
assert.ok(M.advanceClock(clock,'hall',120));
assert.ok(M.advanceClock(clock,'workshop',180));
assert.ok(M.markClockObserved(clock,'archive'));
const report=M.clockReport(clock);
assert.deepEqual(report.regions.map(r=>[r.id,r.local,r.away,r.lastLocal,r.lastObserved]),[['hall',120,180,120,0],['workshop',180,120,300,0],['archive',0,300,0,300],['factory',0,300,0,0],['lab',0,300,0,0],['ruin',0,300,0,0],['trial',0,300,0,0],...frontierIds.map(id=>[id,0,300,0,0])]);
assert.equal(M.advanceClock(clock,'unknown',5),false);
assert.equal(M.advanceClock(clock,'hall',-1),false);
assert.equal(clock.ticks,300);
const model=M.fresh();model.world.clock=clock;
assert.deepEqual(M.readSave(JSON.stringify(model)),model);
for(const mutate of [
 c=>c.ticks=-1,c=>c.ticks++,c=>c.regions[0].local=301,c=>c.regions[0].lastLocal=119,c=>c.regions[0].lastObserved=301,c=>c.regions[1].id='hall',c=>c.regions.splice(2,1)
]){const bad=JSON.parse(JSON.stringify(model));mutate(bad.world.clock);assert.equal(M.readSave(JSON.stringify(bad)),null);}
const legacy=JSON.parse(JSON.stringify(model));delete legacy.world.clock;
assert.deepEqual(M.readSave(JSON.stringify(legacy)).world.clock,M.fresh().world.clock);
(async()=>{const h=await harness(),page=h.page,errors=[];page.on('pageerror',e=>errors.push(e.message));const run=code=>page.evaluate(code=>window.__test.run(code),code);
try{
 // Manually step the real simulation so wall-clock scheduling cannot alter
 // the exact expected counts before and after a page reload.
 await page.addInitScript(()=>{window.requestAnimationFrame=()=>1;});
 await page.setViewportSize({width:390,height:844});await page.goto(h.url+'/?scene=adventure');
 assert.equal(await run("profile.world.clock.ticks"),0);
 await run("gamePaused=true;for(let i=0;i<60;i++)sim()");
 assert.deepEqual(await run("Expedition.clockReport(profile.world.clock).regions.map(r=>[r.local,r.away,r.lastLocal])"),[[60,0,60],[0,60,0],[0,60,0],[0,60,0],[0,60,0],[0,60,0],[0,60,0],...remote(60)]);
 await run("expEnter('workshop');for(let i=0;i<120;i++)sim();expEnter('hall');for(let i=0;i<30;i++)sim()");
 assert.equal(await run("profile.world.clock.ticks"),210);
 assert.deepEqual(await run("Expedition.clockReport(profile.world.clock).regions.map(r=>[r.local,r.away,r.lastLocal])"),[[90,120,210],[120,90,180],[0,210,0],[0,210,0],[0,210,0],[0,210,0],[0,210,0],...remote(210)]);
 await run("observeFacility();noteFacilityCells([8+95*W],'impact','player');put(8,95,0);rebuild();persistProfile()");
 const before=await run("JSON.stringify(profile.world.clock)");
 const evt=await run("profile.world.facility.events.find(e=>e.id==='hall:frame:-1:column'&&e.kind==='damage')");
 assert.equal(evt.at,210);
 assert.deepEqual(JSON.parse(before).regions.map(r=>r.lastObserved),[210,210,210,210,210,210,210,...frontierIds.map(()=>210)]);
 await page.reload();
 assert.equal(await run("JSON.stringify(profile.world.clock)"),before);
 assert.equal(await run("profile.world.facility.events.find(e=>e.seq==="+evt.seq+").at"),210);
 await run("gamePaused=true;expEnter('archive');for(let i=0;i<30;i++)sim();persistProfile()");
 assert.deepEqual(await run("Expedition.clockReport(profile.world.clock).regions.map(r=>[r.local,r.away,r.lastLocal])"),[[90,150,210],[120,120,180],[30,210,240],[0,240,0],[0,240,0],[0,240,0],[0,240,0],...remote(240)]);
 await run("expeditionInit();gamePaused=true;");
 assert.equal(await run("profile.world.clock.ticks"),240);
 await run("for(let i=0;i<60;i++)sim();updateBattleHUD()");
 assert.equal(await run("profile.world.clock.ticks"),300);
 assert.equal(await page.locator('#worldClockHUD').textContent(),'Day 1 08:05');
 await page.locator('#packOpen').evaluate(el=>el.click());
 assert.ok(await page.getByText('世界時計　Day 1 08:05　昼',{exact:true}).isVisible());
 assert.ok(await page.getByText(/旅客ホール：滞在.*不在.*最終現地更新/).isVisible());
 const raw=JSON.parse(await run("JSON.stringify(profile)"));
 assert.ok(M.readSave(JSON.stringify(raw)));
 const bad=JSON.parse(JSON.stringify(raw));bad.world.facility.events[0].at=raw.world.clock.ticks+1;assert.equal(M.readSave(JSON.stringify(bad)),null);
 delete raw.world.clock;delete raw.world.ecology;for(const e of raw.world.facility.events)delete e.at;
 const migrated=M.readSave(JSON.stringify(raw));assert.ok(migrated);assert.equal(migrated.world.clock.ticks,0);assert.ok(migrated.world.facility.events.every(e=>e.at===null));
 assert.deepEqual(errors,[]);
 console.log('PASS SIM-003: exact tick accounting, day/night rollover, region stay/away, observation timestamp, event timestamps, reload, new expedition, UI, legacy and corrupt clock');
}finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
