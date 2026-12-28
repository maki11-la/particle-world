const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness();
 try {
  for(const z of [2,1,4]){
   const page=await h.browser.newPage({viewport:{width:1280,height:800}}),errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   // Keep the actual animation callback, but drive time deterministically.
   await page.addInitScript(()=>{window.requestAnimationFrame=fn=>{window.nextFrame=fn;return 1};Math.random=()=>.4});
   await page.goto(h.url+'/?scene=adventure&seed=42&renderer=canvas&detail='+z);
   await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'));
   const run=code=>page.evaluate(code=>window.__test.run(code),code);
   await run(`(()=>{const s=adventure.stream;streamRecord(s);streamLoad(s,900,-80);vy=xrem=yrem=0;enemies=[];drawWithCamera(1,0)})()`);
   await page.keyboard.down('d');
   const result=await page.evaluate(async()=>{
    const run=code=>window.__test.run(code);
    let exited=false,steps=0,lastTick=run('tick'),after=0,reset=null;
    for(let i=1;i<=75;i++){
     const next=window.nextFrame;window.nextFrame=null;
     if(!next)throw Error('game frame callback stopped');
     next(i*17);
     const state=run('({stream:!!adventure.stream,tick,p:{...p},zoom:c.worldZoom,detail:c.worldDetail,width:c.width,height:c.height,m:g.getTransform().a,cache:!!detailTiles,held:keys.right})');
     if(state.tick>lastTick)steps++;
     lastTick=state.tick;
     if(!state.stream){if(!exited)reset=state;exited=true;after++}
     if(exited&&after>=6)break;
    }
    return {exited,steps,after,reset,lastTick,held:run('keys.right'),nextFrame:!!window.nextFrame};
   });
   console.log('fall return',z,result);
   assert.ok(result.exited&&result.steps>10&&result.after>=6&&result.nextFrame&&result.held);
   assert.deepEqual([result.reset.zoom,result.reset.detail,result.reset.width,result.reset.height,result.reset.m,result.reset.cache],[1,1,264,132,1,false]);
   await page.keyboard.up('d');
   // Enter the streamed high region again; the tiles and camera rebuild
   // instead of retaining a stale viewport from the parked expedition.
   const again=await run(`(()=>{streamStart(900,-80);drawWithCamera(1,0);return {zoom:c.worldZoom,detail:c.worldDetail,width:c.width,height:c.height,cache:!!detailTiles,transform:g.getTransform().a}})()`);
   assert.ok(Math.abs(again.transform-z*1.12)<1e-5);delete again.transform;assert.deepEqual(again,{zoom:1.12,detail:z,width:264*z,height:132*z,cache:z>1});
   assert.deepEqual(errors,[]);
   await page.close();
  }
  console.log('PASS high-altitude fall, parked-world reentry, frame continuity, canvas reset and streamed re-entry at 1/2/4x');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
