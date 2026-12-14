const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');

(async()=>{
 const h=await harness(),page=h.page,errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 try{
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;Math.random=()=>.4});
  await page.setViewportSize({width:390,height:844});
  await page.goto(h.url+'/?scene=adventure');
  await run(`(()=>{
   expeditionInit();expEnter('workshop');let base=expRoomBase(),e=enemies.find(e=>e.kind==='charger');
   for(let x=base+60;x<base+175;x++)for(let y=76;y<112;y++)put(x,y,0);
   rebuild();
   e.x=base+112;e.y=97;e.factionStance='neutral';
   p.x=base+146;p.y=96;playerInv=playerStun=0;
   window.stepParts=n=>{for(let i=0;i<n;i++){tick++;combatStep()}};
   window.pelletPart=(e,offset)=>{
    const y=e.y+offset,x=e.x-20,source={x,y},tip={x:x+1,y};
    dispatchProjectile(projectileSpecs.pellet,source,tip,1,0);
   };
   window.readDrive=e=>{
    cam=expRoomBase();g.clearRect(0,0,V,H);drawEnemies();
    return Array.from(g.getImageData(e.x-cam+3,e.y+e.h-3,1,1).data);
   };
  })()`);

  const intact=await run(`(()=>{
   const e=enemies[0],leg=readDrive(e);
   stepParts(1);const wind=e.state,reach=enemyAttackBox(e).w,tell=ExpeditionCombat.attackTell(e).glyph;
   stepParts(e.timer);return {wind,reach,tell,leg,charge:e.state};
  })()`);
  assert.deepEqual(intact,{wind:'wind',reach:44,tell:'charge',leg:[255,219,149,255],charge:'charge'});

  const damage=await run(`(()=>{
   const e=enemies[0],hp=e.hp;
   pelletPart(e,4);const torso={hp:e.hp,drive:e.driveDamage||0};
   pelletPart(e,11);const scuffed={hp:e.hp,drive:e.driveDamage,leg:readDrive(e),broken:ExpeditionCombat.driveBroken(e)};
   pelletPart(e,11);pelletPart(e,11);
   const broken={hp:e.hp,drive:e.driveDamage,leg:readDrive(e),broken:ExpeditionCombat.driveBroken(e),attackFlash:e.attackFlash};
   pelletPart(e,11);
   return {hp,torso,scuffed,broken,after:e.hp,notices:feel.notices.filter(n=>n.text.includes('脚部破壊')).length};
  })()`);
  assert.equal(damage.hp,43);
  assert.deepEqual(damage.torso,{hp:36,drive:0},'normal torso damage does not touch the part');
  assert.deepEqual(damage.scuffed,{hp:29,drive:7,leg:[255,172,101,255],broken:false});
  assert.deepEqual(damage.broken,{hp:15,drive:18,leg:[75,57,64,255],broken:true,attackFlash:0});
  assert.equal(damage.after,8,'hits after break still use the original HP formula');
  assert.equal(damage.notices,1,'one break notice, no repeats');

  const actions=await run(`(()=>{
   const e=enemies[0];p.x=e.x+49;
   stepParts(35);const far=e.state;
   p.x=e.x+e.w+2;playerInv=playerStun=0;
   stepParts(1);const wind=e.state,box=enemyAttackBox(e),tell=ExpeditionCombat.attackTell(e).glyph,hp=battle.hp;
   stepParts(e.timer);
   return {far,wind,reach:box.w,tell,done:e.state,loss:hp-battle.hp};
  })()`);
  assert.deepEqual(actions,{far:'approach',wind:'wind',reach:18,tell:'slash',done:'recover',loss:16},
   'damaged enemy walks into melee range, telegraphs and attacks without charging');

  const reset=await run(`(()=>{
   const e=enemies[0],spawn=e.spawnId,id=e.id,liveHP=e.hp;
   expEnter('hall');expEnter('workshop');
   const sameRoom=enemies.find(a=>a.id===id)===e&&ExpeditionCombat.driveBroken(e);
   persistProfile();const saved=JSON.parse(localStorage.getItem(saveKey));
   const record=saved.checkpoint.rooms.find(r=>r.id==='workshop');
   expeditionInit(true);
   const restored=enemies.find(a=>a.spawnId===spawn),resumedHP=restored.hp,broken=ExpeditionCombat.driveBroken(restored);
   const before={xp:profile.xp,cleared:battle.cleared,loot:adventure.drops.length};
   pelletPart(restored,11);pelletPart(restored,11);
   const reward={xp:profile.xp-before.xp,cleared:battle.cleared-before.cleared,loot:adventure.drops.length-before.loot};
   return {sameRoom,liveHP,saved:record.hp[e.spawnIndex],resumedHP,broken,reward};
  })()`);
  assert.deepEqual(reset,{sameRoom:true,liveHP:8,saved:8,resumedHP:8,broken:false,reward:{xp:1,cleared:1,loot:1}},
   'live room state, existing save HP and one-time defeat accounting stay intact');
  assert.deepEqual(errors,[]);
  console.log('PASS CBT-008: targeted charger legs, damage stages, short attack fallback, room/save HP and one reward');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
