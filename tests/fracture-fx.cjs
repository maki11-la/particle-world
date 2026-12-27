const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness(),errors=[];
 h.page.on('pageerror',e=>errors.push(e.message));
 try{
  await h.page.goto(h.url+'/?scene=adventure&terrain=classic');
  const result=await h.page.evaluate(()=>window.__test.run(`(()=>{
   expeditionInit();gamePaused=true;
   const grid=a.slice(),types=[];
   for(const material of ['glass','wood','metal']){
    ExpeditionView.fracture(adventure.fx,material,24,40,tick,16);draw();
    types.push(adventure.fx.at(-1).material);
   }
   for(let k=0;k<10;k++)ExpeditionView.fracture(adventure.fx,'glass',24,40,tick,16);
   const total=adventure.fx.length;
   for(let k=0;k<25;k++)stepExpeditionEffects();
   return {types,total,left:adventure.fx.length,same:grid.every((m,i)=>a[i]===m)};
  })()`));
  assert.deepEqual(result,{types:['glass','wood','metal'],total:100,left:0,same:true});
  assert.deepEqual(errors,[]);
  console.log('PASS fracture rendering: three materials, bounded lifetime and unchanged solid grid');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
