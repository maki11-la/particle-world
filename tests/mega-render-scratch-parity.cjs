const assert=require('node:assert/strict'),{harness}=require('./harness.cjs');
(async()=>{const h=await harness(),{page}=h;try{
 await page.setViewportSize({width:1104,height:504});await page.addInitScript(()=>{requestAnimationFrame=()=>0;Math.random=()=>.4});
 await page.goto(h.url+'/?scene=adventure&terrain=gameplay-v1&seed=42');await page.waitForFunction(()=>window.__test?.run('!!adventure'));
 const r=await page.evaluate(()=>window.__test.run(`(()=>{const site=WorldCity.mega.landscape(42,3000,0,2000,236,WorldEcology,()=>{}).find(s=>s.mega),s=adventure.stream;streamRecord(s);streamLoad(s,site.x-30,site.f-24);
 let result=[];const ds=adventure.waterDrops;
 for(const offset of [-180,-90,0,90,180]){
 cam=Math.max(0,Math.min(W-V,site.x-s.x+offset-Math.floor(V/2)));
 const make=()=>{const c=document.createElement('canvas');c.width=V;c.height=H;return c.getContext('2d')};const old=make(),next=make(),a=[],b=[];
 for(let i=0;i<8;i++)for(const reuse of (i%2?[true,false]:[false,true])){const ctx=reuse?next:old;ctx.clearRect(0,0,V,H);let t=performance.now();renderLiquidSurface(ctx,adventure,null,ds,liquids[LAVA],true,reuse);ctx.getImageData(0,0,1,1);(reuse?b:a).push(performance.now()-t);}
 const A=old.getImageData(0,0,V,H).data,B=next.getImageData(0,0,V,H).data;let differing=0,max=0;for(let i=0;i<A.length;i++){const d=Math.abs(A[i]-B[i]);if(d)differing++;max=Math.max(max,d);}
 result.push({offset,differing,max,oldMedian:a.slice(2).sort((x,y)=>x-y)[3],nextMedian:b.slice(2).sort((x,y)=>x-y)[3]});
 }
 return result;})()`));
 console.log('PASS render reuse exact pixels across 5 view positions',r);assert.ok(r.every(x=>x.differing===0));
 }finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
