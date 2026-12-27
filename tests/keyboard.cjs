const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness(),page=h.page,errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 try{
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;});
  await page.goto(h.url+'/?scene=adventure&terrain=classic');
  assert.ok(await run('!!adventure.procgen'));
  assert.equal(await page.locator('#buildingDemo').isVisible(),false,'retired destruction demo not in menu');
  assert.equal(await page.locator('#combatDemo').isVisible(),false,'retired combat demo not in menu');
  for(const [code,action] of [['a','left'],['ArrowRight','right'],['w','jump'],['Space','jump'],['j','hit'],['f','hit']]){
   await page.keyboard.down(code);assert.equal(await run('!!keys.'+action),true,code+' presses '+action);
   await page.keyboard.up(code);assert.equal(await run('!!keys.'+action),false,code+' releases '+action);
  }
  await page.keyboard.press('i');
  assert.equal(await page.locator('#expeditionDialog').evaluate(el=>el.open),true,'I opens equipment');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#expeditionDialog').evaluate(el=>el.open),false,'Escape closes equipment');
  // The button uses location.assign; assert the destination actually loaded.
  await Promise.all([
   page.waitForURL(url=>url.searchParams.get('scene')==='character',{waitUntil:'domcontentloaded'}),
   page.locator('#characterDemo').click()
  ]);
  await page.locator('#characterScreen').waitFor({state:'visible'});
  assert.equal(await page.locator('#game').isVisible(),false,'character editor remains separate');
  assert.deepEqual(errors,[],'no script exceptions');
  console.log('PASS keyboard: generated expedition movement/attack aliases, equipment, editor, retired menu items');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
