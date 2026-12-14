'use strict';
const {chromium}=require('playwright'),{start}=require('./local.cjs'),fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{const host=await start(),browser=await chromium.launch({headless:true});try{
 const p=await browser.newPage({viewport:{width:390,height:844}}),errors=[],external=[];
 p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(new URL(r.url()).hostname!=='127.0.0.1')external.push(r.url())});
 await p.addInitScript(()=>{
  requestAnimationFrame=()=>0;Math.random=()=>.4;window.trusted=[];
  for(const action of ['keydown','keyup'])document.addEventListener(action,e=>{
   if(['KeyA','KeyD','KeyG','KeyE','Space','Escape'].includes(e.code))trusted.push([action,e.code,e.isTrusted]);
  },true);
 });
 const step=n=>p.evaluate(n=>slideProbe.ticks(n),n),last=async n=>(await step(n)).at(-1),read=()=>p.evaluate(()=>slideProbe.sample());
 async function hold(keys,n,stop){
  const trace=[];for(const k of keys)await p.keyboard.down(k);
  try{
   if(!stop)return await step(n);
   for(let f=0;f<n;f++){const s=await last(1);assert.equal(s.occupied,false,'no clipping while travelling');trace.push(s);if(stop(s))break;}return trace;
  }finally{for(const k of keys.reverse())await p.keyboard.up(k)}
 }
 const west=s=>s.actors[0],east=s=>s.actors[1],door=s=>s.door==='workshop';
 async function resumed(){
  const frozen=await read();assert.equal(frozen.paused,true);
  assert.equal((await last(10)).tick,frozen.tick,'start/retry stays safely paused');
  await p.keyboard.press('Escape');
  assert.equal((await read()).paused,false,'resume through stock keyboard router');
  return last(2);
 }
 async function startCase(v){
  await p.goto(host.url+'&probe=1&case='+v,{waitUntil:'domcontentloaded'});
  assert.equal(await p.evaluate(()=>innerWidth),390);
  return resumed();
 }
 async function controls(...keys){
  const raw=await p.evaluate(()=>trusted);
  assert.ok(raw.every(e=>e[2]===true));
  for(const k of keys)for(const action of ['keydown','keyup'])assert.ok(raw.some(e=>e[0]===action&&e[1]===k));
  return raw;
 }
 async function enter(){
  assert.match(await p.locator('#contextPreview').innerText(),/保守通路・東/);
  await p.keyboard.press('KeyE');
  const sc=await read();
  assert.equal(sc.room,'workshop');assert.equal(sc.x,552);assert.equal(sc.stored,false);
  return sc;
 }
 const cases={};
 // Same controls in these three separate runs; only the wood state varies.
 {
  const before=await startCase('free');
  assert.equal(east(before).ray,false);assert.equal(east(before).slabInRay,true);
  assert.equal(west(before).ray,true);
  const trace=await hold(['KeyD'],80,door),end=trace.at(-1);
  const bothCovered=trace.find(s=>west(s).slabInRay&&east(s).slabInRay&&!west(s).ray&&!east(s).ray);
  assert.ok(bothCovered,'the same moving body crosses both original stock rays');
  assert.ok(end.slab.minX>=before.slab.minX+8);assert.equal(end.slab.cells,before.slab.cells,'not a break-through path');
  assert.equal(west(end).ray,false);assert.equal(west(end).slabInRay,true);assert.equal(east(end).ray,true);
  assert.equal(end.invincible,0);assert.equal(end.hp,before.hp);assert.equal(east(end).hp,east(before).hp);
  cases.push={before,end,bothCovered,entered:await enter(),events:await controls('KeyD','KeyE','Escape'),trace};
 }
 {
  const before=await startCase('free');
  await hold(['KeyD'],2);
  const jump=(await hold(['Space','KeyD'],13)).at(-1);
  assert.ok(jump.y<80,'standard jump gets to the other side, not teleporting or auto-following');
  const land=(await hold([],60,s=>s.grounded&&s.y>=95)).at(-1);
  assert.ok(land.x>land.slab.maxX);
  const reversed=(await hold(['KeyA'],10)).at(-1);
  const aimed=(await hold(['KeyD'],2)).at(-1);
  assert.ok(aimed.slab.minX<=before.slab.minX-3,'push this same wood in the opposite direction');
  assert.equal(west(aimed).slabInRay,true);assert.equal(west(aimed).ray,false);assert.equal(east(aimed).ray,true);
  await p.keyboard.press('KeyG');const shot=await last(10);
  assert.equal(shot.slab.cells,before.slab.cells);assert.equal(west(shot).hp,west(before).hp);
  assert.ok(east(shot).hp<east(before).hp);assert.equal(east(shot).state,'stun');
  const trace=await hold(['KeyD'],65,door),end=trace.at(-1);
  assert.equal(end.hp,before.hp);
  cases.openLine={before,jump,land,reversed,aimed,shot,end,entered:await enter(),events:await controls('KeyA','KeyD','Space','KeyG','KeyE'),trace};
 }
 {
  const before=await startCase('pinned');
  const trace=await hold(['KeyD'],80,door),end=trace.at(-1);
  assert.deepEqual(end.slab,before.slab);assert.ok(end.x<190);
  assert.equal(east(end).ray,false);assert.notEqual(end.door,'workshop');
  cases.pinned={before,end,events:await controls('KeyD'),trace};
 }
 {
  const before=await startCase('absent');
  assert.equal(east(before).ray,true);assert.equal(before.slab,null);
  const trace=await hold(['KeyD'],80,door),end=trace.at(-1);
  assert.ok(end.hp<before.hp,'same walk with unchanged stock enemy damage fails to keep HP');
  cases.absent={before,end,entered:await enter(),events:await controls('KeyD','KeyE'),trace};
  const url=new URL(p.url());url.searchParams.delete('case');
  await p.goto(url.href,{waitUntil:'domcontentloaded'});
  const initial=await resumed();
  assert.equal(initial.hp,before.hp);assert.equal(initial.x,before.x);assert.deepEqual(initial.slab,cases.push.before.slab);
  const retried=(await hold(['KeyD'],80,door)).at(-1);
  assert.equal(retried.hp,before.hp);
  cases.retry={before:initial,end:retried,entered:await enter()};
 }
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 const record={source:'4fb7f87b39833e4f031f8124c27bf17593a215cd',viewport:[390,844],timing:'fixed stock sim steps with actual supported keyboard events',cases,external};
 fs.writeFileSync(process.argv[2]||'evidence.json',JSON.stringify(record,null,2)+'\n');
}finally{await browser.close();await host.close()}})().catch(error=>{console.error(error);process.exitCode=1});
