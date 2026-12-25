const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness(),page=h.page,errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 try{
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>0});
  await page.setViewportSize({width:390,height:844});
  await page.goto(h.url+'/?scene=play-lab');
  await run("labPreset('utilities')");
  assert.ok(await run("utilityStatus(-1,'lamp').connected&&utilityStatus(1,'outlet').connected"));
  const result=await run(`(()=>{
   const snapshot=()=>JSON.stringify([tick,battle.hp,profile,stackStamp,rngState]);
   draw();const before=snapshot();
   const nodes=adventure.utilityDrawNodes;
   const lamp=nodes.find(n=>n.part.kind==='lamp'),outlet=nodes.find(n=>n.part.kind==='outlet');
   const frame=offset=>{
    cam=offset;g.clearRect(0,0,V,H);drawHomeUtilities();
    const pixel=n=>Array.from(g.getImageData(Math.round(n.x-offset),n.site.y-1,1,1).data);
    return {lamp:pixel(lamp),outlet:pixel(outlet)};
   };
   const first=frame(0),shifted=frame(15);
   cam=0;draw();
   return {first,shifted,unchanged:before===snapshot()};
  })()`);
  assert.deepEqual(result.first.lamp,[255,225,134,255],'connected lamp renders live');
  assert.deepEqual(result.first.outlet,[98,216,255,255],'connected outlet renders live');
  assert.deepEqual(result.first,result.shifted,'equipment is world-anchored');
  assert.equal(result.unchanged,true,'render does not change play state');
  assert.deepEqual(errors,[]);
  console.log('PASS generated utility rendering and world anchoring',JSON.stringify(result));
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
