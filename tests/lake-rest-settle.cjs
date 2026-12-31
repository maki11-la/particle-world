'use strict';
// PERF-005: untouched lakes rest across the window edge; a disturbed lake
// returns to rest only once settled, and edits/splashes still win.
// PERF-011: settled water rests even in an edited basin or a small pond.
// PERF-007: gen16+ water rests around a body. A resting lake makes room for
// the body by moving only the parcels it covers, without waking the solver.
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
 // An entry splash wakes it; it settles around the submerged player, and
 // swimming keeps it at rest until leaving and splashing in again.
 const settle=await run(`(()=>{const site=${S},s=adventure.stream,id=site.id,own=()=>adventure.waterDrops.filter(d=>d.x+s.x>site.leftBank-8&&d.x+s.x<site.rightBank+8&&d.y+s.y>site.f-9);
  const step=n=>{for(let i=0;i<n;i++){tick++;waterRelax(adventure);if(s.sleepingLakes.has(id))return i+1}return 0};
  const count=adventure.waterDrops.length,home=[p.x,p.y];
  // Same call order as sim(): advance, move the actor, then solve.
  const move=(x,y,fall=0)=>{tick++;const ox=p.x,oy=p.y;p.x=x;p.y=y;prepareWaterEntry(ox,oy,fall);waterRelax(adventure)};
  const cx=site.x-s.x,top=site.f-s.y,splash=()=>adventure.waterEntry.lastSplashTick;
  p.x=cx;p.y=top-p.h-6;move(cx,top-p.h-5);const dry=s.sleepingLakes.has(id);
  move(cx,top-p.h+6,3);const entry=splash()===tick,moved=own().some(d=>d.vx||d.vy),woke=!s.sleepingLakes.has(id);
  let previous,settled=0;for(let i=0;i<1500&&!settled;i++){previous=adventure.waterDrops.map(d=>[d.x,d.y]);move(cx,top+4);if(s.sleepingLakes.has(id))settled=i+1}
  const jump=Math.max(...adventure.waterDrops.map((d,i)=>Math.hypot(d.x-previous[i][0],d.y-previous[i][1])));
  // Parcels splashed out of the basin may still move; the lake must not.
  tick+=3-tick%3;waterRelax(adventure);const frozen=JSON.stringify(own());for(let i=0;i<60;i++){tick++;waterRelax(adventure)}
  const still=frozen===JSON.stringify(own())&&s.sleepingLakes.has(id);persistProfile();const flags=own().filter(d=>d.restPool===id).length,rest=own().length;
  // Swimming in the resting lake runs no solver: parcels under the body wait
  // on the surface, so the space stays open and the lake stays at rest.
  const inside=()=>own().filter(d=>liquidBodyDepth(liquidBodyShape(),d)>0).length;
  for(let i=0;i<60;i++)move(cx,top+4);const idle=s.sleepingLakes.has(id);
  const last=splash();let held=0,lifted=0,swim=true;
  for(let i=0;i<120;i++){move(cx+Math.round(Math.sin(i/9)*8),top+4+(i%5));swim&&=s.sleepingLakes.has(id);
   if(tick%3===0){held=Math.max(held,inside());lifted=Math.max(lifted,own().filter(d=>d.restHome).length);}}
  swim&&=splash()===last;
  // Leaving returns every parcel to its resting place, filling the space.
  for(let i=0;i<4;i++)move(cx,top-p.h-8);
  const out=s.sleepingLakes.has(id)&&!own().some(d=>d.restHome);
  const filledAt=()=>JSON.stringify(own().filter(d=>d.restPool===id).map(d=>[d.x.toFixed(6),d.y.toFixed(6)])),full=filledAt();
  // Slip in without a splash: the save keeps resting places, and leaving
  // again restores the same water exactly.
  const saved=()=>JSON.stringify(profile.world.ecology.fluid.filter(d=>d.restPool===id).map(d=>[d.x,d.y]));
  persistProfile();const clean=saved();
  p.x=cx;p.y=top+4;tick+=3-tick%3;waterRelax(adventure);const space=own().filter(d=>d.restHome).length;
  persistProfile();const kept=saved()===clean;
  p.y=top-p.h-8;tick+=3;waterRelax(adventure);const exact=filledAt()===full;
  // Save above precedes the second dive; the live lake must react again.
  move(cx,top-p.h+6,3);const again=splash()===tick&&!s.sleepingLakes.has(id);[p.x,p.y]=home;
  // Leaving the page saves again, so let the second splash settle first.
  const resettled=step(1500)>0;persistProfile();
  return{dry,entry,moved,woke,idle,swim,held,lifted,out,space,kept,exact,again,resettled,settled,jump,still,count,after:adventure.waterDrops.length,flags,own:rest,valid:!!Expedition.readSave(localStorage.getItem(saveKey))}})()`);
 console.log('settle',settle);
 assert.ok(settle.dry&&settle.entry&&settle.moved&&settle.woke&&settle.idle&&settle.swim&&settle.held<=3&&settle.lifted>40&&settle.out&&settle.space>40&&settle.kept&&settle.exact&&settle.again&&settle.resettled&&settle.settled>=240&&settle.jump<1&&settle.still&&settle.valid);
 assert.equal(settle.after,settle.count);assert.equal(settle.flags,settle.own);
 // Lighter liquid yields more to the body than heavy lava; dry space is kept.
 const push=await run(`(()=>{const q={x:10,y:10,rx:4,ry:8};return[OIL,WATER,ACID,LAVA].map(m=>liquidBodyPush(q,{m,x:13,y:10})).concat(liquidBodyPush(q,{m:WATER,x:15,y:10}))})()`);
 console.log('push by density',push);
 assert.ok(push[0]>push[1]&&push[1]>push[2]&&push[2]>push[3]&&push[3]>0&&push[4]===0);
 // A settled lake saves/reloads at rest, then real bed damage wakes it for good.
 await boot();
 const dug=await run(`(()=>{const site=${S},s=adventure.stream;const restored=${enter(-14)};
  const x=site.x-s.x,y=site.bed[site.x-site.leftBank]-s.y;for(let i=x-3;i<=x+3;i++)for(let j=y;j<y+7;j++)put(i,j,0);
  const woke=!s.sleepingLakes.has(site.id);for(let i=0;i<900;i++){tick++;waterRelax(adventure)}
  const flow=adventure.waterDrops.filter(d=>Math.abs(d.x-x)<4&&d.y>y+.4).length,asleep=s.sleepingLakes.has(site.id);
  // Once the hole has filled, the edited basin may rest; digging wakes it again.
  for(let i=x-3;i<=x+3;i++)for(let j=y+7;j<y+14;j++)put(i,j,0);
  const rewoke=!s.sleepingLakes.has(site.id);for(let i=0;i<300;i++){tick++;waterRelax(adventure)}
  const deeper=adventure.waterDrops.filter(d=>Math.abs(d.x-x)<4&&d.y>y+7.4).length;
  // The edit is outside the raster after moving up, but still stored.
  const partial=${enter(-60)},hidden=y+s.y>=0&&site.bed[site.x-site.leftBank]>=s.y+H;
  return{restored,woke,flow,asleep,rewoke,deeper,partial,hidden}})()`);
 console.log('edited bed',dug);
 assert.ok(dug.restored&&dug.woke&&dug.flow>0&&dug.asleep&&dug.rewoke&&dug.deeper>0&&!dug.partial&&dug.hidden);
 // Small ponds settle and rest as well, and walking in does not wake them.
 await boot();
 const pond=await run(`(()=>{const s=adventure.stream;streamRecord(s);streamLoad(s,-159,101);ecoPrimePools(s);const site=s.ecoSites.find(q=>q.id==='-159,119'&&!q.large);enemies=[];
  if(!site)return null;const step=n=>{for(let i=0;i<n;i++){tick++;waterRelax(adventure);if(s.sleepingLakes.has(site.id))return i+1}return 0};
  const settled=step(1800),x=site.x-s.x,y=site.f-s.y-p.h+4;
  p.x=x-16;p.y=y;for(let k=16;k>=0;k--){tick++;const ox=p.x,oy=p.y;p.x=x-k;p.y=y;prepareWaterEntry(ox,oy,0);waterRelax(adventure)}
  return{settled,waded:s.sleepingLakes.has(site.id),lifted:adventure.waterDrops.filter(d=>d.restHome).length}})()`);
 console.log('small pond',pond);
 assert.ok(pond&&pond.settled>0&&pond.waded&&pond.lifted>0);
 // Previous generations keep their exact old rule.
 await boot('&terrain=gameplay-v5');
 const old=await run(`(()=>{const s=adventure.stream;for(const q of WorldCity.reservoirs.landscape(profile.world.seed,-2500,-200,5000,1200,WorldEcology,()=>{}).filter(p=>p.pool&&p.large&&p.kind==='water'&&p.depth>30)){streamRecord(s);streamLoad(s,q.x,q.f-42);ecoPrimePools(s);if(q.f+q.depth+4>=s.y+H)return{generation:s.generation,resting:s.sleepingLakes.has(q.id)}}return null})()`);
 assert.deepEqual(old,{generation:15,resting:false});
 assert.deepEqual(errors,[]);console.log('PASS lake rest across window edge, settling, splash, swimming displacement, edits, save and older worlds');
}finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
