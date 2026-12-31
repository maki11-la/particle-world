'use strict';
// PERF-006: settled lava stops moving, while heat/skin/reactions continue.
// PERF-013: untouched lava starts at rest, and no body touching it wakes it.
// PERF-014: untouched acid rests too, and still dissolves what touches it.
const assert=require('node:assert/strict'),{harness}=require('./harness.cjs');
(async()=>{const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));try{
 await page.setViewportSize({width:844,height:390});await page.addInitScript(()=>{requestAnimationFrame=()=>0;Math.random=()=>.4});
 const run=s=>page.evaluate(s=>window.__test.run(s),s);
 const boot=async(q='')=>{await page.goto(h.url+'/?scene=adventure'+q);await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'))};
 await boot();
 const site=await run("WorldCity.bedrock.landscape(profile.world.seed,-2500,-200,5000,1200,WorldEcology,()=>{}).find(p=>p.id==='-1342,358'&&p.kind==='lava')");assert.ok(site?.bed);
 await page.evaluate(site=>window.__test.run(`window.__lava=(()=>{const site=${JSON.stringify(site)},s=adventure.stream,id=site.id;
  const own=()=>adventure.waterDrops.filter(d=>d.m===LAVA&&d.x+s.x>=site.leftBank-7&&d.x+s.x<=site.rightBank+7&&d.y+s.y>=site.f-8&&d.y+s.y<=site.f+site.depth+7);
  const step=()=>{enemies=[];tick++;updateHeat();waterRelax(adventure)},asleep=()=>s.sleepingLakes.has(id);
  const enter=(dx=0,dy=0)=>{streamRecord(s);streamLoad(s,site.leftBank-14+dx,site.f-20+dy);ecoPrimePools(s);enemies=[];p.x=p.y=0};
  const settle=n=>{for(let i=1;i<=n;i++){step();if(asleep())return i}return 0};
  return{site,s,id,own,step,asleep,enter,settle}})()`),site);
 const rest=await run(`(()=>{const L=window.__lava;L.enter();const initially=L.asleep();wakeAllLakes(L.s);const at=L.settle(900),pos=()=>JSON.stringify(L.own().map(d=>[d.x,d.y,d.vx,d.vy])),before=pos();
  // Remove shore heat and skin: both must be restored by still lava.
  heat.clear();for(const d of L.own())d.skin=0;for(let i=0;i<60;i++)L.step();
  const skins=L.own().filter(d=>d.skin>.2).length;persistProfile();const saved=JSON.parse(localStorage.getItem(saveKey)).world.ecology.fluid.filter(d=>d.m===LAVA);
  return{initially,at,asleep:L.asleep(),still:before===pos(),count:L.own().length,heat:heat.size,skins,flagged:saved.filter(d=>d.restPool).length,valid:!!Expedition.readSave(localStorage.getItem(saveKey))}})()`);
 console.log('lava rest',rest);
 assert.ok(rest.initially&&rest.at>=240&&rest.asleep&&rest.still&&rest.heat>20&&rest.skins>10&&rest.valid);assert.equal(rest.count,site.stock);assert.equal(rest.flagged,0);
 const moved=await run(`(()=>{const L=window.__lava;L.enter(0,-60);const partial=L.own().length,a=L.asleep();L.enter();for(let i=0;i<12;i++)L.step();return{partial,a,b:L.asleep(),count:L.own().length}})()`);
 console.log('window moves',moved);assert.ok(moved.a&&moved.b&&moved.partial>0&&moved.partial<site.stock&&moved.count===site.stock);
 const wakes=await run(`(()=>{const L=window.__lava,{site,s}=L,out={};
  const again=()=>{p.x=p.y=0;const n=L.settle(1500);if(!n&&!L.asleep())throw Error('did not settle again')};
  p.x=site.x-s.x;p.y=site.f-s.y+4;for(let i=0;i<3;i++)L.step();out.contact=L.asleep()&&L.own().some(d=>d.restHome);
  enemies=[{x:p.x+20,y:p.y,w:7,h:16,hp:1}];tick++;waterRelax(adventure);out.enemy=L.asleep();enemies=[];
  wakeAllLakes(s);out.occupied=L.settle(900);again();
  L.own()[50].spent=true;adventure.waterDrops=adventure.waterDrops.filter(d=>!d.spent);L.step();out.consumed=!L.asleep();again();
  const top=Math.min(...L.own().filter(d=>Math.abs(d.x+s.x-site.x)<3).map(d=>d.y));
  adventure.waterDrops.push(liquidDrop(WATER,site.x-s.x,top-2));L.step();out.water=!L.asleep();again();
  const x=site.x-s.x,y=site.bed[site.x-site.leftBank]-s.y;for(let i=x-3;i<=x+3;i++)for(let j=y;j<y+7;j++)put(i,j,0);
  out.dug=!L.asleep();for(let i=0;i<60;i++)L.step();out.flow=L.own().filter(d=>Math.abs(d.x-x)<4&&d.y>y+.4).length;
  // A narrow shaft leaks slowly: never freeze while parcels keep leaving.
  for(let j=y;j<Math.min(H,y+30);j++)for(let i=x;i<x+2;i++)put(i,j,0);
  const counts=[];out.frozenLeak=false;for(let i=1;i<=720;i++){L.step();if(i%60===0){counts.push(L.own().length);if(L.asleep()&&counts.length>4&&counts.at(-5)!==counts.at(-1))out.frozenLeak=true}}
  out.leaked=counts[0]-counts.at(-1);out.total=adventure.waterDrops.filter(d=>d.m===LAVA).length;return out})()`);
 console.log('lava wakes',wakes);assert.ok(wakes.contact&&wakes.enemy&&wakes.occupied>=240&&wakes.consumed&&wakes.water&&wakes.dug&&wakes.flow>0&&wakes.leaked>0&&!wakes.frozenLeak);
 // A reload starts an untouched lake at rest again, from parcels saved still.
 await boot();
 const enterOther=`(()=>{const s=adventure.stream,q=WorldCity.bedrock.landscape(profile.world.seed,-2500,-200,5000,1400,WorldEcology,()=>{}).find(p=>p.id==='836,795'&&p.kind==='lava');streamRecord(s);streamLoad(s,q.leftBank-14,q.f-20);ecoPrimePools(s);const out={visited:!!profile.world.ecology.sites[q.id],asleep:s.sleepingLakes.has(q.id),count:adventure.waterDrops.filter(d=>d.restPool===q.id).length};persistProfile();return out})()`;
 const before=await run(enterOther);await boot();const after=await run(enterOther);
 console.log('reload',before,after);assert.ok(before.asleep&&after.asleep&&before.count>0&&after.count===before.count);
 // PERF-008: a pool cut by the window edge settles in its resident part,
 // loses nothing across window moves, and still wakes to real edits.
 await boot();
 await run("window.__site=WorldCity.bedrock.landscape(profile.world.seed,-2500,-200,5000,1200,WorldEcology,()=>{}).find(p=>p.id==='-130,554'&&p.kind==='lava')");
 const cut=await run(`(()=>{const site=window.__site,s=adventure.stream,id=site.id;
  const inBox=(x,y)=>x>=site.leftBank-7&&x<=site.rightBank+7&&y>=site.f-8&&y<=site.f+site.depth+7;
  const here=()=>adventure.waterDrops.filter(d=>d.m===LAVA&&inBox(d.x+s.x,d.y+s.y)).length;
  const all=()=>here()+profile.world.ecology.fluid.filter(d=>!d.active&&d.m===LAVA&&inBox(d.x,d.y)).length;
  const step=()=>{enemies=[];tick++;updateHeat();waterRelax(adventure)};
  const enter=dy=>{streamRecord(s);streamLoad(s,site.leftBank-14,site.f+dy);ecoPrimePools(s);enemies=[];p.x=p.y=0};
  let dy=20;for(;dy<400;dy+=8){enter(dy);if(site.f<s.y&&here()>300&&all()-here()>200)break}
  const total=all(),resident=here(),primed=s.sleepingLakes.has(id);wakeAllLakes(s);let at=0;for(let i=1;i<=1500&&!at;i++){step();if(s.sleepingLakes.has(id))at=i}
  enter(-20);wakeAllLakes(s);let later=0;for(let i=1;i<=1500&&!later;i++){step();if(s.sleepingLakes.has(id))later=i}const whole=all();
  // Dig real rock under the resident pool.
  enter(dy);const low=adventure.waterDrops.filter(d=>d.m===LAVA&&inBox(d.x+s.x,d.y+s.y)).reduce((b,d)=>d.y>b.y?d:b);
  const x=Math.floor(low.x);let y=Math.floor(low.y)+1;while(y<H-1&&!a[x+y*W])y++;
  const rock=a[x+y*W];for(let i=x-2;i<=x+2;i++)for(let j=y;j<Math.min(H,y+5);j++)put(i,j,0);
  return{rock,dy,cutTop:site.f<s.y,stock:site.stock,total,resident,primed,at,whole,later,woke:!s.sleepingLakes.has(id)}})()`);
 console.log('cut pool',cut);
 assert.ok(cut.cutTop&&cut.resident>0&&cut.resident<cut.total&&cut.at>=240&&cut.whole>=cut.total&&cut.whole<=cut.stock&&cut.later&&cut.rock>0&&cut.woke);
 await boot();
 const acid=await run(`(()=>{const s=adventure.stream,q=WorldCity.bedrock.landscape(profile.world.seed,-2500,-200,5000,1400,WorldEcology,()=>{}).find(p=>p.id==='-410,254'&&p.kind==='acid');
  streamRecord(s);streamLoad(s,q.x,q.f-25);ecoPrimePools(s);enemies=[];p.x=p.y=0;
  const own=()=>adventure.waterDrops.filter(d=>d.m===ACID&&d.restPool===q.id),asleep=()=>s.sleepingLakes.has(q.id),step=()=>{enemies=[];tick++;updateHeat();waterRelax(adventure);liquidStep()};
  const out={start:asleep(),count:own().length};for(let i=0;i<60;i++)step();out.rest=asleep()&&own().length===out.count;
  persistProfile();out.flagged=JSON.parse(localStorage.getItem(saveKey)).world.ecology.fluid.filter(d=>d.m===ACID&&d.restPool).length;
  // Soluble rock against the resting pool is still eaten, which wakes it.
  const top=own().reduce((a,d)=>d.y<a.y?d:a),x=Math.floor(top.x),y=Math.floor(top.y);
  const i=x+(y-1)*W;put(x,y-1,2);out.placed=a[i]===2;for(let k=0;k<120;k++)step();out.dissolved=a[i]!==2;out.woke=!asleep();out.used=out.count-adventure.waterDrops.filter(d=>d.m===ACID).length;return out})()`);
 console.log('acid',acid);assert.ok(acid.start&&acid.rest&&acid.count>1000&&acid.flagged===0&&acid.placed&&acid.dissolved&&acid.woke&&acid.used>0);
 await boot('&terrain=gameplay-v5');
 const old=await run(`(()=>{const s=adventure.stream,q=WorldCity.reservoirs.landscape(profile.world.seed,-2500,-200,5000,1200,WorldEcology,()=>{}).filter(q=>q.kind==='lava'&&q.pool&&q.stock>500).sort((a,b)=>a.stock-b.stock)[0];streamRecord(s);streamLoad(s,q.leftBank-14,q.f-20);ecoPrimePools(s);p.x=p.y=0;for(let i=0;i<800;i++){enemies=[];tick++;updateHeat();waterRelax(adventure)}return{generation:s.generation,resting:s.sleepingLakes.has(q.id)}})()`);
 assert.deepEqual(old,{generation:15,resting:false});assert.deepEqual(errors,[]);
 console.log('PASS lava starts and settles at rest while heat and crust continue; bodies do not wake it; loss, water and terrain do');
}finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
