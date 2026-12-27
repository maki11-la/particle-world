'use strict';
const assert=require('node:assert/strict'),C=require('../world-city'),E=require('../world-ecology'),W=require('../world-stream'),{harness}=require('./harness.cjs');
const seeds=[2654435769,42,123,999,456];
function raster(seed,left,top,w,h,g=12){const m=new Uint8Array(w*h),t=new Uint8Array(w*h);C.fillTerrain(seed,left,top,w,h,E,m,w,0,g);const sites=(g===12?C.living:C.mega).landscape(seed,left,top,w,h,E,(x,y,k,q=0)=>{const i=x-left+(y-top)*w;m[i]=k;t[i]=q});return{m,t,sites,left,top,w,h}}
const at=(r,x,y)=>Math.floor(x)-r.left+(Math.floor(y)-r.top)*r.w;
const foliage=r=>r.m.reduce((s,m,i)=>s+Number(m===5&&!!(r.t[i]&128)),0);
let count=0,seams=0,large=0;
for(const seed of seeds){
 const r=raster(seed,-10000,0,25000,236),pools=r.sites.filter(p=>(p.crater||p.naturalSeep)&&p.leftBank>=r.left+1000&&p.rightBank<r.left+r.w-1000);
 const lakes=pools.filter(p=>p.crater&&p.rightBank-p.leftBank>=350);
 assert.ok(lakes.length>=1,'all tested seeds have a genuine large lava lake');
 if(seed===2654435769)assert.ok(lakes.length>=3);
 large+=lakes.length;
 for(const p of pools){
  assert.equal(W.waterPoolPoints(p),p.stock);
  W.waterPoolPoints(p,(x,y)=>assert.equal(r.m[at(r,x,y)],0,'pool must begin in real void'));
  for(let x=p.leftBank;x<=p.rightBank;x++)assert.ok(r.m[at(r,x,p.bed[x-p.leftBank])]>0,'physical bed');
  const small=raster(seed,p.x-67,30,145,195),q=small.sites.find(q=>q.id===p.id);
  assert.deepEqual(q,p,'same pool across window');
  for(let y=30;y<225;y++)for(let x=p.x-67;x<p.x+78;x++){
   assert.equal(small.m[at(small,x,y)],r.m[at(r,x,y)],'same terrain across window');
   assert.equal(small.t[at(small,x,y)],r.t[at(r,x,y)],'same vegetation across window');seams++;
  }
  count++;
 }
 const start=C.wild.start(seed)[0],old=raster(seed,start-400,0,1000,200,11),now=raster(seed,start-400,0,1000,200);
 assert.ok(foliage(now)>foliage(old),'native ground recovered around former roads');
 console.log('seed',seed,'large lava',lakes.map(p=>[p.x,p.rightBank-p.leftBank,p.stock]),'former road foliage',foliage(old),foliage(now));
}
console.log('PASS large real pools and exact window parity',{count,large,seams});
(async()=>{const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));
 try{
 await page.setViewportSize({width:390,height:844});await page.addInitScript(()=>{requestAnimationFrame=()=>0;Math.random=()=>.4});
 const run=s=>page.evaluate(s=>window.__test.run(s),s);
 for(const seed of seeds){
  await page.goto(h.url+'/?scene=adventure&terrain=gameplay-v2&seed='+seed);await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'));
  const state=await run(`(()=>{const s=adventure.stream;let leaf=0;for(let y=Math.max(0,expViewYPixel);y<Math.min(H,expViewYPixel+expeditionViewHeight);y++)for(let x=cam;x<Math.min(W,cam+V);x++){let i=x+y*W;if(a[i]===5&&(s.floraTint[i]&128))leaf++;}return{gen:s.generation,pos:[s.x+p.x,s.y+p.y],start:WorldCity.living.start(profile.world.seed),leaf,solid:rectOccupied(p.x,p.y),grounded:grounded()}})()`);
  assert.equal(state.gen,12);assert.deepEqual(state.pos,state.start);assert.ok(state.leaf>=160&&!state.solid&&state.grounded);
  await page.keyboard.down('KeyD');const moved=await run('(()=>{const x=adventure.stream.x+p.x;for(let i=0;i<12;i++)sim();return adventure.stream.x+p.x-x})()');await page.keyboard.up('KeyD');assert.ok(moved>0,'real input movement from natural clearing');
  console.log('normal spawn',seed,state,moved);
 }
 await page.goto(h.url+'/?scene=adventure&terrain=gameplay-v2');await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'));
 const site=await run("WorldCity.living.landscape(profile.world.seed,-5500,0,4000,236,WorldEcology,()=>{}).filter(v=>v.crater&&v.rightBank-v.leftBank>=350).sort((a,b)=>Math.abs(a.x+202)-Math.abs(b.x+202))[0]");
 assert.ok(site.stock>=4000);
 const result=await run(`(()=>{const site=${JSON.stringify(site)},s=adventure.stream;streamRecord(s);streamLoad(s,site.leftBank-13,site.f-16);const active=adventure.waterDrops.filter(d=>d.m===LAVA&&s.x+d.x>=site.leftBank&&s.x+d.x<=site.rightBank).length,stored=profile.world.ecology.fluid.filter(d=>!d.active&&d.m===LAVA&&d.x>=site.leftBank&&d.x<=site.rightBank).length;return{stock:site.stock,active,stored,left:profile.world.ecology.sites[site.id]?.left,lab:playLab,valid:!!Expedition.readSave(JSON.stringify(profile))}})()`);
 assert.equal(result.active+result.stored,result.stock);assert.equal(result.left,0);assert.equal(result.lab,false);assert.equal(result.valid,true);
 console.log('PASS historic gen12 game sees fully materialized lava',result);assert.deepEqual(errors,[]);
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
