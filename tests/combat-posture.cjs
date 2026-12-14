const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');

(async()=>{
 const h=await harness(),page=h.page,errors=[];
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>0});
  await page.setViewportSize({width:390,height:844});
  await page.goto(h.url+'/?scene=adventure');
  await run(`(()=>{
   window.fixtureEnemy=(kind='guard',x=120)=>({id:100+enemies.length,kind,...enemyKinds[kind],x,y:78,
    max:300,hp:300,state:'wind',timer:30,vx:0,vy:0,remX:0,remY:0,dir:1,attackDir:1});
   window.hitFixture=(e,{kind='sword',power=10,from=0,pellet=false,owners}={})=>{
    const x=Math.round(e.x)+2,y=Math.round(e.y)+2,q={x,y,speed:1.25},old=e.hp;
    const source={v:{kind,actorPower:power,pellet},hitOwners:owners,origin:{x:x+from,y},dir:1};
    return {landed:hitEnemy(source,e,q),loss:old-e.hp};
   };
   window.stepCombat=n=>{for(let i=0;i<n;i++){tick++;combatStep()}};
   window.rasterPosture=e=>{
    cam=0;
    g.clearRect(0,0,V,H);drawEnemies();
    const top=Math.max(0,e.y-11),width=Math.max(e.w+4,Math.round(14*enemyCueScale()));
    const left=Math.round(e.x+e.w/2-width/2);
    return [...g.getImageData(left+1,top+1,width-2,2).data].filter((_,i)=>i%4!==3);
   };
   for(let x=54;x<230;x++)for(let y=65;y<109;y++)put(x,y,0);
   p.x=70;p.y=95;tick=100;
  })()`);
  const state=await run(`(()=>{
   const e=fixtureEnemy();enemies=[e];const first=hitFixture(e),wind=e.state;
   const partial=ExpeditionCombat.postureGauge(e,tick),blue=rasterPosture(e);
   hitFixture(e);hitFixture(e,{kind:'bullet'});const fourth=hitFixture(e,{kind:'axe'});
   const state=e.state,started=ExpeditionCombat.postureGauge(e,tick),until=e.postureBreakUntil;
   const amber=rasterPosture(e),bonus=hitFixture(e);
   e.x=p.x+12;e.y=p.y;const playerHP=battle.hp;
   e.vx=e.vy=0;stepCombat(53);
   const justBefore=ExpeditionCombat.postureGauge(e,tick),protectedHP=battle.hp;
   stepCombat(1);const recovered=e.state,next=hitFixture(e),grace=ExpeditionCombat.postureGauge(e,tick);
   stepCombat(48);const rebuilt=hitFixture(e),afterGrace=ExpeditionCombat.postureGauge(e,tick);
   stepCombat(160);return {first,wind,partial,blue,fourth,state,started,until,amber,bonus,playerHP,
    protectedHP,justBefore,recovered,next,grace,rebuilt,afterGrace,faded:ExpeditionCombat.postureGauge(e,tick),
    unchangedUntil:e.postureBreakUntil===until};
  })()`);
  assert.deepEqual(state.first,{landed:true,loss:10});
  assert.equal(state.wind,'wind','guard still completes its original windup if not broken');
  assert.ok(state.partial>0&&state.partial<1);
  assert.ok(state.blue.some((v,i)=>i%3===0&&v===147&&state.blue[i+1]===231&&state.blue[i+2]===239));
  assert.equal(state.fourth.loss,10,'the triggering hit does not receive the bonus');
  assert.equal(state.state,'broken');
  assert.equal(state.started,1);
  assert.ok(state.amber.some((v,i)=>i%3===0&&v===255&&state.amber[i+1]===211&&state.amber[i+2]===142));
  assert.equal(state.bonus.loss,13);
  assert.equal(state.playerHP,state.protectedHP,'cannot attack through the break');
  assert.ok(state.justBefore>0&&state.justBefore<.03);
  assert.notEqual(state.recovered,'broken');
  assert.equal(state.next.loss,10);
  assert.equal(state.grace,0,'no instant repeat break');
  assert.equal(state.rebuilt.loss,10);
  assert.ok(state.afterGrace>0);
  assert.equal(state.faded,0,'idle posture fully fades');
  assert.ok(state.unchangedUntil,'hits did not extend the break window');

  const cases=await run(`(()=>{
   let e=fixtureEnemy('shield');enemies=[e];
   const front=hitFixture(e,{from:10}),blocked=e.posture;
   const normal=hitFixture(e,{from:-4}),unblocked=e.posture-blocked;
   e=fixtureEnemy('charger');enemies=[e];tick+=3;p.x=e.x-12;p.dir=1;playerInv=playerStun=0;
   hitFixture(e);hitFixture(e);const before=e.posture,playerHP=battle.hp;
   const started=expeditionParry();hurtPlayer(e);
   const parried={started,loss:playerHP-battle.hp,state:e.state};
   const a=fixtureEnemy('scout',110),b=fixtureEnemy('scout',118);a.id=291;b.id=292;
   enemies=[a,b];hitFixture(b,{kind:'hammer'});
   armActorImpact(a,30);const body=actorBodyImpact(a,1,0,7);
   let pellet=fixtureEnemy('scout'),dedup=fixtureEnemy('scout');enemies=[pellet,dedup];
   for(let i=0;i<5;i++)hitFixture(pellet,{kind:'bullet',power:6,pellet:true});
   const owners=new Set();hitFixture(dedup,{owners});const duplicate=hitFixture(dedup,{owners});
   const early=fixtureEnemy('shield');early.hp=early.max=enemyKinds.shield.hp;enemies=[early];
   for(let i=0;i<3;i++)hitFixture(early,{kind:'hammer',power:26,from:10});
   const starterFight={hp:early.hp,state:early.state};
   return {front,normal,blocked,unblocked,before,parried,body,bodyState:b.state,pellet:pellet.posture,pelletHP:pellet.hp,duplicate,starterFight};
  })()`);
  assert.deepEqual([cases.front.loss,cases.normal.loss],[4,10]);
  assert.ok(cases.blocked>0&&cases.blocked<cases.unblocked);
  assert.equal(cases.before,36);
  assert.deepEqual(cases.parried,{started:true,loss:0,state:'broken'});
  assert.ok(cases.body);assert.equal(cases.bodyState,'broken');
  assert.equal(cases.pellet,14,'one posture pressure event for a point-blank shotgun volley');
  assert.equal(cases.pelletHP,270,'all five pellets keep their original damage');
  assert.deepEqual(cases.duplicate,{landed:false,loss:0});
  assert.deepEqual(cases.starterFight,{hp:17,state:'broken'},'standard hammer opens a meaningful follow-up against an introductory shield');

  const fresh=await run(`(()=>{
   expeditionInit();const e=enemies[0],hp=e.hp,playerHP=battle.hp;
   p.x=e.x-12;p.y=e.y;p.dir=1;e.state='wind';e.dir=-1;e.attackDir=-1;
   expeditionParry();hurtPlayer(e);
   return {kind:e.kind,loss:hp-e.hp,playerLoss:playerHP-battle.hp,state:e.state,
    stun:e.stun,vx:e.vx,vy:e.vy,pressure:ExpeditionCombat.postureGauge(e,tick),counter:counterActive()};
  })()`);
  assert.equal(fresh.kind,'scout');
  assert.ok(fresh.loss>0&&fresh.playerLoss===0&&fresh.counter);
  assert.deepEqual([fresh.state,fresh.stun,fresh.vx,fresh.vy],['stun',32,6.2,-1.6],
   'a clean counter preserves the first scout’s normal stun and launch');
  assert.ok(fresh.pressure>0&&fresh.pressure<1,'parry alone builds posture without instantly breaking');

  const rewards=await run(`(()=>{
   expeditionInit();
   const room=Expedition.map.allRooms.find(r=>r.enemies.length);expEnter(room.id);
   const e=enemies[0],spawn=e.spawnId;
   hitFixture(e,{kind:'hammer',power:5});hitFixture(e,{kind:'hammer',power:5});actorImpactDamage(e,1);
   persistProfile();const saved=JSON.parse(localStorage.getItem(saveKey));
   const reserved=saved.checkpoint.rooms.find(r=>r.id===room.id),hp=e.hp;
   const wasBroken=ExpeditionCombat.postureBroken(e,tick);
   expeditionInit(true);
   const resumed=enemies.find(x=>x.spawnId===spawn),reset=ExpeditionCombat.postureGauge(resumed,tick);
   const preservingHP=resumed.hp===hp;
   const before={cleared:battle.cleared,xp:profile.xp,drop:adventure.drops.length};
   actorImpactDamage(resumed,999);
   actorImpactDamage(resumed,999);
   hitFixture(resumed);
   const result={cleared:battle.cleared-before.cleared,xp:profile.xp-before.xp,drop:adventure.drops.length-before.drop,
    checkpointHP:reserved.hp[e.spawnIndex],reset,preservingHP,wasBroken,hp};
   combatInit();
   const demo=enemies[0];demo.hp=200;hitFixture(demo,{kind:'hammer'});hitFixture(demo,{kind:'hammer'});actorImpactDamage(demo,5);
   result.classic={state:demo.state,posture:ExpeditionCombat.postureGauge(demo,tick),hp:demo.hp};
   return result;
  })()`);
  assert.ok(rewards.wasBroken);assert.equal(rewards.checkpointHP,rewards.hp);
  assert.ok(rewards.preservingHP);assert.equal(rewards.reset,0);
  assert.deepEqual([rewards.cleared,rewards.xp,rewards.drop],[1,1,1],'defeat, XP and loot are awarded once');
  assert.deepEqual(rewards.classic,{state:'stun',posture:0,hp:175},'classic combat stays unchanged');
  assert.deepEqual(errors,[]);
  console.log('PASS CBT-004: expedition posture, pressure sources, safe recovery, gauge, checkpoint and single reward');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
