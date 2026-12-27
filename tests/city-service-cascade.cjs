const assert=require('node:assert/strict');
const City=require('../world-city');
const {harness}=require('./harness.cjs');
for(const seed of [0,42,456,777,0xffffffff]){
 const before=City.services(seed,1240,2600),after=City.services(seed,1400,2400);
 assert.ok(before.length>=2);
 for(const g of after){
  assert.deepEqual(g,before.find(p=>p.id===g.id),'same world-coordinate game devices across windows');
  const cells=new Set();
  for(const n of g.nodes){
   assert.ok(n.links.length>0&&n.cells.length>n.links.length);
   for(const [x,y,m] of [...n.cells,...n.fuelCells]){
    assert.ok(x>=g.b.x&&x<g.b.x+g.b.w);
    assert.ok(y<g.b.floor&&y>g.b.floor-g.b.rise*g.b.levels);
    const k=x+','+y;assert.ok(!cells.has(k));cells.add(k);
    assert.ok(m===4||m===6);
   }
  }
 }
}
(async()=>{
 const h=await harness(),errors=[];let {page}=h;page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;Math.random=()=>.4});
  await page.goto(h.url+'/?scene=adventure&seed=456&terrain=city');
  await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream?.cityService'));
  const run=code=>page.evaluate(code=>window.__test.run(code),code);
  async function freshPage(){
   await page.close();page=await h.browser.newPage({viewport:{width:1280,height:800}});
   page.on('pageerror',e=>errors.push(e.message));
   await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;Math.random=()=>.4});
   await page.goto(h.url+'/?scene=adventure&seed=456&terrain=city');
   await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream?.cityService'));
  }

  const fixture=await run(`(()=>{const s=adventure.stream,b=WorldCity.plans(profile.world.seed,1240,2600)[0].buildings[0],en=WorldCity.envelope(b);
   streamRecord(s);streamLoad(s,b.x+en.landing+10,b.floor-b.rise-16);enemies=[];s.ecoSites=[];battle.hp=100;adventure.waterDrops=[];snapExpeditionView();draw();
   const g=s.cityService.groups.get(b.x+','+b.floor);
   return {b,id:g.id,nodes:g.nodes.map(n=>({id:n.id,kind:n.kind,links:n.links,cells:n.cells,fuel:n.fuelCells,dir:n.dir,x:n.x,y:n.y,w:n.w,h:n.h}))}
  })()`);
  const node=kind=>fixture.nodes.find(n=>n.kind===kind);
  const snap=()=>run(`(()=>{const s=adventure.stream,g=s.cityService.groups.get('${fixture.id}'),r=profile.world.ecology.cityServices;
   return {nodes:g.nodes.map(n=>({kind:n.kind,ok:n.ok,online:cityServiceOnline(n),left:r[n.id]?.left??null,remain:n.remain.length})),
    other:[...s.cityService.groups.values()].filter(g=>g.id!=='${fixture.id}').every(g=>g.nodes.every(n=>n.ok&&cityServiceOnline(n))),
    probes:s.cityService.probes,active:s.cityService.active.size,water:adventure.waterDrops.filter(d=>d.m===WATER).length,burning:burning.size,sparks:sparkFX.length,smoke:smokeFX.length,tick,
    fuel:g.byKind.gas.fuelCells.map(([x,y,m])=>[x,y,cellMaterial(x-s.x+(y-s.y)*W),burning.has(x-s.x+(y-s.y)*W)]),
    status:cityServiceStatus(s),valid:!!Expedition.readSave(JSON.stringify(profile))
   }})()`);
  const cut=([x,y])=>run(`(()=>{const s=adventure.stream;put(${x}-s.x,${y}-s.y,0);cityServiceRefresh(s);draw();0})()`);
  function item(s,kind){return s.nodes.find(n=>n.kind===kind)}
  const initial=await snap();assert.ok(initial.nodes.every(n=>n.ok&&n.online));assert.equal(initial.active,0);
  await run('for(let i=0;i<12;i++)sim();draw();0');
  const idle=await snap();assert.equal(idle.probes,initial.probes,'zero idle service support queries');assert.equal(idle.active,0);assert.ok(idle.other);
  // A middle link is physically removed, not a visual prop or damage counter.
  await cut(node('power').links[1]);
  const broken=await snap();
  assert.ok(!item(broken,'power').ok&&!item(broken,'purifier').online&&!item(broken,'water').online);
  assert.ok(item(broken,'purifier').ok&&item(broken,'water').ok&&item(broken,'gas').online&&broken.other);
  assert.equal(broken.probes-idle.probes,node('power').cells.length);
  await run('for(let i=0;i<4;i++)sim();draw();0');
  const spark=await snap();console.log('power dependency and finite spark cue',spark);assert.ok(spark.sparks>0);
  // Separate game casing uses actual fuel, existing burning/heat/smoke.
  await cut(node('gas').links[1]);
  const before=await snap();assert.equal(before.burning,0);
  let fire,smoke=0,consumed=false,spread=false,seenBurn=new Set();
  for(let j=0;j<40;j++){
   await run('for(let i=0;i<12;i++)sim();draw();0');
   const s=await snap();if(!fire&&s.burning)fire=s;
   for(const f of s.fuel)if(f[3])seenBurn.add(f[0]+','+f[1]);
   spread=seenBurn.size>1;smoke=Math.max(smoke,s.smoke);consumed ||=s.fuel.some(f=>f[2]===0);
   if(spread&&smoke&&consumed)break;
  }
  assert.ok(fire,'game casing actually ignites');assert.ok(smoke>0,'native smoke');assert.ok(spread,'native burning reaches another game fuel particle');
  assert.ok(consumed,'native fuel is physically consumed');
  console.log('native fire spread and material loss',{fire,smoke,spread,consumed});
  // Explicit pipe break leaves a finite reservoir; existing liquid is saved.
  await cut(node('water').links[2]);
  await run('for(let i=0;i<16;i++)sim();draw();0');
  const wet=await snap();assert.ok(wet.water>0&&item(wet,'water').left<24&&item(wet,'water').left>=0&&wet.other);
  const record=await run(`(()=>{const s=adventure.stream,at=[s.x+p.x,s.y+p.y];streamRecord(s);const r=JSON.stringify(profile.world.ecology.cityServices);
   streamLoad(s,3500,74);streamRecord(s);streamLoad(s,...at);snapExpeditionView();draw();persistProfile();
   return {r,after:JSON.stringify(profile.world.ecology.cityServices),valid:!!Expedition.readSave(localStorage.getItem(saveKey)),warn:saveWarning,water:adventure.waterDrops.length}
  })()`);
  assert.equal(record.r,record.after,'rebase does not replay or refill game services');assert.ok(record.valid&&!record.warn&&record.water>0);
  await page.reload();await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream?.cityService'));
  const restored=await snap();assert.equal(item(restored,'water').left,item(wet,'water').left);assert.equal(item(restored,'gas').left,0);
  assert.ok(!item(restored,'power').online&&!item(restored,'purifier').online&&!item(restored,'gas').online&&!item(restored,'water').online);
  assert.ok(restored.water>0&&restored.other);
  await run('enemies=[];adventure.stream.ecoSites=[];for(let i=0;i<140;i++)sim();draw();0');
  const exhausted=await snap();assert.equal(item(exhausted,'water').left,0);assert.equal(exhausted.active,0);assert.ok(exhausted.water<=24);
  const malformed=await run(`(()=>{const a=JSON.parse(localStorage.getItem(saveKey));a.world.ecology.cityServices['${node('water').id}'].left=25;return !!Expedition.readSave(JSON.stringify(a))})()`);
  assert.equal(malformed,false,'service stock validated');
  // Fresh fixture: overlapping native liquid + ordinary fire. Do not
  // directly call coolCell, delete burning entries, or spawn fake steam.
  await freshPage();
  const wetFixture=await run(`(()=>{const s=adventure.stream,b=WorldCity.plans(profile.world.seed,1240,2600)[0].buildings[0],n=WorldCity.services(profile.world.seed,b.x,b.x+b.w)[0].nodes.find(n=>n.kind==='gas');
   streamRecord(s);streamLoad(s,n.face+n.dir*19,b.floor-b.rise-16);enemies=[];s.ecoSites=[];adventure.waterDrops=[];snapExpeditionView();
   const group=s.cityService.groups.get('${fixture.id}');return {gas:group.byKind.gas.links[1],water:group.byKind.water.cells.find(([x,y])=>x===group.byKind.water.face&&y===group.byKind.water.y+2)};
  })()`);
  await cut(wetFixture.gas);await run('for(let i=0;i<4;i++)sim();draw();0');
  assert.ok((await snap()).burning>0,'initial game fire');
  await cut(wetFixture.water);
  let vapor=0,waterCount=0,quenched=false;
  for(let i=0;i<45;i++){
   const state=await run(`(()=>{for(let j=0;j<4;j++)sim();draw();return{vapor:steamFX.length,water:adventure.waterDrops.length,burning:burning.size}})()`);
   vapor=Math.max(vapor,state.vapor);waterCount=Math.max(waterCount,state.water);if(state.burning===0&&vapor>0)quenched=true;
  }
  console.log('native water trace',{vapor,waterCount,quenched});assert.ok(vapor>0&&waterCount>0,'native water contacts actual hot particles and produces vapor');
  assert.ok(quenched,'native cooling stops the observed fire');
  console.log('native water cooling',{vapor,waterCount,quenched});
  // Fresh run: ordinary equipment and KeyG control against a generated
  // service device, not a direct terrain mutation.
  await freshPage();
  const ordinary=await run(`(()=>{const s=adventure.stream,seed=profile.world.seed,b=WorldCity.plans(seed,1240,2600)[0].buildings[0],mirror=WorldCity.isMirrored(seed,b),u=WorldCity.envelope(b).landing+24,x=mirror?b.x+b.w-u-p.w:b.x+u;
   // The power/purifier cases are now physically attached to the
   // inside stair pier, with a real street entrance into this room.
   streamRecord(s);streamLoad(s,x,b.floor-16);s.ecoSites=[];enemies=[];p.dir=mirror?1:-1;
   for(let i=0;i<8;i++)sim();const id='city-service-probe-blade';profile.inventory.push({id,base:'blade',rarity:0,level:1,affixes:[]});Expedition.equip(profile,id);applyEquipment(false);draw();return {at:[s.x+p.x,s.y+p.y],b};
  })()`);
  await page.getByLabel('射撃の照準',{exact:true}).evaluate(el=>{el.value='0';el.dispatchEvent(new Event('input',{bubbles:true}))});
  let loss;
  for(let i=0;i<30;i++){
   await page.keyboard.press('KeyG');await run('for(let j=0;j<60;j++)sim();draw();0');
   const s=await snap();loss=s.nodes.find(n=>!n.ok);if(loss)break;
  }
  console.log('ordinary KeyG generated service break',{ordinary,loss,after:await snap()});
  assert.ok(loss,'normal input physically breaks a generated device or link');
  assert.deepEqual(errors,[]);
  console.log('PASS service source/link break, local graph power, actual native fire/particles, finite water and save/rebase/reload', {wet:wet.water,restored:restored.water,exhausted:exhausted.water,smoke,consumed});
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
