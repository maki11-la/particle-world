const assert=require('node:assert/strict');
const m=require('../expedition.js');
const {harness}=require('./harness.cjs');
const read=s=>m.readSave(JSON.stringify(s));
const points=s=>m.skillTreeReport(s).available;
{
 const s=m.fresh();
 assert.deepEqual([1,2,3,4,5,6,7,99].map(level=>points({...s,level})),[0,0,1,1,2,2,3,3]);
 assert.equal(m.learnSkill(s,'strike'),false,'no point at the start');
 s.xp=999999;s.runs=999999;s.shards=999999;
 assert.equal(points(s),0,'XP, completed runs, and currency are not separately redeemable');
 s.level=3;
 assert.equal(m.learnSkill(s,'precision'),false);
 assert.equal(m.learnSkill(s,'__proto__'),false);
 assert.equal(m.learnSkill(s,'strike'),true);
 assert.equal(m.learnSkill(s,'strike'),false,'repeat uses no point');
 assert.equal(m.learnSkill(s,'guard'),false,'first point already spent');
 assert.equal(m.stats(s).damage,2);
 s.level=5;
 assert.equal(points(s),1);
 assert.ok(m.learnSkill(s,'precision'));
 assert.equal(m.stats(s).crit,8);
 s.level=7;
 assert.ok(m.learnSkill(s,'guard'));
 assert.equal(m.learnSkill(s,'endurance'),false,'finite pool prevents maxing both branches');
 assert.equal(m.stats(s).armor,2);
 assert.deepEqual(read(s),s,'legitimate allocation round-trips');
 const old={...s};delete old.learnedSkills;
 const migrated=read(old);
 assert.deepEqual(migrated.learnedSkills,[],'legacy levels grant unspent points, do not auto-allocate');
 assert.equal(points(migrated),3);
 assert.equal(m.stats(migrated).damage,0);
 for(const [level,learnedSkills] of [
  [1,['strike']],[3,['precision']],[99,['endurance']],[99,['guard','endurance','strike','precision']],
  [99,['strike','strike']],[7,['prototype']],[7,[{}]],[7,'strike'],[7,null]
 ])assert.equal(read({...old,level,learnedSkills}),null,'invalid learned skills cannot replace an active save');
 const relic={id:'archive-relic',base:'archiveEcho',rarity:m.legendaryRarity,level:1,affixes:[]};
 const group=m.fresh();group.level=7;
 group.inventory=[
  {id:'blade',base:'blade',rarity:0,level:1,affixes:[]},
  {id:'coat',base:'coat',rarity:0,level:1,affixes:[]},
  relic
 ];
 for(const item of group.inventory)assert.ok(m.equip(group,item.id));
 assert.ok(m.learnSkill(group,'guard')&&m.learnSkill(group,'endurance')&&m.learnSkill(group,'strike'));
 assert.equal(m.stats(group).damage,7);
 assert.equal(m.stats(group).armor,7);
 assert.equal(m.stats(group).health,29);
 assert.equal(m.uniqueParryHeal(read(group)),3,'unique and set systems remain compatible');
 assert.deepEqual(m.itemStats(relic),{health:7},'tree changes totals, not gear');
}
(async()=>{
 const h=await harness(),page=h.page,errors=[],decisions=[];
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 const panel=page.locator('.skillTree'),summary=panel.locator('summary');
 const open=()=>page.locator('#packOpen').click();
 const close=()=>page.getByRole('button',{name:'編集を閉じる',exact:true}).click();
 const button=name=>panel.getByRole('button',{name,exact:true});
 const guard=button('防護訓練：1 ptで習得'),endurance=button('持久力：1 ptで習得');
 const state=()=>run('[profile.learnedSkills,battle.hp,battle.max,Expedition.skillTreeReport(profile).available]');
 let accept=false;
 page.on('pageerror',e=>errors.push(e.message));
 page.on('dialog',async d=>{decisions.push(d.message());await (accept?d.accept():d.dismiss())});
 try{
  const legacy=m.fresh();legacy.level=3;
  await page.addInitScript(saved=>{window.requestAnimationFrame=()=>1;if(!localStorage.getItem('particle-world-expedition-v2-seed-10'))localStorage.setItem('particle-world-expedition-v2-seed-10',saved)},JSON.stringify(legacy));
  await page.setViewportSize({width:320,height:740});
  await page.goto(h.url+'/?scene=adventure&terrain=classic&seed=10');
  assert.deepEqual(await state(),[[],100,100,1]);
  await open();await summary.click();
  assert.match(await summary.innerText(),/残り 1 pt/);
  assert.match(await panel.innerText(),/Lv\.3・5・7/);
  assert.match(await panel.innerText(),/条件：防護訓練を習得/);
  assert.ok(await button('持久力：前のスキルが必要').isDisabled());
  assert.equal(await panel.locator('button').evaluateAll(buttons=>buttons.every(b=>b.offsetHeight>=40&&b.scrollWidth<=b.clientWidth)),true);
  assert.equal(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth),true);
  await guard.click(); // dismiss permanent spend
  assert.match(decisions.at(-1),/防護訓練.*取り消せません/);
  assert.deepEqual(await state(),[[],100,100,1]);
  await run(`window.priorSkillWrite=Storage.prototype.setItem;
   Storage.prototype.setItem=function(key,value){if(key===saveKey)throw new DOMException('test quota','QuotaExceededError');return priorSkillWrite.call(this,key,value)};`);
  accept=true;
  await guard.click();
  assert.match(await panel.getByRole('status').innerText(),/保存できなかったため/);
  assert.deepEqual(await state(),[[],100,100,1]);
  await run('Storage.prototype.setItem=window.priorSkillWrite');
  await guard.click();
  assert.match(await summary.innerText(),/残り 0 pt/);
  assert.ok(await button('防護訓練：習得済み').isDisabled());
  assert.ok(await button('持久力：ポイント不足').isDisabled());
  await close();
  const health=await run(`(() => {
   gamePaused=false;playerInv=0;p.x=80;p.y=96;p.dir=1;
   const e=enemies[0];e.x=95;e.power=18;e.attackDir=-1;hurtPlayer(e);
   const hp=battle.hp;battle.hp=100;playerInv=0;playerStun=0;
   profile.level=4;profile.xp=4;defeatEnemy(e);return [hp,profile.level,Expedition.skillTreeReport(profile).available];
  })()`);
  assert.deepEqual(health,[84,5,1],'skill defense reduces a real hit; level-up, not the purchase, earns another point');
  await open();
  assert.ok(await endurance.isEnabled());
  await endurance.click();
  assert.deepEqual(await state(),[['guard','endurance'],100,108,0],'max HP updates without instant healing');
  await page.reload();await open();
  assert.deepEqual(await state(),[['guard','endurance'],100,108,0]);
  await summary.click();
  assert.ok(await button('持久力：習得済み').isDisabled());
  await close();
  await run('startNextExpedition()');
  assert.deepEqual(await state(),[['guard','endurance'],108,108,0],'a new expedition preserves allocation and cannot duplicate points');
  assert.deepEqual(errors,[]);
  console.log('PASS RPG-004: prerequisites, capped level-based points, safe allocation, legacy/reload, mobile and real battle stats');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
