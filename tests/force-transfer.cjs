const assert=require('node:assert/strict'),{harness}=require('./harness.cjs');
(async()=>{
 const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;Math.random=()=>.4});
  const run=s=>page.evaluate(s=>window.__test.run(s),s);
  const boot=()=>page.goto(h.url+'/?scene=adventure&terrain=classic&seed=456');
  for(const m of [2,4,6,7]){
   const results=[];
   for(const enabled of [false,true]){
    await boot();
    const data=await run(`(()=>{
     enemies=[];p.x=76;p.y=96;p.dir=1;vy=xrem=yrem=0;
     for(let x=45;x<160;x++)for(let y=45;y<112;y++)put(x,y,0,0);
     for(let x=100;x<115;x++)for(let y=62;y<112;y++)put(x,y,${m},0);
     for(let x=118;x<123;x++)for(let y=62;y<112;y++)put(x,y,${m},0);
     for(let x=45;x<160;x++)for(let y=112;y<130;y++)put(x,y,2,0);
     rebuild();let records=[],baseWave=waveDamage;
     waveDamage=(...args)=>{let r=baseWave(...args);records.push({spent:r.spent,allocated:args[2],depth:Math.max(...r.visual.map(v=>v.depth),0),touched:r.touched.size,remote:r.visual.filter(v=>v.depth>=8).length,remoteEnergy:r.visual.filter(v=>v.depth===8).reduce((s,v)=>s+v.energy,0)});return r};
     const hit=impact(100,96,6,1,{ux:1,uy:0,mode:'blunt',contacts:[{x:100,y:95},{x:100,y:96},{x:100,y:97}],quietTerrain:true,worldActor:${enabled?"'player'":"undefined"}});
     const carryPackets=[...spallMotion.values()].filter(v=>v.wave),carryWork=carryPackets.reduce((sum,v)=>sum+v.energy,0);
     if(dirty)rebuild();
     let massCount=0,invalid=0,disconnected=0;
     for(let x=100;x<115;x++)for(let y=62;y<112;y++)if(cellMaterial(x+y*W)===${m})massCount++;
     for(let b of groups)for(let i of b.cells)if(cellOwner(i)!==b.id)invalid++;
     for(let x=118;x<123;x++)for(let y=62;y<102;y++)disconnected+=cellDamage(x+y*W);
     return {m:${m},hit,records,massCount,invalid,disconnected,carryWork,carryCells:carryPackets.length};})()`);
    console.log(JSON.stringify({enabled,...data}));
    assert.equal(data.massCount,750);assert.equal(data.invalid,0);assert.equal(data.disconnected,0,'no transmission across air gap');
    results.push(data);
   }
   const [old,next]=results;
   assert.deepEqual(next.hit,old.hit,'original fracture extent is unchanged');
   assert.deepEqual(next.records,old.records,'original wave/damping stays identical');
   assert.equal(old.carryWork,0);
   assert.ok(next.carryCells>40&&next.carryWork>0&&next.carryWork<=6*145*.06+1e-8,'bounded motion reserve distributed through connected cells');
   assert.ok(next.records[0].spent+next.carryWork<=next.records[0].allocated+1e-8,'work is not duplicated');
   if(m===7)assert.ok(next.records[0].remoteEnergy<2,'compliant game material remains damped');
  }
  const islands=[];
  for(const enabled of [false,true]){
   await boot();
   const island=await run(`(()=>{
    enemies=[];p.x=76;p.y=96;p.dir=1;vy=xrem=yrem=0;
    for(let x=45;x<160;x++)for(let y=45;y<112;y++)put(x,y,0,0);
    for(let x=101;x<117;x++)for(let y=78;y<102;y++)put(x,y,4,0);
    for(let x=108;x<111;x++)for(let y=102;y<112;y++)put(x,y,4,0);
    for(let x=45;x<160;x++)for(let y=112;y<130;y++)put(x,y,2,0);
    rebuild();const initial=cellOwner(108+90*W),results=[];
    for(let n=0;n<5;n++){
     let y=104,x=108;while(x<111&&!cellMaterial(x+y*W))x++;if(x===111)break;
     const r=impact(x,y,6,1,{ux:1,uy:0,mode:'blunt',quietTerrain:true,worldActor:${enabled?"'player'":"undefined"}});if(dirty)rebuild();
     const id=cellOwner(108+90*W),b=groups.find(b=>b.id===id);
     results.push({n,id,nCells:b?.cells.length??0,vx:b?.vx??0,vy:b?.vy??0,r});
     if(id>0&&b?.cells.length>=200)break;
    }
    const centroid=()=>{const b=groups.find(b=>b.cells.length>300&&b.debris);return b?Array.from(b.cells).reduce((n,i)=>n+i%W,0)/b.cells.length:null};
    const before=centroid();for(let i=0;i<8;i++)sim();return {initial,results,before,after:centroid()};
   })()`);
   console.log('island',JSON.stringify({enabled,...island}));
   assert.equal(island.initial,0);assert.ok(island.results.some(r=>r.id>0&&r.nCells>=200),'real island detached');
   islands.push(island);
  }
  const [old,next]=islands;
  assert.deepEqual(next.results.map(r=>[r.nCells,r.r]),old.results.map(r=>[r.nCells,r.r]),'same physical fracture');
  assert.equal(old.results.at(-1).vx,0);
  assert.ok(next.results.at(-1).vx>.2,'detached island receives a share of the same impact');
  assert.ok(next.after-next.before>old.after-old.before+.2,'real body advances further in contact direction');
  assert.deepEqual(errors,[]);
  console.log('PASS finite force transfer, unchanged fracture and material damping, actual detached body movement');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
