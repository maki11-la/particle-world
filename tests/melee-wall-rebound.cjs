const assert=require('node:assert/strict'),{harness}=require('./harness.cjs');
(async()=>{const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));
try{
 await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;Math.random=()=>.4});
 await page.goto(h.url+'/?scene=adventure&terrain=classic&seed=456');await page.waitForFunction(()=>window.__test?.run('!!adventure'));
 const run=s=>page.evaluate(s=>window.__test.run(s),s);
 for(const base of ['blade','boostHammer']){
  await run(`(()=>{
    expeditionInit();enemies=[];p.x=83;p.y=96;p.dir=1;vy=xrem=yrem=recoil=0;
    const base=${JSON.stringify(base)};profile.inventory.push({id:'rebound-'+base,base,rarity:0,level:1,affixes:[]});
    Expedition.equip(profile,'rebound-'+base);applyEquipment(false);
    for(let x=45;x<180;x++)for(let y=45;y<112;y++)put(x,y,0,0);
    for(let x=100;x<150;x++)for(let y=60;y<112;y++)put(x,y,2,0);
    for(let x=45;x<180;x++)for(let y=112;y<H;y++)put(x,y,2,0);
    rebuild();window.reboundTrace=[];window.impacts=0;
    const impact0=window.originalImpact??=applySweptContact;
    applySweptContact=(s,q,f)=>{if(q.some(c=>c.x>=100&&c.x<150&&c.y>=60&&c.y<112))impacts++;return impact0(s,q,f)};
    return 0;
  })()`);
  const idleOverlap=()=>run(`(()=>{const q=displayedPose();return q.v?swingPixels(q.v).filter(c=>{const v=posePoint(q.s,c,q.pose,q.o);return solidAt(Math.round(v.x),Math.round(v.y))}).length:0})()`);
  assert.equal(await idleOverlap(),0,'held idle weapon stays clear before attack');
  await page.keyboard.press('KeyF');
  const out=await run(`(()=>{
    let embedded=0,active=0,blocked=0,recovered=0,ended=false,maxRight=0,deflect=0,deflectCue=0,peakRetreat=0,contactPose=null;
    for(let i=0;i<60;i++){
      sim();let s=activeSwing;if(!s){if(active)ended=true;continue}active++;
      let n=0;for(let c of s.pixels){let q=posePoint(s,c,s.pose,s.origin),x=Math.round(q.x),y=Math.round(q.y);if(solidAt(x,y))n++;maxRight=Math.max(maxRight,x)}
      embedded+=n;if(s.wallWait||s.wallBlocked||s.blocked)blocked++;if(s.recover)recovered++;
      if(s.wallWait&&!contactPose){const tip=s.pixels.reduce((a,b)=>a.lx>b.lx?a:b);contactPose={tip,q:posePoint(s,tip,s.pose,s.origin)};}
      if(s.wallRebound){deflect++;if(contactPose&&s.recover>=s.recoverTotal-2){const q=posePoint(s,contactPose.tip,s.pose,s.origin);peakRetreat=Math.max(peakRetreat,Math.hypot(q.x-contactPose.q.x,q.y-contactPose.q.y)/R);}}
      if(impactFX.some(e=>e.rebound)&&feel.notices.some(e=>e.text==='弾かれた'))deflectCue++;
      reboundTrace.push({i,age:s.age,pose:s.pose.angle,embedded:n,blocked:!!(s.wallWait||s.wallBlocked||s.blocked),recover:s.recover});
    }
    return {active,embedded,blocked,recovered,ended,maxRight,impacts,deflect,deflectCue,peakRetreat,trace:reboundTrace.filter(x=>x.embedded||x.blocked).slice(0,5)};
  })()`);
  console.log(base,out);assert.ok(out.active>2&&out.ended,'real attack completes');assert.ok(out.impacts>0,'wall sees first physical contact');assert.ok(out.blocked>0&&out.recovered>0,'stopped attack recovers');assert.equal(out.embedded,0,'no weapon pixel centers inside solid during the active attack');assert.ok(out.deflect>0&&out.deflectCue>0,'persistent wall contact has a distinct recoil and cue');assert.ok(out.peakRetreat>=4,'weapon visibly retreats from actual stop');assert.equal(await idleOverlap(),0,'held pose stays clear after rebound');
 }
 // Remove an obstruction while the physical contact is waiting, as an
 // independent terrain edit would. This isolates the continuation gate;
 // it is not a claim that one strike necessarily destroys the thick wall.
 await run(`(()=>{expeditionInit();enemies=[];p.x=83;p.y=96;p.dir=1;vy=xrem=yrem=recoil=0;
  for(let x=45;x<180;x++)for(let y=45;y<112;y++)put(x,y,0,0);
  for(let x=100;x<150;x++)for(let y=60;y<112;y++)put(x,y,2,0);
  for(let x=45;x<180;x++)for(let y=112;y<H;y++)put(x,y,2,0);
  rebuild();return 0})()`);
 await page.keyboard.press('KeyF');
 const resume=await run(`(()=>{
  let heldAt=-1,continued=false,overlap=0,falseCue=false;
  for(let i=0;i<60;i++){
   sim();const s=activeSwing;if(!s)break;
   if(s.wallWait&&heldAt<0){heldAt=s.age;for(let x=100;x<150;x++)for(let y=60;y<112;y++)put(x,y,0,0);rebuild();}
   else if(heldAt>=0&&!s.wallWait&&!s.recover&&s.age>heldAt)continued=true;
   if(impactFX.some(e=>e.rebound))falseCue=true;
   for(const c of s.pixels){const q=posePoint(s,c,s.pose,s.origin);if(solidAt(Math.round(q.x),Math.round(q.y)))overlap++}
  }
  return {heldAt,continued,overlap,falseCue,ended:!activeSwing}
 })()`);
 console.log('clearance while held',resume);assert.ok(resume.heldAt>=0&&resume.continued&&resume.ended);assert.equal(resume.overlap,0);assert.equal(resume.falseCue,false,'no deflection cue when the obstruction clears');
 assert.deepEqual(errors,[]);
 console.log('PASS contact-constrained melee attack, recoil recovery, cleared-path continuation and no embedded weapon pixels');
}finally{await h.close()}})().catch(e=>{console.error(e);process.exit(1)});
