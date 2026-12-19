// This file is both the versioned page script and the dedicated worker entry.
// No references to the mutable world cross the worker boundary.
(()=>{
 'use strict';
 // A negative entry starts a new component (~index). All graph walks retain
 // the game's left/right/up/down BFS order, including seed order.
 let flags=new Uint8Array(0),queue=new Int32Array(0);
 function* components({cells,cuts,width,size}){
  if(flags.length<size)flags=new Uint8Array(size);
  if(queue.length<cells.length)queue=new Int32Array(cells.length);
  for(let j=0;j<cells.length;j++)flags[cells[j]]=16;
  for(let j=0;j<cuts.length;j+=2){
   const a=cuts[j],b=cuts[j+1];
   if(b-a===1&&b%width){flags[a]|=2;flags[b]|=1}
   else if(b-a===width){flags[a]|=8;flags[b]|=4}
  }
  let end=0,head=0;
  for(let k=0;k<cells.length;k++){
   const start=cells[k];
   if(!(flags[start]&16))continue;
   flags[start]&=15;
   queue[end++]=start;
   const first=head;
   while(head<end){
    const i=queue[head++],mask=flags[i],x=i%width;
    for(let d=0;d<4;d++){
     if(mask&(1<<d))continue;
     const n=d===0?(x?i-1:-1):d===1?(x+1<width?i+1:-1):d===2?i-width:i+width;
     if(n>=0&&n<size&&(flags[n]&16)){
      flags[n]&=15;
      queue[end++]=n;
     }
    }
    if(!(head%2048))yield;
   }
   queue[first]=~start;
  }
  cells.set(queue.subarray(0,end));
  return cells.subarray(0,end);
 }
 if(typeof document==='undefined'){
  self.onmessage=async({data})=>{
   const start=performance.now(),walk=components(data);
   let result,slices=0,deadline=start+3,compute=0,from=start;
   do{
    result=walk.next();slices++;
    if(!result.done&&performance.now()>=deadline){
     compute+=performance.now()-from;
     if(self.scheduler?.yield)await self.scheduler.yield();
     else await new Promise(resolve=>setTimeout(resolve,0));
     from=performance.now();deadline=from+3;
    }
   }while(!result.done);
   compute+=performance.now()-from;
   const cells=result.value;
   self.postMessage({cells,slices,compute},[cells.buffer]);
  };
  return;
 }
 const url=document.currentScript?.src;
 const metrics={jobs:0,failed:0,slices:0,bytes:0,prepare:0,compute:0,roundTrip:0,fragmentMs:0,maxSliceMs:0};
 let thread,disabled=false,buffer;
 function warm(){
  if(thread||disabled)return;
  try{thread=new Worker(url,{name:'particle-topology'})}
  catch{disabled=true}
 }
 function stop(){
  thread?.terminate();thread=null;
 }
 function allocate(n){
  if(!buffer||buffer.byteLength<n*4)buffer=new ArrayBuffer(4*n);
  return new Int32Array(buffer,0,n);
 }
 function run(input,done){
  warm();
  if(!thread)return false;
  const start=performance.now(),worker=thread;
  const fail=()=>{
   if(thread!==worker)return;
   clearTimeout(timer);metrics.failed++;stop();disabled=true;done(null);
  };
  const timer=setTimeout(fail,500);
  worker.onerror=worker.onmessageerror=fail;
  worker.onmessage=({data})=>{
   if(thread!==worker)return;
   clearTimeout(timer);
   worker.onmessage=worker.onerror=worker.onmessageerror=null;
   metrics.roundTrip+=performance.now()-start;
   metrics.compute+=data.compute;metrics.slices+=data.slices;metrics.jobs++;
   buffer=data.cells.buffer;
   done(data.cells);
  };
  try{
   metrics.bytes+=input.cells.buffer.byteLength*2+input.cuts.buffer.byteLength;
   buffer=null;
   worker.postMessage(input,[input.cells.buffer,input.cuts.buffer]);
  }catch{clearTimeout(timer);metrics.failed++;stop();disabled=true;return false}
  return true;
 }
 window.ParticleWorker={warm,stop,run,allocate,metrics,get disabled(){return disabled}};
})();
