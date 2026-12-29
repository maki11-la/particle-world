const assert=require('node:assert/strict'),{harness}=require('./harness.cjs');
(async()=>{const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));try{
 await page.addInitScript(()=>{requestAnimationFrame=()=>0});
 await page.goto(h.url+'/?scene=adventure');await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'));
 const r=await page.evaluate(()=>window.__test.run(`(()=>{
  const step=()=>{enemies=[];battle.hp=battle.max;sim()};for(let i=0;i<200;i++)step();
  const S=WorldCity.bedrock.swamp,s=adventure.stream;
  const wet=adventure.waterDrops.filter(d=>!d.spent&&s.x+d.x>=S.left&&s.x+d.x<=S.right);
  const drops=wet.length,low=Math.max(...wet.map(d=>s.y+d.y));
  // Walk the swamp bed from the west bank to the east bank.
  let deepest=0,stuck=0,last=-1e9;
  for(let i=0;i<120&&s.x+p.x<S.right-12;i++){keys.right=true;if(Math.abs(s.x+p.x-last)<1&&++stuck>6){expeditionJump();stuck=0}last=s.x+p.x;step();deepest=Math.max(deepest,s.y+p.y+p.h)}
  keys.right=false;
  return {drops,low,deepest,end:s.x+p.x,groups:groups.length}})()`));
 assert.ok(r.drops>250,'real water fills the swamp '+JSON.stringify(r));
 assert.ok(r.low<150,'the mud bed holds the water '+JSON.stringify(r));
 assert.ok(r.deepest>115&&r.deepest<140,'wades a shallow bed '+JSON.stringify(r));
 assert.ok(r.end>=-135,'crosses to the east bank '+JSON.stringify(r));
 assert.equal(r.groups,0,'nothing collapses');assert.deepEqual(errors,[]);
 console.log('PASS shallow swamp',JSON.stringify(r));
}finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
