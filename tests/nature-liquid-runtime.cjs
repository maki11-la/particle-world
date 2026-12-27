const assert=require('node:assert/strict'),{harness}=require('./harness.cjs');
(async()=>{const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));try{
 await page.setViewportSize({width:1104,height:504});await page.addInitScript(()=>{requestAnimationFrame=()=>0;Math.random=()=>.4});
 await page.goto(h.url+'/?scene=adventure&seed=42&terrain=wild-v2');await page.waitForFunction(()=>window.__test?.run('!!adventure'));
 const run=s=>page.evaluate(s=>window.__test.run(s),s);
 const sites=await run("WorldCity.wild.landscape(42,-9000,0,14000,236,WorldEcology,()=>{}).filter(s=>s.x===-2875||s.x===-4570||s.x===-4340)");
 assert.equal(sites.length,3);
 for(const site of sites){
 const result=await run(`(()=>{const site=${JSON.stringify(site)},s=adventure.stream,material=ecoFluid[site.kind];streamRecord(s);const load0=performance.now();streamLoad(s,site.x-30,site.f-24);const loadMs=performance.now()-load0;
 const before=adventure.waterDrops.filter(d=>d.m===material&&s.x+d.x>=site.leftBank&&s.x+d.x<=site.rightBank&&s.y+d.y>=site.f-1&&s.y+d.y<=site.f+site.depth).length;
 const state=profile.world.ecology.sites[site.id];enemies=[];const times=[];
 for(let i=0;i<24;i++){const t=performance.now();tick++;waterRelax(adventure);updateHeat();times.push(performance.now()-t);}
 const after=adventure.waterDrops.filter(d=>d.m===material&&!d.spent).length;ecoPrimePools(s);const afterReprime=adventure.waterDrops.filter(d=>d.m===material&&!d.spent).length;
 const px=site.leftBank-s.x-p.w-5;let floor=0;for(let y=0;y<H;y++)if(Array.from({length:p.w},(_,dx)=>a[px+dx+y*W]).some(Boolean)){floor=y;break}p.x=px;p.y=floor-p.h;vy=xrem=yrem=0;cam=Math.round(site.x-s.x-V/2);snapExpeditionView();draw();return {before,after,afterReprime,left:state.left,loadMs,p95:times.sort((a,b)=>a-b)[Math.floor(times.length*.95)],stock:site.stock,bankWidth:site.rightBank-site.leftBank};
 })()`);
 console.log(site.kind,result);assert.equal(result.before,site.stock,'preformed actual fluid at first frame');assert.equal(result.left,0);assert.equal(result.after,result.afterReprime,'finite pool never refills');assert.ok(result.after>=site.stock*.85,'natural basin retains fluid after physical simulation');
 await page.locator('#game').screenshot({path:'/tmp/elen-wild-v2-'+site.kind+'.png'});
 }
 assert.deepEqual(errors,[]);console.log('PASS prefilled natural acid/oil/lava and no replenishment, measured desktop headless only');
 }finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
