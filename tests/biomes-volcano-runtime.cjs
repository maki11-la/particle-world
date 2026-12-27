const assert=require('node:assert/strict'),{harness}=require('./harness.cjs');
(async()=>{const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));try{
 await page.setViewportSize({width:1104,height:504});await page.addInitScript(()=>{requestAnimationFrame=()=>0;Math.random=()=>.4});
 const run=s=>page.evaluate(s=>window.__test.run(s),s);
 const boot=async mode=>{await page.goto(h.url+'/?scene=adventure&seed=42&terrain='+mode);await page.waitForFunction(()=>window.__test?.run('!!adventure'))};
 await boot('biomes');const old=await run('localStorage.getItem(saveKey)');
 await boot('lakes');const site=await run("WorldCity.lakes.landscape(42,-4000,0,9000,730,WorldEcology,()=>{}).find(s=>s.crater&&s.x===-867)");
 assert.ok(site&&site.stock>500);
 const initial=await run(`(()=>{const site=${JSON.stringify(site)},s=adventure.stream;streamRecord(s);streamLoad(s,site.x-35,site.f-36);const px=site.leftBank-s.x-14;let floor=0;for(let y=0;y<H;y++)if(Array.from({length:p.w},(_,dx)=>a[px+dx+y*W]).some(Boolean)){floor=y;break}
 p.x=px;p.y=floor-p.h;vy=xrem=yrem=0;enemies=[];cam=Math.round(expViewTarget());snapExpeditionView();draw();
 const ds=adventure.waterDrops.filter(d=>d.m===LAVA),cols=VolcanicSurface.surfaceColumns(ds,cam,V,LAVA);
 return{count:ds.length,dark:cols.skin.filter(v=>v>.6).length,hot:cols.y.filter((y,i)=>Number.isFinite(y)&&cols.skin[i]<.38).length,moltenCore:ds.filter(d=>d.skin===0).length,physicalFloor:grounded(),staticRock:s.plantTint.filter(v=>v>=16&&v<=19).length};
 })()`);
 assert.equal(initial.count,site.stock);assert.ok(initial.dark>=35&&initial.hot>0&&initial.moltenCore>100&&initial.physicalFloor&&initial.staticRock>5000);
 await page.locator('#game').screenshot({path:'/tmp/elen-volcano-first.png'});
 const active=await run(`(()=>{const s=adventure.stream,ds=adventure.waterDrops,pre=JSON.stringify(ds.map(d=>[d.x,d.y,d.skin]));for(let i=0;i<54;i++){tick++;waterRelax(adventure);updateHeat();}
 const lava=ds.filter(d=>d.m===LAVA),changed=JSON.stringify(ds.map(d=>[d.x,d.y,d.skin]))!==pre,hotRock=[...heat.values()].filter(v=>v>0).length,smoke=smokeFX.length;draw();persistProfile();
 return{count:lava.length,changed,hotRock,smoke,skinSaved:profile.world.ecology.fluid.filter(d=>d.m===LAVA&&Number.isFinite(d.skin)).length,valid:!!Expedition.readSave(localStorage.getItem(saveKey))};
 })()`);
 console.log('volcano crater',initial,active);
 assert.equal(active.count,site.stock);assert.ok(active.changed&&active.hotRock>0&&active.smoke>0&&active.skinSaved===site.stock&&active.valid);
 await page.locator('#game').screenshot({path:'/tmp/elen-volcano-active.png'});
 await boot('lakes');assert.equal(await run('adventure.waterDrops.filter(d=>d.m===LAVA&&Number.isFinite(d.skin)).length'),site.stock);
 assert.equal(await run('localStorage.getItem("particle-world-expedition-v2-seed-42-biomes")'),old);assert.deepEqual(errors,[]);
 console.log('PASS reference-based physical crater, real cooled lava skin and gas, heat, save');
 }finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
