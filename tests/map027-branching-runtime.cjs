'use strict';
const assert=require('node:assert/strict'),E=require('../expedition.js'),{harness}=require('./harness.cjs');
const seed=Number(process.argv[2]??123456789),plan=E.generateBranchingFrontier(seed),base=7*310;
assert.deepEqual(plan,E.generateBranchingFrontier(seed));assert.notDeepEqual(plan,E.generateBranchingFrontier(seed+1));
for(let n=0;n<256;n++){const p=E.generateBranchingFrontier(n);assert.equal(p.width,620);assert.ok(p.anchors.every(a=>p.heights[a.x]<=a.y&&a.y<p.ceiling));assert.ok(p.lower.slice(p.west+p.mouthWidth,p.east).every(y=>y-p.ceiling>=16));}assert.equal(plan.lower[309],112);assert.equal(plan.lower[310],112);assert.ok(Math.abs(plan.heights[309]-plan.heights[310])<=1);
(async()=>{const h=await harness(),errors=[];const touchContext=await h.browser.newContext({hasTouch:true,isMobile:true,viewport:{width:390,height:844},deviceScaleFactor:1});
const page=await touchContext.newPage(),cdp=await touchContext.newCDPSession(page);page.on('pageerror',e=>errors.push(e.message));
const fixture=E.fresh();fixture.world.frontierGeneration=3;fixture.world.frontierSeed=seed;fixture.checkpoint={room:'trial',hp:100,archiveOpen:true,rooms:[{id:'trial',hp:[],wall:[],drops:[]}]};
try{
 await page.addInitScript(f=>{window.requestAnimationFrame=()=>0;if(!localStorage.getItem('particle-world-expedition-v1'))localStorage.setItem('particle-world-expedition-v1',JSON.stringify(f))},fixture);
 await page.goto(h.url+'/?scene=adventure');
 const run=s=>page.evaluate(s=>window.__test.run(s),s);
 await run('window.branchState=()=>({x:p.x-'+base+',foot:p.y+p.h,room:adventure.room,on:grounded(),blocked,intersects:rectOccupied(p.x,p.y)})');
 const state=()=>run('branchState()');
 const frames=n=>run('Array.from({length:'+n+'},()=>{sim();return branchState()})');
 const row=page.locator('.expeditionTouchRow');
 const touch=async(name,n)=>{
  const control=row.locator('[data-key="'+name+'"]');
  await control.scrollIntoViewIfNeeded();
  const point=await control.evaluate(el=>{
   const r=el.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
   if(!el.contains(document.elementFromPoint(x,y)))throw Error('unreachable '+el.dataset.key);
   return {id:1,x,y};
  });
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
  try{return await frames(n)}finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
 };
 const walk=(k,n)=>touch(k==='KeyD'?'right':'left',n);
 const jump=()=>touch('context',0);
 const shot=async(name)=>{if(process.env.CAPTURE_PREFIX){
  await run('cam=Math.max(0,Math.round(p.x-V*.43));draw()');
  await page.screenshot({path:process.env.CAPTURE_PREFIX+'-'+name+'.png'});
 }};
 assert.equal((await state()).room,'trial');
 // Place the test actor near the trial's eastern approach, not beyond the seam.
 // Both paths, all joins, and the return use actual on-screen controls.
 await run('p.x='+ (base-23) +';p.y=112-p.h;p.safeX=p.x;');
 let cur=await state(),path=[],underImage=false,approachImage=false;
 for(let i=0;i<210&&cur.x<580;i++){
  const f=await walk('KeyD',8);path.push(...f);cur=f.at(-1);
  if(!approachImage&&cur.x>=plan.west-28&&cur.x<plan.west){
   await shot('approach');approachImage=true;
  }
  if(!underImage&&cur.room==='frontier1'&&cur.x<335){await shot('lower');underImage=true;}
 }
 assert.ok(path.some(s=>s.room==='frontier0'&&s.x<40),'touch enters the new map from trial');
 console.log('lower end',cur,'mouths',plan.west,plan.east);
 if(cur.x<580)console.log('obstruction',await run('({y:p.y,dir:p.dir,terrain:Array.from({length:30},(_,dy)=>Array.from({length:36},(_,dx)=>get(p.x-4+dx,82+dy)).join(\"\")).join(\"\\n\"),next:rectOccupied(p.x+1,p.y)})'));assert.ok(cur.x>=580,'traverse lower path');assert.ok(path.some(s=>s.room==='frontier1'&&s.x<330&&s.foot===112),'cross seam underground');
 assert.ok(!path.some(s=>s.intersects),'no collision overlap');
 // Return via the surface. Jump over eastern mouth, then the western one.
 path=[];let jumpedAt=-100,upperImage=false;
 for(let i=0;i<250&&cur.x>30;i++){
  const target=[plan.east+plan.mouthWidth,plan.west+plan.mouthWidth].find(x=>cur.x>x&&cur.x-x<11&&x!==jumpedAt);
  if(target!==undefined&&cur.on){jumpedAt=target;console.log('ridge jump',cur,await run('expeditionContextAction().kind'));await jump();const f=await walk('KeyA',12);path.push(...f);await jump();const g=await walk('KeyA',20);path.push(...g);cur=g.at(-1);console.log('ridge landing',cur);}
  else{const near=[plan.east+plan.mouthWidth,plan.west+plan.mouthWidth].some(x=>cur.x>x&&cur.x-x<34);const f=await walk('KeyA',near?2:8);path.push(...f);cur=f.at(-1);}
  if(!upperImage&&cur.x>=300&&cur.x<=330&&cur.foot<94){await shot('upper');upperImage=true;}

 }
 console.log('upper end',cur);
 assert.ok(cur.x<=30,'return via surface');
 assert.ok(path.some(s=>s.x>=300&&s.x<=320&&s.foot<94&&s.on),'cross same seam above ground');
 assert.ok(!path.some(s=>s.intersects));assert.deepEqual(errors,[]);
 assert.deepEqual(await run('[controlSources.size,contextSources.size]'),[0,0]);
 // Walk back to the same west fork and choose the ridge first this time.
 await frames(35);cur=await state();path=[];let fork=false;
 for(let i=0;i<220&&cur.x<580;i++){
  const gap=plan.west-(cur.x+7), near=gap>=0&&gap<34;
  if(!fork&&cur.on&&gap>=0&&gap<12){
   fork=true;await jump();const rise=await walk('KeyD',12);path.push(...rise);
   await jump();const land=await walk('KeyD',20);path.push(...land);cur=land.at(-1);
  }else{
   const f=await walk('KeyD',near?2:8);path.push(...f);cur=f.at(-1);
  }
 }
 assert.ok(fork&&cur.x>=580,'player can choose and rejoin the ridge from the same western approach');
 assert.ok(path.some(s=>s.room==='frontier1'&&s.x<=330&&s.foot<94&&s.on),'eastbound ridge crosses same seam');
 assert.ok(!path.some(s=>s.intersects));
 const snapshot=await run('({seed:profile.world.frontierSeed,generation:profile.world.frontierGeneration,m:get('+ (base+310)+',100),roof:get('+(base+310)+',85)})');
 assert.deepEqual(snapshot,{seed,generation:3,m:0,roof:2});
 await run('persistProfile()');await page.reload();
 assert.deepEqual(await run('({seed:profile.world.frontierSeed,generation:profile.world.frontierGeneration,m:get('+(base+310)+',100),roof:get('+(base+310)+',85)})'),snapshot);
 console.log('PASS branching frontier normal movement and saved generation');
}finally{await touchContext.close();await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
