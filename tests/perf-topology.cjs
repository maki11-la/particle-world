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
  assert.ok(await run('pendingTopology.children?.size>0'),'a giant child was staged');
  assert.deepEqual(await run(snapshot),frozen,'staged fragments remain private until commit');
  const asyncResult=await run('resumeTopology();framedStep=false;'+snapshot);
  assert.deepEqual(asyncResult,sync);
  const metrics=await run('ParticleWorker.metrics');
  assert.equal(metrics.jobs,1);assert.ok(metrics.slices>1);
  await load();
  await run('framedStep=true;'+start+'buildingInit();');
  assert.deepEqual(await run(snapshot),before);
  // A cut after staging must invalidate the worker order. Empty cells
  // cannot regain an owner even when they no longer appear in groups.
  await load();
  await run('framedStep=true;'+start);
  await h.page.waitForFunction(()=>window.__test.run('pendingTopology?.ready'));
  const cut=await run(`(()=>{
    const cells=pendingTopology.body.cells,i=cells[Math.floor(cells.length/2)];
    const x=i%W,y=Math.floor(i/W),count=cutLine(x,y,x,y,2);
    if(!count||cellMaterial(i))throw Error('expected an empty cut cell');
    resumeTopology();framedStep=false;
    return [cellMaterial(i),cellOwner(i)];
  })()`);
  assert.deepEqual(cut,[0,0],'cut cell stays empty and unowned after commit');
  await run(snapshot);
  await h.page.addInitScript(()=>{if(!location.search.includes('deny=1'))window.Worker=class{
   postMessage(){setTimeout(()=>this.onerror(),0)}
   terminate(){}
  }});
  await load();
  await run('framedStep=true;'+start);
  await h.page.waitForFunction(()=>window.__test.run('pendingTopology?.ready'));
  assert.deepEqual(await run('resumeTopology();framedStep=false;'+snapshot),sync);
  assert.equal(await run('ParticleWorker.metrics.failed'),1);
  await h.page.addInitScript(()=>{window.Worker=class{constructor(){throw Error('disabled')}}});
  await h.page.goto(h.url+'/?scene=building&deny=1');
  assert.deepEqual(await run('framedStep=true;'+start+snapshot),sync);
  assert.equal(await run(`(()=>{
   const b={cells:Int32Array.from({length:150},(_,k)=>k*W+(k%2?95:32))};
   for(let lo=-2;lo<=99;lo++)for(let hi=lo;hi<=104;hi++){
    if(inBodyWindow(b,lo,hi)!==b.cells.some(i=>i%W>=lo&&i%W<=hi))return false;
   }
   b.cells=new Int32Array(90).fill(57);
   return !inBodyWindow(b,95,96)&&inBodyWindow(b,57,57);
  })()`),true,'sparse chunk boundaries and replacement');
  assert.deepEqual(errors,[]);
  console.log('PASS atomic topology, conservation, reset, fallback',metrics);
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
