const assert=require('node:assert/strict');
const m=require('../expedition.js');
const {harness}=require('./harness.cjs');
const gear=(id,base,rarity,level,flags={})=>({id,base,rarity,level,affixes:[],...flags});
const starterSave=()=>{
 const s=m.fresh();
 s.world.home={room:'frontier0',x:92,y:96};
 s.world.storage=[gear('stored','coat',0,23)];
 s.inventory=[
  gear('worn','coat',0,1),
  gear('armor','coat',1,2),
  gear('weapon','blade',2,3),
  gear('locked','coat',2,4,{locked:true}),
  gear('favorite','charm',1,5,{favorite:true})
 ];
 s.equipped.armor='worn';
 s.shards=10;
 return s;
};
{
 const s=starterSave(),before=JSON.stringify(s);
 const quote=m.bulkSalvageQuote(s);
 assert.deepEqual(quote.items.map(i=>i.id),['armor','weapon']);
 assert.equal(quote.reward,13);
 assert.equal(JSON.stringify(s),before,'preview is read-only');
 const worn=s.inventory[0],stock=s.world.market.stock,storage=s.world.storage;
 s.inventory[1].locked=true;
 assert.equal(m.bulkSalvage(s,quote),false,'a newly locked item invalidates the entire preview');
 delete s.inventory[1].locked;
 s.inventory[2]={...s.inventory[2]};
 assert.equal(m.bulkSalvage(s,quote),false,'a replacement with the same ID invalidates a preview');
 const fresh=m.bulkSalvageQuote(s);
 s.shards=999987;
 assert.equal(m.bulkSalvageQuote(s).reason,'capacity');
 assert.equal(m.bulkSalvage(s,fresh),false,'cap rechecked before modifying any gear');
 assert.equal(s.shards,999987);
 assert.equal(s.inventory.length,5);
 s.shards=999986;
 assert.equal(m.bulkSalvage(s,fresh),true,'exactly the remaining shard capacity is allowed');
 assert.equal(s.shards,999999);
 assert.equal(s.inventory[0],worn);
 assert.equal(s.world.storage,storage);
 assert.equal(s.world.market.stock,stock);
 assert.deepEqual(s.inventory.map(i=>i.id),['worn','locked','favorite']);
 assert.equal(m.bulkSalvage(s,fresh),false,'confirmation cannot be replayed');
 assert.equal(m.bulkSalvageQuote(s).reason,'empty');
 const restored=m.readSave(JSON.stringify(s));
 assert.deepEqual(restored,s,'saved profiles round-trip shards, retain protected gear and serializable flags');
}

(async()=>{
 const h=await harness(),page=h.page,errors=[];
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 const scope=page.locator('.gearBulk'),preview=scope.locator('.gearBulkPreview'),status=scope.getByRole('status');
 const show=scope.getByRole('button',{name:'一括分解の確認',exact:true});
 const cancel=scope.getByRole('button',{name:'キャンセル',exact:true});
 const confirm=scope.getByRole('button',{name:'この2個を分解する',exact:true});
 const read=()=>run('[profile.shards,profile.inventory,profile.world.storage,profile.world.market.stock,localStorage.getItem(saveKey)]');
 const initial=starterSave();
 page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.setViewportSize({width:390,height:844});
  await page.addInitScript(saved=>{window.requestAnimationFrame=()=>1;if(!localStorage.getItem('particle-world-expedition-v1'))localStorage.setItem('particle-world-expedition-v1',saved)},JSON.stringify(initial));
  await page.goto(h.url+'/?scene=adventure');
  const before=await read();
  await page.locator('#packOpen').click();
  await page.getByRole('button',{name:'防具',exact:true}).click();
  await page.getByLabel('所持品のレアリティ絞り込み',{exact:true}).selectOption('0');
  assert.equal(await page.locator('.gearCard').count(),1);
  assert.match(await scope.innerText(),/タブや絞り込みに関係なく、所持装備全体/);
  await show.click();
  assert.match(await preview.innerText(),/2個を分解 → 破片 \+13/);
  assert.deepEqual(await preview.locator('li').allTextContents(),['探索者のコート Lv.2 / レア','残光のガンブレード Lv.3 / エピック']);
  assert.equal(await cancel.evaluate(n=>document.activeElement===n),true,'non-destructive option takes focus');
  assert.deepEqual(await read(),before);
  await cancel.click();
  assert.equal(await preview.isHidden(),true);
  assert.deepEqual(await read(),before,'cancel does not change state or save');
  await show.click();
  await run("profile.inventory.find(i=>i.id==='armor').locked=true");
  await confirm.click();
  assert.match(await status.innerText(),/もう一度対象を確認/);
  assert.equal(await run('profile.inventory.length'),5);
  await run("delete profile.inventory.find(i=>i.id==='armor').locked;profile.shards=999987");
  await show.click();
  assert.match(await preview.innerText(),/所持上限/);
  assert.equal(await confirm.isDisabled(),true);
  await cancel.click();
  await run('profile.shards=10');
  await show.click();
  await run(`window.testOriginalSetItem=Storage.prototype.setItem;
   Storage.prototype.setItem=function(key,value){
    if(key===saveKey)throw new DOMException('test quota','QuotaExceededError');
    return testOriginalSetItem.call(this,key,value);
   };`);
  await confirm.click();
  assert.match(await status.innerText(),/保存できなかったため、分解していません/);
  assert.deepEqual(await read(),before,'failed main save restores the exact inventory and balance');
  await run('Storage.prototype.setItem=window.testOriginalSetItem');
  await confirm.click();
  const after=await read();
  assert.match(await status.innerText(),/2個を分解し、破片を13個回収/);
  const expectAfter=[23,initial.inventory.filter(i=>['worn','locked','favorite'].includes(i.id)),initial.world.storage,initial.world.market.stock];
  assert.deepEqual(after.slice(0,-1),expectAfter,'only the confirmed, eligible items removed');
  await show.click();
  assert.match(await preview.innerText(),/分解できる装備がありません/);
  assert.equal(await scope.getByRole('button',{name:'この0個を分解する',exact:true}).isDisabled(),true);
  await page.reload();
  assert.deepEqual((await read()).slice(0,-1),expectAfter,'successful dismantle and exclusions persist');
  assert.deepEqual(errors,[]);
  console.log('PASS RPG-007: explicit whole-inventory preview/cancel, protection, stale/cap guards, save rollback, exact reward and reload');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
