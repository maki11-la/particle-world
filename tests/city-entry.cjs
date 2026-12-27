const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;Math.random=()=>.4});
  await page.setViewportSize({width:390,height:844});
  const run=code=>page.evaluate(code=>window.__test.run(code),code);
  await page.goto(h.url+'/?scene=adventure&seed=456&terrain=legacy');
  await page.waitForFunction(()=>window.__test?.run('!!adventure'));
  await run('streamStart(2100,340);persistProfile();0');
  const oldKey='particle-world-expedition-v2-seed-456';
  // The explicit city selector goes to its own world from the actual UI.
  await page.locator('#cityWorldDemo').click();
  await page.waitForURL('**/*terrain=city');
  await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'));
  const initial=await run(`(()=>{const s=adventure.stream;return{generation:s.generation,x:s.x+p.x,y:s.y+p.y,solid:rectOccupied(p.x,p.y),start:WorldCity.start(profile.world.seed),valid:!!Expedition.readSave(localStorage.getItem(saveKey)),old:localStorage.getItem('${oldKey}'),label:document.getElementById('battleStatus').textContent}})()`);
  assert.equal(initial.generation,4);assert.deepEqual([initial.x,initial.y],initial.start);
  assert.ok(!initial.solid&&initial.valid&&initial.old);assert.ok(initial.label.includes('都市'));
  assert.equal(await page.locator('#cityWorldDemo').getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('#adventureDemo').getAttribute('aria-pressed'),'false');
  const saved=await run(`(()=>{for(let i=0;i<10;i++)sim();persistProfile();const s=adventure.stream;return[s.x+p.x,s.y+p.y]})()`);
  await page.reload();
  await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'));
  const current=await run('(()=>{const s=adventure.stream;return[s.x+p.x,s.y+p.y]})()');
  assert.deepEqual(current,saved,'no fresh-city teleport on reload');
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),oldKey),initial.old,'city leaves old save unchanged');
  assert.deepEqual(errors,[]);
  console.log('PASS mobile-viewport city selector, actual starting location, isolated save and position restore');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exit(1)});
