const assert=require('node:assert/strict');
const m=require('../expedition.js');
const {harness}=require('./harness.cjs');

// RPG-004's four learned nodes already are RPG-005 passives: runtime effects without a loadout slot or activation.
const attackProfile=m.fresh(),guardProfile=m.fresh();
for(const s of [attackProfile,guardProfile])s.level=5;
assert.ok(m.learnSkill(attackProfile,'strike')&&m.learnSkill(attackProfile,'precision'));
assert.ok(m.learnSkill(guardProfile,'guard')&&m.learnSkill(guardProfile,'endurance'));
assert.deepEqual(m.stats(attackProfile),{damage:2,armor:0,health:0,leech:0,crit:8,fire:0});
assert.deepEqual(m.stats(guardProfile),{damage:0,armor:2,health:8,leech:0,crit:0,fire:0});

// Control the real combat RNG at opposite sides of the 8% critical threshold.
const insideCrit=2101; // Next draw ≈ .05032.
const outsideCrit=2178; // Next draw ≈ .08016.
const hit=`seed=>{
 const e={...enemies[0],hp:100,max:100,kind:'scout',state:'approach'};
 const q={x:e.x+3,y:e.y+3,speed:1.25};
 rngState=seed;damageLabels=[];
 if(!hitEnemy({v:{kind:'bullet',actorPower:10},dir:1,origin:q},e,q))throw Error('hit fixture');
 return [100-e.hp,damageLabels.at(-1).critical===true];
}`;
const counter=`()=> {
 const e={...enemies[0],x:p.x+15,hp:100,max:100,power:10,kind:'scout',state:'wind',attackDir:-1};
 p.dir=1;keys.left=keys.right=false;playerStun=0;playerInv=0;dash=0;cancelPlayerAttack();
 adventure.counterFX=null;adventure.parryReady=0;adventure.fireUntil=0;
 const started=expeditionParry(),hp=battle.hp;hurtPlayer(e);
 return [started,counterActive(),100-e.hp,battle.hp===hp];
}`;
const hurt=`()=> {
 const e={...enemies[0],x:p.x+15,power:18,attackDir:-1};
 keys.dash=false;playerInv=0;
 const start=battle.hp;if(!hurtPlayer(e))throw Error('damage fixture');
 return [start-battle.hp,battle.max];
}`;

(async()=>{
 const h=await harness(),page=h.page,errors=[];
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 const attack=seed=>run('('+hit+')('+seed+')');
 const parry=()=>run('('+counter+')()');
 const receive=()=>run('('+hurt+')()');
 const legacy=m.fresh();legacy.level=5;delete legacy.learnedSkills;
 page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.addInitScript(saved=>{
   window.requestAnimationFrame=()=>1;
   if(!localStorage.getItem('particle-world-expedition-v1'))localStorage.setItem('particle-world-expedition-v1',saved);
  },JSON.stringify(legacy));
  await page.goto(h.url+'/?scene=adventure');
  assert.deepEqual(await run('profile.learnedSkills'),[],'legacy level does not auto-learn a passive');
  assert.deepEqual(await attack(insideCrit),[10,false]);
  assert.deepEqual(await receive(),[18,100]);
  assert.deepEqual(await parry(),[true,true,20,true]);
  assert.equal(await run("Expedition.learnSkill(profile,'strike')"),true);
  assert.deepEqual(await attack(insideCrit),[12,false],'attack bonus without equipping or toggling a skill');
  assert.equal(await run("Expedition.learnSkill(profile,'precision')"),true);
  assert.deepEqual(await attack(insideCrit),[19,true],'learned critical chance is used by real hits');
  assert.deepEqual(await attack(outsideCrit),[12,false],'passive does not guarantee a critical hit');
  assert.deepEqual(await parry(),[true,true,21,true],'counter stays automatic and reads attack bonus');
  assert.ok(await run('persistProfile()'));
  await page.reload();
  assert.deepEqual(await run('profile.learnedSkills'),attackProfile.learnedSkills);
  assert.deepEqual(await attack(insideCrit),[19,true]);
  assert.deepEqual(await run('profile.inventory'),[],'passives take no gear slots');
  assert.equal(await run(`importProfile(Expedition.readSave(${JSON.stringify(JSON.stringify(guardProfile))}))`),true);
  await page.reload();
  assert.deepEqual(await run('[profile.learnedSkills,battle.hp,battle.max]'),[guardProfile.learnedSkills,108,108]);
  assert.deepEqual(await receive(),[16,108],'learned defense works without holding guard');
  assert.deepEqual(await attack(insideCrit),[10,false],'unlearned offense does not apply');
  await run('startNextExpedition()');
  assert.deepEqual(await receive(),[16,108],'starting another expedition retains passives');
  await run('combatInit()');
  assert.deepEqual(await receive(),[18,100],'training demo ignores the expedition build');
  assert.deepEqual(errors,[]);
  console.log('PASS RPG-005: four existing passives in real combat, critical thresholds, automatic parry, legacy/reload and demo separation');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
