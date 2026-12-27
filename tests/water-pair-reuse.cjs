const {harness}=require('./harness.cjs'),assert=require('node:assert/strict');
(async()=>{const h=await harness(),{page}=h;try{
 await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;Math.random=()=>.4});
 await page.goto(h.url+'/?scene=adventure&terrain=biomes&seed=42');
 const run=s=>page.evaluate(s=>window.__test.run(s),s);
 const r=await run(`(()=>{
  enemies=[];const s=adventure.stream;streamRecord(s);streamLoad(s,6000,-40);
  let result=[];
  for(const size of [64,384,512]){
   let ds=[];for(let j=0;j<size;j++)ds.push(liquidDrop(j%17===0?9:WATER,p.x-18+(j%24)*1.45,p.y-24+Math.floor(j/24)*1.25,(j%7-3)*.04,(j%5-2)*.03));
   for(let compressed of [false,true]){
    let initial=ds.map(d=>({...d,...(compressed?{x:p.x+(d.x%1)*.02,y:p.y+(d.y%1)*.02}:{})}));
    const a={waterDrops:initial.map(d=>({...d}))},b={waterDrops:initial.map(d=>({...d}))};
    for(let j=0;j<3;j++){waterRelax(a,false);waterRelax(b,true);if(JSON.stringify(a)!==JSON.stringify(b))throw Error('pair order or physics changed '+size+'/'+compressed+'/'+j);}
    let am=[],bm=[];for(let i=0;i<12;i++){let aa={waterDrops:a.waterDrops.map(d=>({...d}))},bb={waterDrops:b.waterDrops.map(d=>({...d}))};let t=performance.now();waterRelax(aa,false);am.push(performance.now()-t);t=performance.now();waterRelax(bb,true);bm.push(performance.now()-t);if(JSON.stringify(aa)!==JSON.stringify(bb))throw Error('timed parity '+size)}
    result.push({size,compressed,reference:am,trial:bm});
   }
  }
  return result;
 })()`);const stat=v=>v.slice().sort((a,b)=>a-b)[Math.floor(v.length/2)];for(const a of r)console.log(a.size,a.compressed,'median ms',stat(a.reference),stat(a.trial));
 console.log('PASS exact ordered pair reuse including overflow');
}finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1})
