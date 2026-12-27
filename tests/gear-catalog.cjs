const assert=require('node:assert/strict');
const m=require('../expedition.js');
const {harness}=require('./harness.cjs');
const gear=(id,base)=>({id,base,rarity:0,level:1,affixes:[]});
const read=s=>m.readSave(JSON.stringify(s));
const bases=s=>m.catalogReport(s).entries.map(i=>i.base);
{
 const current=m.fresh();current.inventory=[gear('coat1','coat')];current.gearCatalog=['coat'];
 assert.deepEqual(bases(read(current)),['coat']);
 for(const bad of [null,'coat',['coat','coat'],['__proto__'],[9],['unknown']])assert.equal(read({...current,gearCatalog:bad}),null);
 const s=m.fresh();
 assert.equal(m.craft(s,'harpoon'),false);
 assert.deepEqual(bases(s),[],'failed craft does not discover gear');
 s.world.home={room:'frontier0',x:90,y:96};s.world.materials={wood:10,metal:10};s.level=4;
 assert.ok(m.craft(s,'harpoon'));
 assert.ok(m.craft(s,'harpoon'));
 const row=m.catalogReport(s).entries[0];
 assert.deepEqual(s.gearCatalog,['harpoon']);
 assert.equal(row.stats.damage,m.defs.harpoon.damage,'catalog shows base stats rather than rolled or upgraded stats');
 const quote=m.bulkSalvageQuote(s);
 assert.equal(m.bulkSalvage(s,quote),true);
 assert.deepEqual(bases(read(s)),['harpoon'],'base discovery survives bulk salvage and save round-trip');
}

(async()=>{
 const h=await harness(),page=h.page,errors=[];
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 const open=()=>page.locator('#packOpen').click();
 const close=()=>page.getByRole('button',{name:'編集を閉じる',exact:true}).click();
 const section=page.locator('.gearCatalog'),summary=section.locator('summary'),rows=section.locator('li');
 const readNames=()=>rows.locator('b').allTextContents();
 page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>1;Math.random=()=>0.15});
  await page.setViewportSize({width:390,height:844});
  await page.goto(h.url+'/?scene=adventure&terrain=classic&seed=10');
  const catalogTotal=Object.keys(m.defs).length;
  await open();
  assert.equal(await summary.innerText(),'装備図鑑 0 / '+catalogTotal);
  await summary.click();
  assert.equal(await rows.count(),0,'virtual starter not discovered');
  assert.match(await section.innerText(),/入手した装備/);
  assert.ok((await summary.boundingBox()).height>=40,'inventory catalog control is touch-sized');
  await close();
  const drop=await run('defeatEnemy(enemies[0]);adventure.drops[0].item');
  const discovered=m.defs[drop.base].name;assert.ok(discovered,'actual generated drop');
  await page.reload();
  assert.deepEqual(await run('[adventure.drops.map(d=>d.item.base),profile.gearCatalog]'),[[drop.base],[]],'reloading an uncollected checkpoint does not reveal loot');
  await run(`gamePaused=false;const d=adventure.drops[0];p.x=d.x-p.w/2;p.y=d.y-p.h/2;expeditionStep()`);
  assert.equal(await run('profile.inventory[0].id'),drop.id,'real proximity pickup');
  await open();await summary.click();
  assert.deepEqual(await readNames(),[discovered]);
  assert.ok((await rows.first().innerText()).includes('攻撃 +'+m.defs[drop.base].damage));
  assert.equal(await section.getByText('チェーンブレード',{exact:true}).count(),0,'no undiscovered names or stat rows');
  await page.locator('.gearCard').filter({hasText:discovered}).click();
  await page.locator('.gearDetail .gearSalvage').click();
  await summary.click();
  assert.deepEqual(await readNames(),[discovered],'single dismantle does not erase discovery');
  await close();
  await page.reload();await open();await summary.click();
  assert.deepEqual(await readNames(),[discovered],'discovery persists after dismantle');
  assert.deepEqual(errors,[]);
  console.log('PASS RPG-010: current discovery ledger, pickup, craft, dismantle and reload');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
