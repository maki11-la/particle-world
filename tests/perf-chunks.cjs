// Reuse the full dig/build/evict/reload route and all its assertions.
const api=require('./harness.cjs');
const original=api.harness;
api.harness=async()=>{
 const h=await original();
 const changes=[];
 await h.page.exposeFunction('recordCrossing',s=>changes.push(s));
 // Test server injects __test at the end of every fresh document.
 await h.page.addInitScript(()=>{
  let bridge;
  Object.defineProperty(window,'__test',{get(){return bridge},set(value){
   bridge=value;
   value.run(`{
    const step=sim;
    sim=function(){
     const from=adventure.room,live=adventure.terraceChunk?.resident;
     const start=performance.now();
     step();
     const elapsed=performance.now()-start,to=adventure.room,now=adventure.terraceChunk?.resident;
     if(from!==to||live!==now)window.recordCrossing({from,to,live,now,elapsed});
    };
   }`);
  }});
 });
 const close=h.close;
 h.close=async()=>{
  await close();
  console.log('Chunk transitions (synchronous sim, ms)',JSON.stringify(changes));
  if(!changes.some(s=>s.live!==s.now))throw Error('route did not change residency');
 };
 return h;
};
require('./frontier-stream-runtime.cjs');
