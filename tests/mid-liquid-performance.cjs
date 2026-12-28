'use strict';
const assert=require('node:assert/strict'),{harness}=require('./harness.cjs');
(async()=>{const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));
try{
 await page.setViewportSize({width:390,height:844});await page.addInitScript(()=>{requestAnimationFrame=()=>0;Math.random=()=>.4});
 await page.goto(h.url+'/?scene=adventure&terrain=gameplay-v4');await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'),null,{polling:20});
 const report=await page.evaluate(()=>window.__test.run(`(()=>{
  const s=adventure.stream,out=[];
  for(const [kind,x,y,m] of [['water',-595,259,WATER],['lava',-221,546,LAVA]]){
   streamRecord(s);streamLoad(s,x,y);ecoPrimePools(s);enemies=[];
   const initial=adventure.waterDrops.filter(d=>d.m===m).map(d=>({...d}));
   if(initial.length<1000)throw Error('actual lake missing');
   for(const variant of ['normal','wind','compressed']){
    wind=variant==='wind'?.25:0;
    const base=variant==='compressed'?initial.map((d,i)=>({...d,x:initial[0].x+(i%32)*.02,y:initial[0].y+Math.floor(i/32)*.02})):initial;
    const states=[base.map(d=>({...d})),base.map(d=>({...d}))],times=[[],[]],n=variant==='compressed'?3:15;
    for(let i=0;i<n;i++){for(const j of i%2?[1,0]:[0,1]){const t=performance.now();waterRelaxActive(states[j],true,j?27:0);times[j].push(performance.now()-t);}if(JSON.stringify(states[0])!==JSON.stringify(states[1]))throw Error('exact state mismatch '+kind+' '+variant+' '+i);}
    const pct=a=>{a=a.slice(Math.min(3,a.length-1)).sort((a,b)=>a-b);return {median:a[Math.floor(a.length*.5)],p95:a[Math.floor(a.length*.95)]};};
    out.push({kind,variant,particles:base.length,old:pct(times[0]),fast:pct(times[1])});
   }
   wind=0;
   // Compact dense renderer vs original Map/Set contour, same particles.
   // Reordering adjacent full-cell rectangles changes only a few
   // antialiased subpixel edge channels (not the water shape or resolution).
   const ctxs=[0,1].map(()=>{const c=document.createElement('canvas');c.width=V;c.height=H;return c.getContext('2d',{willReadFrequently:true});});
   for(let j=0;j<2;j++)renderLiquidSurface(ctxs[j],adventure,null,initial,liquids[m],!!j);
   const A=ctxs[0].getImageData(0,0,V,H).data,B=ctxs[1].getImageData(0,0,V,H).data;let changed=0,max=0;
   for(let i=0;i<A.length;i++){const d=Math.abs(A[i]-B[i]);if(d)changed++;max=Math.max(max,d);}
   if(max>4||changed>A.length*.001)throw Error('render contour changed '+kind+' '+changed+' '+max);
   out.push({kind,changed,max,channels:A.length});
  }
  return out;
 })()`));
 console.log('PASS mid-size underground liquid exact physics / bounded contour difference',report);assert.deepEqual(errors,[]);
}finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
