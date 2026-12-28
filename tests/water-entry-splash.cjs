const assert=require('node:assert/strict'),{harness}=require('./harness.cjs');
(async()=>{const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));
try{
 await page.setViewportSize({width:390,height:844});
 await page.addInitScript(()=>{requestAnimationFrame=()=>0;Math.random=()=>.4});
 const run=s=>page.evaluate(s=>window.__test.run(s),s);
 await page.goto(h.url+'/?scene=adventure&terrain=gameplay-v4');await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'));
 const site=await run(`WorldCity.deep.landscape(profile.world.seed,-1000,140,1600,1000,WorldEcology,()=>{}).filter(s=>s.kind==='water'&&s.deepLake).sort((a,b)=>Math.abs(a.x+202)+a.f-Math.abs(b.x+202)-b.f)[0]`);
 assert.ok(site.stock>1000);
 // The normal generated bank is inside the old padded wake AABB but
 // outside actual drop contact. This was needlessly starting the whole lake.
 const dry=await run(`(()=>{const s=adventure.stream;streamRecord(s);streamLoad(s,-595,259);ecoPrimePools(s);enemies=[];const before=JSON.stringify(adventure.waterDrops);for(let i=0;i<12;i++)sim();return {grounded:grounded(),rest:s.sleepingLakes.has('${site.id}'),unchanged:before===JSON.stringify(adventure.waterDrops),stock:adventure.waterDrops.length}})()`);
 assert.ok(dry.grounded&&dry.rest&&dry.unchanged&&dry.stock===site.stock,'dry bank does not wake the real lake');
 console.log('PASS dry bank remains quiescent',dry);
 const initial=await run(`(()=>{const site=${JSON.stringify(site)},s=adventure.stream;streamRecord(s);streamLoad(s,site.x-3,site.f-p.h-16);ecoPrimePools(s);enemies=[];adventure.drops=[];vy=3.8;xrem=0;yrem=0;const surface=site.f-s.y;window.splashFixture={site,surface,tick};return {stock:site.stock,water:adventure.waterDrops.filter(d=>d.m===WATER).length,free:!rectOccupied(p.x,p.y),start:p.y+p.h,surface,generation:s.generation,lab:playLab}})()`);
 assert.ok(initial.free&&initial.generation>=13&&!initial.lab&&initial.water>=site.stock);
 const entry=await run(`(()=>{const f=window.splashFixture;let stats=null;for(let k=0;k<10;k++){sim();const q=adventure.waterEntry;if(q?.lastSplashTick===tick){stats={tick,affected:q.lastSplashCount,wet:q.wet,foot:p.y+p.h,surface:f.site.f-adventure.stream.y,dropY:q.near.map(d=>d.y),minVy:Math.min(...q.near.map(d=>d.vy)),water:adventure.waterDrops.filter(d=>d.m===WATER).length};break;}}return stats})()`);
 console.log('actual water entry',initial,entry);assert.ok(entry&&entry.affected>=3&&entry.affected<=32&&entry.wet&&entry.minVy<-.45);assert.equal(entry.water,initial.water);
 const flight=await run(`(()=>{let high=0;const q=adventure.waterEntry,refs=q.near.slice(),origin=adventure.stream.y,burst=q.lastSplashTick;for(let k=0;k<4;k++){sim();for(const d of refs)high=Math.max(high,window.splashFixture.site.f-(origin+d.y));}draw();return {high,burst,last:adventure.waterEntry.lastSplashTick,water:adventure.waterDrops.filter(d=>d.m===WATER).length}})()`);
 assert.ok(flight.high>2&&flight.burst===flight.last,'actual parcels lift above the waterline');assert.equal(flight.water,initial.water);
 if(process.env.CAPTURE_PREFIX)await page.screenshot({path:process.env.CAPTURE_PREFIX+'-splash.png'});
 // Continue under the same pool. No second impact just for being wet.
 const immersed=await run(`(()=>{const q=adventure.waterEntry,burst=q.lastSplashTick;for(let k=0;k<10;k++)sim();return {last:q.lastSplashTick,burst,valid:!!Expedition.readSave(JSON.stringify(profile)),water:adventure.waterDrops.filter(d=>d.m===WATER).length}})()`);
 assert.equal(immersed.last,immersed.burst);
 assert.ok(immersed.valid);assert.equal(immersed.water,initial.water);
 // Controlled dry then wet contact uses the same physics path, and reuse of
 // the entry object must not impart repeatedly while contact is continuous.
 const unit=await run(`(()=>{const d=Array.from({length:9},(_,i)=>({m:WATER,x:600+i,y:82.2,vx:0,vy:0})),oil={m:OIL,x:604,y:82.2,vx:0,vy:0},lava={m:LAVA,x:604,y:82.2,vx:0,vy:0};let q=adventure.waterEntry;for(let x=598;x<=611;x++)for(let y=78;y<=85;y++)put(x,y,0);const ref=()=>{q=adventure.waterEntry;for(const w of [...d,oil,lava])probeWaterEntry(q,w);finishWaterEntry(q)};p.x=601;p.y=63;tick++;prepareWaterEntry(601,63,0);ref();tick++;prepareWaterEntry(601,63,0);ref();const dry=!q.wet;p.y=69;tick++;prepareWaterEntry(601,63,4);ref();const event=q.lastSplashTick,move=d.some(w=>w.vy<0),count=q.lastSplashCount;p.y=70;tick++;prepareWaterEntry(601,69,1);ref();return {dry,move,count,one:event===q.lastSplashTick,otherFluids:[oil.vx,oil.vy,lava.vx,lava.vy],stock:d.length}})()`);
 console.log('parcel conservation and re-entry',flight,immersed,unit);
 assert.ok(unit.dry&&unit.move&&unit.count>0&&unit.one);
 assert.equal(unit.stock,9);assert.deepEqual(unit.otherFluids,[0,0,0,0]);
 assert.deepEqual(errors,[]);console.log('PASS ordinary gameplay water entry launches real finite parcels upward/outward only once, rearms out of water, no other fluid altered');
}finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
