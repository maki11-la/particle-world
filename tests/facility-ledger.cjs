const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
const M=require('../expedition.js');
(async()=>{const h=await harness(),page=h.page,errors=[];page.on('pageerror',e=>errors.push(e.message));const run=code=>page.evaluate(code=>window.__test.run(code),code);
try{
 // Keep this event-accounting fixture deterministic across reloads.
 await page.addInitScript(()=>{window.requestAnimationFrame=()=>1});
 await page.setViewportSize({width:390,height:844});await page.goto(h.url+'/?scene=adventure');
 const first=await run("gamePaused=true;[profile.world.facility.events.length,Expedition.facilityRates(profile.world.facility),profile.world.facility.objects.length]");
 assert.equal(first[0],0);assert.ok(first[2]>15);
 const baseline=await run("Expedition.facilityRates(profile.world.facility).find(r=>r.room==='hall').rate");
 // An actual explosion changes the bench's functional geometry.
 await run("gameShock(40,107,true);observeFacility()");
 let log=await run("profile.world.facility.events.filter(e=>e.id==='hall:fixture:hall.bench')");
 assert.ok(log.length>0,'explosion must damage a tracked fixture');
 assert.equal(log[0].kind,'damage');assert.equal(log[0].cause,'explosion');assert.ok(log[0].quantity>0);
 const before=await run("profile.world.facility.next");
 await run("observeFacility();observeFacility();persistProfile()");
 assert.equal(await run("profile.world.facility.next"),before,'no repeated accounting');
 assert.ok(await run("Expedition.facilityRates(profile.world.facility).find(r=>r.room==='hall').rate")<baseline);
 // Fixed original structure: confirmed one-cell damage with explicit cause.
 await run("window.cutColumn=()=>{let i=8+95*W;noteFacilityCells([i],'impact','player');put(8,95,0);rebuild();observeFacility()};cutColumn()");
 const damage=await run("profile.world.facility.events.filter(e=>e.id==='hall:frame:-1:column').slice(-1)[0]");
 assert.deepEqual([damage.kind,damage.cause,damage.actor,damage.quantity],['damage','impact','player',1]);
 await run("persistProfile()");
 const saved=await run("JSON.stringify(profile.world.facility)");
 await page.reload();
 assert.equal(await run("gamePaused=true;JSON.stringify(profile.world.facility)"),saved,'reload preserves ledger without duplicate events');
 const revisit=await run("(()=>{observeFacility();const n=profile.world.facility.next;expEnter('workshop');expEnter('hall');observeFacility();return [n,profile.world.facility.next,profile.world.facility.events]})()");
 assert.equal(revisit[0],revisit[1],'revisit without physics does not repeat event');
 assert.deepEqual(revisit[2].slice(0,JSON.parse(saved).events.length),JSON.parse(saved).events,'previous events remain unchanged even if debris continues moving');
 await run("for(const e of enemies)defeatEnemy(e);expeditionStep();p.x=92;p.y=96;if(!placeHome())throw Error('home');profile.world.materials={wood:30,metal:30}");
 assert.ok(await run("renovateStation(-1,'column')"));
 const repair=await run("profile.world.facility.events.filter(e=>e.id==='hall:frame:-1:column').slice(-1)[0]");
 assert.deepEqual([repair.kind,repair.cause,repair.actor,repair.quantity,repair.after-repair.before],['repair','renovation','player',1,1]);
 const n=await run("profile.world.facility.next");
 assert.equal(await run("renovateStation(-1,'column')"),false);assert.equal(await run("profile.world.facility.next"),n);
 assert.ok(await run("renovateStation(-1,'braceColumn')"));
 assert.ok(await run("profile.world.facility.events.some(e=>e.id==='hall:frame:-1:braceColumn'&&e.kind==='install'&&e.actor==='player')"));
 assert.ok(await run("changePart(1,'floor','wood',false)"));
 assert.equal(await run("profile.world.facility.events.slice(-1)[0].kind"),'install');
 await run("put(105,111,0);rebuild();checkConstruction()");
 assert.deepEqual(await run("profile.world.facility.objects.filter(o=>o.id==='hall:built:1:floor').map(o=>[o.available,o.total])"),[[0,10]]);
 assert.ok(await run("profile.world.facility.events.some(e=>e.id==='hall:built:1:floor'&&e.kind==='damage')"));
 await run("persistProfile()");
 await page.reload();
 assert.deepEqual(await run("gamePaused=true;profile.world.facility.objects.filter(o=>o.id==='hall:built:1:floor').map(o=>[o.available,o.total])"),[[0,10]]);
 await page.locator('#packOpen').evaluate(el=>el.click());
 assert.ok(await page.getByText('地域の施設稼働率',{exact:true}).isVisible());
 const raw=await run("JSON.stringify(profile)");assert.ok(M.readSave(raw));
 const bad=JSON.parse(raw);bad.world.facility.events.push(bad.world.facility.events[0]);assert.equal(M.readSave(JSON.stringify(bad)),null);
 const bad2=JSON.parse(raw);bad2.world.facility.objects[0].available=-1;assert.equal(M.readSave(JSON.stringify(bad2)),null);
 const old=JSON.parse(raw);delete old.world.facility;assert.deepEqual(M.readSave(JSON.stringify(old)).world.facility.events,[]);
 // Repeated sampling must be cheap and must not create events.
 const sample=await run("(()=>{const start=profile.world.facility.next,t=[];for(let i=0;i<30;i++){let a=performance.now();observeFacility();t.push(performance.now()-a)}t.sort((a,b)=>a-b);return {unchanged:profile.world.facility.next===start,median:t[15],p95:t[28]}})()");
 assert.ok(sample.unchanged);console.log('facility observation ms',JSON.stringify(sample));
 assert.deepEqual(errors,[]);
 console.log('PASS SIM-001: object damage and repair, cause/actor, rates, installation, no duplicate save/revisit, ruined part capacity, UI, corrupt and legacy save',JSON.stringify({objects:first[2],baseline,damage:damage.quantity,repair:repair.quantity}));
}finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
