const assert=require('node:assert/strict'),C=require('../world-city'),E=require('../world-ecology'),W=require('../world-stream'),{harness}=require('./harness.cjs');
const raster=(seed,left,top,w,h)=>{
 const a=new Uint8Array(w*h);
 C.fillTerrain(seed,left,top,w,h,E,a,w,0,7);
 const sites=C.biomes.landscape(seed,left,top,w,h,E,(x,y,m)=>a[(y-top)*w+x-left]=m);
 return {a,sites};
};
let water=0,underground=0,lava=0,deep=0,matched=0;
for(const seed of [1,42,456,777,999]){
 const sites=C.biomes.landscape(seed,-4000,40,9000,730,E,()=>{}).filter(s=>s.pool&&s.x>=-4000&&s.x<5000&&s.f>=40&&s.f<770);
 assert.equal(new Set(sites.map(s=>s.id)).size,sites.length,'unique reservoirs');
 for(const s of sites){
  if(s.kind==='lava'){lava++;continue;}
  if(s.kind!=='water')continue;
  water++;
  assert.ok(s.stock>0&&s.stock<=1200);
  assert.equal(s.stock,W.waterPoolPoints(s));
  assert.equal(s.bed.length,s.rightBank-s.leftBank+1);
  assert.equal(s.capacity,s.bed.reduce((sum,y)=>sum+Math.max(0,y-s.f),0));
  assert.equal(s.depth,Math.max(...s.bed)-s.f);
  if(!s.buried){
   assert.ok(s.bed.filter(y=>y>s.f).length>=55,'surface lake has a broad native bed');
   assert.ok(s.stock>=650,'surface lake contains substantially more fluid');
   const left=s.leftBank-4,top=s.f-4,w=s.bed.length+8,h=s.depth+10;
   const {a,sites:local}=raster(seed,left,top,w,h);
   assert.deepEqual(local.find(p=>p.id===s.id),s,'surface geometry independent of resident window');
   for(let i=0;i<s.bed.length;i++){
    const x=s.leftBank+i;
    for(let y=s.f;y<s.bed[i];y++)assert.equal(a[(y-top)*w+x-left],0,'native lake volume is empty of solids');
    assert.ok(a[(s.bed[i]-top)*w+x-left]>0,'native bed is solid');
   }
   continue;
  }
  underground++;
  if(s.depth>=10&&s.stock>=180)deep++;
  const c=E.climate(seed,s.x,s.f);
  assert.ok(c.moisture>=.36&&c.temperature>=.28&&c.geothermal<.55);
  assert.ok(s.leftBank<s.x&&s.rightBank>s.x&&s.depth>=5&&s.depth<=24);
  assert.ok(!sites.some(v=>v.kind==='lava'&&Math.abs(v.x-s.x)<v.span+s.span+10&&Math.abs(v.y-s.y)<s.depth+20),'water distinct from lava');
  // Different clipped resident windows must select identical water IDs,
  // banks, depth, initial stock and shape, not regenerate at each seam.
  for(const [dx,dy] of [[-130,-70],[-3,-5]]){
   const left=s.x+dx,top=s.f+dy,{sites:local,a}=raster(seed,left,top,310,132);
   assert.deepEqual(local.find(x=>x.id===s.id),s);
   if(dx===-130){
    const i=(s.f-top)*310+s.x-left;
    assert.equal(a[i],0,'source cell is native free air');
    let depth=0;
    for(let y=0;y<=s.depth;y++)if(a[i+y*310]){depth=y;break;}
    assert.ok(depth>0,'source has genuine floor');
   }
   matched++;
  }
 }
}
assert.ok(water>=35&&underground>=20&&deep>=10&&lava>=14,'substantially more water, existing lava retained');
console.log('PASS water geometry', {water,underground,deep,lava,matched});
(async()=>{
 const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.setViewportSize({width:1104,height:504});
  await page.addInitScript(()=>{requestAnimationFrame=()=>0;Math.random=()=>.4});
  const run=s=>page.evaluate(s=>window.__test.run(s),s);
  const seed=Number(process.env.WATER_SEED||42),minStock=Number(process.env.WATER_MIN_STOCK||180);
  const boot=async mode=>{await page.goto(h.url+'/?scene=adventure&seed='+seed+'&terrain='+mode);await page.waitForFunction(()=>window.__test?.run('!!adventure'));};
  await boot('breach');const old=await run('localStorage.getItem(saveKey)');
  await boot('biomes');
  const site=await run(`(()=>WorldCity.biomes.landscape(profile.world.seed,-4000,40,9000,730,WorldEcology,()=>{}).find(s=>s.pool&&s.kind==='water'&&s.buried&&s.stock>=${minStock}))()`);
  assert.ok(site);
  const stats=await run(`(()=>{const site=${JSON.stringify(site)},s=adventure.stream;
    streamLoad(s,site.x,site.y-20);
    p.x=site.x-s.x-10;p.y=site.y-s.y-16;vy=xrem=yrem=0;
    const found=s.ecoSites.find(x=>x.id===site.id);if(!found)throw Error('water site absent');
    const samples=[];for(let i=0;i<240;i++){tick+=4;ecoStep();const t=performance.now();waterRelax(adventure);if(i>=200)samples.push(performance.now()-t)}
    samples.sort((a,b)=>a-b);
    const ds=adventure.waterDrops.filter(d=>d.m===ecoFluid.water&&Math.abs(d.x-(site.x-s.x))<=site.extent+16&&Math.abs(d.y-(site.f-s.y))<=site.depth+16),ys=ds.map(d=>d.y).sort((a,b)=>a-b);
    persistProfile();snapExpeditionView();draw();
    return {site:site.id,left:ecoState(found).left,stock:site.stock,drops:ds.length,total:adventure.waterDrops.length,bulkDepth:ys[Math.floor(ys.length*.97)]-ys[Math.floor(ys.length*.03)],spread:Math.max(...ds.map(d=>d.x))-Math.min(...ds.map(d=>d.x)),liquidP95:samples[Math.floor(samples.length*.95)],valid:!!Expedition.readSave(localStorage.getItem(saveKey)),warn:saveWarning};
  })()`);
  console.log('PASS underground water runtime',stats);
  assert.ok(stats.drops>=120&&stats.spread>=12&&stats.bulkDepth>=5&&stats.left<stats.stock&&stats.total<=512&&stats.valid&&!stats.warn);
  await page.locator('#game').screenshot({path:seed===42?'/tmp/elen-underground-water.png':'/tmp/elen-underground-water-'+seed+'.png'});
  await boot('biomes');
  const saved=await run(`(()=>({left:profile.world.ecology.sites['${site.id}'].left,drops:adventure.waterDrops.filter(d=>d.m===ecoFluid.water).length}))()`);
  assert.equal(saved.left,stats.left);assert.ok(saved.drops>=stats.drops);
  assert.equal(await run(`localStorage.getItem("particle-world-expedition-v2-seed-${seed}-breach")`),old);
  assert.deepEqual(errors,[]);
  console.log('PASS underground water save/reload, old breach unchanged');
 }finally{await h.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
