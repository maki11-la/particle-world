const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness(),errors=[];h.page.on('pageerror',e=>errors.push(e.message));
 const run=code=>h.page.evaluate(code=>window.__test.run(code),code);
 try{
  await h.page.addInitScript(()=>{window.requestAnimationFrame=()=>0;});
  await h.page.goto(h.url+'/?scene=adventure&terrain=classic');
  await h.page.waitForTimeout(500);
  const changed=await run(`(()=>{
   enemies.length=0;const x0=p.x+24,y1=p.y+p.h;
   for(let x=x0;x<x0+6;x++)for(let y=y1-20;y<y1;y++)put(x,y,2,0);
   rebuild();
   const k=enemyKinds.bomber,e={...k,id:++enemySeq,regionId:adventure.room,kind:'bomber',max:k.hp,x:x0-11,y:y1-k.h,vx:0,vy:0,remX:0,remY:0,dir:-1,state:'approach',timer:0,stun:0,flash:0,death:0,attackDir:-1};
   enemies.push(e);
   const wall=()=>{let n=0;for(let x=x0;x<x0+6;x++)for(let y=y1-20;y<y1;y++)if(cellMaterial(x+y*W)===2)n++;return n;};
   const before=wall();detonateBomber(e);for(let i=0;i<90;i++)sim();
   return before-wall();
  })()`);
  assert.ok(changed>0,'the blast breaks the stone wall beside it');
  assert.deepEqual(errors,[]);
  console.log('PASS bomber blast breaks terrain',changed);
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
