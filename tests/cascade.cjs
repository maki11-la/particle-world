const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness();
 try{
  await h.page.goto(h.url+'/?scene=adventure');
  const samples=await h.page.evaluate(()=>window.__test.run(`(()=>{
   expeditionInit();gamePaused=true;p.x=90;enemies=[];
   const height=()=>{
    for(let y=0;y<112;y++)if(a[24+y*W])return y;
    return 112;
   };
   const count=()=>a.reduce((n,m)=>n+(m?1:0),0);
   const history=[];
   for(let k=0;k<120;k++)sim();
   const before=height(),post=a[8+90*W],standing=count();
   for(let y=86;y<106;y++)for(let x=7;x<10;x++)put(x,y,0);
   rebuild();
   const cut=count();
   for(let k=0;k<100;k++){
    sim();
    if(k%8===0)history.push(height());
   }
   return {before,post,standing,cut,after:count(),history};
  })()`));
  console.log(samples);
  assert.equal(samples.before,53,'the upper box stays supported while idle');
  assert.equal(samples.post,2,'the column remains stable without player input');
  assert.equal(samples.standing-samples.cut,60);
  assert.ok(Math.max(...samples.history)>60,'removing the lower support releases the upper tier');
  assert.equal(samples.after,samples.cut,'the collapse conserves material');
  console.log('PASS hall cascading support loss');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
