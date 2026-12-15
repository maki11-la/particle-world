const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness(),errors=[];
 h.page.on('pageerror',e=>errors.push(e.message));
 const run=code=>h.page.evaluate(code=>window.__test.run(code),code);
 try{
  await h.page.goto(h.url+'/?scene=building');
  await h.page.waitForTimeout(250);
  assert.equal(await run('R'),2,'office destruction preserves 2x particles');
  assert.equal(await run('effectiveTool().kind'),'launcher','office keeps launcher');
  assert.equal(await run('rocketLauncher.cooldown'),30,'rocket recovery is shorter');
  await h.page.keyboard.down('a');assert.equal(await run('keys.left'),true);
  await h.page.keyboard.up('a');assert.equal(await run('keys.left'),false);
  await h.page.keyboard.down('w');assert.equal(await run('keys.jump'),true);
  await h.page.keyboard.up('w');assert.equal(await run('keys.jump'),false);
  await h.page.keyboard.down('j');assert.equal(await run('keys.hit'),true);
  await h.page.keyboard.up('j');assert.equal(await run('keys.hit'),false);
  await h.page.keyboard.press('x');assert.equal(await run('facility.floor'),1,'X goes up a floor');
  await h.page.keyboard.press('z');assert.equal(await run('facility.floor'),0,'Z goes down a floor');
  await h.page.keyboard.press('c');assert.equal(await run('facility.layer'),1,'C switches depth layer');
  await h.page.keyboard.press('q');assert.equal(await run('strikeAngle'),0,'Q cycles attack angle');
  await h.page.keyboard.press('r');assert.equal(await run('facility.floor'),0,'R resets demo');
  assert.deepEqual(await run(`(()=>{
   const top=officeViewY();
   for(let y=top;y<top+60*R;y++)for(let x=cam;x<cam+V;x++){
    const i=x+y*W;
    if(!openFlameCell(i))continue;
    const alpha=4*(x-cam+(y-top)*V)+3,previous=flameAir.get(i);
    flameAir.set(i,1);drawOfficeFlames();
    const drawn=officeFlamePixels.data[alpha]>0;
    flameAir.delete(i);drawOfficeFlames();
    const cleared=officeFlamePixels.data[alpha]===0;
    if(previous!==undefined)flameAir.set(i,previous);
    return [drawn,cleared];
   }
   return [false,false];
  })()`),[true,true],'fire overlay draws and clears the previous pixel in the office demo');
  await run('gameShockFX.push({x:p.x+8,y:p.y,t:12,life:12})');
  assert.equal(await run('gameShockFX.length'),1,'impact ring state is initialized');
  await h.page.getByRole('button',{name:'戦闘',exact:true}).click();
  await h.page.keyboard.press('2');assert.equal(await run('heldTool'),2,'2 selects axe');
  await h.page.keyboard.press(']');assert.equal(await run('heldTool'),3,'] cycles weapon');
  await h.page.keyboard.press('4');assert.equal(await run('heldTool'),4,'4 selects greatsword');
  const variant=await run('Expedition.weaponVariants[0].tool');
  await h.page.locator('#heldTool').selectOption(String(variant));
  assert.equal(await run('heldTool'),variant,'existing extra weapon variants are selectable');
  await h.page.keyboard.press('0');assert.equal(await run('heldTool'),0,'0 selects fists');
  // The button uses location.assign; a completed click alone does not mean the editor has loaded.
  await Promise.all([
   h.page.waitForURL(url=>url.searchParams.get('scene')==='character',{waitUntil:'domcontentloaded'}),
   h.page.getByRole('button',{name:'キャラクリ',exact:true}).click()
  ]);
  await h.page.locator('#characterScreen').waitFor({state:'visible'});
  assert.equal(await h.page.locator('#game').isVisible(),false,'character editor remains separate from the game canvas');
  await h.page.goto(h.url+'/?scene=adventure');
  await h.page.keyboard.press('i');
  assert.equal(await h.page.locator('#expeditionDialog').evaluate(el=>el.open),true,'I opens equipment');
  assert.deepEqual(errors,[],'no script exceptions');
  console.log('PASS keyboard and impact: movement/attack aliases, office shortcuts, weapon selection, inventory, effects');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
