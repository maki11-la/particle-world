'use strict';
const assert=require('node:assert/strict'),{harness}=require('./harness.cjs');
(async()=>{const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));try{
 await page.setViewportSize({width:844,height:390});await page.addInitScript(()=>{requestAnimationFrame=()=>0;Math.random=()=>.4});
 const run=s=>page.evaluate(s=>window.__test.run(s),s);
 await page.goto(h.url+'/?scene=adventure');await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'));
 assert.equal(await run('adventure.stream.generation'),15);
 const sites=await run(`WorldCity.reservoirs.landscape(profile.world.seed,-1200,100,1800,900,WorldEcology,()=>{}).filter(p=>p.deepLake||p.spring)`);
 for(const kind of ['water','lava','acid']){
  const site=sites.filter(p=>p.kind===kind&&p.pool&&p.depth>=30).sort((a,b)=>Math.abs(a.x+202)+a.f-Math.abs(b.x+202)-b.f)[0];
  assert.ok(site,kind+' exists in ordinary exploration');
  const result=await run(`(()=>{const site=${JSON.stringify(site)},s=adventure.stream;streamRecord(s);streamLoad(s,site.x-16,site.f-42);let bank=null;for(const edge of [site.leftBank,site.rightBank])for(let d=3;d<=29;d++){const wx=edge+(edge===site.leftBank?-d:d),lx=Math.round(wx-s.x);for(let wy=site.f-40;wy<=site.f+2;wy++){const ly=Math.round(wy-s.y);if(rectOccupied(lx,ly)||!actorSolidAt(lx+3,ly+p.h))continue;bank=[wx,wy];break;}if(bank)break;}if(bank){streamRecord(s);streamLoad(s,...bank);}ecoPrimePools(s);snapExpeditionView();draw();const material=ecoFluid[site.kind],inPool=d=>d.m===material&&d.x>=site.leftBank&&d.x<=site.rightBank&&d.y>=site.f&&d.y<=site.f+site.depth;let depth=0;const resident=adventure.waterDrops.filter(d=>inPool({m:d.m,x:s.x+d.x,y:s.y+d.y}));for(const d of resident)depth=Math.max(depth,s.y+d.y-site.f);const stored=profile.world.ecology.fluid.filter(d=>!d.active&&inPool(d));for(const d of stored)depth=Math.max(depth,d.y-site.f);const samples=[];for(let i=0;i<5;i++){const t=performance.now();sim();draw();samples.push(performance.now()-t);}samples.sort((a,b)=>a-b);return{resident:resident.length,stored:stored.length,stock:site.stock,depth,bank,lab:playLab,left:profile.world.ecology.sites[site.id]?.left,valid:!!Expedition.readSave(JSON.stringify(profile)),pcMedian:samples[2]}})()`);
  console.log('normal liquid',kind,site.x,site.f,site.depth,result);
  assert.equal(result.resident+result.stored,result.stock);assert.equal(result.left,0);assert.ok(result.depth>=site.depth-2&&result.valid&&!result.lab&&result.bank);
  if(process.env.CAPTURE_PREFIX)await page.screenshot({path:process.env.CAPTURE_PREFIX+'-'+kind+'.png'});
 }
 const spring=sites.filter(p=>p.spring).sort((a,b)=>Math.abs(a.x+202)+a.y-Math.abs(b.x+202)-b.y)[0];assert.ok(spring,'generated spring');
 const result=await run(`(()=>{let site=${JSON.stringify(spring)},s=adventure.stream;streamRecord(s);streamLoad(s,site.x,site.y+18);let x=site.x-s.x,y=site.y-s.y;const before=ecoState(site).left;enemies=[];battle.result=null;const counts=[];let emitted=0;
 for(let i=0;i<36;i++){tick++;ecoStep();}const after=ecoState(site).left;let near=adventure.waterDrops.filter(d=>d.m===WATER&&Math.abs(d.x-x)<2&&Math.abs(d.y-y)<4).length;persistProfile();return {before,after,near,open:gameWaterFree(x,y),valid:!!Expedition.readSave(JSON.stringify(profile)),ds:adventure.waterDrops.length,delta:[x-p.x,y-p.y],bound:[x,y,W,H],tick,lab:playLab,resident:s.ecoSites.some(q=>q.id===site.id)}})()`);
 console.log('normal spring',spring,result);assert.ok(result.resident&&result.open&&result.valid&&result.before-result.after===3&&result.near>=3);
 await page.reload();await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'));assert.equal(await run(`profile.world.ecology.sites[${JSON.stringify(spring.id)}].left`),result.after);
 // Let the emitted real parcels move under the normal frame loop, not a visual effect.
 const flow=await run(`(()=>{const s=adventure.stream,x=${spring.x}-s.x,y=${spring.y}-s.y;enemies=[];let maxDistance=0;for(let i=0;i<22;i++){sim();for(const d of adventure.waterDrops)if(d.m===WATER&&Math.abs(d.x-x)<9&&d.y>=y&&d.y<y+15)maxDistance=Math.max(maxDistance,d.y-y);}snapExpeditionView();draw();return {maxDistance,remaining:ecoState(${JSON.stringify(spring)}).left,valid:!!Expedition.readSave(JSON.stringify(profile))}})()`);
 assert.ok(flow.maxDistance>2&&flow.remaining<result.after&&flow.valid);console.log('spring actual physical flow',flow);
 if(process.env.CAPTURE_PREFIX)await page.screenshot({path:process.env.CAPTURE_PREFIX+'-spring.png'});

 // Re-enter actual new-generation freshwater and verify the previous real splash mechanism.
 const water=sites.filter(p=>p.kind==='water'&&p.pool&&p.depth>=30).sort((a,b)=>Math.abs(a.x+202)+a.f-Math.abs(b.x+202)-b.f)[0];
 const entry=await run(`(()=>{const site=${JSON.stringify(water)},s=adventure.stream;streamRecord(s);streamLoad(s,site.x-3,site.f-p.h-16);ecoPrimePools(s);enemies=[];battle.result=null;vy=3.8;xrem=yrem=0;for(let k=0;k<12;k++){sim();const q=adventure.waterEntry;if(q?.lastSplashTick===tick)return {affected:q.lastSplashCount,minVy:Math.min(...q.near.map(d=>d.vy))};}return null})()`);
 assert.ok(entry&&entry.affected>=3&&entry.affected<=32&&entry.minVy<-.45);console.log('gen15 retained actual water entry splash',entry);
 assert.deepEqual(errors,[]);console.log('PASS actual ordinary gameplay deep water/lava/acid filled first view, finite spring emission/save');
 }finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
