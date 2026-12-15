const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
const M=require('../expedition.js');
(async()=>{const h=await harness(),page=h.page,errors=[];page.on('pageerror',e=>errors.push(e.message));const run=code=>page.evaluate(code=>window.__test.run(code),code);
try{
 // A saved legacy world without a terrain delta must stay compact. The new-world underpass has a separate actual-input test.
 await page.addInitScript(raw=>{
  const key='particle-world-expedition-v1';
  if(localStorage.getItem(key)===null)localStorage.setItem(key,raw);
 },JSON.stringify(M.fresh()));
 await page.goto(h.url+'/?scene=adventure');
 const result=await run("(()=>{gamePaused=true;const pristine=profile.world.terrain===null;let b=groups.find(b=>b.fixture?.id==='hall.case');const old=Array.from(b.cells);const oldId=b.id,mat=Array.from(b.materials);for(const i of old)put(i%W,Math.floor(i/W),0);for(let j=0;j<old.length;j++){let i=old[j];put(i%W+16,Math.floor(i/W),mat[j],oldId)}rebuild();let cut=8+90*W;put(8,90,0);put(12,112,0);put(160,103,3,-1);rebuild();setCellDamage(9+90*W,2.125);bondScars.set(gridKey(9+90*W,9+91*W),.35);const t=performance.now();persistProfile();const ms=performance.now()-t;return {pristine,cut,old,ms,bytes:JSON.stringify(profile.world.terrain).length,terrain:profile.world.terrain}})()");
 assert.equal(result.pristine,true);assert.ok(result.bytes>0&&result.bytes<300000);
 const snap=result.terrain;
 assert.ok(snap.bodies.some(b=>b.fixture==='hall.case'));
 assert.ok(snap.loose.some(([i,n,m])=>i<=160+103*snap.width&&i+n>160+103*snap.width&&m===3));
 const initial=await run("JSON.stringify(captureTerrain())");
 await run("expEnter('workshop');expEnter('hall')");
 assert.equal(await run("JSON.stringify(captureTerrain())"),initial,'room revisit retains physical state');
 await page.reload();
 const after=await run("gamePaused=true;[a[8+90*W],a[12+112*W],a.reduce((n,m)=>n+(m===3),0),cellDamage(9+90*W),gridBond(9+90*W,9+91*W),JSON.stringify(profile.world.terrain)]");
 assert.deepEqual(after.slice(0,5),[0,0,1,2.125,.35]);
 assert.deepEqual(JSON.parse(after[5]),snap);
 const moved=await run("groups.filter(b=>b.fixture?.id==='hall.case').flatMap(b=>Array.from(b.cells)).sort((a,b)=>a-b)");
 assert.deepEqual(moved,result.old.map(i=>i+16).sort((a,b)=>a-b));
 assert.equal(await run("groups.some(b=>b.foundation?.length&&b.cells.includes(8+111*W))"),true);
 assert.deepEqual(await run("expeditionInit();gamePaused=true;[a[8+90*W],a[12+112*W],JSON.stringify(profile.world.terrain)]"),[0,0,JSON.stringify(snap)]);
 const raw=await run("JSON.stringify(profile)");
 const bad=JSON.parse(raw);bad.world.terrain.bodies[0].runs.push(bad.world.terrain.bodies[0].runs[0]);assert.equal(M.readSave(JSON.stringify(bad)),null);
 const bad2=JSON.parse(raw);bad2.world.terrain.fixed=[[0,1,8]];assert.equal(M.readSave(JSON.stringify(bad2)),null);
 const bad3=JSON.parse(raw);bad3.world.terrain.width=100;assert.equal(M.readSave(JSON.stringify(bad3)),null);
 const bad4=JSON.parse(raw);bad4.world.terrain.bodies[0].feet=[999999];assert.equal(M.readSave(JSON.stringify(bad4)),null);
 const old=JSON.parse(raw);delete old.world.terrain;assert.equal(M.readSave(JSON.stringify(old)).world.terrain,null);
 assert.deepEqual(errors,[]);
 console.log('PASS PHY-010: room revisit, reload, next expedition, relocated fixture, floor hole, damage, bond scars, loose material, foundations, corrupt and legacy saves',JSON.stringify({bytes:result.bytes,saveMs:result.ms}));
}finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
