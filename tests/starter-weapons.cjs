const assert=require('node:assert/strict'),M=require('../expedition.js'),{harness}=require('./harness.cjs');
(async()=>{
 const bases=M.starterKeys;
 assert.deepEqual(bases,[...M.weaponKeys,'ramStaff']);
 const legacy=M.fresh(),raw=JSON.stringify(legacy);
 assert.deepEqual(M.readSave(raw),legacy);
 assert.equal(M.starterWeapon(legacy),'blade');
 assert.equal(M.selectStarterWeapon(legacy,'coat'),false);
 assert.deepEqual(M.readSave(JSON.stringify({...legacy,starterWeapon:'not-a-weapon'})),null);
 assert.deepEqual(M.readSave(JSON.stringify({...legacy,starterWeapon:'chainBlade'})).starterWeapon,'chainBlade');
 const h=await harness(),{page}=h,errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 try{
  await page.addInitScript(()=>requestAnimationFrame=()=>0);
  await page.setViewportSize({width:390,height:844});
  // Normal first entry defaults to the high-resolution ram-staff avatar.
  await page.goto(h.url+'/?scene=adventure&seed=456');
  await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'));
  assert.deepEqual(await run('[heldTool,Expedition.starterWeapon(profile),profile.equipped.weapon,profile.inventory.length]'),[23,'ramStaff',null,0]);
  await page.waitForFunction(()=>ElenMotion.load().naturalWidth>0);
  await run('draw();persistProfile()');
  await page.reload();
  await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'));
  assert.deepEqual(await run('[heldTool,Expedition.starterWeapon(profile)]'),[23,'ramStaff']);
  await page.locator('#packOpen').click();
  assert.equal(await page.locator('#starterWeaponChoice').inputValue(),'ramStaff');
  await page.locator('#starterWeaponChoice').selectOption('blade');
  await page.locator('#panelClose').click();
  await page.reload();
  await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'));
  assert.deepEqual(await run('[heldTool,Expedition.starterWeapon(profile),profile.starterWeapon]'),[4,'blade',undefined]);
  // Import a valid legacy profile (implicit blade) over a new default.
  await page.locator('#packOpen').click();
  await page.locator('#starterWeaponChoice').selectOption('ramStaff');
  await page.locator('#panelClose').click();
  assert.ok(await run("(()=>{const next=JSON.parse(JSON.stringify(profile));delete next.starterWeapon;return importProfile(Expedition.readSave(JSON.stringify(next)))})()"));
  assert.equal(await run('heldTool'),4);
  await page.reload();
  await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'));
  assert.equal(await run('heldTool'),4);
  // A separate legacy terrain slot remains unchanged.
  await page.goto(h.url+'/?scene=adventure&terrain=wild-v2&seed=456');
  await page.waitForFunction(()=>window.__test?.run('!!adventure'));
  assert.deepEqual(await run('[profile.inventory.length,profile.level,profile.equipped.weapon,heldTool]'),[0,1,null,4]);
  await page.locator('#packOpen').click();
  const picker=page.locator('#starterWeaponChoice');
  assert.equal(await picker.count(),1);
  assert.deepEqual(await picker.locator('option').evaluateAll(nodes=>nodes.map(n=>n.value)),bases);
  assert.ok(await picker.evaluate(el=>el.getBoundingClientRect().height>=40));
  for(const base of [...bases.filter(b=>b!=='blade'),'blade']){
   await picker.selectOption(base);
   assert.deepEqual(await run('[heldTool,Expedition.starterWeapon(profile),profile.equipped.weapon,profile.inventory.length,profile.level,profile.shards]'),
    [M.defs[base].tool,base,null,0,1,0]);
   assert.match(await page.locator('.gearCurrent').innerText(),new RegExp(base==='blade'?'初期ガンブレード':M.defs[base].name));
   assert.equal(await page.locator('.gearDetail .gearSalvage').count(),0);
  }
  await picker.selectOption('chainBlade');
  await page.locator('#panelClose').click();
  await run(`(()=>{enemies=[];p.x=100;p.y=70;p.dir=1;vy=0;for(let x=60;x<150;x++)for(let y=35;y<95;y++)put(x,y,y===p.y+p.h?2:0);rebuild();return gamePaused})()`);
  // The changed held-tool is used by the actual gameplay attack path.
  await page.keyboard.press('KeyF');
  assert.equal(await run('!!activeSwing'),true,'selected starter produces normal chainBlade attack');
  await run('cancelPlayerAttack();0');
  await page.reload();
  await page.waitForFunction(()=>window.__test?.run('!!adventure'));
  assert.deepEqual(await run('[heldTool,Expedition.starterWeapon(profile),profile.inventory.length]'),[18,'chainBlade',0]);
  const before=await run(`(()=>{profile.level=5;profile.shards=13;profile.inventory=[{id:'found',base:'boostHammer',rarity:2,level:4,affixes:[]},{id:'coat',base:'coat',rarity:1,level:3,affixes:[]}];Expedition.equip(profile,'found');Expedition.equip(profile,'coat');applyEquipment(false);return JSON.stringify(profile.inventory)})()`);
  await page.locator('#packOpen').click();
  await picker.selectOption('shotgun');
  assert.deepEqual(await run('[heldTool,profile.equipped.weapon,profile.equipped.armor,profile.level,profile.shards,JSON.stringify(profile.inventory)]'),[17,null,'coat',5,13,before]);
  await page.locator('.gearCard').filter({hasText:'ブーストハンマー'}).click();
  await page.locator('.gearEquip').click();
  assert.deepEqual(await run('[heldTool,profile.equipped.weapon,profile.equipped.armor,JSON.stringify(profile.inventory)]'),[16,'found','coat',before]);
  // The saved previous virtual choice is still selectable even without changing the select value.
  await page.getByRole('button',{name:'初期武器を装備',exact:true}).click();
  assert.deepEqual(await run('[heldTool,profile.equipped.weapon,JSON.stringify(profile.inventory)]'),[17,null,before]);
  await page.keyboard.press('Escape');
  await page.reload();
  await page.waitForFunction(()=>window.__test?.run('!!adventure'));
  assert.deepEqual(await run('[heldTool,profile.inventory.length,profile.level,profile.shards,profile.equipped.armor]'),[17,2,5,13,'coat']);
  await page.goto(h.url+'/?scene=play-lab');
  await page.waitForFunction(()=>window.__test?.run('!!adventure'));
  assert.deepEqual(await run('[profile.inventory.length,heldTool]'),[7,4],'lab retains original gear fixture and starter');
  await page.locator('#packOpen').click();
  assert.equal(await page.locator('#starterWeaponChoice').count(),0,'lab keeps its own all-weapons controller');
  assert.deepEqual(errors,[]);
  console.log('PASS starter weapons: all starters available without loot, real UI/attack, reload, old saves, found gear and lab isolation');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
