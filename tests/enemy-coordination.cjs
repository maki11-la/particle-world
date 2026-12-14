const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness(),page=h.page,errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 const step=n=>run('for(let i=0;i<'+n+';i++){tick++;combatStep()}');
 const roles=()=>run("enemies.map(e=>[e.kind,e.state,!!e.teamCover]).sort((a,b)=>a[0].localeCompare(b[0],'en'))");
 const timer=()=>run("enemies.find(e=>e.kind==='scout').timer");
 const prepare=()=>run(`(()=>{
  expeditionInit();p.x=132;p.y=96;p.dir=-1;playerInv=playerStun=0;
  for(const e of enemies){e.x=e.kind==='scout'?119:155;e.y=97;e.factionStance='neutral'}
 })()`);
 try{
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>0});
  await page.goto(h.url+'/?scene=adventure');
  await prepare();
  await run('enemies.reverse()');
  await step(1);
  assert.deepEqual(await roles(),[['gunner','approach',true],['scout','wind',false]],'the same leader wins independent of update order');
  assert.equal(await timer(),26,'the selected scout keeps its ordinary windup');
  const mark=await run(`(()=>{
   cam=0;g.clearRect(0,0,V,H);drawEnemies();
   const e=enemies.find(e=>e.kind==='gunner');
   return [...g.getImageData(e.x-7,e.y+3,1,1).data];
  })()`);
  assert.deepEqual(mark,[167,235,224,255],'support role has a visible marker distinct from an attack tell');
  await step(6);
  assert.equal(await run("enemies.find(e=>e.kind==='gunner').x>155"),true,'support moves into spacing, rather than stacking on the attacker');
  const before=await run('battle.hp');
  await step((await timer())-4);
  await page.keyboard.press('Shift');
  await step(4);
  assert.equal(await run('battle.hp'),before,'the player can still parry the original attack');
  assert.ok(await run('counterActive()'));
  await step(1);
  assert.deepEqual(await roles(),[['gunner','wind',false],['scout','stun',false]],'interrupting the leader releases the supporter');
  assert.equal(await run("enemies.find(e=>e.kind==='gunner').timer"),35,'the second enemy keeps its ordinary shot');

  await prepare();await step(1);await step((await timer())+1);
  assert.deepEqual(await roles(),[['gunner','wind',false],['scout','recover',false]],
   'the partner takes over after a normal attack too');
  await prepare();
  await run("enemies.find(e=>e.kind==='scout').teamAttackAt=0");
  await step(1);
  assert.deepEqual(await roles(),[['gunner','wind',false],['scout','approach',true]],'a ready teammate that has not attacked gets the next turn');

  await prepare();
  await run("for(let y=88;y<112;y++)put(164,y,2);rebuild()");
  await step(12);
  assert.deepEqual(await roles(),[['gunner','approach',true],['scout','wind',false]]);
  assert.ok(await run("enemies.find(e=>e.kind==='gunner').x<=156"),'support cannot back through a solid wall');
  await run("for(let y=88;y<112;y++)put(164,y,0);rebuild()");

  await prepare();
  await run("for(let y=88;y<112;y++)put(127,y,2);rebuild()");
  await step(1);
  assert.deepEqual(await roles(),[['gunner','wind',false],['scout','approach',false]],
   'a wall occludes the scout without imposing a team wait on the visible gunner');
  await run("for(let y=88;y<112;y++)put(127,y,0);rebuild()");

  await prepare();
  await run("enemies=enemies.filter(e=>e.kind==='scout')");
  await step(1);
  assert.deepEqual(await roles(),[['scout','wind',false]],'a solo enemy attacks on its old timing');
  assert.equal(await timer(),26);

  await prepare();await step(1);
  const xp=await run('profile.xp');
  await run("const defeated=enemies.find(e=>e.kind==='scout');actorImpactDamage(defeated,999);actorImpactDamage(defeated,999)");
  await step(1);
  assert.deepEqual(await roles(),[['gunner','wind',false],['scout','dead',false]],'a ragdoll cannot hold a surviving teammate');
  assert.deepEqual(await run('[profile.xp,adventure.drops.length]'),[xp+1,1]);
  await page.reload();
  assert.deepEqual(await roles(),[['gunner','approach',false]],'checkpoint preserves dead identity and does not save role state');
  assert.deepEqual(await run('[profile.xp,adventure.drops.length]'),[xp+1,1]);

  await prepare();
  await step(1);
  await run("enemies.find(e=>e.kind==='scout').timer=200");
  await step(53);
  assert.deepEqual(await roles(),[['gunner','approach',true],['scout','wind',false]]);
  await step(1);
  assert.deepEqual(await roles(),[['gunner','wind',false],['scout','wind',false]],'cover wait is bounded even if a committed attack stalls');

  for(const kind of ['elite','boss']){
   await prepare();
   await run("const special=enemies.find(e=>e.kind==='gunner');special.kind="+JSON.stringify(kind)+";special.state='wind';special.timer=30");
   await step(1);
   assert.deepEqual(await roles(),[[kind,'wind',false],['scout','wind',false]],'ordinary AI does not coordinate with '+kind);
  }
  await prepare();
  await run('adventure=null');await step(1);
  assert.deepEqual(await roles(),[['gunner','wind',false],['scout','wind',false]],'classic combat uses its prior solo AI for each unit');
  assert.deepEqual(errors,[]);
  console.log('PASS CBT-007: actual hall pair, support movement/marker, handoff and parry, legacy solo/dead/occluded, timeout, excluded special actors and save identity');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
