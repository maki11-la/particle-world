const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness(), errors=[];
 h.page.on('pageerror',e=>errors.push(e.message));
 const run=code=>h.page.evaluate(code=>window.__test.run(code),code);
 try {
  await h.page.setViewportSize({width:390,height:760});
  await h.page.goto(h.url+'/?scene=adventure');
  await run(`
   enemies=[];profile.shards=0;
   profile.inventory=Array.from({length:36},(_,i)=>({id:'i'+i,base:'coat',level:1,rarity:0,affixes:[]}));
   Expedition.equip(profile,'i0');
   window.dropTest=(id,rarity)=>{
    const d={item:{id,base:'coat',level:4,rarity,affixes:[]},x:p.x+3,y:p.y+6,vy:0};
    adventure.drops.push(d);collectDrop(d);
   };
   window.dropTest('rare',1);
  `);
  const dialog=h.page.locator('#expeditionDialog');
  const select=dialog.locator('select');
  assert.equal(await run('gamePaused'),true);
  assert.equal(await select.locator('option[value=i0]').count(),0);
  assert.ok(await dialog.locator('.gearEquip').isDisabled());
  await h.page.keyboard.press('Escape');
  assert.notEqual(await h.page.evaluate(()=>document.activeElement.tagName),'SELECT');
  await run('expeditionStep()');
  assert.deepEqual(await run('[gamePaused,profile.shards,adventure.drops.length]'),[false,0,1]);
  await h.page.keyboard.press('e');
  await select.selectOption('i1');
  await dialog.locator('.gearEquip').click();
  assert.deepEqual(await run('[profile.shards,profile.inventory.length,profile.equipped.armor,adventure.drops.length,profile.inventory.some(i=>i.id==="i1"),profile.inventory.at(-1).id]'),[2,36,'i0',0,false,'rare']);
  await run('window.dropTest("epic",2)');
  await dialog.locator('.gearSalvage').click();
  assert.deepEqual(await run('[profile.shards,adventure.drops.length,gamePaused]'),[10,0,false]);
  await run('window.dropTest("normal",0)');
  assert.deepEqual(await run('[profile.shards,adventure.drops.length,gamePaused,battle.notice.includes("分解")]'),[12,0,false,true]);
  await h.page.reload();
  assert.deepEqual(await run('[profile.shards,profile.inventory.length,profile.inventory.at(-1).id]'),[12,36,'rare']);
  assert.deepEqual(errors,[]);
  console.log('PASS overflow: defer, swap, equipped protection, salvage, auto-conversion, reload');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
