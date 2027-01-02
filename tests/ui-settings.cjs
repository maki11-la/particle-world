'use strict';
const assert=require('node:assert/strict'),{harness}=require('./harness.cjs');
(async()=>{const h=await harness(),ctx=await h.browser.newContext({viewport:{width:750,height:342},isMobile:true,hasTouch:true}),page=await ctx.newPage(),errors=[];
page.on('pageerror',e=>errors.push(e.message));
try{
 await page.addInitScript(()=>{requestAnimationFrame=()=>0});
 const run=s=>page.evaluate(s=>window.__test.run(s),s);
 const load=async()=>{await page.goto(h.url+'/?scene=adventure&seed=42');await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'),null,{polling:20});await run('drawWithCamera(1,0)')};
 const controlsFit=()=>page.evaluate(()=>[...document.querySelectorAll('#game,[data-key="left"],[data-key="right"],#hitButton,#journeyAction')]
  .every(el=>{const r=el.getBoundingClientRect();return r.height>0&&r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth}));
 await load();
 for(const [width,height] of [[750,342],[844,390],[667,375],[390,844],[1280,720]]){
  await page.setViewportSize({width,height});
  assert.ok(await controlsFit(),'game and touch controls fit '+width+'x'+height);
 }
 await page.setViewportSize({width:390,height:844});
 assert.equal(await page.locator('#stats').isVisible(),false,'performance text is off by default');
 assert.equal(await page.locator('#controlsGuide').getAttribute('open'),null);
 assert.equal(await page.locator('#touchHelp').isVisible(),false);
 await page.locator('#controlsGuide summary').tap();
 assert.ok(await page.locator('#touchHelp').isVisible());
 assert.equal(await run('terrainScale'),2);
 await page.locator('#pauseToggle').tap();
 await page.locator('#statsSetting').check();
 assert.ok(await page.locator('#stats').isVisible());
 await page.locator('#qualitySetting').selectOption('low');
 const state=await run('JSON.stringify([tick,p.x,p.y,profile])');
 await run('drawWithCamera(1,0)');
 assert.deepEqual(await run('[terrainScale,c.worldDetail,c.width===V]'),[1,1,true]);
 assert.equal(await run('JSON.stringify([tick,p.x,p.y,profile])'),state,'quality never changes the world');
 await load();
 assert.ok(await page.locator('#stats').isVisible(),'stats choice persists');
 assert.deepEqual(await run('[qualityMode,terrainScale]'),['low',1]);
 // Automatic: only sustained expensive drawing lowers detail, and it recovers once.
 await run("setQualityMode('auto')");
 await run('for(let i=0;i<10;i++)autoQuality(30,2)');
 assert.equal(await run('terrainScale'),2,'a capped frame rate alone keeps detail');
 await run('for(let i=0;i<4;i++)autoQuality(30,12)');
 assert.equal(await run('terrainScale'),1);
 await run('for(let i=0;i<20;i++)autoQuality(60,2)');
 assert.equal(await run('terrainScale'),2);
 await run('for(let i=0;i<4;i++)autoQuality(30,12);for(let i=0;i<40;i++)autoQuality(60,2)');
 assert.equal(await run('terrainScale'),1,'no repeated switching');
 await run('drawWithCamera(1,0)');
 await page.locator('#pauseToggle').tap();
 await page.locator('[data-screen="characterDemo"]').tap();
 await page.locator('#characterScreen').waitFor({state:'visible'});
 assert.deepEqual(errors,[]);
 console.log('PASS landscape controls fit, folded help, optional stats, quality setting and automatic quality, pause-menu screen links');
}finally{await ctx.close();await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
