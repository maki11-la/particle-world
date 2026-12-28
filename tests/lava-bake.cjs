'use strict';
// Lava gradually turns the ground it heats into a real, persistent solid.
const assert=require('node:assert/strict'),{harness}=require('./harness.cjs');
(async()=>{const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));try{
 await page.setViewportSize({width:844,height:390});await page.addInitScript(()=>{requestAnimationFrame=()=>0;Math.random=()=>.4});
 const run=s=>page.evaluate(s=>window.__test.run(s),s);
 const boot=async(q='')=>{await page.goto(h.url+'/?scene=adventure'+q);await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'))};
 await boot();
 const site=await run("WorldCity.bedrock.landscape(profile.world.seed,-2500,-200,5000,1200,WorldEcology,()=>{}).find(p=>p.id==='-1342,358'&&p.kind==='lava')");
 const helpers=`const site=${JSON.stringify(site)},s=adventure.stream,B=NaturalMaterials.ids.BAKED;
  const cells=()=>{const out=[];for(let i=0;i<N;i++)if(a[i]===B)out.push(i);return out};
  const enter=()=>{streamRecord(s);streamLoad(s,site.leftBank-14,site.f-20);ecoPrimePools(s);p.x=p.y=0};
  const step=(n,fluid)=>{for(let i=0;i<n;i++){enemies=[];tick++;updateHeat();if(fluid)waterRelax(adventure)}};`;
 const r=await run(`(()=>{${helpers}enter();const solid=()=>{let n=0;for(let i=0;i<N;i++)if(a[i])n++;return n};step(700,true);
  const asleep=s.sleepingLakes.has(site.id),occupied=solid(),counts=[cells().length];for(let k=0;k<5;k++){step(600,true);counts.push(cells().length)}
  // Long exposure without redundant fluid work: reach must stay bounded.
  step(18000,false);counts.push(cells().length);step(12000,false);counts.push(cells().length);
  const lava=new Set(adventure.waterDrops.filter(d=>d.m===LAVA).map(dropCell)),seen=new Map(),q=[...lava].map(i=>[i,0]);let reach=0;
  for(let n=0;n<q.length;n++){const [i,d]=q[n];if(d>20)continue;for(const j of neighborIndices(i))if(!seen.has(j)&&!lava.has(j)){seen.set(j,d+1);q.push([j,d+1])}}
  for(const i of cells())reach=Math.max(reach,seen.get(i)??99);
  const c=cells(),abs=c.map(i=>[i%W+s.x,Math.floor(i/W)+s.y]);persistProfile();
  return{asleep,still:s.sleepingLakes.has(site.id),sameSolid:occupied===solid(),counts,reach,grounded:c.every(i=>owner[i]===0),abs,valid:!!Expedition.readSave(localStorage.getItem(saveKey))}})()`);
 console.log('bake',{...r,abs:r.abs.length});
 assert.ok(r.asleep&&r.still&&r.sameSolid&&r.grounded&&r.valid);
 assert.ok(r.counts[1]>r.counts[0]&&r.counts[5]>r.counts[2]&&r.counts[5]<r.counts[6],'changes over time');
 assert.ok(r.counts[7]-r.counts[6]<r.counts[6]*.15,'slows down at the edge of the heat');assert.ok(r.reach>=2&&r.reach<=16);
 await boot();
 const loaded=await run(`(()=>{${helpers}enter();const abs=${JSON.stringify(r.abs)};const kept=abs.filter(([x,y])=>a[x-s.x+(y-s.y)*W]===B).length;
  const [x,y]=abs[0];put(x-s.x,y-s.y,0);
  // Heat without lava nearby must not bake rock.
  let i=-1;for(let k=W*20;k<N-W*20&&i<0;k++)if(a[k]===2&&owner[k]===0&&Math.abs(k%W-(site.x-s.x))>300)i=k;
  const only=new Map([[i,1]]),before=cells().length;adventure.waterDrops=adventure.waterDrops.filter(d=>d.m!==LAVA);heat.clear();
  for(let k=0;k<3000;k++){tick++;heat.set(i,.7);lavaBakeStep()}
  return{kept,flame:a[i],same:cells().length===before,mined:!get(x-s.x,y-s.y)}})()`);
 console.log('reload',loaded);assert.deepEqual(loaded,{kept:r.abs.length,flame:2,same:true,mined:true});
 await boot('&terrain=gameplay-v5');
 const old=await run(`(()=>{const s=adventure.stream,q=WorldCity.reservoirs.landscape(profile.world.seed,-2500,-200,5000,1200,WorldEcology,()=>{}).filter(q=>q.kind==='lava'&&q.pool&&q.stock>500)[0];streamRecord(s);streamLoad(s,q.leftBank-14,q.f-20);ecoPrimePools(s);p.x=p.y=0;for(let i=0;i<3000;i++){enemies=[];tick++;updateHeat()}return[s.generation,heat.size>100,a.includes(NaturalMaterials.ids.BAKED)]})()`.replace('a.includes(NaturalMaterials.ids.BAKED)','[...a.slice(0,N)].includes(NaturalMaterials.ids.BAKED)'));
 assert.deepEqual(old,[15,true,false]);assert.deepEqual(errors,[]);
 console.log('PASS lava bakes heated ground gradually, within reach, without waking rest; it persists and can be mined');
}finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
