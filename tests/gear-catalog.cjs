const assert=require('node:assert/strict');
const m=require('../expedition.js');
const {harness}=require('./harness.cjs');
const gear=(id,base)=>({id,base,rarity:0,level:1,affixes:[]});
const read=s=>m.readSave(JSON.stringify(s));
const bases=s=>m.catalogReport(s).entries.map(i=>i.base);
{
 const legacy=m.fresh();delete legacy.gearCatalog;
 legacy.inventory=[gear('coat1','coat'),gear('coat2','coat')];
 legacy.world.home={room:'frontier0',x:90,y:96};
 legacy.world.storage=[gear('stash1','shotgun')];
 legacy.world.outposts=[
  {home:{room:'frontier1',x:400,y:96},homeOwner:'player',parts:[],storage:[gear('stash2','blade')]},
  {home:{room:'frontier2',x:710,y:96},homeOwner:'security',parts:[],storage:[gear('npc-stash','powerFist')]}
 ];
 legacy.checkpoint={room:'frontier0',hp:100,rooms:[{id:'frontier0',hp:[0,50],drops:[{x:120,item:gear('drop','flamethrower')}]}]};
 const migrated=read(legacy);
 assert.ok(migrated);
 assert.deepEqual(migrated.gearCatalog,['coat','shotgun','blade']);
 assert.deepEqual(bases(migrated),['blade','coat','shotgun'],'storage migrates; stock, NPC vault and ground drops do not');
 assert.deepEqual(read(migrated),migrated);
 for(const bad of [null,'coat',['coat','coat'],['__proto__'],[9],['unknown']]){
  assert.equal(read({...legacy,gearCatalog:bad}),null,'malformed ledger cannot replace working save');
 }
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
 const shop=page.getByRole('region',{name:'旅客ホールの取引所'});
 const readNames=()=>rows.locator('b').allTextContents();
 page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>1;Math.random=()=>0.15});
  await page.setViewportSize({width:390,height:844});
  await page.goto(h.url+'/?scene=adventure');
  const catalogTotal=Object.keys(m.defs).length;
  await open();
  assert.equal(await summary.innerText(),'装備図鑑 0 / '+catalogTotal);
  await summary.click();
  assert.equal(await rows.count(),0,'virtual starter and marketplace stock not discovered');
  assert.match(await section.innerText(),/入手した装備/);
  assert.ok((await summary.boundingBox()).height>=40,'inventory catalog control is touch-sized');
  await close();
  const drop=await run('defeatEnemy(enemies[0]);adventure.drops[0].item');
  assert.equal(drop.base,'shotgun','deterministic first drop');
  await page.reload();
  assert.deepEqual(await run('[adventure.drops.map(d=>d.item.base),profile.gearCatalog]'),[['shotgun'],[]],'reloading an uncollected checkpoint does not reveal loot');
  await run(`gamePaused=false;const d=adventure.drops[0];p.x=d.x-p.w/2;p.y=d.y-p.h/2;expeditionStep()`);
  assert.equal(await run('profile.inventory[0].id'),drop.id,'real proximity pickup');
  await open();await summary.click();
  assert.deepEqual(await readNames(),['ショットガン']);
  assert.ok((await rows.first().innerText()).includes('攻撃 +'+m.defs.shotgun.damage));
  assert.equal(await section.getByText('チェーンブレード',{exact:true}).count(),0,'no undiscovered names or stat rows');
  await page.locator('.gearCard').filter({hasText:'ショットガン'}).click();
  await page.locator('.gearDetail .gearSalvage').click();
  await summary.click();
  assert.deepEqual(await readNames(),['ショットガン'],'single dismantle does not erase discovery');
  await close();
  const overflow=await run(`(()=>{
   p.x=28;p.y=96;Math.random=()=>0.44;for(const enemy of enemies)defeatEnemy(enemy);expeditionStep();
   const d=adventure.drops[0];
   profile.inventory=Array.from({length:Expedition.inventoryLimit},(_,i)=>({id:'filler-'+i,base:'shotgun',level:1,rarity:0,affixes:[]}));
   collectDrop(d,true);
   const result=[d.item.base,adventure.drops.length,profile.gearCatalog.slice()];
   profile.inventory=[];return result;
  })()`);
  assert.deepEqual(overflow,['gravityGun',0,['shotgun']],'overflow converted straight to shards is not acquired gear');
  await run(`profile.shards=80;persistProfile();
   window.originalSetItem=Storage.prototype.setItem;
   Storage.prototype.setItem=function(key,value){if(key===saveKey)throw new DOMException('test quota','QuotaExceededError');return originalSetItem.call(this,key,value)};`);
  await open();
  const price=await run('Expedition.marketReport(profile).buy[0].price');
  const purchase=shop.getByRole('button',{name:'購入（'+price+'破片）',exact:true});
  await shop.getByLabel('買う品',{exact:true}).selectOption('1');
  await purchase.click();
  assert.deepEqual(await run('[profile.gearCatalog,profile.inventory.length,profile.shards]'),[['shotgun'],0,80],'failed purchase cannot mark discovery');
  await run('Storage.prototype.setItem=window.originalSetItem');
  await shop.getByLabel('買う品',{exact:true}).selectOption('1');
  await purchase.click();
  assert.deepEqual(await run('profile.gearCatalog'),['shotgun','coat']);
  const sale=await run('Expedition.marketReport(profile).sell[0].price');
  await shop.getByLabel('売る品',{exact:true}).selectOption('1');
  await shop.getByRole('button',{name:'売却（'+sale+'破片）',exact:true}).click();
  assert.equal(await run('profile.inventory.length'),0);
  await page.reload();await open();await summary.click();
  assert.deepEqual(await readNames(),['探索者のコート','ショットガン'],'purchased and picked-up bases persist after sale and dismantle');
  assert.equal(await summary.innerText(),'装備図鑑 2 / '+catalogTotal);
  assert.deepEqual(errors,[]);
  console.log('PASS RPG-010: private discovery ledger, v1 owned storage migration, pickup, craft, purchase rollback and retained catalog');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
