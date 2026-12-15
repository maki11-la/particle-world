const assert=require('node:assert/strict'),E=require('../expedition.js');
const {harness}=require('./harness.cjs');
assert.equal(E.terrainWidth,4960);
assert.equal(E.map.allRooms.length,16);
for(let i=0;i<8;i++){
 const a=E.generateFrontier(123,i),b=E.generateFrontier(456,i);
 assert.deepEqual(a,E.generateFrontier(123,i));
 assert.notDeepEqual(a,b);
 assert.equal(a.heights.length,310);
 assert.equal(a.heights[0],112);assert.equal(a.heights[309],112);
 assert.ok(a.heights.every((h,k)=>k===0||Math.abs(h-a.heights[k-1])<=2));
}
const old=E.fresh();delete old.world.frontierSeed;
for(const key of ['clock','ecology']) old.world[key].regions=old.world[key].regions.slice(0,7);
for(const r of E.frontierRooms)delete old.world.polity.owners[r.id];
old.checkpoint={room:'trial',hp:100,archiveOpen:true,rooms:[{id:'trial',hp:[],wall:[],drops:[]},{id:'hall',hp:[0,0],wall:[],drops:[]},{id:'workshop',hp:[0,0,0],wall:[],drops:[]}]};
assert.ok(E.readSave(JSON.stringify(old)),'legacy roster can load');
(async()=>{const h=await harness();const {page}=h;const errors=[];page.on('pageerror',e=>errors.push(e.message));const run=code=>page.evaluate(code=>window.__test.run(code),code);
try{
 await page.addInitScript(old=>{window.requestAnimationFrame=()=>0;if(!localStorage.getItem('particle-world-expedition-v1'))localStorage.setItem('particle-world-expedition-v1',JSON.stringify(old))},old);
 await page.goto(h.url+'/?scene=adventure');
 const state=()=>run('({room:adventure.room,x:p.x,y:p.y,foot:p.y+p.h,on:grounded(),w:W,h:H,blocked})');
 let cur=await state();assert.equal(cur.w,E.terrainWidth);assert.equal(cur.room,'trial');
 const tick=async n=>{await run('(()=>{for(let i=0;i<'+n+';i++)sim()})()');return state()};
 const key=async(k,n)=>{await page.keyboard.down(k);try{return await tick(n)}finally{await page.keyboard.up(k)}};
 // Approach from a real legacy trial entrance with ordinary movement.
 let visited=new Set([cur.room]),max=cur.x,stuck=0;
 for(let i=0;i<1000&&cur.room!=='frontier7';i++){
  let prev=cur;cur=await key('KeyD',8);visited.add(cur.room);max=Math.max(max,cur.x);
  stuck=cur.x===prev.x?stuck+1:0;
  if(stuck>=2){
   cur=await key('KeyA',14);cur=await tick(25);
   if(cur.on){
    await page.keyboard.press('Space');cur=await tick(10);
    await page.keyboard.press('Space');cur=await key('KeyD',36);
    visited.add(cur.room);max=Math.max(max,cur.x);
   }else{await page.keyboard.press('Space');cur=await key('KeyD',20)}
   stuck=0;
  }
 }
 console.log('walk',Array.from(visited),cur,'max',max,'errors',errors);
 assert.equal(cur.room,'frontier7','reach far end without any door/teleport');
 assert.ok(visited.size===9);assert.deepEqual(errors,[]);
 // Save a genuine removal from the far landscape and verify persistence.
 const destroyed=await run('(()=>{const base=expRoomBase(),plan=Expedition.generateFrontier(profile.world.frontierSeed,7),x=base+plan.rects[0][0],y=plan.rects[0][1],before=get(x,y);put(x,y,0);persistProfile();return {x,y,before,seed:profile.world.frontierSeed}})()');
 assert.ok(destroyed.before);
 await page.reload();const saved=await run('({m:get('+destroyed.x+','+destroyed.y+'),seed:profile.world.frontierSeed,room:adventure.room})');assert.equal(saved.m,0);assert.equal(saved.seed,destroyed.seed);assert.equal(saved.room,'frontier7');
 console.log('PASS procedural frontier live travel, seed, legacy roster, saved terrain',saved);
}finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
