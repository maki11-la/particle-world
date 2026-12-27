const assert=require('node:assert/strict');
const m=require('../expedition.js');
const {harness}=require('./harness.cjs');
const gear=(id,base)=>({id,base,rarity:0,level:1,affixes:[]});
const inventory=[
 gear('blade','blade'),gear('hammer','boostHammer'),gear('coat','coat'),gear('charm','charm'),gear('spare-coat','coat')
];
const totals=s=>{const {damage,armor,health}=m.stats(s);return [damage,armor,health]};
const active=s=>m.gearSetReport(s).filter(set=>set.active).map(set=>set.id);
{
 const s=m.fresh();
 s.inventory=structuredClone(inventory);
 const original=JSON.stringify(s.inventory);
 assert.deepEqual(totals(s),[0,0,0],'ownership is not equipment');
 assert.deepEqual(active(s),[]);
 assert.deepEqual(m.gearSetReport(m.fresh())[0].pieces,[
  {base:'blade',equipped:false,carried:false},{base:'coat',equipped:false,carried:false}
 ]);
 assert.ok(m.equip(s,'coat'));
 assert.deepEqual(totals(s),[0,3,10],'default starter weapon and duplicate owned coats do not complete the set');
 assert.deepEqual(m.gearSetReport(s).map(set=>set.equipped),[1,0]);
 assert.ok(m.equip(s,'blade'));
 assert.deepEqual(totals(s),[5,5,14]);
 assert.deepEqual(active(s),['expedition']);
 assert.deepEqual(m.itemStats(s.inventory.find(i=>i.id==='coat')),{armor:3,health:10});
 assert.ok(m.equip(s,'hammer'));
 assert.deepEqual(totals(s),[6,3,10],'crossing a piece from each set activates neither bonus');
 assert.deepEqual(active(s),[]);
 assert.ok(m.equip(s,'charm'));
 assert.deepEqual(totals(s),[8,3,18]);
 assert.deepEqual(active(s),['furnace']);
 assert.equal(JSON.stringify(s.inventory),original,'bonuses never mutate gear');
 const saved=m.readSave(JSON.stringify(s));
 assert.deepEqual(saved,s,'save schema unchanged');
 assert.deepEqual(active(saved),['furnace'],'set recomputed from equipped IDs on load');
 const report=m.gearSetReport(saved);
 report[1].bonus.damage=1000;
 assert.deepEqual(totals(saved),[8,3,18],'changing report data cannot stack bonuses');
 saved.equipped.charm=null;
 assert.deepEqual(totals(saved),[6,3,10],'unequip turns set off immediately');
 assert.deepEqual(active(saved),[]);
 saved.equipped.charm='coat';
 assert.deepEqual(active(saved),[],'an ID in the wrong slot does not contribute');
}
(async()=>{
 const h=await harness(),page=h.page,errors=[];
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 const exact=name=>page.getByRole('button',{name,exact:true});
 const slot=name=>page.locator('.gearTabs').getByRole('button',{name,exact:true});
 const group=page.locator('.gearSets'),summary=group.locator('summary');
 const panelFor=name=>group.locator('.gearSet').filter({hasText:name});
 const modifier=page.locator('.gearTotals');
 const equip=async name=>{
  await exact(name).click();
  await page.locator('.gearDetail .gearEquip').click();
 };
 const open=()=>page.locator('#packOpen').click();
 const battleState=()=>run('[battle.hp,battle.max]');
 page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>1});
  await page.setViewportSize({width:390,height:844});
  await page.goto(h.url+'/?scene=adventure&terrain=classic');
  await run(`profile.inventory=${JSON.stringify(inventory.filter(i=>i.id!=='spare-coat'))}`);
  await open();
  await summary.click();
  assert.match(await summary.innerText(),/未発動/);
  assert.ok((await summary.boundingBox()).height>=40);
  assert.match(await panelFor('遠征隊シリーズ').innerText(),/未発動 0\/2/);
  await slot('防具').click();
  await equip('探索者のコート Lv.1');
  assert.match(await panelFor('遠征隊シリーズ').innerText(),/未発動 1\/2/);
  assert.match(await panelFor('遠征隊シリーズ').innerText(),/探索者のコート：装備中/);
  assert.match(await panelFor('遠征隊シリーズ').innerText(),/残光のガンブレード：未装備/);
  await slot('武器').click();
  await equip('残光のガンブレード Lv.1');
  assert.match(await summary.innerText(),/発動中：遠征隊シリーズ.*防御 \+2.*HP \+4/);
  assert.match(await modifier.innerText(),/攻撃 \+5.*防御 \+5.*HP \+14/);
  assert.deepEqual(await battleState(),[100,114],'more max HP does not heal the player');
  await slot('護符').click();
  await equip('炉心の護符 Lv.1');
  assert.deepEqual(await battleState(),[100,122]);
  await run('battle.hp=122');
  await slot('武器').click();
  await equip('ブーストハンマー Lv.1');
  assert.match(await panelFor('遠征隊シリーズ').innerText(),/未発動 1\/2/);
  assert.match(await panelFor('炉心整備シリーズ').innerText(),/発動中 2\/2/);
  assert.match(await modifier.innerText(),/攻撃 \+8.*防御 \+3.*HP \+18/);
  assert.deepEqual(await battleState(),[118,118],'losing max HP clamps current HP');
  await page.reload();
  await open();
  assert.match(await summary.innerText(),/発動中：炉心整備シリーズ.*攻撃 \+2/);
  await equip('初期ガンブレード Lv.1');
  assert.match(await summary.innerText(),/未発動/);
  assert.match(await modifier.innerText(),/攻撃 \+0.*防御 \+3.*HP \+18/);
  await page.reload();
  await open();
  assert.match(await summary.innerText(),/未発動/);
  assert.equal(await run('profile.equipped.weapon'),null);
  assert.deepEqual(errors,[]);
  console.log('PASS RPG-002: equipped-only thresholds, crossing sets, aggregate stats, HP clamp, starter and reload');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
