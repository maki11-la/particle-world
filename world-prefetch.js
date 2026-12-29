// Immutable procedural raster preparation outside the simulation thread.
// A missed, late or unavailable job never blocks live chunk loading.
(()=>{
'use strict';
function key(q){return [q.seed,q.generation,q.left,q.top,q.w,q.h,q.homeW,q.homeH].join(':')}
function raster(q){
 const {seed,generation,left,top,w,h,homeW=0,homeH=0}=q,material=new Uint8Array(w*h),ground=new Int16Array(w),plantTint=generation>=7?new Uint8Array(w*h):null;ground.fill(h);
 const fill=generation>=4?WorldCity.fillTerrain:generation>=2?WorldStream.fillNaturalTerrain:WorldStream.fillTerrain;
 fill(seed,left,top,w,h,WorldEcology,material,w,0,generation);
 // Match streamLoad's pre-landscape ground calculation, not the roof of
 // a generated building, and retain actual final landscape cells. Cells of
 // the parked home are excluded; the game lays its own rows over them.
 for(let x=0;x<w;x++)for(let y=0;y<h;y++){const wx=left+x,wy=top+y;if(material[x+y*w]&&!(wx>=0&&wx<homeW&&wy>=0&&wy<homeH)){ground[x]=y;break}}
 const landscape=generation===16?WorldCity.bedrock.landscape:generation===15?WorldCity.reservoirs.landscape:generation===14?WorldCity.lush.landscape:generation===13?WorldCity.deep.landscape:generation===12?WorldCity.living.landscape:generation===11?WorldCity.mega.landscape:generation===10?WorldCity.wild.landscape:generation===9?WorldCity.nature.landscape:generation===8?WorldCity.lakes.landscape:generation===7?WorldCity.biomes.landscape:generation===6?WorldCity.breach.landscape:generation===5?WorldCity.walls.landscape:generation===4?WorldCity.landscape:generation>=2?WorldStream.landscapeNatural:WorldStream.landscape;
 const sites=landscape(seed,left,top,w,h,WorldEcology,(x,y,m,tint=0)=>{const i=x-left+(y-top)*w;material[i]=m;if(plantTint)plantTint[i]=(m===4||m===5||m===2&&tint>=16&&tint<=19||(m===12||m===13)&&tint>=20&&tint<=23||m===14&&tint>=24&&tint<=27)?tint:0},undefined,generation);
 return {key:key(q),material,ground,sites,plantTint};
}
if(typeof document==='undefined'){
 let loaded=false;
 self.onmessage=({data})=>{
  try{
   if(!loaded){importScripts(...data.urls);loaded=true}
   const result=raster(data.q);self.postMessage(result,[result.material.buffer,result.ground.buffer,...(result.plantTint?[result.plantTint.buffer]:[])]);
  }catch{self.postMessage({key:key(data.q),failed:true})}
 };
 return;
}
const url=document.currentScript?.src;
const urls=['world-ecology.js','natural-regions.js','natural-forest.js','natural-wetlands.js','natural-karst.js','natural-cave-garden.js','natural-mine.js','world-stream.js','world-city.js'].map(name=>Array.from(document.scripts).find(s=>s.src&&new URL(s.src,location.href).pathname.endsWith('/'+name))?.src);
let worker=null,disabled=false,pending=null,desired=null,ready=null;
const metrics={requests:0,hits:0,misses:0,failed:0};
function stop(){
 if(worker){worker.onmessage=worker.onerror=null;worker.terminate()}worker=null;pending=desired=ready=null;
}
function fail(){metrics.failed++;disabled=true;stop()}
function dispatch(){
 if(disabled||pending||!desired||ready?.key===key(desired))return;
 if(!url||urls.some(x=>!x)||typeof Worker==='undefined'){disabled=true;return}
 if(!worker){try{worker=new Worker(url,{name:'world-raster-prefetch'});worker.onerror=fail;worker.onmessage=({data})=>{
  if(data?.failed||data?.key!==pending){fail();return;}
  pending=null;
  if(desired&&data.key===key(desired))ready=data;
  dispatch();
 }}catch{fail();return}}
 pending=key(desired);
 try{worker.postMessage({q:desired,urls});metrics.requests++}catch{fail()}
}
function request(q){
 if(disabled)return;desired=q;
 if(ready?.key!==key(q))ready=null;
 dispatch();
}
function take(q){
 const k=key(q);
 if(ready?.key!==k){metrics.misses++;return null}
 const result=ready;ready=null;
 if(desired&&key(desired)===k)desired=null;
 metrics.hits++;return result;
}
window.ParticleWorldPrefetch={request,take,stop,available:q=>ready?.key===key(q),metrics};
})();
