// Native browser playback; CDP CPU slowdown is a desktop stress test, not phone data.
const {harness}=require('../tests/harness.cjs');
(async()=>{const h=await harness(),{page}=h;try{
 await page.setViewportSize({width:390,height:844});
 const cdp=await page.context().newCDPSession(page);await cdp.send('Emulation.setCPUThrottlingRate',{rate:+process.env.THROTTLE||1});
 await page.addInitScript(()=>{window.frames=[];let prev=0;function f(t){if(prev)frames.push(t-prev);prev=t;requestAnimationFrame(f)}requestAnimationFrame(f);window.resetFrames=()=>{frames.length=0;prev=0};Math.random=()=>.4});
 await page.goto(h.url+'/?scene=adventure&seed=42&terrain=lakes');
 const run=s=>page.evaluate(s=>window.__test.run(s),s);
 const fixture=await run(`(()=>{let s=adventure.stream;const site=WorldCity.lakes.landscape(profile.world.seed,-4000,40,9000,730,WorldEcology,()=>{}).find(s=>s.large&&s.kind==='water'&&s.x===-1107);
 streamRecord(s);streamLoad(s,site.x-100,site.f-22);p.x=site.x-s.x-100;p.y=site.f-s.y-22;vy=xrem=yrem=0;enemies=[];cam=Math.round(expViewTarget());snapExpeditionView();return {site:site.id,stock:site.stock,drops:adventure.waterDrops.length,resting:s.sleepingLakes.size}})()`);
 async function stats(phase){await run('window.resetFrames()');await page.waitForTimeout(4000);const q=await run('({frames:window.frames.slice(),water:adventure.waterDrops.length,resting:adventure.stream.sleepingLakes.size,tick})'),a=q.frames.sort((a,b)=>a-b),mean=a.reduce((n,v)=>n+v,0)/a.length;return {phase,frames:a.length,mean,fps:1000/mean,p95:a[Math.ceil(a.length*.95)-1],p99:a[Math.ceil(a.length*.99)-1],max:a.at(-1),over50:a.filter(v=>v>=50).length,water:q.water,resting:q.resting,tick:q.tick};}
 const rest=await stats('unperturbed bank');await run('p.x=-1107-adventure.stream.x;p.y=122-adventure.stream.y-12;vy=0;cam=Math.round(expViewTarget());snapExpeditionView()');const awake=await stats('under fluid interaction');
 console.log(JSON.stringify({fixture,throttle:process.env.THROTTLE||1,rest,awake}));
 }finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
