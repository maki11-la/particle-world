const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness(),page=h.page,errors=[];
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 page.on('pageerror',e=>errors.push(e.message));
 const capture=offset=>run('window.renderParallax('+offset+')');
 try{
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>1});
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.goto(h.url+'/?scene=adventure');
  await run(`
   adventure.states.get('hall').wall.set('15:3',0);
   window.renderParallax=local=>{
    const scans=[],scars=[],exits=[];
    const originals=[g.drawImage,g.fillRect,g.fillText];
    const drawBackdrop=ExpeditionView.drawExpeditionBackdrop;
    let scan;
    ExpeditionView.drawExpeditionBackdrop=function(...args){
     drawBackdrop(...args);
     scan=g.getImageData(0,35,V,24).data;
    };
    window.parallaxTexturesSeen??=new Map();
    g.drawImage=function(img,...args){
     if(args.length===8&&img.height===24){
      if(!parallaxTexturesSeen.has(img))parallaxTexturesSeen.set(img,parallaxTexturesSeen.size);
      scans.push({texture:parallaxTexturesSeen.get(img),width:img.width,height:img.height,args});
     }
     return originals[0].call(this,img,...args);
    };
    g.fillRect=function(x,y,w,h){
     if(g.fillStyle==='#58636c'&&w===10&&h===1)scars.push([x,y]);
     return originals[1].call(this,x,y,w,h);
    };
    g.fillText=function(str,x,y,...args){
     if(str==='帰還'||str==='非常口')exits.push([x,y]);
     return originals[2].call(this,str,x,y,...args);
    };
    try{
     cam=expRoomBase()+local;draw(); // Exercise gameplay's real compositing path.
     const alpha=Array.from(scan).filter((_,i)=>i%4===3);
     const pixels=scan.reduce((n,d)=>Math.imul(n^d,16777619),2166136261);
     return {scans,scars,exits,pixels,opaque:alpha.every(a=>a===255)};
    }finally{
     [g.drawImage,g.fillRect,g.fillText]=originals;
     ExpeditionView.drawExpeditionBackdrop=drawBackdrop;
    }
   };
   window.sceneSnapshot=()=>{
    const digest=(values)=>values.reduce((n,d)=>Math.imul(n^d,16777619),2166136261);
    return {p:[p.x,p.y,p.dir],health:battle.hp,tick,rngState,enemies:enemies.map(e=>[e.id,e.x,e.y,e.hp]),
     terrain:digest(a),ownership:digest(owner),scars:[...adventure.states.get(adventure.room).wall],
     profile:JSON.stringify(profile)};
   };
  `);
  const state=await run('sceneSnapshot()');
  const max=await run('Expedition.map.width-V');
  const offsets=frame=>frame.scans.map(s=>s.args[0]);
  const left=await capture(0),middle=await capture(Math.floor(max/2)),right=await capture(max);
  assert.equal(left.scans.length,2,'exactly two cached strip blits per frame');
  assert.deepEqual(offsets(left),[0,0]);
  assert.deepEqual(offsets(middle),[5,13]);
  assert.deepEqual(offsets(right),[11,27],'parallax moves at two visibly distinct rates');
  assert.deepEqual(right.scars,[[150-max,51]],'rear wall damage remains world-anchored');
  assert.deepEqual(right.exits,[[289-max,74]],'exit markers are not parallaxed');
  assert.deepEqual(left.scars,[[150,51]]);
  assert.deepEqual(left.exits,[[289,74]]);
  assert.deepEqual(left,await capture(0),'returning to the same camera produces identical pixels and reuses textures');
  assert.deepEqual(await run('sceneSnapshot()'),state,'rendering never changes terrain, ownership, actors, RNG, time or save');

  await page.emulateMedia({reducedMotion:'reduce'});
  const flat=await capture(max);
  assert.deepEqual(offsets(flat),[max,max],'system reduced motion removes differential scrolling');
  assert.deepEqual(flat.scars,right.scars);
  assert.deepEqual(flat.exits,right.exits);
  assert.notEqual(flat.pixels,right.pixels,'the actual raster changes, not just an offset helper');
  assert.deepEqual(await run('sceneSnapshot()'),state);
  await page.emulateMedia({reducedMotion:'no-preference'});

  const themes=new Set();
  for(const room of await run('Expedition.map.allRooms.filter(r=>r.frontier===undefined).map(r=>r.id)')){
   await run('expEnter('+JSON.stringify(room)+')');
   for(const offset of [0,max]){
    const frame=await capture(offset);
    assert.equal(frame.scans.length,2,room+' draw budget');
    assert.ok(frame.opaque,room+' window band has no transparent seam on either end');
    assert.ok(frame.scans.every(({width,height,args:[sx,sy,sw,sh,dx,dy,dw,dh]})=>
     sx>=0&&sx+sw<=width&&sy===0&&sh===height&&dx===0&&dy===35&&dw===sw&&dh===sh),room+' native draw bounds');
    if(!offset)themes.add(frame.pixels);
   }
  }
  assert.equal(themes.size,await run('Expedition.map.allRooms.filter(r=>r.frontier===undefined).length'),'room themes remain visually distinct');
  assert.deepEqual(errors,[]);
  console.log('PASS FX-004: two cached room-theme depth planes, real raster, seamless bounds, reduced motion and world-anchored cues');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
