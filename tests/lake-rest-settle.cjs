'use strict';
// PERF-005: untouched lakes rest across the window edge; a disturbed lake
// returns to rest only once settled, and edits/splashes still win.
// PERF-007: gen16+ water rests around a still body and wakes when the body
// moves into, through or out of it, because the body displaces its parcels.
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
 // stays at rest until the player moves.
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
  const frozen=JSON.stringify(own());for(let i=0;i<60;i++){tick++;waterRelax(adventure)}
  const still=frozen===JSON.stringify(own())&&s.sleepingLakes.has(id);persistProfile();const flags=own().filter(d=>d.restPool===id).length,rest=own().length;
  // Staying still keeps it at rest, with the body's space left open.
  const inside=()=>own().filter(d=>liquidBodyDepth(liquidBodyShape(),d)>1).length,held=inside();
  for(let i=0;i<60;i++)move(cx,top+4);const idle=s.sleepingLakes.has(id)&&frozen===JSON.stringify(own());
  // Moving through the water wakes it and pushes the parcels aside.
  const last=splash();for(let i=0;i<60;i++)move(cx+Math.round(Math.sin(i/9)*8),top+4+(i%5));
  const swim=!s.sleepingLakes.has(id)&&splash()===last&&frozen!==JSON.stringify(own());
  let again1=0;for(let i=0;i<1500&&!again1;i++){move(cx,top+4);if(s.sleepingLakes.has(id))again1=i+1}
  // Leaving wakes it too, and the water closes over the empty space.
  move(cx,top-p.h-8);const out=!s.sleepingLakes.has(id);
  p.x=cx;p.y=top+4;const space=liquidBodyShape();p.y=top-p.h-8;
  let filled=0;for(let i=0;i<1500&&!filled;i++){move(cx,top-p.h-8);if(s.sleepingLakes.has(id))filled=i+1}
  const refilled=own().filter(d=>liquidBodyDepth(space,d)>1).length;
  // Save above precedes the second dive; the live lake must react again.
  move(cx,top-p.h+6,3);const again=splash()===tick&&!s.sleepingLakes.has(id);[p.x,p.y]=home;
  // Leaving the page saves again, so let the second splash settle first.
  const resettled=step(1500)>0;persistProfile();
  return{dry,entry,moved,woke,held,idle,swim,again1,out,filled,refilled,again,resettled,settled,jump,still,count,after:adventure.waterDrops.length,flags,own:rest,valid:!!Expedition.readSave(localStorage.getItem(saveKey))}})()`);
 console.log('settle',settle);
 assert.ok(settle.dry&&settle.entry&&settle.moved&&settle.woke&&settle.idle&&settle.swim&&settle.again1&&settle.out&&settle.filled&&settle.refilled>settle.held+20&&settle.again&&settle.resettled&&settle.settled>=240&&settle.jump<1&&settle.still&&settle.valid);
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
  // The edit is outside the raster after moving up, but still stored.
  const partial=${enter(-60)},hidden=y+s.y>=0&&site.bed[site.x-site.leftBank]>=s.y+H;
  return{restored,woke,flow,asleep,partial,hidden}})()`);
 console.log('edited bed',dug);
 assert.ok(dug.restored&&dug.woke&&dug.flow>0&&!dug.asleep&&!dug.partial&&dug.hidden);
 // Previous generations keep their exact old rule.
 await boot('&terrain=gameplay-v5');
 const old=await run(`(()=>{const s=adventure.stream;for(const q of WorldCity.reservoirs.landscape(profile.world.seed,-2500,-200,5000,1200,WorldEcology,()=>{}).filter(p=>p.pool&&p.large&&p.kind==='water'&&p.depth>30)){streamRecord(s);streamLoad(s,q.x,q.f-42);ecoPrimePools(s);if(q.f+q.depth+4>=s.y+H)return{generation:s.generation,resting:s.sleepingLakes.has(q.id)}}return null})()`);
 assert.deepEqual(old,{generation:15,resting:false});
 assert.deepEqual(errors,[]);console.log('PASS lake rest across window edge, settling, splash, displacement, edits, save and older worlds');
}finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
