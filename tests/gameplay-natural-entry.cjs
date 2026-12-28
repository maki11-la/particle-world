'use strict';
const assert=require('node:assert/strict'),{harness}=require('./harness.cjs');
(async()=>{const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));
try{
 await page.addInitScript(()=>{requestAnimationFrame=()=>0;Math.random=()=>.4});
 const run=s=>page.evaluate(s=>window.__test.run(s),s);
 const seed=42,oldBase='particle-world-expedition-v2-seed-'+seed;
 await page.goto(h.url);await page.evaluate(k=>{localStorage.setItem(k,'old-main');localStorage.setItem(k+'-wild-r2','old-wild');localStorage.setItem(k+'-mega-r1','old-mega');localStorage.setItem(k+'-gameplay-r1','old-gameplay');localStorage.setItem(k+'-gameplay-r2','old-gameplay-v2');localStorage.setItem(k+'-gameplay-r3','old-gameplay-v3');localStorage.setItem(k+'-gameplay-r4','old-gameplay-v4');localStorage.setItem(k+'-gameplay-r5','old-gameplay-v5')},oldBase);
 // The primary Game Play button (not a lab or extra map button) enters gen16.
 await page.goto(h.url+'/?seed=42');await page.locator('#adventureDemo').click();
 await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'));
 assert.equal(new URL(page.url()).searchParams.get('scene'),'adventure');
 assert.equal(new URL(page.url()).searchParams.get('terrain'),null);
 assert.equal(await page.locator('#adventureDemo').getAttribute('aria-pressed'),'true');
 assert.equal(await page.locator('#megaWorldDemo').count(),0);
 assert.equal(await page.locator('#wildWorldDemo').count(),0);
 const state=await run(`({generation:profile.world.streamGeneration,stream:adventure.stream.generation,key:saveKey,lab:playLab,start:[adventure.stream.x+p.x,adventure.stream.y+p.y],normal:WorldCity.bedrock.start(profile.world.seed),weapons:Object.keys(Expedition.defs).length})`);
 console.log('primary normal entry',state);
 assert.equal(state.generation,16);assert.equal(state.stream,16);assert.equal(state.key,oldBase+'-gameplay-r6');assert.equal(state.lab,false);assert.deepEqual(state.start,state.normal);
 await page.keyboard.down('KeyD');const actualMove=await run('(()=>{const x=adventure.stream.x+p.x;for(let i=0;i<10;i++)sim();return adventure.stream.x+p.x-x})()');await page.keyboard.up('KeyD');
 assert.ok(actualMove>0,'real normal gameplay movement');
 await page.keyboard.press('KeyF');assert.ok(await run('(()=>{for(let i=0;i<4;i++)sim();return !!activeSwing})()'),'real normal attack');

 const site=await run("WorldCity.bedrock.landscape(42,3000,0,2000,236,WorldEcology,()=>{}).find(s=>s.mega)");
 assert.ok(site&&site.stock>=8000&&site.depth>=30&&site.rightBank-site.leftBank>=400);
 const loaded=await run(`(()=>{const site=${JSON.stringify(site)},s=adventure.stream;streamRecord(s);streamLoad(s,site.leftBank-13,site.f-16);const count=adventure.waterDrops.filter(d=>d.m===LAVA&&s.x+d.x>=site.leftBank&&s.x+d.x<=site.rightBank).length; const stored=profile.world.ecology.fluid.filter(d=>!d.active&&d.m===LAVA&&d.x>=site.leftBank&&d.x<=site.rightBank).length;return{count,stored,siteLeft:profile.world.ecology.sites[site.id]?.left,stock:site.stock,generation:s.generation,lab:playLab};})()`);
 console.log('real primary reservoir',loaded);assert.equal(loaded.count+loaded.stored,site.stock);assert.equal(loaded.siteLeft,0);assert.equal(loaded.generation,16);assert.equal(loaded.lab,false);
 const gas=await run(`(()=>{const site=${JSON.stringify(site)},s=adventure.stream;streamRecord(s);streamLoad(s,site.x-30,site.f-24);enemies=[];for(let i=0;i<89;i++){tick++;stepNatureGases()}return Array.from(new Set(natureGasFX.map(v=>v.kind)))})()`);
 console.log('normal game volcanic gas',gas);assert.ok(gas.includes('volcanic')&&gas.includes('mineral'));

 await run('profile.shards=77;persistProfile()');await page.reload();await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'));
 assert.equal(await run('profile.shards'),77);
 await page.goto(h.url+'/?scene=adventure&seed=42&terrain=wild');await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'));
 assert.equal(await run('saveKey'),oldBase+'-gameplay-r6');assert.equal(await run('profile.shards'),77);
 assert.equal(await page.locator('#adventureDemo').getAttribute('aria-pressed'),'true');
 assert.deepEqual(await page.evaluate(k=>[localStorage.getItem(k),localStorage.getItem(k+'-wild-r2'),localStorage.getItem(k+'-mega-r1'),localStorage.getItem(k+'-gameplay-r1'),localStorage.getItem(k+'-gameplay-r2'),localStorage.getItem(k+'-gameplay-r3'),localStorage.getItem(k+'-gameplay-r4'),localStorage.getItem(k+'-gameplay-r5')],oldBase),['old-main','old-wild','old-mega','old-gameplay','old-gameplay-v2','old-gameplay-v3','old-gameplay-v4','old-gameplay-v5']);
 assert.deepEqual(errors,[]);console.log('PASS actual primary Game Play, full natural generator and physical mega liquid, same save on alias, old saves untouched');
}finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
