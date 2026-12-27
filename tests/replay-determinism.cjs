const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness();
 try {
  async function replay(seed,time){
   const context=await h.browser.newContext();
   try{
    // Inject only in the test browser. Manual simulation keeps render timing
    // from deciding how many world ticks have passed before each command.
    await context.addInitScript(({seed,time})=>{
     let state=seed>>>0;
     Math.random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
     Date.now=()=>time;
     window.requestAnimationFrame=()=>0;
    },{seed,time});
    const page=await context.newPage(),errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(h.url+'/?scene=adventure&terrain=classic&seed=10');
    const run=code=>page.evaluate(code=>window.__test.run(code),code);
    const snapshot=await run(`(()=>{
     for(let i=0;i<6;i++)sim();
     for(const enemy of enemies.slice())defeatEnemy(enemy);
     const loot=adventure.drops.map(drop=>drop.item);
     for(const drop of adventure.drops.slice())collectDrop(drop,true);
     const i=a.findIndex((m,i)=>m===2&&i%W>4&&i%W<100);
     if(i<0)throw Error('No solid fixture cell');
     put(i%W,Math.floor(i/W),0);rebuild();
     if(!persistProfile())throw Error('Could not save replay');
     return {loot,inventory:profile.inventory,terrain:profile.world.terrain,cell:i};
    })()`);
    assert.equal(snapshot.loot.length,1,'the fixture must generate actual drops');
    assert.deepEqual(snapshot.inventory,snapshot.loot,'all generated drops were collected');
    assert.ok(snapshot.terrain,'actual terrain edit persisted');
    await page.reload();
    const restored=await run('({inventory:profile.inventory,terrain:profile.world.terrain})');
    const {loot,cell,...expected}=snapshot;
    assert.equal(await run('a['+cell+']'),0,'changed terrain restored');
    assert.deepEqual(restored,expected,'inventory and terrain survive reload');
    assert.deepEqual(errors,[]);
    return snapshot;
   }finally{await context.close();}
  }
  const time=1700000000000,seed=1;
  const a=await replay(seed,time);
  assert.deepEqual(await replay(seed,time),a,'same seed, clock and operations must reproduce exact saved state');
  const mechanics=loot=>loot.map(({id,...item})=>item);
  assert.notDeepEqual(mechanics((await replay(0xdeadbeef,time)).loot),mechanics(a.loot),'changing the seed changes loot content');
  const moved=await replay(seed,time+1000);
  assert.deepEqual(mechanics(moved.loot),mechanics(a.loot),'changing only the wall clock preserves loot content');
  assert.notDeepEqual(moved.loot.map(i=>i.id),a.loot.map(i=>i.id),'item IDs follow the injected wall clock');
  assert.deepEqual(moved.terrain,a.terrain,'terrain edit is independent of wall time');
  console.log('PASS QA-002: repeatable loot IDs and terrain, changed seed and wall-clock controls, save/reload');
 }finally{await h.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
