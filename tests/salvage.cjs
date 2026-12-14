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
  console.log('PASS furniture removal: physical split, nearby pickup, exact wood and metal, capacity guard, no duplication, reload and next run');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
