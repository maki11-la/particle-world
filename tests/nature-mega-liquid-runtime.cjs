const assert=require('node:assert/strict'),{harness}=require('./harness.cjs');
(async()=>{const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));try{
 await page.setViewportSize({width:1104,height:504});await page.addInitScript(()=>{requestAnimationFrame=()=>0;Math.random=()=>.4});
 await page.goto(h.url+'/?scene=adventure&seed=42&terrain=mega');await page.waitForFunction(()=>window.__test?.run('!!adventure'));
 const run=s=>page.evaluate(s=>window.__test.run(s),s);
 const site=await run("WorldCity.mega.landscape(42,3000,0,2000,236,WorldEcology,()=>{}).find(s=>s.mega)");
 assert.ok(site&&site.stock>=8000&&site.depth>=30&&site.rightBank-site.leftBank>=400);
 const setup=await run(`(()=>{const site=${JSON.stringify(site)},s=adventure.stream;streamRecord(s);let t=performance.now();streamLoad(s,site.x-30,site.f-24);const loadMs=performance.now()-t;enemies=[];const count=adventure.waterDrops.filter(d=>d.m===LAVA&&s.x+d.x>=site.leftBank&&s.x+d.x<=site.rightBank&&s.y+d.y>=site.f-1&&s.y+d.y<=site.f+site.depth).length;
 window.initialDrops=adventure.waterDrops.map(d=>({...d}));window.site=site;return{loadMs,count,left:profile.world.ecology.sites[site.id].left,stock:site.stock,depth:site.depth,width:site.rightBank-site.leftBank};})()`);
 console.log('setup',setup);assert.equal(setup.count,site.stock);assert.equal(setup.left,0);
 const renderer=await run(`(()=>{let result=[];for(const offset of [-150,0,150]){const s=adventure.stream,site=window.site,ds=adventure.waterDrops;cam=Math.max(0,Math.min(W-V,site.x-s.x+offset-Math.floor(V/2)));
 const make=()=>{const c=document.createElement('canvas');c.width=V;c.height=H;return c.getContext('2d')};const old=make(),next=make(),a=[],b=[];
 for(let i=0;i<4;i++){old.clearRect(0,0,V,H);next.clearRect(0,0,V,H);let t=performance.now();renderLiquidSurface(old,adventure,null,ds,liquids[LAVA],false);let t1=performance.now();renderLiquidSurface(next,adventure,null,ds,liquids[LAVA],true);a.push(t1-t);b.push(performance.now()-t1);}
 const A=old.getImageData(0,0,V,H).data,B=next.getImageData(0,0,V,H).data;let differing=0,max=0;for(let i=0;i<A.length;i++){const delta=Math.abs(A[i]-B[i]);if(delta)differing++;max=Math.max(max,delta);}
 result.push({offset,differing,max,oldMedian:a.sort((x,y)=>x-y)[2],newMedian:b.sort((x,y)=>x-y)[2]});}return result;})()`);
 console.log('renderer pixel and timing',renderer);assert.ok(renderer.every(r=>r.max<=1&&r.differing<=100),'only subvisible one-level antialiasing rounding across 3 view positions');
 const result=await run(`(()=>{const s=adventure.stream,site=window.site,ds=adventure.waterDrops,phys=[],thermal=[],render=[],total=[];
 for(let i=0;i<24;i++){let t=performance.now();tick++;waterRelax(adventure);let t1=performance.now();updateHeat();let t2=performance.now();draw();let t3=performance.now();phys.push(t1-t);thermal.push(t2-t1);render.push(t3-t2);total.push(t3-t);}
 const pct=a=>{a.sort((a,b)=>a-b);return{median:a[Math.floor(a.length*.5)],p95:a[Math.floor(a.length*.95)],max:a.at(-1)}};
 const count=ds.filter(d=>d.m===LAVA&&!d.spent).length;
 // A sleeping region must be physically quiescent, not just offscreen.
 // Count conservative 32-cell candidate tiles with every velocity <.001.
 const tiles=new Map();let slow=0;
 for(const d of ds)if(d.m===LAVA&&!d.spent){const key=Math.floor(d.x/32)+','+Math.floor(d.y/32),v=Math.hypot(d.vx,d.vy),rec=tiles.get(key)||{count:0,slow:0,offscreen:true};rec.count++;if(v<.001){slow++;rec.slow++}if(d.x>=cam-8&&d.x<=cam+V+8)rec.offscreen=false;tiles.set(key,rec)}
 const restProbe={slow,tiles:tiles.size,offscreen:[...tiles.values()].filter(t=>t.offscreen).length,quietOffscreen:[...tiles.values()].filter(t=>t.offscreen&&t.slow===t.count).length};
 return{restProbe,physics:pct(phys),thermal:pct(thermal),draw:pct(render),total:pct(total),count,heat:heat.size,skin:ds.filter(d=>d.m===LAVA&&d.skin>0).length};})()`);
 console.log('all active',result);assert.equal(result.count,site.stock);assert.ok(result.heat>0&&result.skin>0);
 const roundtrip=await run(`(()=>{const s=adventure.stream,site=window.site;streamRecord(s);streamLoad(s,site.x+2300,site.f-24);streamRecord(s);streamLoad(s,site.x,site.f-24);const count=adventure.waterDrops.filter(d=>d.m===LAVA).length;const saved=persistProfile();return{count,saved,valid:!!Expedition.readSave(localStorage.getItem(saveKey)),bytes:localStorage.getItem(saveKey)?.length};})()`);
 console.log('roundtrip',roundtrip);assert.equal(roundtrip.count,site.stock);assert.ok(roundtrip.saved&&roundtrip.valid);
 await page.locator('#game').screenshot({path:'/tmp/elen-mega-lake.png'});
 assert.deepEqual(errors,[]);
 }finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
