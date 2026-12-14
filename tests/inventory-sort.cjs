const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness(),errors=[];
 h.page.on('pageerror',e=>errors.push(e.message));
 const run=code=>h.page.evaluate(code=>window.__test.run(code),code);
 const labels=()=>h.page.locator('.gearCard').evaluateAll(nodes=>nodes.map(node=>node.getAttribute('aria-label')));
 const pressed=()=>h.page.locator('.gearCard[aria-pressed=true]').getAttribute('aria-label');
 try{
  await h.page.goto(h.url+'/?scene=adventure');
  await h.page.waitForTimeout(300);
  const before=await run(`(()=>{
   gamePaused=true;
   const make=(id,base,rarity,level)=>({id,base,rarity,level,affixes:[]});
   profile.inventory=[
    make('coat-common','coat',0,2),
    make('coat-rare','coat',1,9),
    make('coat-epic','coat',2,5),
    make('coat-rare-low','coat',1,3),
    make('charm-one','charm',1,4)
   ];
   profile.equipped={weapon:null,armor:'coat-rare-low',charm:null};
   profile.shards=0;
   return {inventory:JSON.stringify(profile.inventory),saved:localStorage.getItem('particle-world-expedition-v1')};
  })()`);
  await h.page.locator('#packOpen').click();
  await h.page.getByRole('button',{name:'防具',exact:true}).click();
  assert.deepEqual(await labels(),[
   '探索者のコート Lv.3 装備中','探索者のコート Lv.5','探索者のコート Lv.9','探索者のコート Lv.2'
  ],'default order keeps the equipped item first');
  assert.match(await h.page.locator('.gearTop').innerText(),/所持 5\/120/,'capacity shows the whole inventory, not the filtered view');
  assert.match(await h.page.locator('.gearList > .gearHint').innerText(),/4件表示 \/ 所持 5\/120/);

  await h.page.getByLabel('所持品の並び順',{exact:true}).selectOption('level');
  assert.deepEqual(await labels(),[
   '探索者のコート Lv.9','探索者のコート Lv.5','探索者のコート Lv.3 装備中','探索者のコート Lv.2'
  ],'level sort orders every card while keeping equipped state');
  await h.page.getByRole('button',{name:'探索者のコート Lv.9',exact:true}).click();
  await h.page.getByLabel('所持品の並び順',{exact:true}).selectOption('rarity');
  assert.deepEqual(await labels(),[
   '探索者のコート Lv.5','探索者のコート Lv.9','探索者のコート Lv.3 装備中','探索者のコート Lv.2'
  ],'rarity sort does not drop or duplicate cards');
  assert.equal(await pressed(),'探索者のコート Lv.9','changing the sort keeps the selected item');

  await h.page.getByLabel('所持品のレアリティ絞り込み',{exact:true}).selectOption('2');
  assert.deepEqual(await labels(),[
   '探索者のコート Lv.5','探索者のコート Lv.3 装備中'
  ],'rarity filter keeps the equipped item available for comparison');
  assert.match(await h.page.locator('.gearList > .gearHint').innerText(),/2件表示 \/ 所持 5\/120/);
  await h.page.getByRole('button',{name:'探索者のコート Lv.5',exact:true}).click();
  assert.equal(await h.page.locator('.gearDetail .gearSalvage').innerText(),'分解 +8破片','selected filtered item still offers salvage');

  await h.page.getByLabel('所持品のレアリティ絞り込み',{exact:true}).selectOption('0');
  assert.deepEqual(await labels(),[
   '探索者のコート Lv.3 装備中','探索者のコート Lv.2'
  ],'switching the filter only changes the visible cards');
  assert.equal(await pressed(),'探索者のコート Lv.3 装備中','a hidden selection falls back to the equipped item');
  assert.equal(await h.page.locator('.gearDetail .gearEquip').innerText(),'装備中');
  assert.equal(await h.page.locator('.gearDetail .gearEquip').isDisabled(),true);
  assert.equal(await h.page.locator('.gearDetail .gearSalvage').count(),0,'equipped gear cannot be salvaged');

  await h.page.getByRole('button',{name:'並び順と絞り込みを解除',exact:true}).click();
  assert.equal(await h.page.getByLabel('所持品の並び順',{exact:true}).inputValue(),'default');
  assert.equal(await h.page.getByLabel('所持品のレアリティ絞り込み',{exact:true}).inputValue(),'all');
  assert.equal((await labels()).length,4,'reset restores every item');

  await h.page.getByRole('button',{name:'護符',exact:true}).click();
  assert.equal(await pressed(),'炉心の護符 Lv.4','tab switch selects the equipped item of that slot');
  await h.page.getByRole('button',{name:'防具',exact:true}).click();
  assert.equal(await pressed(),'探索者のコート Lv.3 装備中','returning to a tab keeps equipped selection');

  await h.page.getByLabel('所持品のレアリティ絞り込み',{exact:true}).selectOption('2');
  await h.page.keyboard.press('Escape');
  await h.page.locator('#packOpen').click();
  assert.equal(await h.page.getByLabel('所持品の並び順',{exact:true}).inputValue(),'default');
  assert.equal(await h.page.getByLabel('所持品のレアリティ絞り込み',{exact:true}).inputValue(),'all','reopening the pack starts unfiltered');

  await h.page.setViewportSize({width:390,height:844});
  const heights=await h.page.locator('.gearFilters select').evaluateAll(nodes=>nodes.map(node=>node.getBoundingClientRect().height));
  assert.deepEqual(heights.map(height=>height>=40),[true,true],'sort and filter controls are touch sized');

  const after=await run(`[JSON.stringify(profile.inventory),localStorage.getItem('particle-world-expedition-v1'),profile.inventory.length]`);
  assert.equal(after[0],before.inventory,'sorting and filtering never reorder or mutate the owned inventory');
  assert.equal(after[1],before.saved,'sorting and filtering never write save data');
  assert.equal(after[2],5,'the owned item count is unchanged');
  assert.deepEqual(errors,[]);
  console.log('PASS RPG-008: inventory sort, rarity filter, equipped pinning, selection, salvage and save integrity');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
