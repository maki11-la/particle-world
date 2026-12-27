const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;Math.random=()=>.4;let ms=0;performance.now=()=>++ms*.05});
  const run=code=>page.evaluate(code=>window.__test.run(code),code);
  // This real parcel yields a qualifying large structural landing.
  // Revised seed456 can fragment below the existing 12-cell emission
  // threshold before reaching ground, so don't force dust on that case.
  await page.goto(h.url+'/?scene=adventure&seed=0&terrain=city');
  await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'));
  const res=await run(`(()=>{const st=adventure.stream,b=WorldCity.plans(profile.world.seed,1240,2600)[0].buildings[0],en=WorldCity.envelope(b);streamRecord(st);streamLoad(st,b.x+en.landing+8,b.floor-b.rise-16);enemies=[];st.ecoSites=[];snapExpeditionView();draw();
   for(let i=0;i<10;i++)sim();
   const initial=collapseDust.length;
   // Excavation includes actual porch/footings and terrace envelope.
   for(let x=b.x-12;x<b.x+b.w+12;x++)for(let y=b.floor-1;y<b.floor+24;y++)put(x-st.x,y-st.y,0);
   const t0=tick;rebuild();draw();const immediately=collapseDust.length;
   let first=null,max=0,moved=0,firstRef=null,sourceMinY=Infinity,sourceMaxY=-Infinity;
   for(let i=0;i<105;i++){sim();if(collapseDust.length){max=Math.max(max,collapseDust.length);if(!first){const d=collapseDust.find(e=>e.city);if(d){first={tick:tick-t0,x:d.x+st.x,y:d.y+st.y,originY:d.originY+st.y,originX:d.originX+st.x,sourceTick:d.sourceTick-t0,age:d.age};firstRef=d}}
    for(const d of collapseDust)if(d.city){sourceMinY=Math.min(sourceMinY,d.originY+st.y);sourceMaxY=Math.max(sourceMaxY,d.originY+st.y)}
    if(firstRef&&collapseDust.includes(firstRef))moved=Math.max(moved,Math.abs(firstRef.x+st.x-first.x));}
    draw();
   }
   const end=collapseDust.length;persistProfile();return{floor:b.floor,initial,immediately,first,max,moved,sourceMinY,sourceMaxY,end,valid:!!Expedition.readSave(localStorage.getItem(saveKey))};
  })()`);
  console.log('real impact dust',res);
  assert.equal(res.initial,0);assert.equal(res.immediately,0,'no smoke just on support removal');
  assert.ok(res.first&&res.first.sourceTick>0&&res.first.originY>=res.floor-1,'actual falling debris contact, not upper facade');
  assert.ok(res.max>0&&res.max<=240&&res.moved>.2&&res.valid);
  assert.ok(res.sourceMinY>=res.floor-1,'all powder originates at the damaged base/ground');
  await page.reload();await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'));assert.equal(await run('collapseDust.length'),0,'no old dust replay on load');
  assert.deepEqual(errors,[]);console.log('PASS actual city ground impact emits existing collapse particles, horizontal movement and no replay');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exit(1)});
