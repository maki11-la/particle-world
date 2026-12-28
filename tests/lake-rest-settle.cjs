'use strict';
// PERF-005: untouched lakes rest across the window edge; a disturbed lake
// returns to rest only once settled, and edits/contact still win.
const assert=require('node:assert/strict'),{harness}=require('./harness.cjs');
(async()=>{const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));try{
 await page.setViewportSize({width:844,height:390});await page.addInitScript(()=>{requestAnimationFrame=()=>0;Math.random=()=>.4});
 const run=s=>page.evaluate(s=>window.__test.run(s),s);
 const boot=async(q='')=>{await page.goto(h.url+'/?scene=adventure'+q);await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'))};
 await boot();
 const site=await run("WorldCity.bedrock.landscape(profile.world.seed,-2500,-200,5000,1200,WorldEcology,()=>{}).find(p=>p.id==='1575,811')");
 assert.ok(site?.deepLake&&site.kind==='water');
 const S=JSON.stringify(site),enter=dy=>`(()=>{const s=adventure.stream;streamRecord(s);streamLoad(s,${site.x},${site.f+dy});ecoPrimePools(s);enemies=[];return s.sleepingLakes.has('${site.id}')})()`;
 // First entry from above: part of the basin is below the resident window.
 const first=await run(`(()=>{const site=${S},s=adventure.stream;const resting=${enter(-60)};
  const partial=site.f+site.depth+4>=s.y+H,stored=profile.world.ecology.fluid.filter(d=>!d.active&&d.restPool===site.id).length,before=JSON.stringify(adventure.waterDrops);
  for(let i=0;i<5;i++){tick++;waterRelax(adventure)}return{resting,partial,stored,resident:adventure.waterDrops.filter(d=>d.restPool===site.id).length,still:before===JSON.stringify(adventure.waterDrops)}})()`);
 console.log('partial entry',first);
 assert.ok(first.resting&&first.partial&&first.still&&first.stored>0);assert.equal(first.stored+first.resident,site.stock);
 assert.ok(await run(enter(-14)),'rest survives a window move');
 // Player contact wakes it, keeps it awake, and leaving lets it settle.
 const settle=await run(`(()=>{const site=${S},s=adventure.stream,id=site.id,own=()=>adventure.waterDrops.filter(d=>d.x+s.x>site.leftBank-8&&d.x+s.x<site.rightBank+8&&d.y+s.y>site.f-9);
  const step=n=>{for(let i=0;i<n;i++){tick++;waterRelax(adventure);if(s.sleepingLakes.has(id))return i+1}return 0};
  const count=adventure.waterDrops.length,home=[p.x,p.y];p.x=site.x-s.x;p.y=site.f-s.y+2;
  tick++;waterRelax(adventure);const woke=!s.sleepingLakes.has(id);
  for(const d of own())if(Math.abs(d.x+s.x-site.x)<10&&d.y+s.y<site.f+8)d.vy=-2.5;
  const occupied=step(900);[p.x,p.y]=home;
  let previous,settled=0;for(let i=0;i<1500&&!settled;i++){previous=adventure.waterDrops.map(d=>[d.x,d.y]);tick++;waterRelax(adventure);if(s.sleepingLakes.has(id))settled=i+1}
  const jump=Math.max(...adventure.waterDrops.map((d,i)=>Math.hypot(d.x-previous[i][0],d.y-previous[i][1])));
  // Parcels splashed out of the basin may still move; the lake must not.
  const frozen=JSON.stringify(own());for(let i=0;i<60;i++){tick++;waterRelax(adventure)}
  const still=frozen===JSON.stringify(own())&&s.sleepingLakes.has(id);persistProfile();
  return{woke,occupied,settled,jump,still,count,after:adventure.waterDrops.length,flags:own().filter(d=>d.restPool===id).length,own:own().length,valid:!!Expedition.readSave(localStorage.getItem(saveKey))}})()`);
 console.log('settle',settle);
 assert.ok(settle.woke&&settle.occupied===0&&settle.settled>=240&&settle.jump<1&&settle.still&&settle.valid);
 assert.equal(settle.after,settle.count);assert.equal(settle.flags,settle.own);
 // A settled lake saves/reloads at rest, then real bed damage wakes it for good.
 await boot();
 const dug=await run(`(()=>{const site=${S},s=adventure.stream;const restored=${enter(-14)};
  const x=site.x-s.x,y=site.bed[site.x-site.leftBank]-s.y;for(let i=x-3;i<=x+3;i++)for(let j=y;j<y+7;j++)put(i,j,0);
  const woke=!s.sleepingLakes.has(site.id);for(let i=0;i<900;i++){tick++;waterRelax(adventure)}
  const flow=adventure.waterDrops.filter(d=>Math.abs(d.x-x)<4&&d.y>y+.4).length,asleep=s.sleepingLakes.has(site.id);
  // The edit is outside the raster after moving up, but still stored.
  const partial=${enter(-60)},hidden=y+s.y>=0&&site.bed[site.x-site.leftBank]>=s.y+H;
  return{restored,woke,flow,asleep,partial,hidden}})()`);
 console.log('edited bed',dug);
 assert.ok(dug.restored&&dug.woke&&dug.flow>0&&!dug.asleep&&!dug.partial&&dug.hidden);
 // Previous generations keep their exact old rule.
 await boot('&terrain=gameplay-v5');
 const old=await run(`(()=>{const s=adventure.stream;for(const q of WorldCity.reservoirs.landscape(profile.world.seed,-2500,-200,5000,1200,WorldEcology,()=>{}).filter(p=>p.pool&&p.large&&p.kind==='water'&&p.depth>30)){streamRecord(s);streamLoad(s,q.x,q.f-42);ecoPrimePools(s);if(q.f+q.depth+4>=s.y+H)return{generation:s.generation,resting:s.sleepingLakes.has(q.id)}}return null})()`);
 assert.deepEqual(old,{generation:15,resting:false});
 assert.deepEqual(errors,[]);console.log('PASS lake rest across window edge, settling, contact, edits, save and older worlds');
}finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
