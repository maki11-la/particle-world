const assert=require('node:assert/strict'),{harness}=require('./harness.cjs');
(async()=>{const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));try{
 await page.addInitScript(()=>{requestAnimationFrame=()=>0;Math.random=()=>.4});
 const run=s=>page.evaluate(s=>window.__test.run(s),s);
 const open=async()=>{await page.goto(h.url+'/?scene=adventure');await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'));};
 await open();await run(`Expedition.selectStarterWeapon(profile,'boostHammer');persistProfile()`);
 const results={};
 for(const [name,wall] of [['wall',true],['ground',false]]){
  await open();
  results[name]=await run(`(()=>{const calm=()=>{enemies=[];battle.hp=battle.max;sim()};for(let i=0;i<120;i++)calm();
   const bx=Math.floor(p.x+p.w)+5,floor=Math.floor(p.y+p.h);
   if(${wall}){for(let x=bx;x<bx+26;x++)for(let y=floor-22;y<floor;y++)put(x,y,2);}
   for(let x=Math.floor(p.x)-6;x<bx+40;x++)for(let y=floor;y<floor+24;y++)put(x,y,2);rebuild();for(let i=0;i<30;i++)calm();p.dir=1;
   const stone=(y0,y1)=>{let n=0;for(let x=bx-8;x<bx+40;x++)for(let y=y0;y<y1;y++)if(a[x+y*W]===2&&owner[x+y*W]===0)n++;return n};
   const above=stone(floor-22,floor),deep=stone(floor+14,floor+24),all=stone(floor-22,floor+24);
   let slams=0;const real=boostSlam;boostSlam=(s,q)=>{slams++;return real(s,q)};
   toggleExpeditionLauncher();let worst=0;for(let i=0;i<90;i++){const t=performance.now();calm();worst=Math.max(worst,performance.now()-t)}
   return {hammer:effectiveTool().name,slams,above:above-stone(floor-22,floor),deep:deep-stone(floor+14,floor+24),removed:all-stone(floor-22,floor+24),worst:Math.round(worst),finite:[p.x,p.y,vy].every(Number.isFinite)}})()`);
 }
 assert.equal(results.wall.hammer,'ブーストハンマー');
 assert.equal(results.wall.slams,1,'one slam for each boosted swing');
 assert.ok(results.wall.above>=40,'the wall breaks apart '+JSON.stringify(results));
 for(const r of Object.values(results)){assert.ok(r.slams<=1);assert.equal(r.deep,0,'the floor is not tunnelled');assert.ok(r.finite);}
 assert.deepEqual(errors,[]);console.log('PASS boost hammer slam',JSON.stringify(results));
}finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
