const fs=require('node:fs');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness();let reports=[];
 try {
  for(const scenario of ['idle','impacts','debris','fire','water']) {
   await h.page.goto(h.url+'/?scene=building');
   await h.page.evaluate(()=>window.__test.run(`window.costs={};for(let name of ['sim','draw','groupStep','rebuild','gameShock','looseStep','thermalStep','collectStackLoads']){let fn=eval(name);eval(name+' = '+ '(function(...args){let t=performance.now();try{return fn(...args)}finally{let c=window.costs[name]??={sum:0,max:0,n:0};let d=performance.now()-t;c.sum+=d;c.max=Math.max(c.max,d);c.n++}})')}window.intervals=[];window.longs=[];new PerformanceObserver(l=>window.longs.push(...l.getEntries().map(e=>e.duration))).observe({type:'longtask'});let last=0;function sample(t){if(last)window.intervals.push(t-last);last=t;window.sampling=requestAnimationFrame(sample)}window.sampling=requestAnimationFrame(sample);`));
   if(scenario==='impacts'||scenario==='debris') await h.page.evaluate(s=>window.__test.run(`window.shots=setInterval(()=>{let f=facility.props.find(f=>f.x>p.x+10*R&&f.y>60*R&&f.y<115*R);if(f)queueRocketContact(f.x,f.y,1,0)},${s==='impacts'?800:400})`),scenario);
   if(scenario==='fire') await h.page.evaluate(()=>window.__test.run(`igniteAt(100*R,108*R);heatAt(100*R,108*R)`));
   if(scenario==='water') await h.page.evaluate(()=>window.__test.run(`switchOfficeFloor(1);let pipe=facility.pipes.find(f=>officeLayer(f.x)===facility.layer);if(pipe){for(let i of pipe.components.front.slice(0,8))put(i%W,(i/W)|0,0);dirty=true}`)).catch(()=>{});
   await h.page.waitForTimeout(4500);
   reports.push(await h.page.evaluate(s=>{clearInterval(window.shots);cancelAnimationFrame(window.sampling);let a=window.intervals.sort((a,b)=>a-b);return {scenario:s,frames:a.length,p95:a[Math.floor(a.length*.95)],max:a.at(-1),fps:1000/(a.reduce((x,y)=>x+y,0)/a.length),longTasks:window.longs,costs:window.costs}},scenario));
  }
  const report={revision:process.env.REVISION||'working-tree',environment:'Windows desktop headless Chromium; 1280x800; no CPU throttle; NOT a phone',reports};
  fs.mkdirSync('test-results',{recursive:true});fs.writeFileSync(`test-results/${process.argv[2]||'profile'}.json`,JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
 } finally {await h.close();}
})().catch(e=>{console.error(e);process.exitCode=1});

