'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {start}=require('./serve.cjs');
const digest=s=>({tick:s.tick,x:s.x,y:s.y,hp:s.hp,ground:s.ground,active:s.active,contact:s.contact,joined:s.joined,release:s.release,
 nstrikes:s.strikes.length,load:s.anchoredLoadContacts,anchorDebug:s.anchorDebug});
(async()=>{
 const browser=await chromium.launch({headless:true});
 const host=await start({test:true}),rows=[];
 try{
  const page=await browser.newPage({viewport:{width:390,height:844}});
  await page.addInitScript(()=>{
   window.requestAnimationFrame=()=>1;Math.random=()=>.4;window.keysObserved=[];
   for(const type of ['keydown','keyup'])addEventListener(type,e=>{
    if(e.code==='KeyF')window.keysObserved.push([type,e.code,e.isTrusted]);
   },true);
  });
  const phases=process.env.PHASES?process.env.PHASES.split(',').map(Number):Array.from({length:22},(_,i)=>i+13);
  const samples=steps=>page.evaluate(steps=>tackProbe.advance(steps),steps);
  const advance=async count=>(await samples(count)).at(-1);
  for(const secondAt of phases){
   await page.goto(host.trialURL+'frame?mode=tack');
   await page.keyboard.press('KeyF');
   const first=await advance(secondAt);
   assert.ok(first.active&&first.joined,'first real blow binds the supported body');
   await page.keyboard.press('KeyF');
   const trace=await samples(44),firstRelease=trace.find(s=>s.release),settled=trace.at(-1);
   const laterJoin=trace.find(s=>s.joined?.tick>first.joined.tick);
   const validSameWindow=trace.some(s=>s.strikes.some(r=>firstRelease&&r.tick>firstRelease.release.tick&&!r.welded));
   await page.keyboard.press('KeyF');
   const thirdTrace=await samples(34),third=thirdTrace.at(-1);
   const newThirdContact=third.strikes.filter(q=>q.tick>settled.tick);
   const thirdJoin=thirdTrace.find(s=>s.joined?.tick>settled.joined.tick);
   const keys=await page.evaluate(()=>keysObserved);
   const row={secondAt,first:digest(first),firstRelease:firstRelease?digest(firstRelease):null,
    laterJoin:laterJoin?digest(laterJoin):null,validSameWindow,settled:digest(settled),third:digest(third),thirdJoin:thirdJoin?digest(thirdJoin):null,newThirdContact,keys};
   rows.push(row);
   assert.equal(keys.length,6);assert.ok(keys.every(k=>k[2]));
   if(firstRelease?.release.reason==='actual-strike-release'){
    assert.equal(laterJoin,undefined);
    assert.equal(settled.active,false);
    assert.deepEqual(settled.joined,first.joined,'all later contacts in the second swing remain unjoined');
    if(thirdJoin){
     assert.ok(newThirdContact.some(q=>q.tick===thirdJoin.joined.tick),'reattachment belongs to a distinct real strike');
     const feet=thirdJoin.anchorDebug.filter(row=>thirdJoin.joined.ends.includes(row[0]));
     assert.equal(feet.length,2);
     assert.ok(feet.every(row=>row[1]===6&&row[2]>0&&row[3]===6&&row[4]===0&&row[5]===true),
      'a later swing can bind only at two real neighbouring original steel contacts');
     assert.equal(feet[0][2],feet[1][2]);
    }
   }
  }
   assert.ok(rows.some(r=>r.firstRelease?.release.reason==='actual-strike-release'&&r.validSameWindow),'a real after-release contact remains possible');
   assert.ok(rows.some(r=>r.firstRelease?.release.reason==='actual-strike-release'&&r.thirdJoin),'a real third swing can still attach at valid feet');
   assert.ok(rows.some(r=>r.firstRelease&&r.newThirdContact.length>0&&!r.thirdJoin),'a real third swing can also hit without attaching');
  await page.goto(host.trialURL+'frame?mode=no-seat');
  await page.keyboard.press('KeyF');const noSeat1=await samples(48);
  await page.keyboard.press('KeyF');const noSeat2=await samples(48);
  assert.ok(noSeat1.some(s=>s.contact),'the no-seat contrast has a real steel shelf contact');
  assert.ok([...noSeat1,...noSeat2].every(s=>!s.active&&!s.joined),'no fake support from either real action');
  console.log('PASS temporary-tack distinct swings',{secondAtPhases:rows.length,releases:rows.filter(r=>r.firstRelease).length,reattach:rows.filter(r=>r.laterJoin).map(r=>r.secondAt),
   releasesWithPostReleaseStrike:rows.filter(r=>r.firstRelease&&r.validSameWindow).length,laterValidAttaches:rows.filter(r=>r.firstRelease&&r.thirdJoin).map(r=>r.secondAt),groundedSeparateLaterHit:rows.filter(r=>r.firstRelease&&r.newThirdContact.length>0).map(r=>r.secondAt)});
 }finally{
  await browser.close();await host.close();
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
