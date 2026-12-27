const fs=require('node:fs');
const os=require('node:os');
const renderer=process.env.RENDERER||'auto';
const synchronous=process.env.PW_SYNC_PHYSICS==='1';
const durationMs=5000,warmupMs=2200;
const scenarios=['idle','impacts','debris','fire','water','adventure'];
const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
async function resources(session){
 const {metrics}=await session.send('Performance.getMetrics');
 const values=Object.fromEntries(metrics.map(m=>[m.name,m.value]));
 const {Timestamp,ThreadTime,JSHeapUsedSize}=values;
 assert.ok([Timestamp,ThreadTime,JSHeapUsedSize].every(Number.isFinite),'Missing Chromium metrics');
 return {Timestamp,ThreadTime,JSHeapUsedSize};
}
function resourceDelta(start,end){
 const elapsedMs=(end.Timestamp-start.Timestamp)*1000;
 const mainThreadCpuMs=(end.ThreadTime-start.ThreadTime)*1000;
 assert.ok(elapsedMs>0&&mainThreadCpuMs>=0);
 return {elapsedMs,mainThreadCpuMs,mainThreadCpuPercent:100*mainThreadCpuMs/elapsedMs,
  jsHeapBytesBefore:start.JSHeapUsedSize,jsHeapBytesAfter:end.JSHeapUsedSize};
}
// Run after the FPS samples so movement does not perturb their workloads.
async function inputToDraw(h){
 await h.page.goto(h.url+'/?scene=adventure&terrain=classic&renderer='+renderer);
 await h.page.evaluate(()=>window.__test.run(`
  window.inputProbe={samples:[],pending:null};
  window.addEventListener('keydown',e=>{
   if(!e.repeat&&['KeyA','KeyD'].includes(e.code)){
    window.inputProbe.pending={start:e.timeStamp,x:p.x,dir:e.code==='KeyD'?1:-1};
   }
  },true);
  const originalDraw=draw;
  draw=function(...args){
   originalDraw(...args);
   const probe=window.inputProbe,q=probe.pending;
   if(q&&(p.x-q.x)*q.dir>0){
    probe.samples.push(performance.now()-q.start);
    probe.pending=null;
   }
  };
 `));
 for(const key of ['d','a','d','a','d','a']){
  await h.page.keyboard.down(key);
  try{await h.page.waitForFunction(()=>!window.inputProbe.pending,null,{timeout:3000})}
  finally{await h.page.keyboard.up(key)}
 }
 const samples=await h.page.evaluate(()=>window.inputProbe.samples);
 assert.ok(samples.length===6&&samples.every(n=>Number.isFinite(n)&&n>=0));
 return {scene:'adventure',samplesMs:samples,maxMs:Math.max(...samples)};
}
(async()=>{
 assert.ok(['auto','canvas','webgl'].includes(renderer));
 const h=await harness(),reports=[],errors=[];
 h.page.on('pageerror',e=>errors.push(e.message));
 const run=code=>h.page.evaluate(code=>window.__test.run(code),code);
 const measure=async()=>h.page.evaluate(()=>{
  const a=window.intervals.slice().sort((a,b)=>a-b);
  return {frames:a.length,p99:a[Math.floor(a.length*.99)],p95:a[Math.floor(a.length*.95)],max:a.at(-1),fps:1000/(a.reduce((x,y)=>x+y,0)/a.length),longTasks:window.longs.slice(),costs:JSON.parse(JSON.stringify(window.costs))};
 });
 try {
  if(synchronous)await h.page.addInitScript(()=>{window.Worker=undefined});
  const session=await h.page.context().newCDPSession(h.page);
  await session.send('Performance.enable');
  const selected=(process.env.SCENARIOS||scenarios.join(',')).split(',').map(s=>s.trim());
  for(const scenario of selected) {
   assert.ok(scenarios.includes(scenario),'Unknown scenario: '+scenario);
   if(scenario==='adventure'&&process.env.SOURCE_REV)continue;
   await h.page.goto(h.url+'/?renderer='+renderer+'&scene='+(scenario==='adventure'?'adventure':'building'));
   await run(`window.costs={};for(let name of ['sim','draw','groupStep','rebuild','gameShock','advanceShock','looseStep','thermalStep','collectStackLoads','waterRelax','refreshGameWaterPorts','drawGameWater','supportFracture','collisionFracture','rigidState']){let fn=eval(name);eval(name+' = '+ '(function(...args){let t=performance.now();try{return fn(...args)}finally{let c=window.costs[name]??={sum:0,max:0,n:0};let d=performance.now()-t;c.sum+=d;c.max=Math.max(c.max,d);c.n++}})')}window.intervals=[];window.longs=[];new PerformanceObserver(l=>window.longs.push(...l.getEntries().map(e=>e.duration))).observe({type:'longtask'});let last=0;function sample(t){if(last)window.intervals.push(t-last);last=t;window.sampling=requestAnimationFrame(sample)}window.sampling=requestAnimationFrame(sample);`);
   await h.page.waitForTimeout(warmupMs);
   const preparation=await measure();
   await h.page.evaluate(()=>{window.costs={};window.intervals=[];window.longs=[];for(const m of [window.ParticleRender?.stats,window.ParticleWorker?.metrics])if(m)for(const key of Object.keys(m))m[key]=0});
   const start=await resources(session);
   let fixture={};
   if(scenario==='impacts'||scenario==='debris')await run(`window.contacts=0;window.shots=setInterval(()=>{let target=groups.find(b=>officeBodyEnabled(b)&&b.cells.some(i=>i%W>p.x+10*R&&((i/W)|0)>=officeViewY()&&((i/W)|0)<officeViewY()+60*R));if(target){let i=target.cells.find(i=>i%W>p.x+10*R&&((i/W)|0)>=officeViewY()&&((i/W)|0)<officeViewY()+60*R);queueRocketContact(i%W,(i/W)|0,1,0);window.contacts++;}},${scenario==='impacts'?800:400})`);
   if(scenario==='fire')fixture=await run(`let found=-1;for(let i=0;i<N;i++)if(a[i]===4&&owner[i]>0&&i%W>=cam&&i%W<cam+V&&((i/W)|0)>=officeViewY()&&((i/W)|0)<officeViewY()+60*R&&exposedFuel(i)){found=i;break}if(found<0)throw Error('no visible fuel');igniteAt(found%W,(found/W)|0);({burning:burning.size,cell:found});`);
   if(scenario==='water')fixture=await run(`switchOfficeFloor(1);let pipe=facility.pipes.find(f=>officeLayer(f.x)===facility.layer&&f.x>=cam&&f.x<cam+V&&f.y+f.h>=officeViewY()&&f.y<officeViewY()+60*R);if(!pipe)throw Error('no visible pipe');gameShock(pipe.x+2*R,pipe.y+3*R);({pipe:pipe.name,removed:pipe.components.front.length});`);
   if(scenario==='adventure')await run(`p.x=95;p.dir=1;window.autoAttack=setInterval(()=>{if(battle&&!battle.result){beginCharge();releaseCharge();}},800)`);
   await h.page.waitForTimeout(durationMs);
   const usage=resourceDelta(start,await resources(session));
   const measured=await measure(),state=await run(`({resolution:R,burning:burning.size,water:facility?.waterDrops?.length||0,waterUsed:facility?1600*R*R/4-facility.waterRemaining:0,groups:groups.length,renderer:window.ParticleRender?.get()?"webgl":"canvas",gpu:window.ParticleRender?.stats,worker:window.ParticleWorker?.metrics,pending:pendingRocketContacts.length,contacts:window.contacts||0})`);
   await h.page.evaluate(()=>{clearInterval(window.shots);clearInterval(window.autoAttack);cancelAnimationFrame(window.sampling)});
   if(scenario==='fire')assert.ok(fixture.burning>0,'fire fixture really ignites');
   if(scenario==='water')assert.ok(state.waterUsed>0,'water fixture really leaks');
   if(scenario==='impacts'||scenario==='debris'){assert.ok(state.contacts>=4,'repeated contacts queued');assert.ok(state.pending<=1,'no backlog of unfinished waves');assert.ok((measured.costs.gameShock?.n||0)>=state.contacts-1,'queued contacts actually resolved');}
   const target=scenario==='idle'||scenario==='adventure'?18.5:34;
   reports.push({scenario,fixture,state,usage,preparation,...measured,gate:{targetP95:target,pass:measured.p95<=target&&measured.fps>=(target===18.5?55:30)}});
   console.log(scenario,JSON.stringify({p95:measured.p95,fps:measured.fps,max:measured.max,longTasks:measured.longTasks.length,state,gate:reports.at(-1).gate}));
  }
  const inputLatency=!process.env.SOURCE_REV&&selected.includes('adventure')?await inputToDraw(h):null;
  assert.deepEqual(errors,[]);
  assert.ok(reports.length,'No applicable scenarios for this revision');
  const {width,height}=h.page.viewportSize();
  const runtime={
   platform:os.platform(),release:os.release(),arch:os.arch(),node:process.version,
   browser:h.browser.browserType().name(),version:h.browser.version(),headless:true,
   viewport:{width,height},devicePixelRatio:await h.page.evaluate(()=>devicePixelRatio),
   renderer,synchronous,realPhone:false
  };
  const report={
   revision:process.env.SOURCE_REV||require('node:child_process').execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),
   environment:`${runtime.platform} ${runtime.arch} headless ${runtime.browser} ${runtime.version}, ${width}x${height}, desktop`,
   runtime,inputLatency,scenarios:reports.map(r=>r.scenario),durationMs,warmupMs,reports
  };
  fs.mkdirSync('test-results',{recursive:true});fs.writeFileSync(`test-results/${process.argv[2]||'profile'}.json`,JSON.stringify(report,null,2));
  if(!process.env.SOURCE_REV&&reports.some(r=>!r.gate.pass))process.exitCode=1;
 } finally {await h.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
