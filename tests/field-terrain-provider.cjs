const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness(),page=h.page,errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 const candidate=()=>run('fieldBuildCandidate(expRoom())');
 const quote=(target,id)=>run(`fieldBuildQuote(${JSON.stringify(target)})?.options.find(o=>o.id===${JSON.stringify(id)})`);
 const confirm=(target,option)=>run(`applyFieldBuild(${JSON.stringify(target)},${JSON.stringify(option.id)},${JSON.stringify(option.token)})`);
 const physical=()=>run('snapshotTerrainProvider()');
 const durable=()=>run('localStorage.getItem(saveKey)');
 try{
  await page.setViewportSize({width:390,height:844});
  await page.addInitScript(()=>window.requestAnimationFrame=()=>0);
  await page.goto(h.url+'/?scene=adventure');
  await run('p.x=18;p.y=96;p.dir=-1');
  assert.equal(await candidate(),null,'an uncleared station is not a field service');
  await run(`(()=>{
   for(const e of enemies)defeatEnemy(e);expeditionStep();
   p.x=92;p.y=96;profile.world.materials={wood:20,metal:20};
   if(!placeHome())throw Error('home');
   const i=8+95*W,j=9+95*W,k=9+96*W;
   put(8,95,0);rebuild();setCellDamage(j,.4);bondScars.set(gridKey(j,k),.35);
   heat.set(j,.19);put(38,99,4);heat.set(38+99*W,.25);
   const a=profile.world.materials;
   if(a.metal!==20||!persistProfile())throw Error('baseline');
   window.snapshotTerrainProvider=()=>JSON.stringify({
    cells:[i,j,k,38+99*W,101+111*W].map(n=>[get(n%W,Math.floor(n/W)),owner[n],cellDamage(n),heat.get(n)]),
    bond:gridBond(j,k),supported:groups.find(b=>b.id===owner[j])?.foundation,
    stamp:stackStamp,parts:profile.world.parts,materials:profile.world.materials,
    ledger:profile.world.facility,hints:[...adventure.facilityHints]
   });
   p.x=18;p.y=96;p.dir=-1;gamePaused=true;
  })()`);
  const station=await candidate();
  assert.deepEqual([station.kind,station.service,station.site,station.side],['fieldService','terrain','station',-1]);
  const id='repair:column';
  const repair=await quote(station,id),beforeWeld=await physical(),beforeDisk=await durable();
  assert.ok(!repair.disabled&&repair.token);assert.match(repair.detail,/欠損 1.*亀裂 1.*金属 1/);
  assert.equal(await physical(),beforeWeld,'looking is read-only even while paused');
  for(const reject of [
   ["profile.world.homeOwner='security'","profile.world.homeOwner='player'"],
   ['window.fieldRelation=profile.world.polity.relation;profile.world.polity.relation=-25','profile.world.polity.relation=fieldRelation'],
   ['put(14,103,2);put(14,104,2);put(14,105,2)','put(14,103,0);put(14,104,0);put(14,105,0)'],
   ['profile.world.materials.metal=0','profile.world.materials.metal=20'],
  ]){
   await run(reject[0]);const excluded=await physical();
   assert.equal((await confirm(station,repair)).ok,false);
   assert.equal(await physical(),excluded);
   assert.equal(await durable(),beforeDisk);
   await run(reject[1]);
  }
  await run('setCellDamage(9+95*W,.7)');
  assert.equal((await confirm(station,repair)).ok,false,'changed exact fatigue invalidates the old estimate even at the same price');
  await run('setCellDamage(9+95*W,.4)');
  const fault=()=>run(`window.terrainSetItem=Storage.prototype.setItem;window.terrainPrimary=0;window.terrainFail=true;
   Storage.prototype.setItem=function(key,value){
    if(key===saveKey){window.terrainAtWrite=snapshotTerrainProvider();window.terrainPrimary++;
     if(window.terrainFail)throw new DOMException('test quota','QuotaExceededError');
    }return terrainSetItem.call(this,key,value);
   }`);
  await fault();
  const current=await physical();
  assert.equal((await confirm(station,repair)).ok,false);
  assert.equal(await run('terrainPrimary'),1);
  assert.equal(await run('terrainAtWrite'),current);
  assert.equal(await physical(),current,'no owner, support, cell, scar, heat, hint or materials are lost on quota failure');
  assert.equal(await durable(),beforeDisk);
  await run('window.terrainFail=false');
  assert.equal((await confirm(station,repair)).ok,true);
  assert.equal(await run('terrainPrimary'),2);
  assert.equal(await run('terrainAtWrite'),current,'the physical weld had not started when the successful save was submitted');
  assert.deepEqual(await run(`[a[8+95*W],cellDamage(9+95*W),gridBond(9+95*W,9+96*W),heat.get(9+95*W),
   heat.get(38+99*W),profile.world.materials.metal,groups.find(b=>b.id===owner[9+95*W]).foundation.length>0]`),
   [2,0,0,.19,.25,19,true]);
  assert.equal((await confirm(station,repair)).ok,false,'same quote cannot charge twice');
  assert.equal(await run("Expedition.readSave(localStorage.getItem(saveKey)).world.facility.events.filter(e=>e.cause==='renovation'&&e.id==='hall:frame:-1:column').length"),1);

  await run('p.x=92;p.y=96;p.dir=1;Storage.prototype.setItem=terrainSetItem');
  const flag=await candidate(),floor=await quote(flag,'place:1:floor:wood');
  assert.equal(flag.site,'home');assert.ok(!floor.disabled&&floor.token);
  assert.equal((await quote(flag,'place:1:post:wood')).disabled,true,'a new post still needs an intact floor');
  await run('p.x=96;p.dir=-1');
  assert.deepEqual(await candidate(),flag);
  assert.equal((await quote(flag,floor.id)).disabled,true,'player occupation of the endpoint is not ignored');
  await run('p.x=92;p.dir=1;put(103,111,2,0)');
  assert.equal((await confirm(flag,floor)).ok,false,'new wall after the quote invalidates construction');
  await run('put(103,111,0);profile.world.materials.wood=0');
  assert.equal((await quote(flag,floor.id)).disabled,true,'not enough wood for the exact new floor');
  await run('profile.world.materials.wood=20');
  const beforeBuild=await physical(),savedRepair=await durable();
  await fault();assert.equal((await confirm(flag,floor)).ok,false);
  assert.deepEqual(await physical(),beforeBuild);
  assert.equal(await durable(),savedRepair);
  await run('window.terrainFail=false');
  assert.equal((await confirm(flag,floor)).ok,true);
  assert.equal(await run('terrainPrimary'),2);
  assert.equal(await run('terrainAtWrite'),beforeBuild,'no new cell or placed part before the durable write');
  assert.equal((await confirm(flag,floor)).ok,false,'no repeat payment for an already placed part');
  assert.deepEqual(await run('[a[101+111*W],profile.world.materials.wood,profile.world.parts.length]'),[4,19,1]);
  assert.equal(await run("Expedition.readSave(localStorage.getItem(saveKey)).world.facility.events.filter(e=>e.id==='hall:built:1:floor'&&e.kind==='install').length"),1);
  const post=await quote(flag,'place:1:post:metal');
  assert.equal(post.disabled,false,'intact finished floor enables the existing supported post');
  assert.equal((await confirm(flag,post)).ok,true);
  assert.deepEqual(await run('[a[101+108*W],profile.world.materials.metal,profile.world.parts.length]'),[6,17,2]);
  const successful=await durable();
  await page.addInitScript(raw=>{
   if(new URLSearchParams(location.search).has('exactTerrain'))localStorage.setItem('particle-world-expedition-v1',raw);
  },successful);
  await page.goto(h.url+'/?scene=adventure&exactTerrain=1');
  assert.deepEqual(await run(`[a[8+95*W],cellDamage(9+95*W),gridBond(9+95*W,9+96*W),profile.world.materials,
   profile.world.parts.length,a[101+111*W],a[101+108*W],groups.some(b=>b.foundation?.includes(8+111*W)&&b.cells.includes(8+95*W))]`),
   [2,0,0,{wood:19,metal:17},2,4,6,true]);
  assert.deepEqual(await run("profile.world.facility.events.filter(e=>['renovation','construction'].includes(e.cause)).map(e=>e.kind)"),['repair','install','install']);
  assert.deepEqual(errors,[]);
  console.log('PASS FIELD-004 terrain provider: live authority/quote, quota-safe weld and extension, supports and facility history after exact restart');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
