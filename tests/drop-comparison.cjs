const assert=require('node:assert/strict');
const m=require('../expedition.js');
const {harness}=require('./harness.cjs');
const gear=(id,base,rarity,level,affixes=[])=>({id,base,rarity,level,affixes});
const old=gear('worn','coat',0,4),candidate=gear('drop','coat',1,2,[{key:'crit',value:8}]);
{
 const s=m.fresh();s.inventory=[old,gear('weapon','blade',0,1)];
 s.equipped.armor=old.id;s.equipped.weapon='weapon';
 const before=JSON.stringify(s),drop=JSON.stringify(candidate);
 assert.equal(m.gearSetReport(s)[0].active,true,'comparison fixture has an active set');
 const compared=m.compareGear(s,candidate);
 assert.deepEqual(compared,{slot:'armor',current:{base:'coat',level:4},rows:[
  {key:'armor',from:6,to:5,delta:-1},
  {key:'health',from:13,to:15,delta:2},
  {key:'crit',from:0,to:8,delta:8}
 ]});
 assert.equal(JSON.stringify(s),before,'comparison has no loadout, currency or ledger changes');
 assert.equal(JSON.stringify(candidate),drop);
 const empty=m.compareGear(s,gear('charm','charm',0,1));
 assert.deepEqual(empty,{slot:'charm',current:null,rows:[{key:'health',from:0,to:8,delta:8}]});
 assert.equal(m.compareGear(m.fresh(),gear('weapon','blade',0,1)).rows[0].from,0,'virtual starter contributes no equipped-item bonus');
 assert.equal(m.compareGear(s,null),null);
}
(async()=>{
 const h=await harness(),page=h.page,errors=[];
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 const preview=page.locator('#dropComparison');
 const close=preview.getByRole('button',{name:'装備比較を閉じる',exact:true});
 const text=()=>preview.innerText();
 const snapshot=()=>run(`[profile.inventory,profile.equipped,profile.shards,profile.gearCatalog,adventure.loot,
  localStorage.getItem(saveKey),adventure.drops.map(d=>d.item.id)]`);
 page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.setViewportSize({width:320,height:740});
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>1;Math.random=()=>.25});
  await page.goto(h.url+'/?scene=adventure');
  assert.equal(await preview.isHidden(),true);
  await run(`profile.inventory=[${JSON.stringify(old)}];profile.equipped.armor='worn';profile.shards=20;
   p.x=23;p.y=96;tick=15;
   defeatEnemy(enemies[0]);
   adventure.drops[0].item=${JSON.stringify(candidate)};
   adventure.drops[0].x=p.x+p.w/2+22;
   adventure.drops[0].y=p.y+p.h/2;
   persistProfile()`);
  const before=await snapshot();
  await run('expeditionStep()');
  assert.equal(await preview.isVisible(),true);
  assert.match(await text(),/近くのドロップ：探索者のコート Lv\.2（レア）/);
  assert.match(await text(),/防具：探索者のコート Lv\.4 と比較/);
  assert.match(await text(),/防御 6→5（-1）/);
  assert.match(await text(),/HP 13→15（\+2）/);
  assert.match(await text(),/会心 0%→8%（\+8%）/);
  assert.match(await text(),/装備単体.*セット・スキルは含まない/);
  assert.deepEqual(await snapshot(),before,'preview never collects, swaps, writes a save, grants, or catalogs anything');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),320,'preview fits a mobile viewport');
  assert.ok((await close.boundingBox()).height>=40);
  assert.ok(await preview.evaluate(el=>!!(document.querySelector('#flameAimPanel').compareDocumentPosition(el)&Node.DOCUMENT_POSITION_FOLLOWING)),'preview sits below the equipment, action, and aim controls');
  await close.click();await run('expeditionStep()');
  assert.equal(await preview.isHidden(),true,'dismissal survives refresh for the same drop');
  assert.deepEqual(await snapshot(),before,'dismissal is transient and does not touch the item');

  await run(`expEnter('workshop');expeditionStep();expEnter('hall');
   p.x=23;p.y=96;adventure.drops[0].x=p.x+p.w/2;adventure.drops[0].y=p.y+p.h/2;
   profile.inventory=[profile.inventory[0],...Array.from({length:Expedition.inventoryLimit-1},(_,i)=>({id:'full'+i,base:'blade',level:1,rarity:0,affixes:[]}))];
   expeditionStep();persistProfile()`);
  assert.match(await text(),/所持品満杯：地面に保持/);
  assert.deepEqual(await run(`[profile.inventory.length,profile.shards,adventure.drops[0].deferred,profile.gearCatalog.length]`),[120,20,true,0]);
  await page.reload();assert.equal(await preview.isHidden(),true,'preview itself is not saved');
  assert.deepEqual(await run(`[adventure.drops[0].item.id,adventure.drops[0].deferred]`),['drop',true]);
  await run(`p.x=23;p.y=96;tick=15;
   adventure.drops[0].x=p.x+p.w/2;adventure.drops[0].y=p.y+p.h/2;
   const elite=enemies.find(e=>e.hp>0);elite.kind='elite';elite.usePulse=true;elite.state='wind';elite.x=p.x+20;
   expeditionStep()`);
  assert.match(await page.locator('#objective').innerText(),/足元に衝撃波/);
  assert.equal(await preview.isHidden(),true,'critical warning takes precedence');
  await run("enemies.find(e=>e.hp>0).state='approach';expeditionStep()");
  assert.match(await text(),/所持品満杯/);
  await run(`profile.inventory.pop();const d=adventure.drops[0];
   collectDrop(d);collectDrop(d);expeditionStep()`);
  assert.match(await text(),/回収した装備：探索者のコート/);
  assert.doesNotMatch(await text(),/所持品満杯/);
  assert.deepEqual(await run(`[profile.inventory.filter(i=>i.id==='drop').length,profile.equipped.armor,profile.shards,adventure.loot.items.map(i=>i.id)]`),
   [1,'worn',20,['drop']]);
  await run("expEnter('workshop')");
  assert.equal(await preview.isHidden(),true,'room change clears the recent item');

  await run(`defeatEnemy(enemies[0]);const charm=adventure.drops[0];
   charm.item=${JSON.stringify(gear('first-charm','charm',0,1))};
   profile.inventory.splice(profile.inventory.findIndex(i=>i.id.startsWith('full')),1);collectDrop(charm);refreshDropComparison(false)`);
  assert.match(await text(),/回収直前。新しい装備を自動装備済み/);
  assert.match(await text(),/HP 0→8（\+8）/);
  assert.equal(await run('profile.equipped.charm'),'first-charm','existing auto-equip rule stays unchanged');
  await run('tick+=241;refreshDropComparison(false)');
  assert.equal(await preview.isHidden(),true,'stale comparison expires');
  await run('startNextExpedition()');
  assert.equal(await preview.isHidden(),true,'new expedition does not leak stale comparison');
  await run('init(1,true)');
  assert.equal(await preview.isHidden(),true,'other demo cannot display expedition comparison');
  assert.deepEqual(errors,[]);
  console.log('PASS RPG-011: gear-only deltas, real nearby/recent loot, full and warning handling, no mutation, dismissal and reset');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
