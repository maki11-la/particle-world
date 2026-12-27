'use strict';
const assert=require('node:assert/strict');
const R=require('../natural-regions');
const {MATERIAL:M,names}=R;
const seeds=[1,42,456,777,999],start=-16000,end=16000,counts={};
let comparisons=0,maxJump=0,maxRelief=0;
const materialCounts={};
for(const seed of seeds){
  const runs=[],zoneCounts={},desertM={},coldM={};
  let lastZone=null,runStart=start,lastDelta=null;
  for(let x=start;x<end;x++){
    const z=R.zone(seed,x);
    assert.ok(names.includes(z.name));
    assert.ok(z.temperature>=0&&z.temperature<=1&&z.moisture>=0&&z.moisture<=1);
    assert.ok(Math.abs(Object.values(z.weights).reduce((a,b)=>a+b,0)-1)<1e-8);
    zoneCounts[z.name]=(zoneCounts[z.name]||0)+1;
    counts[z.name]=(counts[z.name]||0)+1;
    if(lastZone!==z.name){if(lastZone)runs.push(x-runStart);lastZone=z.name;runStart=x;}
    const delta=R.heightDelta(seed,x,112);
    assert.ok(Number.isInteger(delta)&&delta>=-22&&delta<=12);
    if(lastDelta!==null)maxJump=Math.max(maxJump,Math.abs(delta-lastDelta));
    maxRelief=Math.max(maxRelief,Math.abs(delta));
    lastDelta=delta;
    if(x%7!==0)continue;
    const p=R.profile(seed,x),c=R.column(seed,x);
    assert.equal(p.zone.name,z.name);
    assert.ok(p.cap>=1&&p.parentEnd>=p.secondEnd);
    for(let depth=0;depth<=60;depth++){
      const m=c(depth);
      assert.ok(Object.values(M).includes(m));
      materialCounts[m]=(materialCounts[m]||0)+1;
      if(m===M.ice)assert.ok(z.name==='tundra'&&z.temperature<.29,'ice confined to sufficiently cold tundra');
      if(m===M.sand)assert.equal(z.name,'desert','surface sand sheet belongs to dry zone');
      if(m===M.snow)assert.ok(z.name==='tundra'||z.name==='boreal','snow restricted to cold zones');
    }
    assert.equal(c(-1),0);
    assert.equal(c(8,0),0,'caller-supplied air remains void');
    assert.equal(c(80,6),6,'buried mineral seam remains ore');
    if(z.name==='desert'){
      desertM[c(0)]=(desertM[c(0)]||0)+1;
      assert.equal(c(p.secondEnd-1),M.gravel);
    }
    if(z.name==='tundra')coldM[c(0)]=(coldM[c(0)]||0)+1;
    if(z.name==='forest'){
      assert.equal(c(0),M.humus);
      assert.equal(c(p.cap),M.soil);
      assert.ok([M.gravel,M.soil].includes(c(p.secondEnd)));
    }
    if(z.name==='wetland'){
      assert.ok([M.humus,M.mud].includes(c(0)));
      assert.equal(c(p.cap),M.mud);
    }
    if(x%97===0)for(const d of [0,1,3,9,15,30,60])
      assert.equal(c(d),R.surfaceMaterial(seed,x,d));
  }
  runs.push(end-runStart);
  runs.sort((a,b)=>a-b);
  assert.equal(Object.keys(zoneCounts).length,names.length,'all six provinces, sampled world');
  assert.ok(runs[Math.floor(runs.length/2)]>=300,'broad macro provinces rather than tiny alternating patches');
  assert.ok(desertM[M.sand]>20&&desertM[M.gravel]>20,'dunes and gravel pavement both present');
  assert.ok(coldM[M.snow]>10&&coldM[M.gravel]>20,'snow-covered and exposed cold ridges both present');
  console.log('seed',seed,zoneCounts,'median run',runs[Math.floor(runs.length/2)]);
  // A full-area generation and differently aligned chunk windows must
  // produce exactly identical columns, including negative coordinates.
  const encode=x=>{
    const z=R.zone(seed,x),c=R.column(seed,x);
    return [z.name,z.temperature,z.moisture,R.heightDelta(seed,x,112),...Array.from({length:48},(_,y)=>c(y))];
  };
  const base=-889,full=Array.from({length:2371},(_,i)=>encode(base+i));
  for(const left of [-835,-613,-301,-59,0,310,777,1101]){
    const local=Array.from({length:310},(_,i)=>encode(left+i));
    for(let i=0;i<local.length;i++){
      const j=left+i-base;
      if(j<0||j>=full.length)continue;
      assert.deepEqual(local[i],full[j]);
      comparisons+=48;
    }
  }
}
assert.ok(maxRelief>=12,'visible but bounded broad relief');
assert.ok(maxJump<=2,'adjacent column height delta does not make discontinuous cliffs');
for(const m of Object.values(M))if(m!==M.rock)assert.ok(materialCounts[m]>100,'material actually occurs: '+m);
console.log('PASS source-based macro regions and soil strata',{counts,comparisons,maxJump,maxRelief,materials:materialCounts});
