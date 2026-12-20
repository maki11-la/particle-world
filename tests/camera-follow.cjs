const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness(),page=h.page,errors=[];
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.addInitScript(()=>{window.requestAnimationFrame=fn=>{window.nextGameFrame=fn;return 1}});
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.setViewportSize({width:390,height:844});
  await page.goto(h.url+'/?scene=adventure');
  const sample=await run(`(()=>{
   const tickBefore=tick,step=sim;sim=()=>{};
   const backdrop=drawExpeditionBackdrop,rasters=[];
   drawExpeditionBackdrop=()=>{rasters.push(cam);backdrop();};
   const sampleAt=hz=>{
    expEnter('hall');p.x=284;cam=4;last=1000;acc=0;
    const before=[JSON.stringify(profile),tick,rngState];
    rasters.length=0;
    for(let i=1;i<=hz/10;i++)nextGameFrame(1000+i*1000/hz);
    const rect=c.getBoundingClientRect(),origin=coords({clientX:rect.left+rect.width/2,clientY:rect.top+rect.height/2});
    return {pixels:[...rasters],fractional:expViewX,simulationCam:cam,target:expViewTarget(),
     pointerX:origin.x,V,unchanged:before.every((v,i)=>v===[JSON.stringify(profile),tick,rngState][i])};
   };
   try{
    const a=sampleAt(60),b=sampleAt(120);
    for(let i=0;i<15;i++)nextGameFrame(last+80);
    const atEdge=expViewPixel,expectedEdge=Math.round(expViewTarget());
    p.x=28;
    const beforePause=expViewPixel;hitPause=10;nextGameFrame(last+17);const held=expViewPixel;hitPause=0;
    for(let i=0;i<15;i++)nextGameFrame(last+80);
    const left=expViewPixel;
    return {a,b,atEdge,expectedEdge,left,held,beforePause,tickBefore,tick};
   }finally{sim=step;drawExpeditionBackdrop=backdrop;}
  })()`);
  for(const result of [sample.a,sample.b]){
   assert.ok(result.unchanged,'rendering does not write profile, tick or RNG');
   assert.equal(result.simulationCam,4,'rendered camera is not used by physics');
   assert.ok(result.pixels[0]>0&&result.pixels.at(-1)<=Math.round(result.target));
   assert.ok(result.pixels.every((x,i)=>Number.isInteger(x)&&(!i||x>=result.pixels[i-1])));
   assert.equal(result.pointerX,result.pixels.at(-1)+result.V/2,'pointer origin follows the pixel actually rendered');
  }
  assert.ok(Math.abs(sample.a.fractional-sample.b.fractional)<1e-8,'elapsed time, not draw count, determines follow');
  assert.equal(sample.a.pixels.at(-1),sample.b.pixels.at(-1));
  assert.ok(Math.abs(sample.atEdge-sample.expectedEdge)<=1,'fractional follow settles on the character-centered target pixel');
  assert.equal(sample.left,0,'reversing settles at the left edge');
  assert.equal(sample.held,sample.beforePause,'hit pause holds the viewport');
  assert.equal(sample.tickBefore,sample.tick);
  const stops=await run(`(()=>{
   expEnter('factory',95);
   const arrival=expViewPixel,arrivalExpected=Math.round(expViewTarget());
   p.x=expRoomBase()+285;drawWithCamera(1,80);const beforeLift=expViewPixel;
   const ok=landAtExpeditionFloor(expRoom().floorStops[1]),afterLift=expViewPixel,liftExpected=Math.round(expViewTarget());
   expEnter('workshop',245);const warp=expViewPixel;
   return {arrival,arrivalExpected,beforeLift,ok,afterLift,liftExpected,warp,expected:Math.round(expViewTarget()),room:adventure.room};
  })()`);
  assert.equal(stops.arrival,stops.arrivalExpected,'new room snaps to the character without showing a previous region');
  assert.ok(stops.beforeLift>stops.arrival);
  assert.ok(stops.ok);
  assert.equal(stops.afterLift,stops.liftExpected,'lift arrival snaps to the character even within the same room');
  assert.equal(stops.warp,stops.expected);
  assert.equal(stops.room,'workshop');

  await page.emulateMedia({reducedMotion:'reduce'});
  assert.deepEqual(await run(`(()=>{
   p.x=expRoomBase()+20;const leftExpected=Math.round(expViewTarget());drawWithCamera(1,0);const left=expViewPixel;
   p.x=expRoomBase()+285;const rightExpected=Math.round(expViewTarget());drawWithCamera(1,0);
   return [left===leftExpected,expViewPixel===rightExpected];
  })()`),[true,true],'reduced motion uses direct character tracking with no eased drift');

  for(const resolution of [1,3]){
   assert.deepEqual(await run(`(()=>{
    destructionResolution=${resolution};buildingInit();const before=cam;
    drawWithCamera(1,80);return [R,cam,before,!!adventure];
   })()`).then(([r,after,before,active])=>[r,after===before,active]),[resolution,true,false],"destruction demo retains its native grid and camera");
  }
  assert.deepEqual(errors,[]);
  console.log('PASS FX-006: character-follow camera, integral raster, pointer origin, physics isolation, world edges, travel, reduced motion and demo resolutions');
 }finally{await h.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
