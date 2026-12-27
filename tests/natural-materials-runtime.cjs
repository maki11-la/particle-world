const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;Math.random=()=>.4});
  const run=s=>page.evaluate(s=>window.__test.run(s),s);
  async function boot(seed,mode=''){await page.goto(h.url+'/?scene=adventure&seed='+seed+'&terrain='+(mode||'classic'));await page.waitForFunction(()=>window.__test?.run('!!adventure'));}
  // The original slot still runs its original generator. Keep its bytes
  // while testing a separate natural world with exactly the same seed.
  await boot(456,'legacy');
  await run(`streamStart(1410,96);persistProfile();0`);
  assert.equal(await run('profile.world.streamGeneration'),1);
  const legacyKey='particle-world-expedition-v2-seed-456',legacy=await page.evaluate(k=>localStorage.getItem(k),legacyKey);
  const routeParity=new Map();
  for(const mode of ['natural','materials'])for(const seed of [42,456]){
   await boot(seed,mode);
   if(mode==='natural')await run('profile.world.streamGeneration=2;expeditionInit();0');
   const result=await run(`(()=>{p.x=1221;p.y=96;vy=xrem=yrem=0;
    const timing=[],loose=[],solids=[];function step(){const t=performance.now();sim();timing.push(performance.now()-t);if(timing.length%20===0){let n=0,k=0;for(let i=0;i<N;i++){if(cellOwner(i)===-1)n++;if(cellMaterial(i))k++}loose.push(n);solids.push(k)}}
    const path=WorldStream.naturalPlan(profile.world.seed,1240,30,500,400).paths.find(q=>q.key.startsWith('surface,5>')),gate=path.points[0];
    function loc(){let s=adventure.stream;return {x:(s?.x||0)+p.x,y:(s?.y||0)+p.y,ground:grounded(),s:!!s}}
    // Use the live directional and jump controls, not streamLoad to
    // teleport. Begin at the home boundary to isolate exterior routing.
    keys.right=true;let prev=loc(),stuck=0;
    for(let i=0;i<260;i++){step();let q=loc();if(q.x===prev.x)stuck++;else stuck=0;
      if(stuck>=4&&q.ground){expeditionJump();stuck=0}
      if(q.x>=gate.x-4||q.s&&q.y>WorldStream.naturalSurface(profile.world.seed,q.x)+12)break;prev=q}
    keys.right=false;for(let i=0;i<50;i++){step();if(grounded())break}
    function follow(points){for(const t of points.slice(1)){
      for(let i=0;i<320;i++){const q=loc(),dx=t.x-q.x;keys.left=dx<-3;keys.right=dx>3;step();const n=loc();
       if(Math.abs(n.x-t.x)<7&&n.y>=t.y-28)break;
       if(n.x===q.x&&n.ground&&Math.abs(dx)>8&&i%10===0)expeditionJump();}
      keys.left=keys.right=false;}}
    follow(path.points);const first=loc();
    if(profile.world.seed===456){const down=WorldStream.naturalPlan(profile.world.seed,1000,40,1000,600).paths.find(q=>q.key==='5,0>5,1');follow(down.points)}
    const deep=loc();let target=null,material=null;
    const s=adventure.stream;
    search:for(let dy=-50;dy<=50;dy++)for(let dx=-50;dx<=50;dx++){
      const x=p.x+dx,y=p.y+dy;if(!inside(x,y))continue;
      const m=get(x,y);if(m&&([1,3,6,11].includes(m)=== (s.generation===3))&&cellOwner(x+y*W)===0){target=[s.x+x,s.y+y];material=m;put(x,y,0);break search;}
    }
    persistProfile();const n=timing.length;timing.sort((a,b)=>a-b);return{measure:{ticks:n,p50:timing[n>>1],p95:timing[Math.floor(n*.95)],max:timing[n-1],maxLoose:Math.max(0,...loose),loose,solids},first,deep,target,material,generation:profile.world.streamGeneration,warn:saveWarning,bytes:localStorage.getItem(saveKey).length,valid:!!Expedition.readSave(localStorage.getItem(saveKey))};})()`);
   console.log('natural route',mode,seed,result);
   assert.equal(result.generation,mode==='natural'?2:3);assert.ok(result.first.s&&result.first.y>165);assert.ok(!result.warn&&result.valid&&result.bytes<100000);assert.ok(result.target);
   if(seed===456)assert.ok(result.deep.y>320);
   assert.equal(result.measure.maxLoose,0,'generated undisturbed terrain creates no loose particles');
   if(mode==='natural'){routeParity.set(seed,result)}else{
    const before=routeParity.get(seed);
    // Generation 3 now adds real trees and rooted branches; their
    // deliberate new solids must not change this entrance/descent route.
    // The underlying raw cave raster and vegetation support/boundaries
    // have their own exact checks (natural-materials + vegetation).
    assert.deepEqual([result.first,result.deep],[before.first,before.deep],'same cave traversal endpoints');
    assert.ok(result.measure.ticks<=before.measure.ticks+20,'no material regression in route time after intentional vegetation');
    assert.ok([1,3,6,11].includes(result.material),'edit newly available non-stone cell');
   }
   await boot(seed,mode);
   const restored=await run(`(()=>{const s=adventure.stream;return {generation:profile.world.streamGeneration,x:s.x+p.x,y:s.y+p.y,edited:get(${result.target[0]}-s.x,${result.target[1]}-s.y),warn:saveWarning};})()`);
   assert.deepEqual(restored,{generation:mode==='natural'?2:3,x:result.deep.x,y:result.deep.y,edited:0,warn:false});
  }
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),legacyKey),legacy);
  await boot(9876);assert.equal(await run('streamStart(1410,96);profile.world.streamGeneration'),3);
  assert.deepEqual(errors,[]);console.log('PASS actual natural descent, saved edit and position, non-stone edits and route parity, no idle loose particles');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exit(1)});
