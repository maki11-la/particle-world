'use strict';
const assert=require('node:assert/strict'),C=require('../world-city'),E=require('../world-ecology'),W=require('../world-stream'),G=require('../natural-cave-garden'),{harness}=require('./harness.cjs');
function raster(seed,left,top,w,h,g=14){
 const a=new Uint8Array(w*h),t=new Uint8Array(w*h);C.fillTerrain(seed,left,top,w,h,E,a,w,0,g);
 const sites=(g===14?C.lush:C.deep).landscape(seed,left,top,w,h,E,(x,y,m,q=0)=>{let i=(y-top)*w+x-left;a[i]=m;t[i]=q});
 return{a,t,sites,w,h,left,top,at(x,y){return (y-top)*w+x-left}};
}
const plants=r=>r.a.reduce((n,m,i)=>n+Number(m===5&&(r.t[i]&128)!==0),0);
const solid=(r,i)=>!!(r.a[i]&&!(r.t[i]&128));
let clipped=0,totalOld=0,totalNew=0,floorOld=0,floorNew=0,humusCells=0,greenHumus=0,target=null;
for(const seed of [2654435769,42,123,456,999]){
 const [sx]=C.deep.start(seed),L=sx-600,T=140,w=1200,h=800;
 const old=raster(seed,L,T,w,h,13),now=raster(seed,L,T,w,h);
 const before=plants(old),after=plants(now);assert.ok(after>=before*1.9,'gen14 has substantially more leaf pixels');
 totalOld+=before;totalNew+=after;
 assert.deepEqual(now.sites,old.sites,'all natural lake geometry, material, stock and enemy sites unchanged');
 for(let i=0;i<now.a.length;i++){
  assert.equal(solid(now,i),solid(old,i),'collision silhouette unchanged');
  if(now.a[i]===14&&now.t[i]>=24&&now.t[i]<=27){
   assert.ok(solid(now,i)&&solid(old,i),'humus is real existing solid ground, never a blocking decorative layer');
   humusCells++;if(now.t[i]<27)greenHumus++;
  }
  if(i+w<now.a.length&&solid(now,i+w)){
   floorOld+=Number(Boolean(old.t[i]&128));floorNew+=Number(Boolean(now.t[i]&128));
  }
 }
 for(let k=0;k<10;k++){
  const l=L+Math.floor(k/2)*193+9,t=T+k*61+7,q=raster(seed,l,t,155,96);
  for(let y=0;y<96;y++)for(let x=0;x<155;x++){
   const a=now.at(l+x,t+y),b=x+y*155;
   assert.equal(q.a[b],now.a[a],`terrain seam ${seed} ${l+x},${t+y}`);
   assert.equal(q.t[b],now.t[a],`flora seam ${seed} ${l+x},${t+y}`);clipped++;
  }
 }
 if(seed===2654435769||seed===42){
  for(const b of now.sites.filter(p=>p.deepLake&&p.kind==='water'&&p.leftBank-60>L&&p.rightBank+60<L+w&&p.f-45>T&&p.f+45<T+h).slice(0,3)){
   for(const edge of [b.leftBank,b.rightBank]){
    const l=edge-32,t=b.f-26,q=raster(seed,l,t,64,52);
    for(let y=0;y<52;y++)for(let x=0;x<64;x++){
     const a=now.at(l+x,t+y),i=x+y*64;assert.equal(q.a[i],now.a[a],'bank material seam');assert.equal(q.t[i],now.t[a],'bank flora seam');clipped++;
    }
   }
  }
 }
 if(seed===2654435769){
  // Find a grounded position visibly overlapping lush plants in the actual
  // generated world, never a showroom fixture or hand-authored cave.
  let best=-1;
  for(let y=T+30;y<T+470;y++)for(let x=L+100;x<L+w-100;x+=2){
   const i=now.at(x+3,y+16);
   if(!solid(now,i))continue;
   let flora=0,clear=true;
   for(let dy=0;dy<16;dy++)for(let dx=0;dx<7;dx++){const j=now.at(x+dx,y+dy);if(solid(now,j))clear=false;if(now.t[j]&128)flora++}
   if(!clear||flora<6)continue;
   let visible=0;for(let v=y-24;v<y+32;v++)for(let u=x-75;u<x+75;u++)if(now.t[now.at(u,v)]&128)visible++;
   const score=visible-Math.abs(sx-x)*.14-(y-T)*.12;
   if(score>best){best=score;target={x,y,visible,flora};}
  }
 }
 console.log('lush cave',seed,{before,after});
}
assert.ok(floorNew>floorOld*1.7,'more rooted floor cover');assert.ok(humusCells>10000&&greenHumus>5000,'substantial real humus and moss-green floor');assert.ok(target&&target.visible>150);
assert.deepEqual((()=>{const a=[];G.floor(42,0,100,.95,.90,true,()=>true,(...v)=>a.push(v));G.floor(42,0,100,.20,.15,false,()=>true,(...v)=>a.push(v));return a})(),[],'hot/dry conditions cannot sprout garden flora');
{
 const a=[];G.substrate(42,0,100,.95,.9,true,()=>true,(...v)=>a.push(v));G.substrate(42,0,100,.20,.15,false,()=>true,(...v)=>a.push(v));assert.equal(a.length,0);
 G.substrate(42,0,100,.95,.15,true,(x,y)=>y<103,(...v)=>a.push(v));
 assert.equal(a.length,3);assert.ok(a.every(v=>v[2]===14&&v[3]>=24&&v[3]<=27));
}
console.log('PASS 5 seeds cave garden, unchanged solid and liquid descriptors, exact clipped seams',{totalOld,totalNew,floorOld,floorNew,humusCells,greenHumus,clipped,target});
(async()=>{const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));try{
 await page.setViewportSize({width:844,height:390});await page.addInitScript(()=>{requestAnimationFrame=()=>0;Math.random=()=>.4});
 const run=s=>page.evaluate(s=>window.__test.run(s),s);
 await page.goto(h.url+'/?scene=adventure&terrain=gameplay-v4');await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'));
 const actual=await run(`(()=>{const s=adventure.stream;streamRecord(s);streamLoad(s,${target.x},${target.y});snapExpeditionView();draw();let flora=0,blocked=0,visible=0,humus=0,green=0;for(let y=p.y;y<p.y+p.h;y++)for(let x=p.x;x<p.x+p.w;x++){const i=x+y*W;if(s.floraTint[i]&128){flora++;if(actorSolidAt(x,y))blocked++;}}for(let y=expViewYPixel;y<expViewYPixel+expeditionViewHeight;y++)for(let x=expViewPixel;x<expViewPixel+V;x++){const i=x+y*W;if(s.floraTint[i]&128)visible++;if(a[i]===14&&s.plantTint[i]>=24&&s.plantTint[i]<=27){humus++;if(s.plantTint[i]<27)green++;}}return{generation:s.generation,flora,blocked,visible,humus,green,grounded:grounded(),valid:!!Expedition.readSave(JSON.stringify(profile)),lab:playLab}})()`);
 assert.equal(actual.generation,14);assert.ok(actual.flora>=6&&!actual.blocked&&actual.grounded&&actual.valid&&!actual.lab&&actual.visible>100&&actual.humus>100&&actual.green>100);
 console.log('PASS actual gen14 gameplay rooted cave vegetation is passable',actual);
 if(process.env.CAPTURE_PREFIX)await page.screenshot({path:process.env.CAPTURE_PREFIX+'-lush.png'});
 const fixture=await run(`(()=>{const s=adventure.stream,q={seed:profile.world.seed,generation:s.generation,left:s.x,top:s.y,w:W,h:H};window.gardenQ=q;window.gardenExpected={a:Array.from(s.initial),t:Array.from(s.plantTint),sites:JSON.stringify(s.ecoSites)};ParticleWorldPrefetch.stop();ParticleWorldPrefetch.request(q);return q})()`);
 await page.waitForFunction(()=>ParticleWorldPrefetch.available(window.gardenQ),null,{timeout:10000,polling:20});
 assert.ok(await run(`(()=>{const q=ParticleWorldPrefetch.take(window.gardenQ);return !!q&&q.material.every((v,i)=>v===gardenExpected.a[i])&&q.plantTint.every((v,i)=>v===gardenExpected.t[i])&&JSON.stringify(q.sites)===gardenExpected.sites})()`));
 assert.deepEqual(errors,[]);console.log('PASS native cave garden worker raster parity',fixture.w*fixture.h);
 }finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
