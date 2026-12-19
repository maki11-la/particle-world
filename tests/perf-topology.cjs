const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness(),errors=[];
 h.page.on('pageerror',e=>errors.push(e.message));
 try{
  await h.page.addInitScript(()=>window.requestAnimationFrame=()=>0);
  const run=code=>h.page.evaluate(s=>window.__test.run(s),code);
  const load=()=>h.page.goto(h.url+'/?scene=building');
  await load();
  // Same real office contact on both paths. Compare group/particle order,
  // ownership, masses, velocities, damage, rigid references and link values.
  const snapshot=`(()=>{
   let hash=0,n=0;
   function mix(x){hash=(Math.imul(hash,31)+x)|0}
   const bodies=groups.map(b=>{
    for(let k=0;k<b.cells.length;k++){
     const i=b.cells[k];n++;
     if(cellOwner(i)!==b.id||cellMaterial(i)!==b.materials[k])throw Error('ownership');
     mix(i);mix(cellMaterial(i));mix(cellDamage(i)*1e7);
    }
    const s=b.rigid;
    if(s)for(const c of s.ref){mix(c.bid);mix(c.rx*1e6);mix(c.ry*1e6);mix(c.fatigue*1e7)}
    return [b.id,b.cells.length,b.foundation,b.vx,b.vy,b.omega,s?.weight,s?.angle,s&&[...s.links]];
   });
   return {n,hash,bodies,scars:[...bondScars]};
  })()`;
  const start=`let i=groups.find(b=>officeBodyEnabled(b)&&b.cells.some(i=>i%W>p.x+10*R&&((i/W)|0)>=officeViewY()&&((i/W)|0)<officeViewY()+60*R)).cells.find(i=>i%W>p.x+10*R&&((i/W)|0)>=officeViewY()&&((i/W)|0)<officeViewY()+60*R);
  queueRocketContact(i%W,(i/W)|0,1,0);sim();`;
  const before=await run(snapshot);
  const sync=await run(start+snapshot);
  assert.equal(sync.n,before.n);
  assert.ok(sync.bodies.length>before.bodies.length);
  await load();
  const frozen=await run('framedStep=true;'+start+`
   if(!pendingTopology)throw Error('worker was not scheduled');
   const t=tick;sim();if(tick!==t)throw Error('advanced while rebuilding');
  `+snapshot);
  assert.deepEqual(frozen.bodies.map(b=>b.slice(0,3)),before.bodies.map(b=>b.slice(0,3)));
  await h.page.waitForFunction(()=>window.__test.run('pendingTopology?.ready'));
  const asyncResult=await run('resumeTopology();framedStep=false;'+snapshot);
  assert.deepEqual(asyncResult,sync);
  const metrics=await run('ParticleWorker.metrics');
  assert.equal(metrics.jobs,1);assert.ok(metrics.slices>1);
  await load();
  await run('framedStep=true;'+start+'buildingInit();');
  assert.deepEqual(await run(snapshot),before);
  await h.page.addInitScript(()=>{window.Worker=class{constructor(){throw Error('disabled')}}});
  await load();
  assert.deepEqual(await run('framedStep=true;'+start+snapshot),sync);
  assert.deepEqual(errors,[]);
  console.log('PASS atomic topology, conservation, reset, fallback',metrics);
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
