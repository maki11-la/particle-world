const assert=require('node:assert/strict'),{harness}=require('./harness.cjs');
(async()=>{const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));try{
 await page.addInitScript(()=>{requestAnimationFrame=()=>0;Math.random=()=>.4});await page.goto(h.url+'/?scene=adventure&terrain=nature&seed=456');const run=s=>page.evaluate(s=>window.__test.run(s),s);
 const r=await run(`(()=>{const site=WorldCity.nature.landscape(456,-13000,0,3000,180,WorldEcology,()=>{}).find(s=>s.pool&&s.kind==='water'&&!s.buried&&s.x===-11848);if(!site)throw Error('cold lake absent');
 const s=adventure.stream;streamRecord(s);streamLoad(s,site.x-50,site.f-18);enemies=[];
 const before=adventure.waterDrops.filter(d=>d.m===WATER).length,temp=climateAt(site.x-s.x).temperature,newIce=()=>{const hits=[];for(let i=0;i<N;i++){if(cellMaterial(i)===ICE&&s.initial[i]!==ICE)hits.push(i);}return hits;};
 for(let n=0;n<12;n++){tick+=6;materialReactionStep(adventure);}
 const ice=newIce(),after=adventure.waterDrops.filter(d=>d.m===WATER).length;const mud=a.reduce((n,m,i)=>n+(m===MUD&&s.initial[i]!==MUD),0);return{before,after,ice:ice.length,mud,temp,conserved:before===after+ice.length+mud};
 })()`);console.log('cold lake',r);assert.ok(r.temp<.28&&r.ice>0&&r.after>0&&r.conserved);assert.deepEqual(errors,[]);console.log('PASS real exposed cold lake freezes into ice; deeper water preserved');
 }finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
