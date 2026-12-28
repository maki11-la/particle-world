'use strict';
const assert=require('node:assert/strict'),{harness}=require('./harness.cjs');
(async()=>{const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));try{
 await page.setViewportSize({width:844,height:390});await page.addInitScript(()=>{requestAnimationFrame=()=>0;Math.random=()=>.4});
 const run=s=>page.evaluate(s=>window.__test.run(s),s);
 await page.goto(h.url+'/?scene=adventure');await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'));
 assert.equal(await run('adventure.stream.generation'),15);
 const sites=await run(`[...WorldCity.reservoirs.landscape(profile.world.seed,-1200,100,1800,900,WorldEcology,()=>{}).filter(p=>p.deepLake),...WorldCity.reservoirs.landscape(profile.world.seed,-5500,0,8500,236,WorldEcology,()=>{}).filter(p=>p.kind==='oil'&&p.pool)]`);
 for(const kind of ['water','lava','acid','oil']){
  const site=sites.filter(p=>p.kind===kind&&p.pool&&p.stock>=512).sort((a,b)=>Math.abs(a.x+202)+a.f-Math.abs(b.x+202)-b.f)[0];
  assert.ok(site,kind+' native pool');
  const report=await run(`(()=>{const site=${JSON.stringify(site)},s=adventure.stream,m=ecoFluid[site.kind];
   streamRecord(s);streamLoad(s,site.x-16,site.f-42);let bank=null;
   for(const edge of [site.leftBank,site.rightBank])for(let d=3;d<=29;d++){const wx=edge+(edge===site.leftBank?-d:d),lx=Math.round(wx-s.x);for(let wy=site.f-40;wy<=site.f+2;wy++){const ly=Math.round(wy-s.y);if(rectOccupied(lx,ly)||!actorSolidAt(lx+3,ly+p.h))continue;bank=[wx,wy];break;}if(bank)break;}
   if(bank){streamRecord(s);streamLoad(s,...bank);}ecoPrimePools(s);snapExpeditionView();enemies=[];
   const ds=adventure.waterDrops.filter(d=>d.m===m&&s.x+d.x>=site.leftBank&&s.x+d.x<=site.rightBank&&s.y+d.y>=site.f&&s.y+d.y<=site.f+site.depth);
   const initial=JSON.stringify(adventure.waterDrops),beforeGrid=JSON.stringify(Array.from(a)),style=m===OIL?{...liquids[OIL],fill:'#211912',edge:'#513927',highlight:'#97714d',opacity:.98}:liquids[m];
   const make=()=>{const c=document.createElement('canvas');c.width=V;c.height=H;return c.getContext('2d',{willReadFrequently:true});};
   const old=make(),next=make(),stats=[];
   function compare(A,B){let alpha=0,maxAlpha=0,zeroExtra=0,covered=0,changed=0,solidDelta=0,colors=new Set();
    for(let i=0;i<A.length;i+=4){const da=Math.abs(A[i+3]-B[i+3]),rgb=Math.abs(A[i]-B[i])+Math.abs(A[i+1]-B[i+1])+Math.abs(A[i+2]-B[i+2]);if(da)alpha++;maxAlpha=Math.max(maxAlpha,da);
     if(A[i+3]===0&&B[i+3]>0)zeroExtra++;
     if(A[i+3]>64){covered++;if(rgb>=3)changed++;colors.add((B[i]>>2)+','+(B[i+1]>>2)+','+(B[i+2]>>2));}
     const cell=i/4,x=cell%V,y=Math.floor(cell/V);
     if(cellMaterial(x+cam+y*W)&&da)solidDelta++;
    }return{alpha,maxAlpha,zeroExtra,covered,changed,solidDelta,colors:colors.size};}
   for(const fast of [true,false]){
    const times=[[],[]];for(let i=0;i<12;i++)for(const j of (i%2?[1,0]:[0,1])){
     const ctx=j?next:old;ctx.clearRect(0,0,V,H);
     const t=performance.now();renderLiquidSurface(ctx,adventure,null,ds,style,fast,true,!!j);ctx.getImageData(0,0,1,1);times[j].push(performance.now()-t);
    }
    const A=old.getImageData(0,0,V,H).data,B=next.getImageData(0,0,V,H).data,delta=compare(A,B);
    const pct=a=>{a=a.slice(2).sort((a,b)=>a-b);return{median:a[Math.floor(a.length*.5)],p95:a[Math.floor(a.length*.95)]};};
    stats.push({fast,old:pct(times[0]),rich:pct(times[1]),...delta});
   }
   // Previously integrated generation still takes the untextured render.
   let gen=s.generation;try{s.generation=14;old.clearRect(0,0,V,H);next.clearRect(0,0,V,H);
    renderLiquidSurface(old,adventure,null,ds,style,true,true,false);renderLiquidSurface(next,adventure,null,ds,style,true,true,true);
   }finally{s.generation=gen;}
   const A=old.getImageData(0,0,V,H).data,B=next.getImageData(0,0,V,H).data,legacy=A.every((v,i)=>v===B[i]);
   draw();return{kind:site.kind,particles:ds.length,stock:site.stock,bank,stats,legacy,particlesUnchanged:initial===JSON.stringify(adventure.waterDrops),terrainUnchanged:beforeGrid===JSON.stringify(Array.from(a)),generation:s.generation};
  })()`);
  console.log('native liquid texture',JSON.stringify(report));
  assert.ok(report.particles>=512&&report.bank&&report.legacy&&report.particlesUnchanged&&report.terrainUnchanged);
  for(const result of report.stats){assert.ok(result.covered>500&&result.changed/result.covered>.65&&result.colors>24,'varied color, not a solid fill');assert.equal(result.zeroExtra,0,'never extends past previous liquid contour');assert.equal(result.solidDelta,0,'no new coverage in solid cells');assert.equal(result.maxAlpha,0,'same exact alpha and contour');}
  if(process.env.CAPTURE_PREFIX)await page.screenshot({path:process.env.CAPTURE_PREFIX+'-'+kind+'.png'});
 }
 assert.deepEqual(errors,[]);console.log('PASS normal gen15 native lakes, 4 textures, dense/sparse contour and input parity, unchanged gen14');
}finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
