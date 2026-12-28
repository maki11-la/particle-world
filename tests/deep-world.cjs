'use strict';
const assert=require('node:assert/strict'),C=require('../world-city'),E=require('../world-ecology'),W=require('../world-stream'),{harness}=require('./harness.cjs');
function raster(seed,left,top,w,h,g=13){const a=new Uint8Array(w*h),t=new Uint8Array(w*h);C.fillTerrain(seed,left,top,w,h,E,a,w,0,g);const sites=(g===13?C.deep:C.living).landscape(seed,left,top,w,h,E,(x,y,m,q=0)=>{a[(y-top)*w+x-left]=m;t[(y-top)*w+x-left]=q});return{a,t,sites,left,top,w,h,at(x,y){return(y-top)*w+x-left}};}
const seeds=[2654435769,42,123,456,999];let basins=0,seams=0,totalOld=0,totalNew=0;
for(const seed of seeds){
 const [x]=C.deep.start(seed),L=x-800,T=130,w=1600,h=1000,full=raster(seed,L,T,w,h),old=raster(seed,L,T,w,h,12);
 const foliage=r=>r.a.reduce((n,m,i)=>n+Number(m===5&&(r.t[i]&128)!==0),0);
 const before=foliage(old),after=foliage(full);totalOld+=before;totalNew+=after;
 assert.ok(after>before*3&&after>1000,'subsurface foliage is actually present');
 const pools=full.sites.filter(p=>p.deepLake&&p.leftBank>=L+32&&p.rightBank<L+w-32&&p.f+ p.depth<T+h-10&&p.roof>=T);
 assert.ok(pools.some(p=>p.kind==='lava')&&pools.some(p=>p.kind==='water'),'both large underground lakes within 800 cells of start');
 for(const p of pools){
  assert.ok(p.rightBank-p.leftBank>=100&&p.stock>=1000);
  assert.equal(p.stock,W.waterPoolPoints(p));
  const solid=(x,y)=>full.a[full.at(x,y)]&&!(full.t[full.at(x,y)]&128);
  W.waterPoolPoints(p,(xx,yy)=>assert.ok(!solid(Math.floor(xx),Math.floor(yy)),`native liquid cavity ${seed} ${p.id}`));
  for(let i=0;i<p.bed.length;i++)assert.ok(solid(p.leftBank+i,p.bed[i]),'physical bed');
  // At least 18 cells open above the centre, connected to the native cavern.
  for(let y=p.f-18;y<p.f;y++)assert.ok(!solid(p.x,y),'open cave headroom');
  for(const [dx,dy] of [[-100,-50],[0,4]]){
   const a=p.x+dx,z=p.f+dy,q=raster(seed,a,z,155,96);
   for(let i=0;i<q.a.length;i++){const xx=a+i%155,yy=z+Math.floor(i/155);if(xx<L||xx>=L+w||yy<T||yy>=T+h)continue;const j=full.at(xx,yy);
    assert.equal(q.a[i],full.a[j],`terrain seam ${seed} ${xx},${yy}`);assert.equal(q.t[i],full.t[j],`flora seam ${seed} ${xx},${yy}`);seams++;}
  }
  basins++;
 }
 console.log('underground',seed,{before,after,water:pools.filter(p=>p.kind==='water').length,lava:pools.filter(p=>p.kind==='lava').length});
}
// Verify continuous player-sized air-space from actual default spawn to
// the banks of both lake types. This is geometric reachability, not a
// claim that a particular jump/input sequence has been played through.
{
 const seed=2654435769,[sx,sy]=C.deep.start(seed),L=sx-900,w=1800,h=950,r=raster(seed,L,0,w,h);
 const stride=w+1,sum=new Uint32Array((w+1)*(h+1));
 for(let y=0;y<h;y++){let row=0;for(let x=0;x<w;x++){const i=x+y*w;row+=r.a[i]&&!(r.t[i]&128)?1:0;sum[x+1+(y+1)*stride]=row+sum[x+1+y*stride];}}
 const clear=(x,y)=>x>=0&&x+7<w&&y>=0&&y+16<h&&sum[x+7+(y+16)*stride]-sum[x+(y+16)*stride]-sum[x+7+y*stride]+sum[x+y*stride]===0;
 const q=new Int32Array(w*h),seen=new Uint8Array(w*h);let read=0,end=1;q[0]=sx-L+sy*w;seen[q[0]]=1;
 while(read<end){const k=q[read++],x=k%w,y=Math.floor(k/w);for(const [dx,dy] of [[0,1],[1,0],[-1,0],[0,-1]]){const nx=x+dx,ny=y+dy,i=nx+ny*w;if(clear(nx,ny)&&!seen[i]){seen[i]=1;q[end++]=i;}}}
 for(const kind of ['water','lava']){
  const target=r.sites.filter(p=>p.deepLake&&p.kind===kind&&Math.abs(p.x-sx)<600&&p.f<700).find(p=>{
   for(let x=p.leftBank-16;x<p.rightBank+16;x++)for(let y=p.f-45;y<p.f-16;y++)if(seen[x-L+y*w])return true;return false;
  });
  assert.ok(target,'player-sized connected space from ordinary start to '+kind);
  console.log('PASS default spawn connected air-space to',kind,target.x,target.f);
 }
}
console.log('PASS underground lakes and vegetation, canonical seams',{basins,seams,totalOld,totalNew});
(async()=>{const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));
try{
 await page.setViewportSize({width:390,height:844});await page.addInitScript(()=>{requestAnimationFrame=()=>0;Math.random=()=>.4});
 const run=s=>page.evaluate(s=>window.__test.run(s),s);
 await page.goto(h.url+'/?scene=adventure&terrain=gameplay-v3');await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'));
 assert.equal(await run('adventure.stream.generation'),13);
 const sites=await run(`WorldCity.deep.landscape(profile.world.seed,-1000,140,1600,1000,WorldEcology,()=>{}).filter(p=>p.deepLake)`);
 for(const kind of ['water','lava']){
  const site=sites.filter(p=>p.kind===kind).sort((a,b)=>Math.abs(a.x+202)+a.f-Math.abs(b.x+202)-b.f)[0];
  const result=await run(`(()=>{const site=${JSON.stringify(site)},s=adventure.stream;streamRecord(s);streamLoad(s,site.x-16,site.f-42);let bank=null;for(const edge of [site.leftBank,site.rightBank])for(let d=3;d<=25;d++){const wx=edge+(edge===site.leftBank?-d:d),lx=Math.round(wx-s.x);for(let wy=site.f-38;wy<=site.f+2;wy++){const ly=Math.round(wy-s.y);if(rectOccupied(lx,ly)||!actorSolidAt(lx+3,ly+p.h))continue;bank=[wx,wy];break;}if(bank)break;}if(bank){streamRecord(s);streamLoad(s,...bank);}ecoPrimePools(s);draw();const material=ecoFluid[site.kind];const resident=adventure.waterDrops.filter(d=>d.m===material&&s.x+d.x>=site.leftBank&&s.x+d.x<=site.rightBank&&s.y+d.y>=site.f&&s.y+d.y<=site.f+site.depth).length;const stored=profile.world.ecology.fluid.filter(d=>!d.active&&d.m===material&&d.x>=site.leftBank&&d.x<=site.rightBank&&d.y>=site.f&&d.y<=site.f+site.depth).length;return{resident,stored,stock:site.stock,bank,grounded:grounded(),lab:playLab,left:profile.world.ecology.sites[site.id]?.left,valid:!!Expedition.readSave(JSON.stringify(profile))}})()`);
  console.log('normal game first lake view',kind,site.x,site.f,result);
  assert.equal(result.resident+result.stored,result.stock);assert.equal(result.left,0);assert.ok(result.resident>1000&&result.valid&&!result.lab&&result.grounded);
  if(process.env.CAPTURE_PREFIX)await page.screenshot({path:process.env.CAPTURE_PREFIX+'-'+kind+'.png'});
 }
 // Verify the off-thread generation of an actual underground lake scene.
 const fixture=await run(`(()=>{const s=adventure.stream,q={seed:profile.world.seed,generation:s.generation,left:s.x,top:s.y,w:W,h:H};window.deepQ=q;window.deepExpected={a:Array.from(s.initial),t:Array.from(s.plantTint),sites:JSON.stringify(s.ecoSites)};ParticleWorldPrefetch.stop();ParticleWorldPrefetch.request(q);return q})()`);
 await page.waitForFunction(()=>ParticleWorldPrefetch.available(window.deepQ),null,{timeout:10000,polling:20});
 const parity=await run(`(()=>{const q=ParticleWorldPrefetch.take(window.deepQ);return !!q&&q.material.every((v,i)=>v===deepExpected.a[i])&&q.plantTint.every((v,i)=>v===deepExpected.t[i])&&JSON.stringify(q.sites)===deepExpected.sites})()`);
 assert.ok(parity,'worker raster matches actual underground main-thread terrain, flora, and lake descriptors');
 console.log('PASS gen13 underground worker parity',fixture.w*fixture.h);
 if(process.env.MEASURE){
  const timings=await run(`(()=>{const samples=[];for(let i=0;i<35;i++){const t=performance.now();sim();draw();samples.push(performance.now()-t)}samples.sort((a,b)=>a-b);return {median:samples[17],p95:samples[33],max:samples[34]}})()`);
  console.log('PC fixed simulation + draw near magma (not actual phone FPS)',timings);
 }
 assert.deepEqual(errors,[]);console.log('PASS gen13 ordinary game first visible underground water and magma are physically filled');
}finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
