const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
(async()=>{const h=await harness(),page=h.page,errors=[];page.on('pageerror',e=>errors.push(e.message));const run=code=>page.evaluate(code=>window.__test.run(code),code);
try{
 await page.addInitScript(()=>{window.requestAnimationFrame=()=>1});
 await page.setViewportSize({width:390,height:844});await page.goto(h.url+'/?scene=adventure');
 await run("gamePaused=true;for(const e of enemies)defeatEnemy(e);expeditionStep();p.x=92;p.y=96;if(!placeHome())throw Error('home');profile.world.ecology.regions[0].farmArea=0;Expedition.advanceClock(profile.world.clock,'hall',24*Expedition.vegetationPeriod);persistProfile()");
 const expected=await run("ecologyReport().economy[0]");
 assert.ok(expected.dailyDemand>0);assert.equal(expected.foodMilli,0);assert.equal(expected.shortage,expected.dailyDemand);
 await page.locator('#packOpen').evaluate(el=>el.click());
 assert.ok(await page.getByText('地域経済・食料需給',{exact:true}).isVisible());
 assert.ok(await page.getByText('旅客ホール：在庫 0 / 予想日産 0 / 日量需要 '+expected.dailyDemand/1000+' / 累計不足 '+expected.shortage/1000,{exact:true}).isVisible());
 await page.reload();
 assert.deepEqual(await run("gamePaused=true;ecologyReport().economy[0]"),expected);
 assert.deepEqual(errors,[]);
 console.log('PASS integrated economy UI and persisted shortage');
}finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
