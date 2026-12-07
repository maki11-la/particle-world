const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness(),errors=[];h.page.on('pageerror',e=>errors.push(e.message));
 try{
  await h.page.goto(h.url+'/?scene=building');
  const result=await h.page.evaluate(()=>window.__test.run(`
   gamePaused=true;igniteAt=()=>{};seedShockFlame=()=>{};
   const count=()=>{let c=Array(8).fill(0);for(let m of a)if(m)c[m]++;return c};
   let before=count(),samples=[];
   for(let material of [2,4,6,7]){let target=groups.find(b=>b.materials[0]===material&&officeBodyEnabled(b));if(!target)throw Error('missing material '+material);let i=target.cells[Math.floor(target.cells.length/2)];let old=groups.find(b=>b.id!==target.id);gameShock(i%W,(i/W)|0,true);samples.push({material,before,after:count(),untouched:groups.includes(old)});for(let k=0;k<16;k++)sim();}
   let seen=new Set(),bad=0;for(let b of groups)for(let i of b.cells){if(seen.has(i)||owner[i]!==b.id)bad++;seen.add(i)}
   let signature=()=>groups.map(b=>Array.from(b.cells).sort((a,b)=>a-b).join(',')).sort();let sparse=signature();rebuild();let full=signature();
   ({before,after:count(),samples,bad,sameTopology:JSON.stringify(sparse)===JSON.stringify(full)});
  `));
  assert.deepEqual(result.after,result.before,'solid counts conserved per material through repeated fracture/physics');
  assert.equal(result.bad,0,'unique occupancy and correct group ownership');
  assert.equal(result.sameTopology,true,'full rebuild preserves sparse component topology regardless of group IDs');
  assert.ok(result.samples.every(s=>s.untouched),'sparse rebuild retains unrelated bodies');
  const wake=await h.page.evaluate(()=>window.__test.run(`
   init(1,true);gamePaused=true;scene='building';
   for(let x=0;x<W;x++)for(let y=100;y<H;y++)put(x,y,2,0);
   for(let x=100;x<105;x++)for(let y=96;y<100;y++)put(x,y,4,1);
   rebuild();for(let k=0;k<100;k++)sim();let rest=groups.find(b=>b.materials[0]===4).rigid.rest;
   let start=Math.min(...groups.find(b=>b.materials[0]===4).cells.map(i=>(i/W)|0));
   for(let x=99;x<=105;x++)for(let y=100;y<107;y++)put(x,y,0);
   for(let k=0;k<80;k++)sim();let end=Math.min(...groups.find(b=>b.materials[0]===4).cells.map(i=>(i/W)|0));
   ({rest,start,end});
  `));
  assert.ok(wake.rest>=6,'fixture actually entered resting state');assert.ok(wake.end>wake.start,'removing support wakes the sleeping solid');
  const pending=await h.page.evaluate(()=>window.__test.run(`put(10,10,2,0);dirty=true;gameShock(103,105,true);({owner:owner[10+10*W],dirty})`));
  assert.ok(pending.owner>0&&!pending.dirty,'impact resolves pending terrain edits before taking a sparse shortcut');
  assert.deepEqual(errors,[]);console.log('PASS materials: wood/stone/iron/rubber impacts; solid conservation; ownership; untouched body reuse');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
