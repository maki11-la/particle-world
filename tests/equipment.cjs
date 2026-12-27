const assert = require('node:assert/strict');
const {harness} = require('./harness.cjs');
(async () => {
 const h = await harness();
 const errors = [];
 h.page.on('pageerror',e=>errors.push(e.message));
 const run = code => h.page.evaluate(code=>window.__test.run(code),code);
 try {
  await h.page.goto(h.url+'/?scene=adventure&terrain=classic');
  const hp = await run(`(()=>{
   gamePaused=true;
   const coats=[1,11].map(level=>({id:'coat'+level,base:'coat',level,rarity:0,affixes:[]}));
   profile.inventory=coats;profile.shards=12;
   const wear=i=>{Expedition.equip(profile,coats[i].id);applyEquipment();return [battle.hp,battle.max]};
   battle.hp=55;
   const samples=[wear(0),wear(1),wear(0),wear(1)];
   battle.hp=119;samples.push(wear(0),wear(1));
   battle.hp=55;
   expeditionUI.open('pack');
   return samples;
  })()`);
  assert.deepEqual(hp,[[55,110],[55,120],[55,110],[55,120],[110,110],[110,120]]);
  const recovery=h.page.locator('.gearRecovery');
  await recovery.click();
  assert.deepEqual(await run('[battle.hp,profile.shards]'),[95,6]);
  await recovery.click();
  assert.deepEqual(await run('[battle.hp,profile.shards]'),[120,0]);
  assert.ok(await recovery.isDisabled());
  await h.page.keyboard.press('Escape');
  assert.deepEqual(await run('expeditionInit();gamePaused=true;[battle.hp,battle.max]'),[120,120]);
  const damage=await run(`(()=>{
   const coat=profile.inventory.find(i=>i.id===profile.equipped.armor);
   coat.level=19;applyEquipment();
   const actors=['scout','gunner'].map(kind=>({...enemyKinds[kind],kind}));
   return [false,true].flatMap(guard=>actors.map(e=>{
    keys.dash=guard;playerInv=0;playerStun=0;adventure.parryUntil=0;
    p.dir=1;e.x=p.x+16;e.attackDir=-1;
    const before=battle.hp;hurtPlayer(e);return before-battle.hp;
   }));
  })()`);
  assert.deepEqual(damage,[5,4,2,2]);
  assert.deepEqual(errors,[]);
  console.log('PASS equipment HP, shard recovery and new expedition');
 } finally {await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
