const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
const M=require('../expedition.js');
const factory=M.map.allRooms.find(r=>r.id==='factory');
assert.deepEqual(factory.enemies,[['boss',192,'factory.east']]);
assert.equal(M.map.rooms.some(r=>r.enemies.some(([kind])=>kind==='boss')),false);
const legacy=M.fresh();
legacy.checkpoint={room:'factory',hp:82,rooms:[{id:'factory',hp:[47],drops:[],wall:[]}]};
const cleared=structuredClone(legacy);cleared.checkpoint.rooms[0].hp=[0];
assert.deepEqual(M.readSave(JSON.stringify(legacy)).checkpoint.rooms[0].spawnIds,['factory.east']);

(async()=>{
 const h=await harness(),page=h.page,errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 const press=code=>page.keyboard.press(code);
 const place=(x,dir=1)=>run("p.x=expRoomBase()+"+x+";p.y=96;p.dir="+dir+";vy=0;refreshExpeditionContext()");
 const step=n=>run('for(let i=0;i<'+n+';i++){tick++;combatStep()}');
 const sim=n=>run('for(let i=0;i<'+n+';i++)sim()');
 const timer=()=>run('enemies[0].timer');
 const playerHP=()=>run('battle.hp');
 const shape=()=>run("[ExpeditionCombat.bossPhase(enemies[0]),enemies[0].state,enemies[0].bossAttack,ExpeditionCombat.attackTell(enemies[0]).glyph,enemyAttackBox(enemies[0]).h]");
 const fresh=async()=>{
  await run("expeditionInit();expEnter('factory');playerInv=0;playerStun=0");
  await place(172);
 };
 const sample=()=>run(`(()=>{
  cam=expRoomBase();g.clearRect(0,0,V,H);drawEnemies();
  const box=enemyAttackBox(enemies[0]);
  return [...g.getImageData(Math.floor(box.x-cam)+2,box.y,1,1).data];
 })()`);
 try{
  await page.addInitScript(save=>{
   window.requestAnimationFrame=()=>0;
   if(!localStorage.getItem('particle-world-expedition-v1'))
    localStorage.setItem('particle-world-expedition-v1',JSON.stringify(save));
  },legacy);
  await page.goto(h.url+'/?scene=adventure');
  assert.deepEqual(await run("[adventure.room,enemies[0].spawnId,enemies[0].hp,enemies[0].w,enemies[0].h,battle.hp,ExpeditionCombat.bossPhase(enemies[0])]"),
   ['factory','factory.east',47,22,28,82,2],'old guard HP becomes the boss HP without resetting the slot');
  await run("window.removeEventListener('pagehide',persistProfile);adventure=null");
  await page.evaluate(save=>localStorage.setItem('particle-world-expedition-v1',JSON.stringify(save)),cleared);
  await page.reload();
  assert.deepEqual(await run("[adventure.room,enemies.length,adventure.states.get('factory').cleared,adventure.rewarded.size,expAllClear()]"),
   ['factory',0,true,1,false],'the formerly cleared factory does not spawn a fresh boss');

  await run('expeditionInit()');await place(73);await press('KeyE');
  assert.equal(await run('adventure.room'),'workshop');
  await place(282);await press('KeyE');
  assert.equal(await run('adventure.room'),'factory');
  assert.equal(await run("enemies[0].x-expRoomBase()"),192,'boss uses its normal arena spawn');
  await place(172);await step(1);
  assert.deepEqual(await shape(),[1,'wind','sweep','bossSweep',20]);
  assert.ok(await timer()>=40);
  await run('tick=15;expeditionStep()');
  assert.match(await page.locator('#objective').textContent(),/組立重機.*なぎ払い/);
  assert.deepEqual(await sample(),[255,170,104,255],'sweep draws the actual one-sided attack box');
  const beforeShot=await run('enemies[0].hp');
  await press('KeyG');await sim(5);
  const afterShot=await run('enemies[0].hp');
  assert.ok(afterShot<beforeShot&&afterShot>63,'normal gunblade input really deals damage');
  assert.deepEqual(await shape(),[1,'wind','sweep','bossSweep',20],'a light shot builds posture but cannot cancel the sweep');
  const protectedHP=await playerHP();
  await place(219,-1);await step(await timer());
  assert.equal(await playerHP(),protectedHP,'sweep does not track the player behind the boss');

  // Exact threshold, independent of weapon rolls and prior saved HP.
  await run('actorImpactDamage(enemies[0],enemies[0].hp-64)');
  assert.equal(await run('ExpeditionCombat.bossPhase(enemies[0])'),1);
  await run('actorImpactDamage(enemies[0],1)');
  assert.deepEqual(await run('enemies.map(e=>[e.hp,ExpeditionCombat.bossPhase(e)])'),[[63,2]]);
  await place(173);await step((await timer())+1);
  assert.deepEqual(await shape(),[2,'wind','stomp','bossStomp',7]);
  assert.deepEqual(await sample(),[108,219,180,255],'stomp draws its distinct low strips');
  const untouched=await playerHP();
  await step((await timer())-4);await press('Space');await sim(4);
  assert.equal(await playerHP(),untouched,'normal jump avoids the stomp');
  assert.deepEqual(await shape(),[2,'recover','stomp','bossStomp',7]);
  await place(173);await step((await timer())+1);
  assert.deepEqual(await shape(),[2,'wind','sweep','bossSweep',20],'phase two alternates and still telegraphs the sweep');

  await fresh();
  await run('enemies[0].hp=60');
  await step(1);await place(219,-1);
  const stompidle=await playerHP();
  await step(await timer());
  assert.ok(await playerHP()<stompidle,'the grounded stomp reaches either side');
  assert.equal(await run('enemies[0].attackDir'),1,'right-side knockback points away');

  await fresh();await run('enemies[0].hp=60');await step(1);
  // Build low cover after the attack starts. A visible windup never
  // guarantees damage through newly occupied terrain.
  await run("for(let y=103;y<112;y++)put(expRoomBase()+184,y,2);rebuild()");
  const sheltered=await playerHP();
  await step(await timer());
  assert.equal(await playerHP(),sheltered,'terrain blocks the low stomp');

  await fresh();await place(25);await step(100);
  assert.ok(await run('enemies[0].x-expRoomBase()>=174'),'patrol stays away from the workshop return door');

  await fresh();await step(1);await step((await timer())-4);
  const parryHP=await playerHP();
  await press('Shift');await step(4);
  assert.ok(await run("!!adventure.counterFX&&enemies[0].state==='stun'"));
  assert.equal(await playerHP(),parryHP,'the standard timed parry cancels the boss hit');

  await fresh();await step(1);
  const hits=await run(`(()=>{
   const e=enemies[0],pBefore=battle.hp;
   const hit=()=>hitEnemy({v:{kind:'sword',actorPower:5},origin:{x:e.x-3,y:e.y+6},dir:1,hitOwners:new Set()},
    e,{x:e.x+2,y:e.y+6,speed:1.25,ux:1,uy:0});
   const landed=hit(),wind=e.state;for(let i=0;i<3;i++)hit();
   for(let i=0;i<49;i++){tick++;combatStep();}
   return [landed,wind,e.state,e.attackFlash,battle.hp===pBefore,e.hp>0];
  })()`);
  assert.deepEqual(hits,[true,'wind','broken',0,true,true],'ordinary attacks can legally break posture without triggering the stored sweep');

  await fresh();await step(1);await step((await timer())-1);
  await place(25);await press('KeyE');
  assert.equal(await run('adventure.room'),'workshop','the west door remains usable with a live boss');
  await press('KeyE');
  assert.deepEqual(await run("[adventure.room,enemies[0].state,enemies[0].timer]"),['factory','approach',0],'no pending attack follows the player through a door');
  await place(270);await press('KeyE');assert.equal(await run('adventure.room'),'lab');
  await press('KeyE');assert.equal(await run('adventure.room'),'factory');
  const beforeXP=await run('profile.xp');
  await run('actorImpactDamage(enemies[0],999);actorImpactDamage(enemies[0],999);expeditionStep();persistProfile()');
  assert.deepEqual(await run("[profile.xp,adventure.drops.length,adventure.states.get('factory').cleared,expAllClear()]"),[beforeXP+1,1,true,false]);
  await page.reload();
  assert.deepEqual(await run('[adventure.room,enemies.length,adventure.drops.length,adventure.rewarded.size,profile.xp]'),
   ['factory',0,1,1,beforeXP+1],'one loot drop and XP, no new reward on reload');
  assert.deepEqual(errors,[]);
  console.log('PASS CBT-010: large optional boss, real attack/jump/parry, phase threshold and patterns, legal break, both exit routes, legacy live/cleared saves and a single reward');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
