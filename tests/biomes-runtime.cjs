const assert=require('node:assert/strict'),{harness}=require('./harness.cjs');
const path=require('node:path');
(async()=>{
 const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.addInitScript(()=>{requestAnimationFrame=()=>0;Math.random=()=>.4});
  const run=s=>page.evaluate(s=>window.__test.run(s),s);
  const boot=async(mode)=>{await page.goto(h.url+'/?scene=adventure&seed=42&terrain='+mode);await page.waitForFunction(()=>window.__test?.run('!!adventure'));};
  await boot('breach');const old=await run('localStorage.getItem(saveKey)');assert.ok(old);
  await boot('biomes');assert.equal(await run('profile.world.streamGeneration'),7);
  for(const kind of ['water','lava']){
   const xy=await run(`(()=>{const seed=profile.world.seed; const sites=WorldCity.biomes.landscape(seed,-4000,40,9000,730,WorldEcology,()=>{});return sites.find(s=>s.pool&&s.kind==='${kind}'&&('${kind}'!=='water'||(!s.buried&&s.x===-1173)))})()`);
   assert.ok(xy);
   const r=await run(`(()=>{const site=${JSON.stringify(xy)},s=adventure.stream;
     streamLoad(s,site.x,site.y-20);p.x=site.x-s.x-14;p.y=site.y-s.y-20;vy=xrem=yrem=0;
     const found=s.ecoSites.find(x=>x.id===site.id&&x.pool);if(!found)throw Error('pool absent');
     const stats=[],samples=[];for(let i=0;i<250;i++){tick+=4;ecoStep();const t=performance.now();waterRelax(adventure);if(i>190)samples.push(performance.now()-t);stats.push(adventure.waterDrops.length)}samples.sort((a,b)=>a-b);
     const frames=[];for(let i=0;i<60;i++){const t=performance.now();sim();frames.push(performance.now()-t)}const steady=frames.slice(10).sort((a,b)=>a-b);frames.sort((a,b)=>a-b);
     const ds=adventure.waterDrops.filter(d=>d.m===ecoFluid[site.kind]&&Math.abs(d.x-(site.x-s.x))<=site.span+16),rec=ecoState(found),ys=ds.map(d=>d.y).sort((a,b)=>a-b);
     persistProfile();snapExpeditionView();draw();return {steadyMedian:steady[Math.floor(steady.length*.5)],steadyP95:steady[Math.floor(steady.length*.95)],simP95:frames[Math.floor(frames.length*.95)],liquidP95:samples[Math.floor(samples.length*.95)],stock:site.stock,left:rec.left,drops:ds.length,maxDrops:Math.max(...stats),liquidDepth:ds.length?Math.max(...ys)-Math.min(...ys):0,bulkDepth:ds.length?ys[Math.floor(ys.length*.97)]-ys[Math.floor(ys.length*.03)]:0,valid:!!Expedition.readSave(localStorage.getItem(saveKey)),warn:saveWarning,delta:ds.length?Math.max(...ds.map(d=>d.x))-Math.min(...ds.map(d=>d.x)):0};
   })()`);
   console.log(kind,xy,r);assert.ok(r.drops>10&&r.delta>8,'real drops spread in basin');assert.ok(r.valid&&!r.warn&&r.left<r.stock);if(kind==='water')assert.ok(r.bulkDepth>=16,'bulk lake depth near player height');
   await page.locator('#game').screenshot({path:path.join('/tmp','elen-biome-'+kind+'.png')});
   await boot('biomes');
   const saved=await run(`(()=>{const s=adventure.stream;return {left:profile.world.ecology.sites['${xy.id}'].left,drops:adventure.waterDrops.filter(d=>d.m===ecoFluid['${kind}']).length}})()`);
   assert.equal(saved.left,r.left);assert.ok(saved.drops>0,'liquid persists on reload');
  }
  assert.equal(await run('localStorage.getItem("particle-world-expedition-v2-seed-42-breach")'),old,'original breach save bytes unchanged');
  await boot('breach');assert.deepEqual(JSON.parse(await run('localStorage.getItem(saveKey)')),JSON.parse(old));
  assert.deepEqual(errors,[]);
  console.log('PASS biomes production entry, physics drops and save reload');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exit(1)});
