const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness();
 try{
  // This fixture advances physics by fixed sim() ticks and seeds the RNG.
  // The real-time maintenance budget otherwise changes which small rigid
  // groups update on a tick based on unrelated host/GC load. Use a fixed
  // monotonic cost per timing probe here, just as we fix the tick and RNG.
  // The production scheduler, particle physics and all assertions stay
  // untouched; real-time budget/performance tests retain the native clock.
  await h.page.addInitScript(()=>{let seed=117;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);requestAnimationFrame=()=>0;let virtual=0;performance.now=()=>virtual+=.1});
  await h.page.goto(h.url+'/?scene=adventure&terrain=classic');
  const out=await h.page.evaluate(()=>window.__test.run(`(()=>{
   function settle(n){for(let k=0;k<n;k++)sim()}
   function debrisIn(x0,x1){
    let sizes=[],heights=[],loose=0;const seen=new Set();
    for(let x=x0;x<=x1;x++)for(let y=0;y<H;y++){const i=x+y*W,o=cellOwner(i);if(!cellMaterial(i))continue;
     if(o===-1)loose++;else if(o>0&&!seen.has(o)){seen.add(o);const b=groups.find(g=>g.id===o);if(b&&b.debris){sizes.push(b.cells.length);let ymin=H,ymax=0;for(const j of b.cells){const py=(j/W)|0;ymin=Math.min(ymin,py);ymax=Math.max(ymax,py)}heights.push(ymax-ymin+1)}}}
    sizes.sort((a,b)=>b-a);
    return {sizes,heights,loose,smallGroups:sizes.filter(s=>s<5).length};
   }
   function walkTo(targetX,cap){let steps=0,blocked=0;while(p.x<targetX&&steps<cap){if(!horizontal(1))blocked++;sim();steps++}return {passed:p.x>=targetX,steps,blocked,px:p.x}}
   function carveBand(x0,x1,y0,y1,F,charge,maxHits){
    let hits=0;
    for(let k=0;k<maxHits;k++){
     let best=null,bd=1e9,cx=(x0+x1)/2,cy=(y0+y1)/2;
     for(let x=x0-2;x<=x1+2;x++)for(let y=y0;y<=y1;y++){if(!cellMaterial(x+y*W)||cellOwner(x+y*W)<0)continue;const d=(x-cx)**2+(y-cy)**2;if(d<bd){bd=d;best=[x,y]}}
     if(!best)break;
     impact(best[0],best[1],F,1,{mode:'blunt',charge});hits++;settle(5);
     let left=0;for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++)if(cellMaterial(x+y*W)&&cellOwner(x+y*W)>=0)left++;
     if(left===0)break;
    }
    return hits;
   }
   function arena(){for(let x=40;x<230;x++){for(let y=0;y<110;y++)put(x,y,0);for(let y=110;y<H;y++)put(x,y,2,0)}}
   // 1) Weak-line probe: one blunt impact into a thick stone block. Cracks
   // should concentrate on the stone's weak veins (cells where
   // (x+floor(y*.68))%9 is 0 or 1): both-endpoint vein bonds are ~5% of all
   // bonds by area, so a uniform crack pattern would break ~5% there.
   expeditionInit();gamePaused=true;enemies=[];
   arena();
   for(let x=90;x<150;x++)for(let y=70;y<110;y++)put(x,y,2,0);
   rebuild();settle(20);
   impact(90,90,8,1,{mode:'blunt'});
   settle(6);
   let veinBroken=0,otherBroken=0;
   const vein=(x,y)=>{const v=((x+Math.floor(y*.68))%9+9)%9;return v===0||v===1};
   for(let [key,v] of bondScars){
    if(v<1)continue;
    const i=Math.floor(key/N),j=key%N,x=i%W,y=(i/W)|0;
    if(x<90||x>=150||y<70||y>=110||cellMaterial(i)!==2)continue;
    if(vein(x,y)&&vein(j%W,(j/W)|0))veinBroken++;else otherBroken++;
   }
   const veinShare=veinBroken/Math.max(1,veinBroken+otherBroken);
   // 2) Landing fracture: a 5x8 stone slab dropped 20 rows splits into
   // >=5-cell pieces; dropped 3 rows it stays whole.
   function dropTest(fallRows){
    expeditionInit();gamePaused=true;enemies=[];arena();rebuild();settle(10);
    const top=110-fallRows-8;
    for(let x=100;x<105;x++)for(let y=top;y<top+8;y++)put(x,y,2,777);
    rebuild();
    const b=groups.find(g=>Array.from(g.cells).includes(100+top*W));if(b)b.debris=true;
    settle(600);
    return debrisIn(75,145);
   }
   const dropFar=dropTest(20),dropNear=dropTest(3);
   // 3) Building wall: undermine a freestanding 5x30 stone wall. The rubble
   // should be one large slab plus loose gravel -- no <=4-cell solid
   // fragments plugging the opened space -- and the player walks through.
   expeditionInit();gamePaused=true;enemies=[];arena();
   for(let x=110;x<115;x++)for(let y=80;y<110;y++)put(x,y,2,0);
   rebuild();settle(30);
   carveBand(110,114,100,109,6,0,40);
   settle(500);
   const wall=debrisIn(70,170);
   p.x=70;p.y=94;p.dir=1;vy=0;yrem=0;settle(10);
   const wallWalk=walkTo(150,500);
   // 4) Doorway: a freestanding panel in a corridor (ceiling above, gap over
   // the panel). Carving its base drops the upper section into the doorway;
   // it must land as gravel / small pieces the player wades through.
   expeditionInit();gamePaused=true;enemies=[];arena();
   for(let x=40;x<48;x++)for(let y=88;y<110;y++)put(x,y,2,0);
   for(let x=202;x<210;x++)for(let y=88;y<110;y++)put(x,y,2,0);
   for(let x=40;x<210;x++)for(let y=84;y<88;y++)put(x,y,2,0);
   for(let x=100;x<104;x++)for(let y=92;y<110;y++)put(x,y,2,0);
   rebuild();settle(30);
   carveBand(100,103,101,109,12,3,40);
   settle(500);
   const door=debrisIn(85,125);
   p.x=70;p.y=94;p.dir=1;vy=0;yrem=0;settle(10);
   const doorWalk=walkTo(125,600);
   return {veinBroken,otherBroken,veinShare,dropFar,dropNear,wall,wallWalk,door,doorWalk};
  })()`));
  console.log(JSON.stringify(out,null,1));
  // 1) Cracks run along the weak veins far above the ~5% chance level.
  assert.ok(out.veinBroken>=3,`vein cracks ${out.veinBroken}`);
  assert.ok(out.veinShare>0.15,`vein share ${out.veinShare}`);
  // 2) A real fall breaks the slab into large pieces only; a short drop
  // leaves it whole (secondary fracture scales with the fall).
  assert.ok(out.dropFar.sizes.length>=2,`far drop pieces ${out.dropFar.sizes}`);
  assert.ok(out.dropFar.sizes.every(s=>s>=5),`far drop sizes ${out.dropFar.sizes}`);
  assert.deepEqual(out.dropNear.sizes,[40]);
  // 3) Wall rubble: big slab + gravel, zero small solid fragments, and the
  // opened space is walkable without a single stall. (Slab size varies
  // with the fracture pattern; the design claim is a real slab >= 20
  // cells, not one exact split.)
  assert.ok(out.wall.sizes[0]>=20,`wall slab ${out.wall.sizes}`);
  assert.equal(out.wall.smallGroups,0);
  assert.ok(out.wall.loose>=10,`wall gravel ${out.wall.loose}`);
  assert.equal(out.wallWalk.passed,true);
  assert.equal(out.wallWalk.blocked,0);
  // 4) The dropped doorway section yields: actual vertical span must fit
  // the existing 9-cell settled-debris step height. Area is not height;
  // a wide, low physical slab need not disappear to count as traversable.
  assert.ok(out.door.heights.every(h=>h<=9),`door heights ${out.door.heights}`);
  assert.ok(out.door.loose>0 && out.door.loose+out.door.sizes.reduce((n,s)=>n+s,0)>=8,`door retained rubble ${out.door.loose} + ${out.door.sizes}`);
  assert.equal(out.doorWalk.passed,true);
  assert.equal(out.doorWalk.blocked,0);
  console.log('PASS debris yield: weak-line cracks, landing fracture, fine rubble becomes gravel, doorways stay walkable');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
