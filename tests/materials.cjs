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
   ({before,after:count(),samples,bad});
  `));
  assert.deepEqual(result.after,result.before,'solid counts conserved per material through repeated fracture/physics');
  assert.equal(result.bad,0,'unique occupancy and correct group ownership');
  assert.ok(result.samples.every(s=>s.untouched),'sparse rebuild retains unrelated bodies');
  assert.deepEqual(errors,[]);console.log('PASS materials: wood/stone/iron/rubber impacts; solid conservation; ownership; untouched body reuse');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
