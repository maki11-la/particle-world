const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
const M=require('../expedition.js');
const s=M.fresh(),clock=s.world.clock;
assert.ok(M.advanceClock(clock,'hall',3));assert.equal(M.takeWaterPulses(clock,'workshop'),0);
assert.ok(M.advanceClock(clock,'hall',1));assert.equal(M.takeWaterPulses(clock,'workshop'),1);
assert.equal(M.takeWaterPulses(clock,'workshop'),0);
assert.ok(M.advanceClock(clock,'archive',1000000));assert.equal(M.takeWaterPulses(clock,'workshop'),250000);
assert.equal(M.takeWaterPulses(clock,'workshop'),0);
const raw=JSON.stringify(s);assert.deepEqual(M.readSave(raw),s);
const legacy=JSON.parse(raw);for(const r of legacy.world.clock.regions){delete r.waterAt;delete r.remoteWater;}
const migrated=M.readSave(JSON.stringify(legacy));assert.ok(migrated);assert.equal(M.takeWaterPulses(migrated.world.clock,'hall'),0);
for(const badValue of [-1,clock.ticks+1,1.5]){const bad=JSON.parse(raw);bad.world.clock.regions[0].waterAt=badValue;assert.equal(M.readSave(JSON.stringify(bad)),null);}
(async()=>{const h=await harness(),page=h.page,errors=[];page.on('pageerror',e=>errors.push(e.message));const run=code=>page.evaluate(code=>window.__test.run(code),code);
try{
 await page.addInitScript(()=>{window.requestAnimationFrame=()=>1});
 await page.goto(h.url+'/?scene=adventure');
 await run("gamePaused=true;for(const e of enemies)defeatEnemy(e);expeditionStep();p.x=92;p.y=96;if(!placeHome())throw Error('home');profile.world.materials={wood:40,metal:80};");
 for(const [kind,offset] of [['tank',3],['pipe',23],['outlet',41]])assert.equal(await run("changePart(1,"+JSON.stringify(kind)+",'metal',false,"+offset+")"),true);
 assert.equal(await run("operateUtility(1,'outlet')"),true);
 const step="window.stepWater=(n)=>{for(let i=0;i<n;i++){tick++;Expedition.advanceClock(profile.world.clock,adventure.room);stepHomeUtilities()}};";
 await run(step);
 const local=await run("stepWater(20);[utilityStatus(1,'tank').water,adventure.waterDrops.length]");
 assert.deepEqual(local,[55,5]);
 await run("expEnter('workshop');window.remoteBody=groups.find(b=>b.fixture?.id==='hall.bench');window.remoteCells=Array.from(remoteBody.cells);remoteBody.vx=2;if(remoteBody.rigid){remoteBody.rigid.vx=2;remoteBody.rigid.rest=0;}");
 assert.equal(await run("officeBodyEnabled(remoteBody)"),false);
 assert.deepEqual(await run("stepWater(20);for(let i=0;i<12;i++){tick++;groupStep()}[adventure.waterDrops.length,Array.from(remoteBody.cells).every((v,i)=>v===remoteCells[i])]"),[0,true]);
 const remote=await run("persistProfile();[utilityStatus(1,'tank').water,profile.world.clock.regions[0].remoteWater,adventure.waterDrops.length,profile.world.clock.regions[0].waterAt]");
 assert.deepEqual(remote,[50,5,0,40]);
 await run("settleRemoteWater();persistProfile();settleRemoteWater()");
 assert.deepEqual(await run("[utilityStatus(1,'tank').water,profile.world.clock.regions[0].remoteWater]"),[50,5]);
 const ledger=await run("JSON.stringify(profile.world.facility.events)");
 await page.reload();
 assert.deepEqual(await run("gamePaused=true;[adventure.room,utilityStatus(1,'tank').water,profile.world.clock.regions[0].remoteWater,adventure.waterDrops?.length||0]"),['workshop',50,5,0]);
 assert.equal(await run("JSON.stringify(profile.world.facility.events)"),ledger);
 await run(step);
 await run("expEnter('hall');settleRemoteWater()");
 assert.deepEqual(await run("[utilityStatus(1,'tank').water,profile.world.clock.regions[0].remoteWater,adventure.waterDrops.length]"),[50,5,0]);
 await run("stepWater(4)");
 assert.deepEqual(await run("[utilityStatus(1,'tank').water,adventure.waterDrops.length]"),[49,1]);
 // Damage a feed pipe, leave a hot surface beneath the leak, and confirm
 // the remote approximation drains finite water and cools the contact.
 await run("window.pipe=utilityPart(1,'pipe');let b=intactBody(pipe),i=b.cells[0];put(i%W,Math.floor(i/W),0);rebuild();checkConstruction();window.leak=utilityNetwork(true,'hall').find(n=>n.part===pipe);window.point=utilityEmitter(leak);if(!point)throw Error('blocked leak');window.contact=0;for(let y=Math.floor(point.y);y<H;y++){let i=Math.floor(point.x)+y*W;if(a[i]){contact=i;break}}if(!contact)throw Error('no contact');heat.set(contact,1);expEnter('workshop');stepWater(16);settleRemoteWater();");
 assert.deepEqual(await run("[utilityStatus(1,'tank').water,profile.world.clock.regions[0].remoteWater,adventure.waterDrops.length,heat.get(contact)]"),[45,9,0,.08]);
 const n=await run("profile.world.facility.next");
 await run("Expedition.advanceClock(profile.world.clock,'workshop',1000000);settleRemoteWater();settleRemoteWater();persistProfile()");
 assert.deepEqual(await run("[utilityStatus(1,'tank').water,profile.world.clock.regions[0].remoteWater,adventure.waterDrops.length,profile.world.facility.next]"),[0,54,0,n]);
 await run("expEnter('hall');stepWater(8);settleRemoteWater()");
 assert.deepEqual(await run("[utilityStatus(1,'tank').water,adventure.waterDrops.length]"),[0,0]);
 assert.deepEqual(errors,[]);
 console.log('PASS SIM-004: local vs remote water, zero remote particles, frozen remote body, exact cursor, save/reload/revisit, leak cooling, finite tank, no double damage, legacy migration',JSON.stringify({local,remote}));
}finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
