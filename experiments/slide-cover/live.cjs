'use strict';
const {chromium}=require('playwright'),{start}=require('./local.cjs'),fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{const host=await start(),browser=await chromium.launch({headless:true});try{
 const p=await browser.newPage({viewport:{width:390,height:844}}),errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.goto(host.url+'&probe=1',{waitUntil:'domcontentloaded'});
 const inPause=await p.evaluate(()=>slideProbe.sample());
 assert.equal(inPause.paused,true);
 if(process.argv[3])await p.screenshot({path:process.argv[3]});
 // Measurement starts after the screenshot and doesn't drive game time.
 const startAt=await p.evaluate(()=>{
  const frames=[];let prev=null;window.framesObserve=frames;
  function track(timestamp){if(prev!==null)frames.push([timestamp,timestamp-prev]);prev=timestamp;if(frames.length<270)requestAnimationFrame(track)}
  requestAnimationFrame(track);return performance.now();
 });
 await p.keyboard.press('Escape');
 await p.keyboard.down('KeyD');
 let near,error;
 try{
  await p.waitForFunction(()=>slideProbe.sample().door==='workshop',null,{timeout:5000});
  near=await p.evaluate(()=>slideProbe.sample());
 }catch(e){error=e.message;near=await p.evaluate(()=>slideProbe.sample());}
 finally{await p.keyboard.up('KeyD');}
 if(near.door==='workshop')await p.keyboard.press('KeyE');
 const outcome=await p.evaluate(()=>slideProbe.sample()),endAt=await p.evaluate(()=>performance.now());
 await p.waitForFunction(()=>framesObserve.length>=120,null,{timeout:6000});
 const values=await p.evaluate(()=>framesObserve);
 const sorted=values.filter(([t])=>t>=startAt&&t<=endAt).map(([,dt])=>dt).sort((a,b)=>a-b);
 const report={viewport:[390,844],mode:'headless Chromium, ordinary live RAF and keyboard, one run',before:inPause,near,outcome,error,errors,
  performance:{scope:'resuming to door use in this run, excludes screenshots and subsequent idle',samples:sorted.length,medianMs:sorted[Math.floor(sorted.length*.5)],p95Ms:sorted[Math.floor(sorted.length*.95)],maxMs:sorted.at(-1)}};
 fs.writeFileSync(process.argv[2]||'live-evidence.json',JSON.stringify(report,null,2)+'\n');
 assert.deepEqual(errors,[]);
 assert.equal(outcome.room,'workshop','live attempt outcome (not a deterministic gate)');
}finally{await browser.close();await host.close()}})().catch(error=>{console.error(error);process.exitCode=1});
