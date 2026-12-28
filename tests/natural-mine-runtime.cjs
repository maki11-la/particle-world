'use strict';
const assert=require('node:assert/strict'),{harness}=require('./harness.cjs');
(async()=>{const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));try{
 await page.setViewportSize({width:844,height:390});
 await page.addInitScript(()=>{requestAnimationFrame=()=>0;Math.random=()=>.4});
 await page.goto(h.url+'/?scene=adventure');await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'));
 const run=s=>page.evaluate(s=>window.__test.run(s),s);
 assert.equal(await run('adventure.stream.generation'),15);
 // These are real sites of the standard seed; do not install any fixture
 // materials, excavate cells, or change the generated landscape.
 const results=[];
 for(const site of [
  {kind:'mine',seed:2654435769,x:-987,y:451,l:-1005,r:-969,f:459},
  {kind:'ruin',seed:2654435769,x:-2128,y:264,l:-2139,r:-2117,f:272},
  {kind:'mine',seed:42,x:-2439,y:783,l:-2482,r:-2397,f:791,large:true},
  {kind:'ruin',seed:2654435769,x:-4625,y:1377,l:-4655,r:-4596,f:1385,large:true}
 ]){
  await page.goto(h.url+'/?scene=adventure&seed='+site.seed);await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'));
  const result=await run(`(()=>{const s=adventure.stream,d=${JSON.stringify(site)};
   streamRecord(s);streamLoad(s,d.x,d.f-17);enemies.length=0;
   const getW=(x,y)=>get(x-s.x,y-s.y),solid=(x,y)=>rectOccupied(x-s.x,y-s.y);
   let clear=0,wood=0,iron=0,masonry=0,occupied=0,rooted=0;
   for(let wx=d.l;wx<=d.r;wx++){
    for(let wy=d.f-43;wy<=d.f+2;wy++){const m=getW(wx,wy);
     if(m===4)wood++;else if(m===6)iron++;else if(m===15||m===2)masonry++;
    }
    if(wx<=d.r-6){
     // The lowest remaining pier is <=5 cells; a 7x16 body stays clear.
     if(!solid(wx,d.f-22))clear++;
     else occupied++;
    }
    if(getW(wx,d.f)>0||getW(wx,d.f+1)>0)rooted++;
   }
   p.x=d.x-s.x-3;p.y=d.f-s.y-22;const playerClear=!rectOccupied(p.x,p.y);
   snapExpeditionView();draw();
   return {gen:s.generation,lab:playLab,clear,occupied,wood,iron,masonry,rooted,playerClear,valid:!!Expedition.readSave(JSON.stringify(profile)),dims:[p.w,p.h]};
  })()`);
  console.log('ordinary',site.kind,result);results.push(result);
  assert.ok(result.gen===15&&!result.lab&&result.valid&&result.playerClear);
  assert.deepEqual(result.dims,[7,16]);assert.equal(result.occupied,0);assert.equal(result.clear,site.r-site.l-5);
  assert.ok(result.rooted>=site.r-site.l-4);
  if(site.kind==='mine')assert.ok(result.wood>5&&result.iron>5,'actual timber and iron track');
  else assert.ok(result.masonry>15,'actual stonework');
  if(process.env.CAPTURE_PREFIX)await page.screenshot({path:process.env.CAPTURE_PREFIX+'-'+(site.large?'long-':'')+site.kind+'.png'});
 }
 assert.deepEqual(errors,[]);console.log('PASS ordinary exploration real mine/ruin cells, passage widths, rooted floors, no authored test geometry',results);
 }finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
