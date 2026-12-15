'use strict';
const assert=require('node:assert/strict'),E=require('../expedition.js'),{harness}=require('./harness.cjs');
const seed=Number(process.argv[2]??123456789),plan=E.generateBranchingFrontier(seed),base=7*310;
assert.deepEqual(plan,E.generateBranchingFrontier(seed));assert.notDeepEqual(plan,E.generateBranchingFrontier(seed+1));
for(let n=0;n<256;n++){const p=E.generateBranchingFrontier(n);assert.equal(p.width,620);assert.ok(p.anchors.every(a=>p.heights[a.x]<=a.y&&a.y<p.ceiling));assert.ok(p.lower.slice(p.west+p.mouthWidth,p.east).every(y=>y-p.ceiling>=16));}assert.equal(plan.lower[309],112);assert.equal(plan.lower[310],112);assert.ok(Math.abs(plan.heights[309]-plan.heights[310])<=1);
(async()=>{const h=await harness(),page=h.page,errors=[];page.on('pageerror',e=>errors.push(e.message));
const fixture=E.fresh();fixture.world.frontierGeneration=3;fixture.world.frontierSeed=seed;fixture.checkpoint={room:'frontier0',hp:100,archiveOpen:true,rooms:[{id:'frontier0',hp:[],wall:[],drops:[]}]};
try{
 await page.setViewportSize({width:390,height:844});
 await page.addInitScript(f=>{window.requestAnimationFrame=()=>0;if(!localStorage.getItem('particle-world-expedition-v1'))localStorage.setItem('particle-world-expedition-v1',JSON.stringify(f))},fixture);
 await page.goto(h.url+'/?scene=adventure');
 const run=s=>page.evaluate(s=>window.__test.run(s),s);
 await run('window.branchState=()=>({x:p.x-'+base+',foot:p.y+p.h,room:adventure.room,on:grounded(),blocked,intersects:rectOccupied(p.x,p.y)})');
 const state=()=>run('branchState()');
 const frames=n=>run('Array.from({length:'+n+'},()=>{sim();return branchState()})');
 const walk=async(k,n)=>{await page.keyboard.down(k);try{return await frames(n)}finally{await page.keyboard.up(k)}};
 let cur=await state(),path=[];
 for(let i=0;i<200&&cur.x<580;i++){const f=await walk('KeyD',8);path.push(...f);cur=f.at(-1);}
 console.log('lower end',cur,'mouths',plan.west,plan.east);
 if(cur.x<580)console.log('obstruction',await run('({y:p.y,dir:p.dir,terrain:Array.from({length:30},(_,dy)=>Array.from({length:36},(_,dx)=>get(p.x-4+dx,82+dy)).join(\"\")).join(\"\\n\"),next:rectOccupied(p.x+1,p.y)})'));assert.ok(cur.x>=580,'traverse lower path');assert.ok(path.some(s=>s.room==='frontier1'&&s.x<330&&s.foot===112),'cross seam underground');
 assert.ok(!path.some(s=>s.intersects),'no collision overlap');
 // Return via the surface. Jump over eastern mouth, then the western one.
 path=[];let jumpedAt=-100;
 for(let i=0;i<250&&cur.x>30;i++){
  const target=[plan.east+plan.mouthWidth,plan.west+plan.mouthWidth].find(x=>cur.x>x&&cur.x-x<30&&x!==jumpedAt);
  if(target!==undefined&&cur.on){jumpedAt=target;await page.keyboard.press('Space');const f=await walk('KeyA',12);path.push(...f);await page.keyboard.press('Space');const g=await walk('KeyA',20);path.push(...g);cur=g.at(-1);}
  else{const f=await walk('KeyA',8);path.push(...f);cur=f.at(-1);}

 }
 console.log('upper end',cur);
 assert.ok(cur.x<=30,'return via surface');
 assert.ok(path.some(s=>s.x>=300&&s.x<=320&&s.foot<94&&s.on),'cross same seam above ground');
 assert.ok(!path.some(s=>s.intersects));assert.deepEqual(errors,[]);
 const snapshot=await run('({seed:profile.world.frontierSeed,generation:profile.world.frontierGeneration,m:get('+ (base+310)+',100),roof:get('+(base+310)+',85)})');
 assert.deepEqual(snapshot,{seed,generation:3,m:0,roof:2});
 await run('persistProfile()');await page.reload();
 assert.deepEqual(await run('({seed:profile.world.frontierSeed,generation:profile.world.frontierGeneration,m:get('+(base+310)+',100),roof:get('+(base+310)+',85)})'),snapshot);
 console.log('PASS branching frontier normal movement and saved generation');
}finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
