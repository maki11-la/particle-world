const assert=require('node:assert/strict'),{harness}=require('./harness.cjs');
(async()=>{const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));try{
 await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;Math.random=()=>.4;let ms=0;performance.now=()=>++ms*.05});
 await page.goto(h.url+'/?scene=adventure&seed=42&terrain=breach');await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'));
 const run=s=>page.evaluate(s=>window.__test.run(s),s),ticks=n=>run('for(let i=0;i<'+n+';i++){enemies=[];adventure.stream.ecoSites=[];sim()}draw();0');
 const pos=()=>run('(()=>{const s=adventure.stream;return{at:[s.x+p.x,s.y+p.y],w:p.w,grounded:grounded(),hp:battle.hp}})()');
 const ds=await run('WorldCity.breach.descriptors(profile.world.seed,1240,2100).slice(0,2)');
 assert.equal(ds[0].mat,4);assert.equal(ds[1].kind,'masonry');assert.equal(ds[1].mat,2);
 await run('enemies=[];adventure.stream.ecoSites=[];0');await ticks(5);
 const results=[];
 for(const d of ds){
  // Reset combat AI for the wall fixture, but do not change player position,
  // material state, loadout, jump, camera or physics. The second wall is
  // reached solely by walking from the debris of the first.
  await run('enemies=[];adventure.stream.ecoSites=[];0');
  await page.keyboard.down('ArrowRight');await ticks(35);await page.keyboard.up('ArrowRight');
  const blocked=await pos();assert.ok(blocked.at[0]+blocked.w<=d.x);
  let passed=null,strikes=0;
  for(;strikes<16;){
   await page.keyboard.down('ArrowLeft');await ticks(3);await page.keyboard.up('ArrowLeft');
   await page.keyboard.down('ArrowRight');await ticks(1);await page.keyboard.up('ArrowRight');
   if(d.kind==='masonry'){
    // Existing in-game charge; normal input and native charge timing.
    await page.keyboard.down('KeyF');await ticks(60);await page.keyboard.up('KeyF');await ticks(45);
   }else{await page.keyboard.press('KeyF');await ticks(50);}
   strikes++;
   await page.keyboard.down('ArrowRight');await ticks(16);await page.keyboard.up('ArrowRight');
   const p=await pos();
   if(p.at[0]>d.x+d.w+2){await ticks(100);passed=await pos();break}
  }
  assert.ok(passed&&passed.at[0]>d.x+d.w&&passed.grounded&&passed.hp>0,'native collapse/rubble permits progression through the next real wall');
  results.push({wall:d,strikes,passed});
 }
 assert.deepEqual(errors,[]);console.log('PASS seed42 consecutive timber and masonry walls by real normal and charged attacks',results);
}finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1})
