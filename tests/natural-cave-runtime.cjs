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
  for(const seed of [42,456]){
   await boot(seed,'natural');
   const result=await run(`(()=>{p.x=1221;p.y=96;vy=xrem=yrem=0;
    const path=WorldStream.naturalPlan(profile.world.seed,1240,30,500,400).paths.find(q=>q.key.startsWith('surface,5>')),gate=path.points[0];
    function loc(){let s=adventure.stream;return {x:(s?.x||0)+p.x,y:(s?.y||0)+p.y,ground:grounded(),s:!!s}}
    // Use the live directional and jump controls, not streamLoad to
    // teleport. Begin at the home boundary to isolate exterior routing.
    keys.right=true;let prev=loc(),stuck=0;
    for(let i=0;i<260;i++){sim();let q=loc();if(q.x===prev.x)stuck++;else stuck=0;
      if(stuck>=4&&q.ground){expeditionJump();stuck=0}
      if(q.x>=gate.x-4||q.s&&q.y>WorldStream.naturalSurface(profile.world.seed,q.x)+12)break;prev=q}
    keys.right=false;for(let i=0;i<50;i++){sim();if(grounded())break}
    function follow(points){for(const t of points.slice(1)){
      for(let i=0;i<320;i++){const q=loc(),dx=t.x-q.x;keys.left=dx<-3;keys.right=dx>3;sim();const n=loc();
       if(Math.abs(n.x-t.x)<7&&n.y>=t.y-28)break;
       if(n.x===q.x&&n.ground&&Math.abs(dx)>8&&i%10===0)expeditionJump();}
      keys.left=keys.right=false;}}
    follow(path.points);const first=loc();
    if(profile.world.seed===456){const down=WorldStream.naturalPlan(profile.world.seed,1000,40,1000,600).paths.find(q=>q.key==='5,0>5,1');follow(down.points)}
    const deep=loc();let target=null;
    const s=adventure.stream;
    search:for(let dy=-24;dy<=24;dy++)for(let dx=-24;dx<=24;dx++)if(get(p.x+dx,p.y+dy)===2&&cellOwner(p.x+dx+(p.y+dy)*W)===0){target=[s.x+p.x+dx,s.y+p.y+dy];put(p.x+dx,p.y+dy,0);break search;}
    persistProfile();return{first,deep,target,generation:profile.world.streamGeneration,warn:saveWarning,bytes:localStorage.getItem(saveKey).length,valid:!!Expedition.readSave(localStorage.getItem(saveKey))};})()`);
   console.log('natural route',seed,result);
   assert.equal(result.generation,3);assert.ok(result.first.s&&result.first.y>165);assert.ok(!result.warn&&result.valid&&result.bytes<100000);assert.ok(result.target);
   if(seed===456)assert.ok(result.deep.y>320);
   await boot(seed,'natural');
   const restored=await run(`(()=>{const s=adventure.stream;return {generation:profile.world.streamGeneration,x:s.x+p.x,y:s.y+p.y,edited:get(${result.target[0]}-s.x,${result.target[1]}-s.y),warn:saveWarning};})()`);
   assert.deepEqual(restored,{generation:3,x:result.deep.x,y:result.deep.y,edited:0,warn:false});
  }
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),legacyKey),legacy);
  await boot(9876);assert.equal(await run('streamStart(1410,96);profile.world.streamGeneration'),3);
  assert.deepEqual(errors,[]);console.log('PASS actual natural descent, saved edit and position, separate legacy save, new default generation');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exit(1)});
