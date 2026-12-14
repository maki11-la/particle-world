const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
const M=require('../expedition.js');
const ruin=M.map.allRooms.find(r=>r.id==='ruin');
assert.deepEqual(ruin.enemies,[['elite',213,'ruin.east']]);
assert.equal(M.map.rooms.some(room=>room.enemies.some(([kind])=>kind==='elite')),false);
const legacy=M.fresh();
legacy.checkpoint={room:'ruin',hp:83,rooms:[{id:'ruin',hp:[11],drops:[],wall:[]}]};
delete legacy.world.serviceRoute;
delete legacy.world.runEvent;
assert.deepEqual(M.readSave(JSON.stringify(legacy)).checkpoint.rooms[0].spawnIds,['ruin.east']);
const deadOld=structuredClone(legacy);
deadOld.checkpoint.rooms[0].hp=[0];
assert.deepEqual(M.readSave(JSON.stringify(deadOld)).checkpoint.rooms[0].hp,[0]);
(async()=>{
 const h=await harness(),page=h.page,errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 const step=n=>run('for(let i=0;i<'+n+';i++){tick++;combatStep()}');
 const place=(x,dir=-1)=>run("p.x=expRoomBase()+"+x+";p.y=96;p.dir="+dir+";vy=0");
 const prepare=async(eX=213,pX=232)=>{
  await run("expeditionInit();expEnter('ruin');enemies[0].x=expRoomBase()+"+eX+";enemies[0].y=97;playerInv=0;playerStun=0");
  await place(pX,pX<eX?1:-1);
 };
 const wind=()=>run("[enemies[0].state,enemies[0].usePulse,enemyAttackBox(enemies[0]).h,ExpeditionCombat.attackTell(enemies[0]).glyph]");
 const timer=()=>run('enemies[0].timer');
 const hp=()=>run('battle.hp');
 const refreshObjective=()=>run('tick+=(15-tick%15)%15;expeditionStep()');
 const objective=()=>page.locator('#objective').textContent();
 try{
  await page.addInitScript(save=>{
   window.requestAnimationFrame=()=>0;
   if(!localStorage.getItem('particle-world-expedition-v1'))
    localStorage.setItem('particle-world-expedition-v1',JSON.stringify(save));
  },legacy);
  await page.goto(h.url+'/?scene=adventure');
  assert.deepEqual(await run("[adventure.room,enemies[0].kind,enemies[0].spawnId,enemies[0].hp,battle.hp,expAllClear()]"),
   ['ruin','elite','ruin.east',11,83,false],'old scout checkpoint resumes with its exact HP, slot and battle state');

  await prepare();
  await run("profile.world.runEvent={id:'records',claimed:false}");
  assert.equal(await run('nearbyExpeditionEncounter()?.id'),'records','stand by the real optional encounter');
  await refreshObjective();
  assert.match(await objective(),/瓦礫の調査記録.*先に警備装置を停止/);
  await step(1);
  assert.deepEqual(await wind(),['wind',true,6,'pulse']);
  assert.ok(await timer()>=39,'large windup window before the special');
  const startHP=await hp();
  await refreshObjective();
  assert.match(await objective(),/エリート.*衝撃波.*跳ぶ/,'live hazard takes precedence over records guidance');
  await page.keyboard.press('KeyE');
  assert.deepEqual(await run('[profile.world.runEvent.claimed,adventure.room]'),[false,'ruin'],
   'guarded records interaction remains available but cannot be claimed mid-fight');
  assert.match(await run('battle.notice'),/先に区画の警備装置を停止/);
  assert.match(await objective(),/エリート.*衝撃波.*跳ぶ/);
  const hue=await run(`(()=>{
   cam=expRoomBase();g.clearRect(0,0,V,H);
   drawEnemies();
   const z=enemyAttackBox(enemies[0]);
   return Array.from(g.getImageData(Math.ceil(z.x-cam)+2,z.y,1,1).data);
  })()`);
  assert.deepEqual(hue,[204,144,255,255],'the low strip is visibly telegraphed');
  await step((await timer())-1);assert.equal(await hp(),startHP,'no damage before the windup ends');
  await step(1);assert.ok(await hp()<startHP,'waiting inside the low strip takes damage once');
  assert.deepEqual(await wind(),['recover',true,6,'pulse']);
  const afterHit=await hp();
  await step(16);assert.equal(await hp(),afterHit,'no tick-by-tick lingering damage');
  await refreshObjective();
  assert.match(await objective(),/瓦礫の調査記録.*先に警備装置を停止/,'records guidance returns during recovery');

  await prepare(224,240);
  await step(1);
  await place(208,1);
  const backHP=await hp();
  await step(await timer());
  assert.ok(await hp()<backHP,'the marked pulse really covers both sides');
  assert.equal(await run('enemies[0].attackDir'),-1,'damage knockback follows the struck side');

  await prepare();await step(1);
  const safeHP=await hp();
  await step((await timer())-4);
  await page.keyboard.press('Space');
  await run('for(let i=0;i<4;i++)sim()');
  assert.deepEqual(await wind(),['recover',true,6,'pulse']);
  assert.equal(await hp(),safeHP,'normal jump clears the low pulse');

  await prepare();await step(1);
  await run("for(let y=103;y<112;y++)put(expRoomBase()+227,y,2);rebuild()");
  const blockedHP=await hp();
  await step(await timer());
  assert.equal(await hp(),blockedHP,'solid terrain in the strike line blocks the pulse');
  await run("for(let y=103;y<112;y++)put(expRoomBase()+227,y,0);rebuild()");

  await prepare();await step(1);
  await step((await timer())-3);
  const parryHP=await hp();
  await page.keyboard.press('Shift');
  await step(3);
  assert.ok(await run("!!adventure.counterFX&&enemies[0].state==='stun'&&enemies[0].hp<enemies[0].max"));
  assert.equal(await hp(),parryHP,'existing parry counters the elite, with no special player rule');

  await prepare();await step(1);await step((await timer())-1);
  const interruptHP=await hp();
  assert.equal(await run(`(()=>{
   const e=enemies[0],s={v:{kind:'fist',actorPower:5},origin:{x:e.x+14,y:e.y+4},dir:-1,hitOwners:new Set()};
   return hitEnemy(s,e,{x:e.x+2,y:e.y+4,speed:2,ux:-1,uy:0})&&e.state==='stun'&&e.hp>0;
  })()`),true,'normal damage interrupts the windup without needing a kill');
  await step(2);assert.equal(await hp(),interruptHP);

  await prepare();await step(1);await step((await timer())-1);
  const broken=await run(`(()=>{
   const e=enemies[0],before=battle.hp;
   addEnemyPressure(e,42);
   const holdSwing=swingSound,holdFracture=fractureSound;let sounds=0;
   swingSound=fractureSound=()=>{sounds++};
   try{for(let i=0;i<20;i++){tick++;combatStep()}}
   finally{swingSound=holdSwing;fractureSound=holdFracture}
   return [e.state,e.usePulse,e.attackFlash,battle.hp===before,sounds];
  })()`);
  assert.deepEqual(broken,['broken',false,0,true,0],'posture break cancels a charging pulse without damage, flashes or sounds');

  await prepare();await step(1);
  const firstX=await run('enemies[0].x');
  await place(274);const retreatHP=await hp();await step(await timer());
  assert.equal(await hp(),retreatHP,'retreat beyond the telegraphed strip is safe');
  assert.equal(await run('enemies[0].x'),firstX,'a charged pulse does not chase during windup');
  await place(220);await step((await timer())+1);
  assert.deepEqual(await wind(),['wind',false,14,'slash'],'ordinary swipe while the special recharges');

  await prepare();await step(1);await step((await timer())-1);
  await place(265);await page.keyboard.press('KeyE');
  assert.equal(await run('adventure.room'),'trial');
  assert.deepEqual(await run('adventure.states.get("ruin").enemies.map(e=>[e.state,e.usePulse])'),[['approach',false]]);
  await page.keyboard.press('KeyE');
  assert.equal(await run('adventure.room'),'ruin');

  const before=await run('[profile.xp,profile.level,adventure.drops.length]');
  await run(`(()=>{
   const e=enemies[0],s={v:{kind:'hammer',name:'Test',actorPower:60},origin:{x:e.x+14,y:e.y+4},dir:-1,hitOwners:new Set()};
   if(!hitEnemy(s,e,{x:e.x+2,y:e.y+4,speed:2,ux:-1,uy:0}))throw Error('elite must take a real legal hit');
   expeditionStep();persistProfile();
  })()`);
  assert.deepEqual(await run('[profile.xp,profile.level,adventure.drops.length]'),[before[0]+1,before[1],before[2]+1]);
  assert.equal(await run('adventure.states.get("ruin").cleared'),true);
  await place(232);
  await refreshObjective();
  assert.match(await objective(),/瓦礫の調査記録.*「周囲を調べる」で調査記録を回収/,
   'defeating the elite restores the unlocked encounter guidance');
  await page.reload();
  assert.deepEqual(await run('[adventure.room,enemies.length,adventure.drops.length,adventure.rewarded.size,expAllClear(),profile.xp]'),
   ['ruin',0,1,1,false,before[0]+1],'defeated elite never respawns or rewards twice on resume');
  assert.deepEqual(errors,[]);
  console.log('PASS CBT-009: stable legacy slot, rendered low pulse, proper timing, jump/terrain/retreat/parry counterplay, fallback attack and single reward');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
