const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');

async function replay(h,kind,reload){
 const context=await h.browser.newContext({viewport:{width:390,height:844}});
 try{
  // Reuse QA-002's fixed seed, wall clock and disabled animation scheduling.
  await context.addInitScript(()=>{
   let seed=0x1cbc;
   Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
   Date.now=()=>1700000000000;
   window.requestAnimationFrame=()=>0;
  });
  const page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const run=code=>page.evaluate(code=>window.__test.run(code),code);
  const loadHelpers=()=>run(`
   window.readEcologyReplay=()=>{
    const w=profile.world;
    const vegetation=Expedition.vegetationReport(w).find(r=>r.room==='hall');
    const farm=Expedition.agricultureReport(w).find(r=>r.room==='hall');
    const economy=Expedition.economyReport(w);
    const hall=economy.find(r=>r.room==='hall'),archive=economy.find(r=>r.room==='archive');
    const {status,total,last,open}=Expedition.supplyReport(w,adventure);
    const {item,price}=Expedition.marketReport(profile).buy[0];
    return {room:adventure.room,ticks:w.clock.ticks,pulses:w.supply.hour,settled:w.ecology.at,
     biomass:vegetation.biomass,burned:vegetation.burned,ash:vegetation.ash,damage:vegetation.soilDamage,
     fertility:vegetation.fertility,rate:farm.rate,facilityRate:farm.facility,
     hall:hall.foodMilli,archive:archive.foodMilli,trade:{id:item.id,price},freight:{status,total,last,open},
     facility:w.facility,ecology:w.ecology,clock:w.clock,supply:w.supply,residents:w.residents,
     history:Expedition.regionalHistoryReport(w)};
   };
   window.advanceEcologyReplay=(ticks)=>{
    if(!Expedition.advanceClock(profile.world.clock,adventure.room,ticks))throw Error('invalid time advance');
    settleResidentHour();
   };
   window.ecologyHour=()=>advanceEcologyReplay(Expedition.vegetationPeriod-profile.world.clock.ticks%Expedition.vegetationPeriod);
  `);
  const read=()=>run('readEcologyReplay()');
  await page.goto(h.url+'/?scene=adventure');
  await loadHelpers();
  const ready=await run(`(()=>{
   for(const e of enemies)defeatEnemy(e);
   expeditionStep();
   // Use the real hall→archive freight door. The destination's existing
   // farmland is fallow in all arms so the archive actually needs delivery.
   const x=expRoom().passage.x-1;
   damageRearTile(x,82,{});damageRearTile(x,82,{});
   while(Expedition.changeFarmArea(profile.world,'archive',-1)){}
   if(Expedition.changeRegionalFood(profile.world,'hall',2500)!==2500)throw Error('initial stock');
   return [shopReport()?.open,adventure.archiveOpen,Expedition.supplyReport(profile.world,adventure).open];
  })()`);
  assert.deepEqual(ready,[true,true,true],'fixture has a functioning market and real freight passage');
  const before=await read();
  assert.ok(before.facility.objects.some(a=>a.id==='hall:fixture:hall.bench'&&a.available>0),'use the live hall facility ledger');
  assert.equal(before.archive,0);

  await run(`(()=>{
   const scenario=${JSON.stringify(kind)};
   // Feed the existing visible vegetation probes hot flame-field cells.
   // All arms spend the same time; no farm, asset, clock-rate or price changes.
   for(let i=0;i<18;i++){
    tick+=6;Expedition.advanceClock(profile.world.clock,'hall',6);
    const region=profile.world.ecology.regions.find(r=>r.id==='hall');
    const ignite=scenario==='small'?i===0:scenario==='severe'&&region.biomass>0;
    if(ignite){
     const points=Expedition.vegetationPoints(profile.world,'hall');
     const limit=scenario==='small'?12:points.length;
     const exposed=points.map(([x,y])=>x+y*W).filter(openFlameCell).slice(0,limit);
     for(const at of exposed)flameAir.set(at,1);
    }
    burnVegetationStep();flameAir.clear();
   }
   settleResidentHour();
  })()`);
  const immediate=await read();
  assert.deepEqual(immediate.facility,before.facility,'vegetation contact is not fabricated damage to the regional building');
  assert.deepEqual(immediate.trade,before.trade,'the price does not react before food stock changes');
  assert.deepEqual(immediate.history,before.history,'no shipment or price observation before the first hour');

  await run(`p.x=expRoom().passage.x-3;p.y=96;expeditionInteract();ecologyHour();`);
  const first=await read();
  assert.equal(first.room,'archive','continue while the original hall is not loaded for detailed motion');
  assert.equal(first.ticks,first.settled);
  assert.equal(first.archive,first.freight.total,'with a fallow destination the first delivery is its stock');
  assert.deepEqual(first.history.freight.map(e=>[e.at,e.amount]),[[first.ticks,first.freight.total]],
   'first history entry matches the real dispatch outcome, including zero if stalled');
  assert.deepEqual(first.history.market.map(e=>[e.at,e.price]),[[first.ticks,first.trade.price]],
   'the separate observation is the actual unchanged store item offer after settlement');
  await run('advanceEcologyReplay(Expedition.vegetationPeriod/2);if(!persistProfile())throw Error("checkpoint");');
  const midway=await read();
  assert.equal(midway.ticks,midway.settled);
  assert.equal(midway.pulses,first.pulses);
  assert.deepEqual(midway.freight,first.freight,'half an hour cannot trigger a second delivery');
  assert.deepEqual(midway.history,first.history,'the unfinished hour cannot repeat any observation');
  if(reload){
   await page.reload();
   await loadHelpers();
   assert.deepEqual(await read(),midway,'actual save reload restores stock, ash, route and the fractional world cursor');
  }
  assert.deepEqual(await run('[Expedition.settleEcology(profile.world),Expedition.settleSupply(profile.world,adventure),persistProfile()]'),[0,0,true]);
  assert.deepEqual(await read(),midway,'open reports and repeated saves do not replay a burn, ration, harvest or delivery');

  await run('ecologyHour();ecologyHour();');
  const third=await read();
  await run('for(let i=0;i<27;i++)ecologyHour();if(!persistProfile())throw Error("final checkpoint");');
  const later=await read();
  const local=(phase,id)=>phase.clock.regions.find(r=>r.id===id).local;
  assert.equal(local(later,'hall'),local(immediate,'hall'),'recovery is remote; no detailed hall simulation time has passed');
  assert.deepEqual(later.facility,before.facility,'real facility assets and events are unchanged across the vegetation experiment');
  for(const events of Object.values(later.history))
   assert.equal(new Set(events.map(e=>e.id)).size,events.length,'observation IDs never repeat across saving or replay');
  assert.deepEqual(errors,[]);
  return {before,immediate,first,midway,third,later};
 }finally{await context.close();}
}

(async()=>{
 const h=await harness();
 try{
  const control=await replay(h,'control',false),small=await replay(h,'small',false);
  const severe=await replay(h,'severe',true);
  assert.deepEqual(await replay(h,'severe',false),severe,'resuming mid-hour produces the same deterministic replay');
  for(const arm of [small,severe])assert.deepEqual(arm.before,control.before,'all conditions begin from identical real regional state');

  assert.equal(control.immediate.burned,0);
  assert.deepEqual([small.immediate.burned,small.immediate.ash,small.immediate.damage],[3,3,0]);
  assert.ok(small.immediate.fertility>control.immediate.fertility&&small.immediate.rate>control.immediate.rate);
  assert.equal(severe.immediate.biomass,0);
  assert.equal(severe.immediate.burned,control.immediate.biomass);
  assert.ok(severe.immediate.damage>0&&severe.immediate.fertility<control.immediate.fertility);
  assert.ok(severe.immediate.rate<control.immediate.rate);
  assert.equal(severe.first.biomass,0,'severe soil damage temporarily blocks plant regrowth');
  assert.ok(small.first.freight.total>control.first.freight.total);
  assert.ok(severe.first.freight.total<control.first.freight.total,'impaired production reduces the first shipment');
  assert.ok(small.third.hall>control.third.hall&&control.third.hall>severe.third.hall);
  for(const arm of [small,severe])assert.equal(arm.third.trade.id,control.third.trade.id,'compare quotes for the same untouched item');
  assert.ok(small.third.trade.price<control.third.trade.price&&control.third.trade.price<severe.third.trade.price);
  assert.equal(severe.later.fertility,control.later.fertility);
  assert.equal(severe.later.rate,control.later.rate,'yield recovers as ash and soil damage clear');
  assert.ok(severe.later.biomass>0&&severe.later.hall<control.later.hall,'regrowth does not retroactively reimburse lost production');
  assert.equal(severe.later.burned,severe.immediate.burned,'cumulative loss is not repeated or reset by reload/recovery');
  assert.equal(severe.later.freight.total,control.later.freight.total,'production later lets the archive catch up');
  const summary=({immediate,first,third,later})=>({loss:immediate.burned,soil:immediate.fertility,
   firstDelivery:first.freight.total,hour3Food:third.hall,hour3Price:third.trade.price,recoveredSoil:later.fertility});
  console.log('PASS QA-004: real flame contact, soil → yield → stock, freight and delayed price, same-seed recovery, identical regional history across mid-hour reload without double settlement',JSON.stringify([control,small,severe].map(summary)));
 }finally{await h.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
