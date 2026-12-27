const assert=require('node:assert/strict'),{harness}=require('./harness.cjs');
(async()=>{const h=await harness(),{page}=h;try{
 await page.addInitScript(()=>{requestAnimationFrame=()=>0;if(!localStorage.getItem('particle-world-expedition-v2-seed-42-wild'))localStorage.setItem('particle-world-expedition-v2-seed-42-wild','preserved old landscape snapshot')});
 const boot=async()=>{await page.goto(h.url+'/?scene=adventure&seed=42&terrain=wild-v2');await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'))};
 const run=s=>page.evaluate(s=>window.__test.run(s),s);
 await boot();
 assert.equal(await run('saveKey'),'particle-world-expedition-v2-seed-42-wild-r2');
 assert.equal(await run('profile.world.streamGeneration'),10);
 assert.ok(await run('(()=>{profile.shards=77;persistProfile();return !!Expedition.readSave(localStorage.getItem(saveKey))})()'));
 await boot();assert.equal(await run('profile.shards'),77);
 assert.equal(await page.evaluate(()=>localStorage.getItem('particle-world-expedition-v2-seed-42-wild')),'preserved old landscape snapshot');
 console.log('PASS same wild URL starts a new landscape revision, saves and reloads it, old slot untouched');
 }finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
