const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;Math.random=()=>.4});
  const run=s=>page.evaluate(s=>window.__test.run(s),s);
  await page.goto(h.url+'/?scene=adventure&seed=456&terrain=city');
  await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'));
  const result=await run(`(()=>{const s=adventure.stream,b=WorldCity.plans(profile.world.seed,1240,2600)[0].buildings[0],en=WorldCity.envelope(b),mirror=WorldCity.isMirrored(profile.world.seed,b);
   const wx=mirror?b.x+b.w-en.landing-11:b.x+en.landing+10,wy=b.floor-b.rise,m=get(wx-s.x,wy-s.y);
   const nx=wx+1,nm=get(nx-s.x,wy-s.y);
   const before=[cityFixedAt(s,wx,wy,m),cityFixedAt(s,nx,wy,nm)];
   put(wx-s.x,wy-s.y,0);
   const cut=[cityFixedAt(s,wx,wy,m),cityFixedAt(s,nx,wy,nm)];
   streamRecord(s);streamLoad(s,3500,96);
   const outside=wx<s.x||wx>=s.x+W;
   const parked=[cityFixedAt(s,wx,wy,m),cityFixedAt(s,nx,wy,nm)];
   streamRecord(s);streamLoad(s,wx,wy);const returned=[cityFixedAt(s,wx,wy,m),cityFixedAt(s,nx,wy,nm)];
   persistProfile();return{wx,wy,m,nx,nm,before,cut,outside,parked,returned}
  })()`);
  assert.ok(result.m&&result.nm&&result.outside);
  assert.deepEqual(result.before,[true,true]);assert.deepEqual(result.cut,[false,true]);
  assert.deepEqual(result.parked,[false,true]);assert.deepEqual(result.returned,[false,true]);
  await page.reload();await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'));
  const after=await run(`[cityFixedAt(adventure.stream,${result.wx},${result.wy},${result.m}),cityFixedAt(adventure.stream,${result.nx},${result.wy},${result.nm})]`);
  assert.deepEqual(after,[false,true]);assert.deepEqual(errors,[]);
  console.log('PASS city backdrop support lookup remains exact across unloaded/resident/reload',result);
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exit(1)});
