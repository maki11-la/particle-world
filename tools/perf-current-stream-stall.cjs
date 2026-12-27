// Compare the same sequence of live raster rebases on isolated saves. Native
// performance.now; optional CDP slowdown is desktop emulation, not phone FPS.
const {harness}=require('../tests/harness.cjs'),assert=require('node:assert/strict');
(async()=>{const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));try{
 await page.setViewportSize({width:390,height:844});
 const c=await page.context().newCDPSession(page);await c.send('Emulation.setCPUThrottlingRate',{rate:Number(process.env.THROTTLE||1)});
 await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;Math.random=()=>.4});
 const run=s=>page.evaluate(s=>window.__test.run(s),s);
 const mode=process.env.MODE||'breach';await page.goto(h.url+'/?scene=adventure&terrain='+mode+'&seed=456');
 const fixture=await run(`(async()=>{
  if(!adventure.stream){streamStart(1410,96);persistProfile()}
  let stats={},frames=[],native=performance.now.bind(performance);
  function measure(name,fn){return function(...args){const t=native();try{return fn.apply(this,args)}finally{(stats[name]??=[]).push(native()-t)}}}
  for(const [name,wrap] of [['load',fn=>streamLoad=fn],['record',fn=>streamRecord=fn],['save',fn=>commitProfileSnapshot=fn],['flush',fn=>streamFlush=fn],['ecoStore',fn=>ecoStore=fn],['ecoRestore',fn=>ecoRestore=fn],['wake',fn=>ecoWakeActors=fn],['service',fn=>cityServiceInit=fn],['furniture',fn=>cityFurnitureLoad=fn],['draw',fn=>drawWithCamera=fn]]){
   const curr={load:streamLoad,record:streamRecord,save:commitProfileSnapshot,flush:streamFlush,ecoStore,ecoRestore,wake:ecoWakeActors,service:cityServiceInit,furniture:cityFurnitureLoad,draw:drawWithCamera}[name];wrap(measure(name,curr));
  }
  const s=adventure.stream;let x=s.x+p.x,y=s.y+p.y;
  const origin=[x,y],seq=[];
  for(let i=0;i<18;i++)seq.push([x+i*310,y]);
  for(let i=0;i<16;i++)seq.push([x+17*310,y+i*16]);
  for(let i=0;i<seq.length;i++){
   // Live changes near the player, same exact material and counts.
   let grains=0;for(let yy=p.y-30;yy<p.y-4&&grains<400;yy++)for(let xx=p.x-20;xx<p.x+20&&grains<400;xx++){if(inside(xx,yy)&&!cellMaterial(xx+yy*W)&&!body(xx,yy)){put(xx,yy,2,-1);grains++}}
   if(${process.env.PREPARE==='1'}){
    const [gx,gy]=seq[i],left=Math.floor((gx-W/2+155)/310)*310,top=Math.floor((gy-66)/16)*16;
    const q={seed:profile.world.seed,generation:s.generation,left,top,w:W,h:H};ParticleWorldPrefetch.request(q);
    for(let wait=0;wait<100&&!ParticleWorldPrefetch.available(q);wait++)await new Promise(r=>setTimeout(r,10));
   }
   const t=native();streamRecord(s);streamLoad(s,...seq[i]);commitProfileSnapshot(profile);drawWithCamera(1,16.67);
   frames.push(native()-t);
  }
  const s2=adventure.stream;
  return {origin,final:[s2.x+p.x,s2.y+p.y],materialCount:a.reduce((n,m)=>n+!!m,0),loose:owner.reduce((n,id)=>n+(id===-1),0),warn:saveWarning,frames,stats,chunks:s2.changes.size,bonds:s2.bonds.size,bytes:localStorage.getItem(saveKey)?.length,prefetch:window.ParticleWorldPrefetch?.metrics};
 })()`);
 const raw=await run('localStorage.getItem(saveKey)');if(process.env.SAVE_OUT)require('node:fs').writeFileSync(process.env.SAVE_OUT,raw);
 const stat=v=>{const a=v.slice().sort((a,b)=>a-b);return {n:a.length,mean:a.reduce((s,x)=>s+x,0)/a.length,p95:a[Math.ceil(a.length*.95)-1],max:a.at(-1)}};
 console.log(JSON.stringify({mode,throttle:process.env.THROTTLE||1,saveHash:require('node:crypto').createHash('sha256').update(raw).digest('hex'),...fixture,frames:stat(fixture.frames),stats:Object.fromEntries(Object.entries(fixture.stats).map(([k,v])=>[k,stat(v)])),errors}));
 assert.ok(!fixture.warn&&!errors.length);
}finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
