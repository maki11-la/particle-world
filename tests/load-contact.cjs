const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness(),page=h.page,errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 try{
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;});
  await page.goto(h.url+'/?scene=building');
  const sample=await run(`(()=>{
   gamePaused=true;showWave=true;
   const valid=ParticlePhysics.impactInput(5,6,8,3,4);
   const rejects=[ParticlePhysics.impactInput(5,6,-8,3,4),ParticlePhysics.impactInput(5,6,8,NaN,4),ParticlePhysics.impactInput(Infinity,6,8,3,4)];
   const x=cam+42,y=officeViewY()+22;
   for(let dy=-3;dy<=3;dy++)for(let dx=-3;dx<=3;dx++)put(x+dx,y+dy,7,991);
   rebuild();
   const i=x+y*W,signature=()=>[Array.from(a).reduce((sum,m)=>sum+(m===7),0),a[i],owner[i]];
   const before=signature();
   const load=force=>({pressure:new Map([[i,{top:force,bottom:0}]])});
   for(let k=0;k<12;k++)crushContacts(load(10));
   const light=staticCompression.get(i).dy/R;
   for(let k=0;k<12;k++)crushContacts(load(40));
   const heavy=staticCompression.get(i).dy/R;
   const drawn=elasticRenderState().quads.size;
   for(let k=0;k<24;k++)crushContacts({pressure:new Map()});
   const released=(staticCompression.get(i)?.dy||0)/R;
   const impulse=force=>{
    waveEffects=[];recordElasticContact({x,y,nx:0,ny:1},force);
    const patch=waveEffects.find(w=>w.elastic);
    if(!patch)throw Error('spring fixture');
    const amount=()=>Math.max(...patch.nodes.map(n=>Math.hypot(n.dx,n.dy)))/R;
    let peak=amount();
    for(let k=0;k<7;k++){tick++;stepElasticPatch(patch);peak=Math.max(peak,amount())}
    for(let k=0;k<17;k++){tick++;stepElasticPatch(patch)}
    return {peak,rest:amount(),nodes:patch.nodes.length};
   };
   const low=impulse(3),high=impulse(12);
   return {valid,rejects,before,after:signature(),light,heavy,drawn,released,low,high};
  })()`);
  assert.deepEqual(sample.valid,{x:5,y:6,magnitude:8,dx:3,dy:4,length:5,unitX:.6,unitY:.8});
  assert.deepEqual(sample.rejects,[null,null,null]);
  assert.ok(sample.heavy>sample.light&&sample.light>0&&sample.heavy<=.65);
  assert.ok(sample.drawn>0,'static compression is visible in the canvas geometry');
  assert.ok(sample.released<.02,'unloaded rubber returns to rest');
  assert.ok(sample.high.peak>sample.low.peak&&sample.high.rest<.1&&sample.high.nodes<=640);
  assert.deepEqual(sample.after,sample.before,'display compression does not remove cells or change rigid ownership');
  assert.deepEqual(errors,[]);
  console.log('PASS PHY-013: shared contact input, load displacement and recovery, elastic response, preserved occupancy',JSON.stringify(sample));
 }finally{await h.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
