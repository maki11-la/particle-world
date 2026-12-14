const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness(),page=h.page;
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 try{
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
   return [tags.size,target.id];
  })()`);
  assert.deepEqual(result,[9,'hall.bench']);
  await page.locator('#packOpen').click();
  await page.getByRole('button',{name:/待合ベンチ.*建材を回収/}).click();
  const supplies=await run('profile.world.materials');
  assert.ok(supplies.wood>0&&supplies.metal>0);
  assert.equal(await run("recoverFurniture('hall.bench')"),false);
  assert.equal(await run("groups.some(b=>b.fixture?.id==='hall.bench')"),false);
  assert.equal(await page.getByRole('button',{name:/待合ベンチ.*建材を回収/}).count(),0);
  await page.reload();
  for(const command of ['gamePaused=true','expeditionInit()']){
   assert.deepEqual(await run(command+";[profile.world.materials,profile.world.removed,a[40+107*W],groups.some(b=>b.fixture?.id==='hall.case')]"),
    [supplies,['hall.bench'],0,true]);
  }
  console.log('PASS furniture removal: physical split, nearby pickup, wood and metal, no duplication, reload and next run');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
