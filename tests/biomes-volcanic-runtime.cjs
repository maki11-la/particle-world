const assert=require('node:assert/strict'),{harness}=require('./harness.cjs');
(async()=>{const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));try{
 await page.setViewportSize({width:1104,height:504});await page.addInitScript(()=>{requestAnimationFrame=()=>0;Math.random=()=>.4});
 const run=s=>page.evaluate(s=>window.__test.run(s),s);
 const boot=async(mode)=>{await page.goto(h.url+'/?scene=adventure&seed=777&terrain='+mode);await page.waitForFunction(()=>window.__test?.run('!!adventure'));};
 await boot('biomes');const old=await run('localStorage.getItem(saveKey)');
 await boot('lakes');assert.equal(await run('profile.world.streamGeneration'),8);
 const site=await run("WorldCity.lakes.landscape(profile.world.seed,-4000,40,9000,730,WorldEcology,()=>{}).find(s=>s.volcanic&&s.x===4171)");
 assert.ok(site&&site.stock>=200);
 const first=await run(`(()=>{const s=adventure.stream,site=${JSON.stringify(site)};streamLoad(s,site.x-20,site.f-18);const ds=adventure.waterDrops.filter(d=>d.m===LAVA);
  let basalt=0,flora=0,hotRock=0;
  for(let y=Math.max(0,site.f-s.y-20);y<Math.min(H,site.f-s.y+site.depth+10);y++)for(let x=site.leftBank-s.x-8;x<=site.rightBank-s.x+8;x++){const i=x+y*W;if(a[i]===2&&[16,17].includes(s.plantTint[i]))basalt++;if([4,5].includes(a[i]))flora++;}
  const temp=climateAt(site.x-s.x),before=ds.length,allLiquid=ds.every(d=>d.t===1&&gameWaterFree(Math.floor(d.x),Math.floor(d.y))&&d.vx===0&&d.vy===0);
  p.x=site.x-s.x-20;p.y=site.f-s.y-18;cam=Math.round(expViewTarget());snapExpeditionView();
  for(let t=0;t<24;t++){tick+=6;waterRelax(adventure);materialReactionStep(adventure);}
  hotRock=[...heat.values()].filter(v=>v>0).length;
  draw();persistProfile();const valid=!!Expedition.readSave(localStorage.getItem(saveKey));
  return{before,after:adventure.waterDrops.filter(d=>d.m===LAVA).length,basalt,flora,hotRock,temp,allLiquid,valid};
 })()`);
 console.log('volcanic runtime',first);
 assert.equal(first.before,site.stock);assert.equal(first.after,first.before);assert.ok(first.allLiquid&&first.basalt>100&&first.flora===0&&first.hotRock>0&&first.valid);
 await page.locator('#game').screenshot({path:'/tmp/elen-volcanic-lake.png'});
 await boot('lakes');assert.equal(await run('adventure.waterDrops.filter(d=>d.m===LAVA).length'),first.before);
 assert.equal(await run('localStorage.getItem("particle-world-expedition-v2-seed-777-biomes")'),old);
 assert.deepEqual(errors,[]);console.log('PASS volcanic environment, initial filled lava, physical heat, independent save');
 }finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
