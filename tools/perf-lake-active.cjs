// Fixed sim+draw cost of ordinary-exploration deep liquids, with a function
// breakdown. Desktop Chromium only: not phone evidence.
// SOURCE_REV=<rev> measures another revision's index.html on the same host.
const {harness}=require('../tests/harness.cjs');
const N=+process.env.TICKS||60;
(async()=>{const h=await harness(),{page}=h;try{
 await page.setViewportSize({width:844,height:390});
 await page.addInitScript(()=>{requestAnimationFrame=()=>0;Math.random=()=>.4});
 const run=s=>page.evaluate(s=>window.__test.run(s),s);
 const cdp=await page.context().newCDPSession(page);await cdp.send('Profiler.enable');
 for(const kind of (process.env.KINDS||'water,lava,acid').split(',')){
  await page.goto(h.url+'/?scene=adventure');await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'));
  const site=(await run(`WorldCity.bedrock.landscape(profile.world.seed,-1200,100,1800,900,WorldEcology,()=>{}).filter(p=>p.deepLake)`)).filter(p=>p.kind===kind&&p.pool&&p.depth>=30).sort((a,b)=>Math.abs(a.x+202)+a.f-Math.abs(b.x+202)-b.f)[0];
  // Same bank search as tests/deep-liquid-runtime.cjs.
  const fixture=await run(`(()=>{const site=${JSON.stringify(site)},s=adventure.stream;streamRecord(s);streamLoad(s,site.x-16,site.f-42);let bank=null;for(const edge of [site.leftBank,site.rightBank])for(let d=3;d<=29;d++){const wx=edge+(edge===site.leftBank?-d:d),lx=Math.round(wx-s.x);for(let wy=site.f-40;wy<=site.f+2;wy++){const ly=Math.round(wy-s.y);if(rectOccupied(lx,ly)||!actorSolidAt(lx+3,ly+p.h))continue;bank=[wx,wy];break;}if(bank)break;}if(bank){streamRecord(s);streamLoad(s,...bank);}ecoPrimePools(s);enemies=[];snapExpeditionView();draw();return{bank,drops:adventure.waterDrops.length,resting:s.sleepingLakes.size}})()`);
  const measure=async phase=>{
   await cdp.send('Profiler.start');
   const r=await run(`(()=>{const sims=[],draws=[];for(let i=0;i<${N};i++){enemies=[];battle.hp=battle.max||battle.hp;let t=performance.now();sim();sims.push(performance.now()-t);t=performance.now();draw();draws.push(performance.now()-t);}
    const q=v=>{v=v.slice(5).sort((a,b)=>a-b);return{median:+v[v.length>>1].toFixed(1),p95:+v[Math.floor(v.length*.95)].toFixed(1),max:+v.at(-1).toFixed(1)}};
    const ds=adventure.waterDrops,sp=ds.map(d=>Math.hypot(d.vx,d.vy)).sort((a,b)=>a-b);
    return{total:q(sims.map((v,i)=>v+draws[i])),sim:q(sims),draw:q(draws),drops:ds.length,resting:adventure.stream.sleepingLakes.size,speedMedian:sp[sp.length>>1],speedP99:sp[Math.floor(sp.length*.99)]}})()`);
   const {profile:pr}=await cdp.send('Profiler.stop'),self=new Map(),byId=new Map(pr.nodes.map(n=>[n.id,n]));
   pr.samples.forEach((id,i)=>{const n=byId.get(id).callFrame.functionName||'(anon)';self.set(n,(self.get(n)||0)+pr.timeDeltas[i]/1000)});
   console.log(JSON.stringify({kind,phase,...r,selfMsPerTick:Object.fromEntries([...self].sort((a,b)=>b[1]-a[1]).slice(0,14).map(([k,v])=>[k,+(v/N).toFixed(2)]))}));
  };
  console.log(JSON.stringify({kind,site:site.id,depth:site.depth,stock:site.stock,...fixture}));
  await measure('bank');
  if(kind==='water'){
   await run('wakeAllLakes(adventure.stream)');await measure('just woken');
   await run('for(let i=0;i<600;i++){tick++;waterRelax(adventure)}');await measure('600 ticks after contact');
  }
  if(kind==='lava'){
   await run('for(let i=0;i<900;i++){enemies=[];tick++;updateHeat();waterRelax(adventure)}');await measure('after 900 ticks');
  }
 }
}finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
