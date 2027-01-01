const assert=require('node:assert/strict'),{harness}=require('./harness.cjs');
(async()=>{const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));try{
 await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;Math.random=()=>.4});
 await page.goto(h.url+'/?scene=adventure&terrain=classic&seed=456');await page.waitForFunction(()=>window.__test?.run('!!adventure'));
 const run=s=>page.evaluate(s=>window.__test.run(s),s);
 for(const [base,m,w,finish] of [['blade',1,1,true],['blade',4,1,true],['blade',6,1,false],['blade',4,6,false],['boostHammer',1,1,true],['boostHammer',6,1,false]]){
  await run(`(()=>{expeditionInit();enemies=[];p.x=83;p.y=96;p.dir=1;vy=xrem=yrem=recoil=0;
   const id=${JSON.stringify('soft-probe-'+base+'-'+m+'-'+w)};profile.inventory.push({id,base:${JSON.stringify(base)},rarity:0,level:1,affixes:[]});Expedition.equip(profile,id);applyEquipment(false);
   for(let x=45;x<180;x++)for(let y=45;y<112;y++)put(x,y,0,0);
   for(let x=108;x<${108+w};x++)for(let y=60;y<112;y++)put(x,y,${m},0);
   for(let x=45;x<180;x++)for(let y=112;y<H;y++)put(x,y,2,0);
   rebuild();window.directChecks=0;window.massErrors=0;window.scopeThisTick=0;window.peakScope=0;
   const count=()=>{let n=0;for(let x=86;x<144;x++)for(let y=42;y<124;y++)if(cellMaterial(x+y*W)===${m})n++;return n;};
   const orig=window.softOrig??=meleeSoftYield;meleeSoftYield=(...args)=>{const before=count(),result=orig(...args);if(result===true){directChecks++;if(count()!==before)massErrors++;}return result;};
   const rb=window.rbOrig??=rebuild;rebuild=(scope,...a)=>{if(scope){scopeThisTick++;peakScope=Math.max(peakScope,scopeThisTick)}return rb(scope,...a);};
  })()`);
  assert.equal(await run(`effectiveTool().kind`),base==='blade'?'sword':'hammer');
  await page.keyboard.press('KeyF');
  const result=await run(`(()=>{let reaction=null;const reactionTicks=new Set();let maxAge=0,duration=0,soft=0,bounce=0,overlap=0,ownerErrors=0,ended=false,started=false,nativeMax=0;
   for(let i=0;i<90;i++){
    scopeThisTick=0;const begin=performance.now();sim();nativeMax=Math.max(nativeMax,performance.now()-begin);
    const s=activeSwing;if(!s){if(started){ended=true;break;}continue;}started=true;
    maxAge=Math.max(maxAge,s.age);duration=s.duration;soft=Math.max(soft,s.softYieldCount||0);if(s.wallRebound)bounce++;if(s.boostReaction){reaction={...s.boostReaction};reactionTicks.add(reaction.tick);}
    for(const b of groups)if(b.cells.some(i=>cellOwner(i)!==b.id))ownerErrors++;
    for(const c of s.pixels){const q=posePoint(s,c,s.pose,s.origin);if(solidAt(Math.round(q.x),Math.round(q.y)))overlap++;}
   }
   return {reaction,reactionCount:reactionTicks.size,maxAge,duration,soft,bounce,overlap,ownerErrors,ended,directChecks,massErrors,peakScope,nativeMax};})()`);
  console.log({weapon:base,material:m,width:w,finish,...result});
  assert.ok(result.ended);assert.equal(result.overlap,0,'weapon never occupies solid');assert.equal(result.ownerErrors,0,'body ownership remains coherent after each tick');assert.equal(result.massErrors,0,'each soft yield preserves every material cell');assert.ok(result.peakScope<=2,'bounded scoped regroupings per tick');
  if(finish){assert.ok(result.soft>0&&result.directChecks>0);assert.equal(result.maxAge,result.duration,'soft path actually completes the authored stroke');assert.equal(result.bounce,0,'no deflection when soft path opens');}
  else {
   if(base==='boostHammer'){
    // The directed hammer now transfers momentum on contact rather than
    // triggering the ordinary blade's abbreviated wall-rebound animation.
    assert.ok(result.reaction?.x<0&&Math.abs(result.reaction.y)<1e-8,'iron wall pushes the hammer user away');
    assert.ok(result.reaction.strength>0&&result.reaction.strength<=5.2,'bounded contact reaction');
    assert.equal(result.reactionCount,1,'one reaction per swing');
   }else assert.ok(result.maxAge<result.duration&&result.bounce>0,'remaining solid causes recoil');if(m===6)assert.equal(result.soft,0,'iron cannot be bypassed as soft');else assert.ok(result.soft>0,'thick softer material can still chip before it stops the stroke');}
 }
 assert.deepEqual(errors,[]);console.log('PASS material-dependent melee completion and deflection, exact direct mass, owner consistency, bounded regrouping');
}finally{await h.close()}})().catch(e=>{console.error(e);process.exit(1)});
