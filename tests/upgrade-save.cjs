const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');

(async()=>{
 const h=await harness(),page=h.page,errors=[];
 const run=code=>page.evaluate(source=>window.__test.run(source),code);
 const state=()=>run(`[profile.inventory,profile.equipped,profile.world.materials,profile.checkpoint,
  profile.world.terrain,battle.hp,battle.max,localStorage.getItem(saveKey)]`);
 page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>0});
  await page.setViewportSize({width:390,height:844});
  await page.goto(h.url+'/?scene=adventure');
  // The field service can manufacture gear; the hideout panel upgrades it.
  await run(`
   for(const e of enemies)defeatEnemy(e);expeditionStep();
   expEnter('workshop');for(const e of enemies)defeatEnemy(e);expeditionStep();
   window.reach=x=>{p.x=expRoomBase()+x;p.y=96;p.dir=1;vy=xrem=yrem=0};
   reach(95);if(!placeHome())throw Error('home');
   profile.world.materials={wood:40,metal:40};
   if(!changePart(1,'workbench','wood',false,20))throw Error('workbench');
   reach(113);window.bench=expeditionCraftCandidate(expRoom());
   window.coatQuote=fieldCraftServiceOffer(bench).options.find(o=>o.id==='craft:coat').token;
   window.coat=applyFieldCraftService(bench,'craft:coat',coatQuote).item;
   Expedition.equip(profile,coat.id);applyEquipment();persistProfile();
  `);
  const [id,level]=await run('[coat.id,coat.level]');
  assert.equal(await run('upgradeGear(coat.id)'),false,'a field crafting offer does not grant upgrade permission');
  await run(`reach(95);persistProfile();window.writes=[];window.fail=true;
   window.origWrite=Storage.prototype.setItem;
   Storage.prototype.setItem=function(key,value){
    if(key===saveKey){
     const next=Expedition.readSave(value);
     writes.push([coat.level,next?.inventory.find(i=>i.id===coat.id)?.level,
      profile.world.materials.wood-next?.world.materials.wood,profile.world.materials.metal-next?.world.materials.metal,battle.max]);
     if(fail)throw new DOMException('quota fixture','QuotaExceededError');
    }
    return origWrite.call(this,key,value);
   };`);
  await page.locator('#packOpen').click();
  await page.getByLabel('強化する装備',{exact:true}).selectOption(id);
  const up=page.getByRole('button',{name:'強化 +1（木材 1 / 金属 1）',exact:true});
  const before=await state();
  await up.click();
  assert.ok(await page.getByText('保存できなかったため、装備と建材は変更していません。',{exact:true}).isVisible());
  assert.deepEqual(await state(),before,'failure leaves gear, materials, checkpoint, HP and disk unchanged');
  assert.deepEqual(await run('writes'),[[level,level+1,1,1,before[6]]]);
  await run('fail=false');
  await up.click();
  assert.deepEqual(await run('writes'),Array(2).fill([level,level+1,1,1,before[6]]),'one retry, no second save');
  assert.deepEqual(await run('[coat.level,profile.world.materials,battle.hp,battle.max,saveWarning]'),
   [level+1,{wood:before[2].wood-1,metal:before[2].metal-1},before[5],before[6]+1,false]);
  await page.reload();
  assert.deepEqual(await run('[profile.equipped.armor,profile.inventory.find(i=>i.id===profile.equipped.armor).level,profile.world.materials,battle.max]'),
   [id,level+1,{wood:before[2].wood-1,metal:before[2].metal-1},before[6]+1]);
  assert.deepEqual(errors,[]);
  console.log('PASS workbench gear upgrade: save failure, retry, one charge, equipped HP and reload');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
