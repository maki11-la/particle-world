const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness();
 try{
  await h.page.goto(h.url+'/?scene=adventure&terrain=classic');
  const out=await h.page.evaluate(()=>window.__test.run(`(()=>{
   function setup(fragCells,fragMaterial){
    expeditionInit();gamePaused=true;enemies=[];
    for(let x=55;x<150;x++)for(let y=110;y<112;y++)put(x,y,4,501);
    for(let [x,y] of fragCells)put(x,y,fragMaterial,502);
    rebuild();
    const anchor=fragCells[0][0]+fragCells[0][1]*W;
    const b=groups.find(g=>Array.from(g.cells).includes(anchor));
    if(b)b.debris=true;
    for(let k=0;k<90;k++)sim();
    p.x=70;p.y=94;p.dir=1;vy=0;yrem=0;
    for(let k=0;k<10;k++)sim();
    return b?{id:b.id,cells:b.cells.length,rest:b.rigid?.rest,weight:b.materials.reduce((n,m)=>n+mass[m],0)}:null;
   }
   function walk(targetX,cap){
    let steps=0,blocked=0;
    while(p.x<targetX&&steps<cap){if(!horizontal(1))blocked++;sim();steps++}
    return {passed:p.x>=targetX,steps,blocked,px:p.x,py:p.y,grounded:grounded()};
   }
   function fragInfo(id){
    const b=groups.find(g=>g.id===id);
    if(!b)return null;
    let minX=1e9,maxX=-1e9,minY=1e9,maxY=-1e9;
    for(let i of b.cells){const x=i%W,y=(i/W)|0;minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y)}
    return {cells:b.cells.length,minX,maxX,minY,maxY,rest:b.rigid?.rest};
   }
   // A: 9 wide x 8 tall stone block (72 cells) on flat ground — too heavy
   // for the walking push to tip, and 8 > walk step limit (6).
   const cellsA=[];for(let x=95;x<104;x++)for(let y=102;y<110;y++)cellsA.push([x,y]);
   const a0=setup(cellsA,2);
   const aWalk=walk(105,240);
   const a1=fragInfo(a0.id);
   // B: 3 wide x 11 tall wood fragment (33 cells) — too tall to step onto.
   const cellsB=[];for(let x=95;x<98;x++)for(let y=99;y<110;y++)cellsB.push([x,y]);
   const b0=setup(cellsB,4);
   const bWalk=walk(101,300);
   const b1=fragInfo(b0.id);
   // C: loose pile (owner -1) in the path.
   expeditionInit();gamePaused=true;enemies=[];
   for(let x=55;x<150;x++)for(let y=110;y<112;y++)put(x,y,4,501);
   for(let x=90;x<100;x++)for(let y=105;y<110;y++)put(x,y,2,-1);
   rebuild();
   p.x=70;p.y=94;p.dir=1;vy=0;yrem=0;
   for(let k=0;k<30;k++)sim();
   const cWalk=walk(101,60);
   return {a0,aWalk,a1,b0,bWalk,b1,cWalk};
  })()`));
  console.log(JSON.stringify(out,null,1));
  // A: the resting chunk is walked over with no stall and is left intact
  // and unmoved (PR #144 behaviour: fragments stay solid, never dust).
  assert.equal(out.aWalk.passed,true);
  assert.equal(out.aWalk.blocked,0);
  assert.ok(out.aWalk.steps<=38,`A steps ${out.aWalk.steps}`);
  assert.equal(out.a1.cells,72);
  assert.equal(out.a1.minX,95);
  // B: the tall light pillar is kicked over; it still takes a few ticks to
  // fall, but fewer stalls than the pre-fix baseline (38 steps / 7 blocked).
  assert.equal(out.bWalk.passed,true);
  assert.ok(out.bWalk.blocked<=6,`B blocked ${out.bWalk.blocked}`);
  assert.ok(out.bWalk.steps<=40,`B steps ${out.bWalk.steps}`);
  assert.equal(out.b1.cells,33);
  // C: loose grains never block walking.
  assert.equal(out.cWalk.passed,true);
  assert.equal(out.cWalk.blocked,0);
  console.log('PASS debris traversal: step over resting chunks, kick light debris, wade loose grains');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
