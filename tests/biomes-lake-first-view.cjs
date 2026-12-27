const assert=require('node:assert/strict'),{harness}=require('./harness.cjs');
(async()=>{
 const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.setViewportSize({width:1104,height:504});await page.addInitScript(()=>{requestAnimationFrame=()=>0;Math.random=()=>.4});
  const run=s=>page.evaluate(s=>window.__test.run(s),s);
  const mode=process.env.LAKE_MODE||'biomes',large=mode==='lakes';
  const boot=async()=>{await page.goto(h.url+'/?scene=adventure&seed=42&terrain='+mode);await page.waitForFunction(()=>window.__test?.run('!!adventure'));};
  await boot();
  const site=await run(`WorldCity.${mode}.landscape(profile.world.seed,-4000,40,9000,730,WorldEcology,()=>{}).find(s=>s.kind==='water'&&s.pool&&!s.buried&&s.x===${large?-1107:-1173})`);
  assert.ok(site&&(!large||site.large));
  const stats=await run(`(()=>{const s=adventure.stream,site=${JSON.stringify(site)};
   streamLoad(s,site.x-110,site.f-15);
   const measure=()=>{const ds=adventure.waterDrops.filter(d=>d.m===WATER&&d.x+s.x>=site.leftBank-2&&d.x+s.x<=site.rightBank+2&&d.y+s.y>=site.f-2&&d.y+s.y<=site.f+site.depth+4);
    const xs=ds.map(d=>d.x),ys=ds.map(d=>d.y).sort((a,b)=>a-b);
    return {count:ds.length,width:Math.max(...xs)-Math.min(...xs),depth:ys[Math.floor(.97*ys.length)]-ys[Math.floor(.03*ys.length)],surface:ys[0]+s.y,air:ds.every(d=>gameWaterFree(Math.floor(d.x),Math.floor(d.y))),still:ds.every(d=>d.vx===0&&d.vy===0)}};
   const first=measure();
   const restingFirst=!!s.sleepingLakes?.has(site.id);
   for(let i=0;i<6;i++)waterRelax(adventure);
   const beforeContact=measure();
   p.x=site.x-s.x-20;p.y=site.f-s.y-18;cam=Math.round(expViewTarget());snapExpeditionView();draw();
   const frames=[];for(let i=0;i<120;i++){const t=performance.now();waterRelax(adventure);frames.push(performance.now()-t)}
   frames.sort((a,b)=>a-b);const settled=measure();
   persistProfile();return {first,beforeContact,restingFirst,woke:!s.sleepingLakes?.has(site.id),settled,p95:frames[Math.floor(.95*frames.length)],left:profile.world.ecology.sites[site.id].left,valid:!!Expedition.readSave(localStorage.getItem(saveKey))};
  })()`);
  console.log(JSON.stringify({stock:site.stock,capacity:site.capacity,...stats}));
  assert.equal(stats.first.count,site.stock);if(large){assert.ok(stats.restingFirst,'calm lake rests before contact');assert.deepEqual(stats.beforeContact,stats.first);assert.ok(stats.woke,'actor proximity wakes full lake');}assert.ok(stats.first.width>=(large?110:60)&&stats.first.depth>=20&&stats.first.surface===site.f+1.5&&stats.first.air&&stats.first.still,'full real lake before first simulation step');
  assert.equal(stats.settled.count,stats.first.count);assert.ok(stats.settled.width>=(large?100:45)&&stats.settled.depth>=19&&stats.left===0&&stats.valid);
  await run('draw()');await page.locator('#game').screenshot({path:'/tmp/elen-'+mode+'-settled.png'});
  await boot();assert.equal(await run(`adventure.waterDrops.filter(d=>d.m===WATER).length`),stats.first.count);
  const drained=await run(`(()=>{adventure.waterDrops=[];persistProfile();return profile.world.ecology.sites['${site.id}'].left})()`);assert.equal(drained,0);
  await boot();assert.equal(await run('adventure.waterDrops.length'),0,'drained lake does not respawn');
  assert.deepEqual(errors,[]);console.log('PASS complete natural lake before first draw; actual solver, save and no re-stock');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
