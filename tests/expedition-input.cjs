const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness(),page=h.page,errors=[];
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;});
  await page.setViewportSize({width:390,height:844});await page.goto(h.url+'/?scene=adventure&terrain=classic');
  await run('enemies=[];p.x=60;p.y=96;vy=0;gamePaused=false');
  await page.keyboard.press('d');
  assert.equal(await run('dash'),0);
  await page.keyboard.press('d');
  assert.deepEqual(await run('[dash,dodgeDir,playerInv]'),[8,1,0],'double-tap is movement, not an invulnerable dodge');
  await page.keyboard.press('f');
  assert.deepEqual(await run('[dash,pendingCharge]'),[8,1],'attack is queued rather than canceling a dash');
  await page.keyboard.press('Shift');
  assert.equal(await run('adventure.parryUntil'),0,'parry does not cancel an active dash');
  await run('dash=0;dodgeCooldown=0;adventure.moveTap=null');
  await page.keyboard.press('Shift');
  assert.ok(await run('adventure.parryUntil>tick&&dash===0'),'ordinary Shift still parries');
  await run('adventure.parryUntil=0;dodgeCooldown=0;adventure.moveTap=null');
  const left=page.locator('[data-key="left"]');
  await left.click();
  await left.click();
  assert.deepEqual(await run('[dash,dodgeDir]'),[8,-1],'screen movement button uses the same double-tap');
  await run('dash=0;dodgeCooldown=0;adventure.moveTap=null;adventure.parryUntil=0;p.dir=1');
  const aim=page.getByLabel('射撃の照準',{exact:true});
  assert.ok(await aim.isVisible());
  await page.keyboard.press('z');
  assert.ok(await run('manualRangedAim()<0'));
  await aim.evaluate(el=>{el.value='30';el.dispatchEvent(new Event('input',{bubbles:true}))});
  assert.ok(Math.abs(await run('gunbladeAim()')-Math.PI/6)<1e-9);
  await page.keyboard.press('g');
  assert.ok(Math.abs(await run('adventure.fireAngle')-Math.PI/6)<1e-9,'the virtual shot uses the selected angle');
  await page.keyboard.press('q');
  assert.equal(await run('manualRangedAim()'),null);
  assert.match(await page.locator('#flameAngleValue').textContent(),/^自動/);
  const stances=await run(`(()=>{
   const stance=base=>{
    let item={id:'test-'+base,base,rarity:0,level:1,affixes:[]};
    profile.inventory.push(item);profile.equipped.weapon=item.id;applyEquipment();
    let q=displayedPose().pose;return [q.angle,q.hx,q.hy];
   };
   return [stance('boostHammer'),stance('chainBlade'),stance('powerFist'),stance('blade')];
  })()`);
  assert.equal(new Set(stances.map(r=>JSON.stringify(r))).size,4,'visual idle poses distinguish the weapons');
  await run("(()=>{let item={id:'flame',base:'flamethrower',rarity:0,level:1,affixes:[]};profile.inventory.push(item);profile.equipped.weapon=item.id;applyEquipment()})()");
  assert.ok(await page.getByLabel('火炎放射の照準',{exact:true}).isVisible());
  await page.keyboard.press('x');
  assert.ok(await run('adventure.flameAngle>0'));
  await page.keyboard.press('q');
  assert.equal(await run('adventure.flameAngle'),null);
  assert.deepEqual(errors,[]);
  console.log('PASS CBT-013: keyboard/screen dash, separate parry, fixed/auto shot aim, flame aim and distinct idle poses');
 }finally{await h.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
