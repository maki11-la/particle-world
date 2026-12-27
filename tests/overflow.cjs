const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness(),errors=[];
 h.page.on('pageerror',e=>errors.push(e.message));
 const run=code=>h.page.evaluate(code=>window.__test.run(code),code);
 try{
  await h.page.setViewportSize({width:390,height:760});
  // Advance game frames explicitly: the pickup/attack fixture can otherwise
  // move the inventory button when a later objective changes its wrap.
  await h.page.addInitScript(()=>{window.requestAnimationFrame=()=>1});
  await h.page.goto(h.url+'/?scene=adventure&terrain=classic');
  await run("enemies=[];profile.shards=0;profile.inventory=Array.from({length:36},(_,i)=>({id:'i'+i,base:'coat',level:1,rarity:0,affixes:[]}));Expedition.equip(profile,'i0');window.dropTest=(id,rarity,base='coat')=>{let d={item:{id,base,level:4,rarity,affixes:[]},x:p.x+3,y:p.y+6,vy:0};adventure.drops.push(d);collectDrop(d);};window.dropTest('rare',1);");
  assert.deepEqual(await run('[gamePaused,profile.inventory.length,adventure.drops.length,profile.inventory.at(-1).id]'),[false,37,0,'rare']);
  assert.equal(await h.page.locator('#expeditionDialog').evaluate(d=>d.open),false);
  await run("profile.inventory=Array.from({length:Expedition.inventoryLimit},(_,i)=>({id:'i'+i,base:'coat',level:1,rarity:0,affixes:[]}));window.dropTest('epic',2);window.dropTest('normal',0);");
  assert.deepEqual(await run('[gamePaused,profile.shards,adventure.drops.length,profile.inventory.length]'),[false,2,1,120]);
  await run("collectDrop(adventure.drops[0],true);");
  assert.equal(await run('gamePaused'),false);
  assert.equal(await run('Expedition.salvage(profile,"i0")'),false);
  await run("Expedition.salvage(profile,'i1');collectDrop(adventure.drops[0]);");
  assert.deepEqual(await run('[profile.shards,profile.inventory.length,profile.equipped.armor,adventure.drops.length,profile.inventory.at(-1).id]'),[4,120,'i0',0,'epic']);
  await h.page.reload();
  await run('for(let n=1;n<=16;n++)frame(n*17)');
  assert.ok(await run('tick>=15'),'initial HUD update runs before the inventory click');
  assert.deepEqual(await run('[profile.shards,profile.inventory.length,profile.inventory.at(-1).id]'),[4,120,'epic']);
  assert.deepEqual(await run("(()=>{profile.inventory=[];profile.equipped.armor=null;heldTool=4;activeSwing=null;cool=0;swing(1);let attack=activeSwing;if(!attack)throw Error('attack fixture');window.dropTest=(id,rarity,base)=>{let d={item:{id,base,level:4,rarity,affixes:[]},x:p.x+3,y:p.y+6,vy:0};adventure.drops.push(d);collectDrop(d);};window.dropTest('armor',1,'coat');return [activeSwing===attack,profile.equipped.armor,gamePaused,battle.max>100]})()"),[true,'armor',false,true]);
  const dialog=h.page.locator('#expeditionDialog');
  await h.page.locator('#packOpen').click();
  await dialog.waitFor({state:'visible'});
  assert.equal(await run('gamePaused'),true);
  assert.ok((await h.page.locator('.gearTop').innerText()).includes('/120'));
  await h.page.keyboard.press('Escape');
  await dialog.waitFor({state:'hidden'});
  assert.equal(await run('gamePaused'),false);
  assert.deepEqual(errors,[]);
  console.log('PASS non-modal pickup, 120 item save/reload, full capacity rare preservation, armor pickup preserves attack, manual inventory');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});