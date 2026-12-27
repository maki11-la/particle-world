const assert=require('node:assert/strict'),{harness}=require('./harness.cjs');
(async()=>{const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));try{
 await page.addInitScript(()=>{requestAnimationFrame=()=>0;Math.random=()=>.4});
 await page.goto(h.url+'/?scene=play-lab');const run=s=>page.evaluate(s=>window.__test.run(s),s);
 const results=await run(`(()=>{
   init(1,true);adventure={naturalReactions:true,waterDrops:[]};labWind=0;tick=1;
   const out={};for(let k=70;k<90;k++)put(60,k,2,0);
   for(const [kind,x,y] of [['mineral',40,70],['volcanic',80,80],['fog',110,80],['spore',140,80]])emitNatureGas(kind,x,y,1);
   const start=natureGasFX.map(v=>v.y);
   for(let i=0;i<25;i++){tick++;stepNatureGases()}
   out.deltas=natureGasFX.map((v,i)=>v.y-start[i]);
   natureGasFX.length=0;for(let y=30;y<112;y++)put(60,y,2,0);
   emitNatureGas('fog',59,75);labWind=1.1;let max=0,solid=false;
   for(let k=0;k<80;k++){tick++;stepNatureGases();for(const v of natureGasFX){max=Math.max(max,v.x);solid||=!!get(Math.floor(v.x),Math.floor(v.y));}}
   out.wall=[max,solid];labWind=0;
   natureGasFX.length=0;emitNatureGas('fog',110,80,1);emitNatureGas('fog',130,80,1);
   put(110,81,2,0);heat.set(110+81*W,1);stepNatureGases();
   out.heat=natureGasFX.map(v=>v.t/v.life);
   natureGasFX.length=0;put(100,51,LIMESTONE);adventure.waterDrops.push(liquidDrop(ACID,100.5,50.5));materialReactionStep(adventure);
   out.reaction=[get(100,51),natureGasFX.some(v=>v.kind==='mineral'),steamFX.length>0];
   natureGasFX.length=0;for(let k=0;k<100;k++)emitNatureGas('volcanic',80,80,2);
   out.cap=natureGasFX.length;
   const t=performance.now();for(let k=0;k<60;k++){tick++;stepNatureGases()}out.stepMillis=performance.now()-t;
   for(let k=0;k<160;k++){tick++;stepNatureGases()}
   out.expired=natureGasFX.length;
   return out;
 })()`);
 console.log(results);assert(results.deltas[0]>3);assert(results.deltas[1]<-6);assert(Math.abs(results.deltas[2])<2);assert(results.deltas[3]>1);
 assert(results.wall[0]<60&&!results.wall[1]);assert(results.heat[0]<results.heat[1]);assert.deepEqual(results.reaction,[0,true,true]);assert.equal(results.cap,72);assert.equal(results.expired,0);
 await page.reload();await page.locator('#playLabSetup summary').click();await page.locator('#playLabPreset').selectOption('nature-gases');await page.getByRole('button',{name:'実験を開く'}).click();
 assert.deepEqual(await run('Array.from(new Set(natureGasFX.map(v=>v.kind)))'),['mineral','volcanic','fog','spore']);
 
 await run('(()=>{labWind=0;for(let k=0;k<35;k++){tick++;stepNatureGases()}draw();})()');
 if(process.env.GAS_SCREENSHOTS)await page.locator('#game').screenshot({path:process.env.GAS_SCREENSHOTS+'/elen-gases-lab.png'});
 await page.goto(h.url+'/?scene=adventure&terrain=wild-v2&seed=42');
 const natural=await run(`(()=>{const site=WorldCity.wild.landscape(42,-4000,0,9000,730,WorldEcology,()=>{}).find(s=>s.crater&&s.x===-867);
 if(!site)return null;
 const s=adventure.stream;streamRecord(s);streamLoad(s,site.x-35,site.f-36);
 p.x=site.leftBank-s.x-12;p.y=site.f-s.y-p.h;enemies=[];cam=Math.round(expViewTarget());snapExpeditionView();
 for(let k=0;k<89;k++){tick++;stepNatureGases()}draw();
 return {kinds:Array.from(new Set(natureGasFX.map(v=>v.kind))),count:natureGasFX.length,site:site.id};
 })()`);
 console.log('natural volcanic source',natural);assert(natural&&natural.kinds.includes('volcanic')&&natural.kinds.includes('mineral'));
 if(process.env.GAS_SCREENSHOTS)await page.locator('#game').screenshot({path:process.env.GAS_SCREENSHOTS+'/elen-gases-volcano.png'});
 assert.deepEqual(errors,[]);console.log('PASS actual game gas parcel behavior, bounded cap, lab preset and old reaction compatibility');
 }finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
