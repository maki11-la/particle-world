const assert=require('node:assert/strict'),{harness}=require('./harness.cjs');
(async()=>{const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));try{
 await page.setViewportSize({width:1104,height:504});await page.addInitScript(()=>{requestAnimationFrame=()=>0;Math.random=()=>.4});
 await page.goto(h.url+'/?scene=adventure&terrain=gameplay-v1&seed=42');await page.waitForFunction(()=>window.__test?.run('!!adventure'));
 const run=s=>page.evaluate(s=>window.__test.run(s),s);
 const result=await run(`(()=>{const site=WorldCity.mega.landscape(42,3000,0,2000,236,WorldEcology,()=>{}).find(s=>s.mega),s=adventure.stream;streamRecord(s);streamLoad(s,site.x-30,site.f-24);enemies=[];
 const ds=adventure.waterDrops.filter(d=>d.m===LAVA);
 const pct=a=>{let q=a.slice().sort((x,y)=>x-y);return{median:q[Math.floor(q.length*.5)],p95:q[Math.floor(q.length*.95)],max:q.at(-1)}};
 const report=[];
 function measure(input,label,n){const variants=[0,11].map(mode=>({mode,ds:input.map(d=>({...d})),times:[]}));
 for(let i=0;i<n;i++){
  const seq=i%2?[1,0]:[0,1];
  for(const k of seq){let v=variants[k],t=performance.now();waterRelaxActive(v.ds,true,v.mode);v.times.push(performance.now()-t);}
  if(JSON.stringify(variants[0].ds)!==JSON.stringify(variants[1].ds))throw Error('mode mismatch '+label+' tick '+i);
 }
 report.push({label,count:input.length,old:pct(variants[0].times.slice(4)),next:pct(variants[1].times.slice(4))});
 }
 measure(ds,'full stock, quiescent air',28);
 wind=.28;measure(ds.map((d,i)=>i%11===0?{...d,m:OIL,t:0,skin:undefined}:i%17===0?{...d,m:WATER,t:0,skin:undefined}:d),'mixed material and active wind',20);wind=0;
 measure(ds.slice(0,4200).map((d,i)=>({...d,x:ds[0].x+(i%40)*.025,y:ds[0].y+Math.floor(i/40)*.025})),'compressed pair overflow',6);
 const sparse=ds.map((d,i)=>i%73===0?{...d,m:OIL,t:0}:i%151===0?{...d,m:WATER,t:0}:d);
 const oldTimes=[],newTimes=[];for(let j=0;j<8;j++){
  let a=[],b=[];for(const fast of j%2?[true,false]:[false,true]){
   const t=performance.now(),collect=(p,q,w,nx,ny,d,i,k)=>{if((p.m??WATER)!==(q.m??WATER))(fast?b:a).push([i,k,w,nx,ny,d]);};
   (fast?waterPairsMixed:waterPairs)(sparse,2.35,collect);(fast?newTimes:oldTimes).push(performance.now()-t);
  }
  if(JSON.stringify(a)!==JSON.stringify(b))throw Error('mixed chemistry contact sequence mismatch');if(j===0)report.push({exactMixedPairs:a.length});
 }
 report.push({label:'sparse mixed chemistry pair collection',old:pct(oldTimes.slice(2)),next:pct(newTimes.slice(2))});
 return report;})()`);
 console.log('PASS exact dense liquid state',result);assert.deepEqual(errors,[]);
 }finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
