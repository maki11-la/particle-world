const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness(),page=h.page;
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 try{
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;});
  await page.goto(h.url+'/?scene=adventure');
  const result=await run(`(()=>{
   gamePaused=true;p.x=35;p.y=96;
   if(nearbySalvage())throw Error('intact furniture should stay in place');
   const tags=new Set(groups.map(b=>b.fixture?.id).filter(Boolean));
   gameShock(40,107,true);
   const target=nearbySalvage();
   if(!target)throw Error('bench did not break');
   p.x=115;
   if(recoverFurniture(target.id))throw Error('remote pickup');
   p.x=35;
   return [[...tags].sort(),target.id];
  })()`);
  assert.deepEqual(result,[require('../expedition.js').map.allRooms.flatMap(r=>r.objects.map(o=>o.id)).sort(),'hall.bench']);
  const offer=await run('salvageOffer()');
  assert.ok(offer.wood>0&&offer.metal>0);
  await run('profile.world.materials.wood=999999');
  const beforeFull=await run("JSON.stringify([profile.world.materials,profile.world.removed,groups.filter(b=>b.fixture?.id==='hall.bench').map(b=>Array.from(b.cells))])");
  assert.equal(await run("recoverFurniture('hall.bench')"),false);
  assert.equal(await run("JSON.stringify([profile.world.materials,profile.world.removed,groups.filter(b=>b.fixture?.id==='hall.bench').map(b=>Array.from(b.cells))])"),beforeFull);
  await page.locator('#packOpen').click();
  const collect=page.getByRole('button',{name:/待合ベンチ.*建材を回収/});
  assert.equal(await collect.isEnabled(),false);
  assert.ok(await page.getByText('回収予定：木材 '+offer.wood+' ／ 金属 '+offer.metal+'（建材の空きが足りません）',{exact:true}).isVisible());
  await page.getByRole('button',{name:'編集を閉じる',exact:true}).click();
  await run('profile.world.materials.wood=0');
  await page.locator('#packOpen').click();
  await collect.click();
  const supplies=await run('profile.world.materials');
  assert.deepEqual(supplies,{wood:offer.wood,metal:offer.metal},'preview matches the full credited yield');
  assert.equal(await run("recoverFurniture('hall.bench')"),false);
  assert.equal(await run("groups.some(b=>b.fixture?.id==='hall.bench')"),false);
  assert.equal(await page.getByRole('button',{name:/待合ベンチ.*建材を回収/}).count(),0);
  await page.reload();
  for(const command of ['gamePaused=true','expeditionInit()']){
   assert.deepEqual(await run(command+";[profile.world.materials,profile.world.removed,a[40+107*W],groups.some(b=>b.fixture?.id==='hall.case')]"),
    [supplies,['hall.bench'],0,true]);
  }
  // Both real stacked crates split on one impact. The field action must
  // choose the visible nearer upper one without using the gear dialog.
  await run(`gamePaused=false;enemies=[];gameShock(169,107,true);
   p.x=156;p.y=96;p.dir=1;vy=0;refreshExpeditionContext()`);
  const prompt=page.locator('#contextPreview'),dialog=page.locator('#expeditionDialog');
  const state=()=>run(`JSON.stringify({
   stock:profile.world.materials,removed:profile.world.removed,ledger:profile.world.facility,
   hints:[...adventure.facilityHints],
   crates:groups.filter(b=>['hall.case','hall.upper-case'].includes(b.fixture?.id)).map(b=>
    [b.id,b.fixture.id,Array.from(b.cells,i=>[i,owner[i],a[i],heat.get(i),cellDamage(i)])]),
   bond:bondScars.get(window.salvageBond)})`);
  for(const id of ['hall.case','hall.upper-case']){
   assert.equal(await run(`groups.some(b=>b.fixture?.id==='${id}'&&b.cells.length<b.fixture.originalSize&&
    b.cells.some(i=>Math.hypot(i%W-(p.x+p.w/2),Math.floor(i/W)-(p.y+p.h/2))<13&&
     lineClear(p.x+p.w/2,p.y+p.h/2,i%W,Math.floor(i/W))))`),true,id+' is both broken and visible');
  }
  assert.match(await prompt.textContent(),/積まれた手荷物箱の建材を回収/);
  const upper=await run('salvageOffer()');
  assert.equal(upper.id,'hall.upper-case');assert.ok(upper.wood>0&&upper.metal>0);
  await run(`(()=>{
   const b=groups.find(b=>b.fixture?.id==='hall.upper-case'&&b.cells.length>5);
   const i=b.cells.find(i=>i%W<W-1&&owner[i+1]===b.id);
   if(i===undefined)throw Error('Need two adjacent genuine fixture cells');
   window.salvageCells=[i,i+1];window.salvageBond=gridKey(i,i+1);
   heat.set(i,.27);setCellDamage(i,.3125);bondScars.set(salvageBond,.375);
  })()`);
  await run('profile.world.materials.metal=999999');
  const beforeBlocked=await state();
  await page.keyboard.press('KeyE');
  assert.equal(await state(),beforeBlocked,'metal capacity blocks the entire field yield');
  assert.match(await run('battle.notice'),/建材の空きが足りません/);
  // Terrain may change between the shown action and a press: never take a
  // blocked target, jump under its stale label, or collect through a wall.
  await run('for(let y=96;y<112;y++)put(164,y,2);p.dir=1');
  await page.keyboard.press('KeyE');
  assert.equal(await state(),beforeBlocked);
  assert.equal(await run('vy'),0);
  assert.match(await prompt.textContent(),/対象が変わりました/);
  await run(`for(let y=96;y<112;y++)put(164,y,0);profile.world.materials.metal=${supplies.metal};
   p.dir=1;refreshExpeditionContext();p.dir=-1`);
  const afterCapacity=await state();
  await page.keyboard.press('KeyE');
  assert.equal(await state(),afterCapacity,'facing away invalidates the displayed recovery');
  assert.equal(await run('vy'),0);
  await run('p.dir=1;refreshExpeditionContext()');
  const beforeSave=await state(),durable=await run('localStorage.getItem(saveKey)');
  await run(`window.originalWrite=Storage.prototype.setItem;window.primaryWrites=0;window.failSalvage=true;
   Storage.prototype.setItem=function(key,value){
    if(key===saveKey){window.primaryWrites++;if(window.failSalvage)throw new DOMException('test quota','QuotaExceededError')}
    return originalWrite.call(this,key,value);
   }`);
  await page.keyboard.press('KeyE');
  assert.equal(await run('primaryWrites'),1,'one real attempt to write the primary save');
  assert.equal(await run('localStorage.getItem(saveKey)'),durable);
  assert.equal(await state(),beforeSave,'failure preserves both crates, heat, fatigue, bond and ledger');
  assert.match(await run('battle.notice'),/保存できなかった/);
  assert.equal(await dialog.isVisible(),false);
  await run('window.failSalvage=false');
  await page.keyboard.down('KeyE');
  await page.keyboard.down('KeyE');
  await page.keyboard.up('KeyE');
  assert.equal(await run('primaryWrites'),2,'the held field action commits only once on retry');
  assert.deepEqual(await run('profile.world.materials'),{wood:supplies.wood+upper.wood,metal:supplies.metal+upper.metal});
  assert.deepEqual(await run('profile.world.removed'),['hall.bench','hall.upper-case']);
  assert.equal(await run(`JSON.stringify([groups.some(b=>b.fixture?.id==='hall.upper-case'),
   groups.some(b=>b.fixture?.id==='hall.case'),salvageCells.every(i=>!a[i]&&!owner[i]&&!heat.has(i)&&!cellDamage(i)),bondScars.has(salvageBond)])`),
   '[false,true,true,false]');
  const current=await run('Expedition.readSave(localStorage.getItem(saveKey)).world');
  const ledgerEvents=current.facility.events.filter(event=>event.cause==='salvage'&&event.id==='hall:fixture:hall.upper-case');
  assert.equal(ledgerEvents.length,1);
  assert.equal(ledgerEvents[0].after,0);
  assert.equal(current.terrain.bodies.some(body=>body.fixture==='hall.upper-case'),false);
  assert.equal(current.terrain.bodies.some(body=>body.fixture==='hall.case'),true);
  assert.equal(await dialog.isVisible(),false,'field pickup never opened the equipment dialog');

  // Step through the real hall doors and then reload. The other broken
  // crate remains independently collectible by the legacy menu.
  await run(`Storage.prototype.setItem=originalWrite;
   p.x=62;p.y=96;p.dir=1;refreshExpeditionContext()`);
  await page.keyboard.press('KeyE');
  assert.equal(await run('adventure.room'),'workshop');
  await run(`p.x=expRoomBase()+62;p.y=96;p.dir=1;refreshExpeditionContext()`);
  await page.keyboard.press('KeyE');
  assert.equal(await run('adventure.room'),'hall');
  await page.reload();
  await run('p.x=156;p.y=96;p.dir=1;refreshExpeditionContext()');
  assert.deepEqual(await run('profile.world.materials'),current.materials);
  assert.deepEqual(await run('profile.world.removed'),current.removed);
  assert.equal(await run(`groups.some(b=>b.fixture?.id==='hall.upper-case')`),false);
  assert.match(await prompt.textContent(),/^手荷物箱の建材を回収$/);
  const lower=await run('salvageOffer()');
  assert.equal(lower.id,'hall.case');
  await run(`window.originalWrite=Storage.prototype.setItem;window.primaryWrites=0;
   Storage.prototype.setItem=function(key,value){if(key===saveKey)window.primaryWrites++;return originalWrite.call(this,key,value)}`);
  await page.locator('#packOpen').click();
  await page.getByRole('button',{name:/^手荷物箱の残骸.*建材を回収$/}).click();
  assert.equal(await run('primaryWrites'),1,'the legacy menu uses the same single write');
  assert.deepEqual(await run('profile.world.materials'),{wood:current.materials.wood+lower.wood,metal:current.materials.metal+lower.metal});
  assert.deepEqual(await run('profile.world.removed'),['hall.bench','hall.upper-case','hall.case']);
  // A fresh expedition: ordinary movement alone must reach a genuine
  // damaged fragment, not just the wider manual prompt radius.
  await run(`Object.assign(profile,Expedition.fresh());delete profile.checkpoint;expeditionInit();enemies=[];
   p.x=26;p.y=96;p.dir=1;gameShock(40,107,true);refreshExpeditionContext()`);
  assert.match(await prompt.textContent(),/待合ベンチの建材を回収/);
  const automatic=await run('salvageOffer()');
  const savedBefore=await run('localStorage.getItem(saveKey)');
  await page.keyboard.down('KeyD');
  await run('for(let i=0;i<3;i++)sim()');
  assert.deepEqual(await run('profile.world.removed'),[],'not in contact yet');
  await run('sim()');
  await page.keyboard.up('KeyD');
  assert.notEqual(await run('localStorage.getItem(saveKey)'),savedBefore);
  assert.ok(await run('p.x>26'),'the actual movement key approached the bench');
  assert.deepEqual(await run('[profile.world.removed,profile.world.materials,profile.inventory]'),
   [['hall.bench'],{wood:automatic.wood,metal:automatic.metal},[]]);
  assert.equal(await dialog.isVisible(),false);
  await run('for(let i=0;i<12;i++)sim()');
  await page.reload();
  assert.deepEqual(await run('[profile.world.removed,profile.world.materials]'),
   [['hall.bench'],{wood:automatic.wood,metal:automatic.metal}]);
  // Stationary, facing away: no collect while paused or full. A failing
  // save keeps the fragments, throttles retries, and then commits once.
  await run(`Object.assign(profile,Expedition.fresh());delete profile.checkpoint;expeditionInit();enemies=[];
   p.x=33;p.y=96;p.dir=-1;expeditionStep()`);
  assert.deepEqual(await run('profile.world.removed'),[],'no intact furniture removed');
  await run(`gameShock(40,107,true);gamePaused=true;expeditionStep()`);
  assert.deepEqual(await run('profile.world.removed'),[],'paused');
  await run('gamePaused=false;profile.world.materials.metal=999999;expeditionStep()');
  assert.deepEqual(await run('[profile.world.removed,profile.world.materials]'),[[],{wood:0,metal:999999}]);
  await run(`profile.world.materials.metal=0;window.savedWrite=writeSave;window.attempts=0;
   writeSave=()=>{attempts++;throw Error('quota')};for(let i=0;i<20;i++){tick++;expeditionStep()}`);
  assert.deepEqual(await run("[attempts,profile.world.removed,profile.world.materials,groups.some(b=>b.fixture?.id==='hall.bench')]"),
   [1,[],{wood:0,metal:0},true]);
  await run('writeSave=savedWrite;tick+=60;expeditionStep();expeditionStep()');
  assert.deepEqual(await run('[profile.world.removed,profile.world.materials]'),
   [['hall.bench'],{wood:automatic.wood,metal:automatic.metal}]);
  console.log('PASS furniture removal: contact without an action, capacity and save retry, legacy menu, real field key, nearest visible fixture, capacity and stale action, atomic retry, revisit and reload');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
