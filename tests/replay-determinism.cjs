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
    await page.goto(h.url+'/?scene=adventure');
    const run=code=>page.evaluate(code=>window.__test.run(code),code);
    const snapshot=await run(`(()=>{
     for(let i=0;i<6;i++)sim();
     for(const enemy of enemies.slice())defeatEnemy(enemy);
     const loot=adventure.drops.map(drop=>drop.item);
     for(const drop of adventure.drops.slice())collectDrop(drop,true);
     const i=8+95*W;
     noteFacilityCells([i],'impact','player');
     put(8,95,0);rebuild();observeFacility();
     if(!persistProfile())throw Error('Could not save replay');
     return {loot,ticks:profile.world.clock.ticks,
      inventory:profile.inventory,history:profile.world.facility.events};
    })()`);
    assert.equal(snapshot.loot.length,2,'the fixture must generate actual drops');
    assert.deepEqual(snapshot.inventory,snapshot.loot,'all generated drops were collected');
    assert.ok(snapshot.history.some(event=>event.id==='hall:frame:-1:column'&&event.kind==='damage'&&event.actor==='player'),'the replay must log actual damage');
    await page.reload();
    const restored=await run('({inventory:profile.inventory,history:profile.world.facility.events,ticks:profile.world.clock.ticks})');
    const {loot,...expected}=snapshot;
    assert.deepEqual(restored,expected,'inventory, history and world time survive reload');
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
  assert.deepEqual(moved.history,a.history,'world-tick history is independent of wall time');
  console.log('PASS QA-002: repeatable loot IDs and history, changed seed and wall-clock controls, save/reload');
 }finally{await h.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
