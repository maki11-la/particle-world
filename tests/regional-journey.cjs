const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
const M=require('../expedition.js');
function historyModel(){
 const s=M.fresh(),w=s.world,run={archiveOpen:false,states:new Map([['hall',{cleared:true}]])};
 const from=w.ecology.regions.find(r=>r.id==='hall'),to=w.ecology.regions.find(r=>r.id==='archive');
 for(const r of w.ecology.regions)r.farmArea=0;
 const view=()=>M.regionalHistoryReport(w);
 function hour(food,arrived){
  from.food=food;from.foodCarry=0;to.food=arrived;to.foodCarry=0;
  M.advanceClock(w.clock,'hall',M.vegetationPeriod);
  const moved=M.settleSupply(w,run);
  M.recordHallOffer(s);
  return moved;
 }
 assert.equal(hour(9,0),0);
 assert.deepEqual(view().freight,[],'no freight destination before the real route is revealed');
 run.archiveOpen=true;
 assert.equal(hour(9,0),2000);
 assert.equal(hour(9,0),2000);
 assert.deepEqual(view().freight,[{at:2*M.vegetationPeriod,status:'running',amount:2000,id:'freight:hall:archive:2',from:'hall',to:'archive'}],
  'identical valid shipments do not crowd out meaningful changes');
 run.states.get('hall').cleared=false;
 M.advanceClock(w.clock,'hall',M.vegetationPeriod);
 assert.equal(M.settleSupply(w,run),0);
 assert.deepEqual(view().freight.map(e=>[e.status,e.amount]),[['running',2000],['unsafe',0]]);
 run.states.get('hall').cleared=true;
 assert.equal(hour(9,4),0);
 assert.equal(hour(1,0),0);
 assert.equal(hour(9,3),1000,'destination demand can allow a smaller shipment without calling it a shortage');
 assert.deepEqual(view().freight.slice(-3).map(e=>[e.status,e.amount]),[['supplied',0],['no_stock',0],['running',1000]]);
 M.changeRegionalFood(w,'hall',-3850);
 assert.equal(from.food*1000+from.foodCarry,4150);
 M.advanceClock(w.clock,'hall',M.vegetationPeriod);
 to.food=0;to.foodCarry=0;
 assert.equal(M.settleSupply(w,run),150);
 assert.equal(view().freight.at(-1).amount,150,'record the actual fractional delivery');
 assert.equal(view().freight.at(-1).status,'partial');
 assert.equal(M.settleSupply(w,run),0);
 assert.equal(view().freight.length,6);

 s.shards=999;
 const getQuote=()=>M.marketReport(s).buy.find(o=>o.item.id==='market-hall-0');
 M.recordHallOffer(s);
 const beforePurchase=view().market;
 const coat=getQuote();
 assert.equal(beforePurchase.at(-1).price,coat.price,'sample the existing merchant offer, not a forecast');
 assert.ok(M.marketTrade(s,'buy',coat.item.id,coat.price));
 M.recordHallOffer(s);
 assert.deepEqual(view().market,beforePurchase,'no duplicate observation in a single hour');
 hour(1,0);
 assert.equal(getQuote(),undefined);
 assert.equal(view().market.at(-1).price,null,'no synthetic price for an unlisted or purchased item');
 assert.ok(M.marketTrade(s,'sell',coat.item.id,M.marketReport(s).sell.find(o=>o.item.id===coat.item.id).price));
 run.archiveOpen=false;
 assert.equal(hour(20,0),0);
 assert.equal(hour(20,0),0);
 assert.deepEqual(view().freight.slice(-1).map(e=>[e.status,e.amount]),[['locked',0]],'a known route can close without repeated entries');
 run.archiveOpen=true;
 for(let i=0;i<100;i++)hour(i%2===0?20:1,0);
 const clipped=view();
 assert.deepEqual([clipped.freight.length,clipped.market.length],[8,8]);
 for(const list of [clipped.freight,clipped.market]){
  assert.equal(new Set(list.map(e=>e.id)).size,list.length);
  assert.ok(list.every((e,i)=>!i||e.at>list[i-1].at));
 }
 assert.equal(clipped.market.at(-1).price,getQuote().price);
 const raw=JSON.stringify(s),saved=M.readSave(raw);
 assert.deepEqual(M.regionalHistoryReport(saved.world),clipped,'stable identities and quantity survive serialization');
 M.recordHallOffer(saved);
 assert.deepEqual(M.regionalHistoryReport(saved.world),clipped,'restoring and resettling adds nothing');
 const legacy=JSON.parse(raw);delete legacy.world.regionalHistory;
 const old=M.readSave(JSON.stringify(legacy));
 assert.equal(M.settleSupply(old.world,run),0,'old saves never backfill departed or missed hours');
 assert.deepEqual(M.regionalHistoryReport(old.world),{freight:[],market:[],residents:[]});
 const bad=JSON.parse(raw);bad.world.regionalHistory.freight[7].amount=2001;
 const repaired=M.readSave(JSON.stringify(bad));
 assert.deepEqual(M.regionalHistoryReport(repaired.world),{...clipped,freight:[]},'invalid optional rows do not cost the game save or other valid history');
 assert.deepEqual(repaired.world.supply,saved.world.supply,'history never feeds simulation state');

 // Exercise the same real migration rules over repeated danger/return cycles.
 const migration=M.fresh(),mw=migration.world;
 for(let i=0;i<100;i++){
  for(const r of mw.ecology.regions)r.food=90;
  run.states.get('hall').cleared=i%6>=2;
  M.advanceClock(mw.clock,'hall',M.vegetationPeriod);
  M.settleResidents(mw,run);
 }
 const moves=M.regionalHistoryReport(mw).residents;
 assert.equal(moves.length,8);
 assert.ok(moves.every(e=>e.resident==='hall.trader'&&e.name==='ナギ'&&e.id==='move:'+e.resident+':'+e.move));
 assert.deepEqual(moves.map(e=>[e.from,e.to,e.reason]),
  Array.from({length:4},()=>[['archive','hall','return'],['hall','archive','danger']]).flat());
 assert.deepEqual(M.regionalHistoryReport(M.readSave(JSON.stringify(migration)).world).residents,moves);
}
async function withJourney(h,work){
 const context=await h.browser.newContext({viewport:{width:390,height:844}});
 try{
  await context.addInitScript(()=>{
   let seed=0x6a1d;
   Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
   Date.now=()=>1700000000000;window.requestAnimationFrame=()=>0;
  });
  const page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const run=code=>page.evaluate(code=>window.__test.run(code),code);
  const pack=page.locator('#expeditionDialog');
  const open=()=>page.locator('#packOpen').click();
  const close=()=>page.getByRole('button',{name:'編集を閉じる',exact:true}).click();
  const reveal=()=>run(`(()=>{
   const x=expRoomBase()+expRoom().passage.x-1;
   damageRearTile(x,82,{});damageRearTile(x,82,{});
   return adventure.archiveOpen;
  })()`);
  const travel=async to=>{
   assert.equal(await run(`(()=>{
    const door=Expedition.doors(expRoom(),adventure).find(d=>d.to===${JSON.stringify(to)});
    if(!door)throw Error('closed route');
    p.x=expRoomBase()+door.x-3;p.y=112-p.h;
    return refreshExpeditionContext()?.door?.to;
   })()`),to);
   await page.keyboard.press('KeyE');
   assert.equal(await run('adventure.room'),to,'use the real action at the open doorway');
  };
  const hour=()=>run(`Expedition.advanceClock(profile.world.clock,adventure.room,Expedition.vegetationPeriod);settleResidentHour()`);
  await page.goto(h.url+'/?scene=adventure');
  const output=await work({page,run,pack,open,close,reveal,travel,hour});
  assert.deepEqual(errors,[]);
  return output;
 }finally{await context.close();}
}
async function setup(h){
 return withJourney(h,async({run,pack,open,close,reveal,travel})=>{
  await run('for(const e of enemies)defeatEnemy(e);expeditionStep();profile.world.materials={wood:40,metal:30};');
  const establish=mode=>run(`(()=>{
   const lo=expRoom().id==='hall'?180:146,base=expRoomBase();
   for(let x=lo;x<lo+40;x++){
    p.x=base+x;p.y=112-p.h;
    if(${mode}())break;
   }
   if(profile.world.home?.room!==expRoom().id)throw Error('could not establish base');
   for(const side of [1,-1])for(let dx=0;dx<=48;dx++){
    const plan=buildOptions(side,'workbench','wood',dx);
    if(plan&&!plan.reason&&changePart(side,'workbench','wood',false,dx))return true;
   }
   return false;
  })()`);
  const fireDrift=()=>run(`(()=>{
   const x=expRoomBase()+73,i=x+44*W;
   if(![i-1,i,i+1].every(openFlameCell))throw Error('thermal fixture is obstructed');
   flameAir.clear();flameAir.set(i,1);flameFieldStep();
   const drift=flameAir.get(i+1)-flameAir.get(i-1);flameAir.clear();
   return {drift,humidity:climateAt(x).humidity};
  })()`);
  const harvestAndCraft=async(base,materialLabel,recipe,plant)=>{
   await open();
   assert.ok(await pack.getByText(plant).isVisible());
   const before=await run('({...profile.world.materials})');
   await pack.getByRole('button',{name:'植生から木材を採取（最大3）',exact:true}).click();
   assert.equal(await run('profile.world.materials.wood'),before.wood+3);
   await pack.getByLabel('製作する装備',{exact:true}).selectOption(base);
   await pack.getByRole('button',{name:materialLabel,exact:true}).click();
   const after=await run(`({stock:profile.world.materials,crafted:profile.inventory.some(i=>i.base===${JSON.stringify(base)})})`);
   assert.deepEqual(after,{stock:{wood:before.wood+3-recipe.wood,metal:before.metal-recipe.metal},crafted:true});
   await close();
  };
  assert.equal(await establish('placeHome'),true);
  const hallFire=await fireDrift();
  await harvestAndCraft('coat','特産製作（木材 2 / 金属 1）',{wood:2,metal:1},/旅客ホール：根・低木 .*現在地/);
  assert.equal(await run('resizeFarm(-1)&&resizeFarm(-1)'),true);
  assert.equal(await reveal(),true);
  await travel('archive');
  assert.equal(await establish('createOutpost'),true);
  assert.equal(await run('shopReport()'),null,'this region is not a second market');
  const archiveFire=await fireDrift();
  await harvestAndCraft('charm','特産製作（木材 1 / 金属 1）',{wood:1,metal:1},/旧遺失物庫：湿地性木本・根 .*現在地/);
  assert.ok(hallFire.drift>archiveFire.drift&&archiveFire.drift>0,'the same real flame transport responds differently to local wind');
  assert.ok(hallFire.humidity<archiveFire.humidity);
  await open();
  await pack.getByText('地域の勢力',{exact:true}).click();
  assert.ok(await pack.getByText(/旅客ホールの法域：開放/).isVisible());
  assert.ok(await pack.getByText(/旧遺失物庫の法域：中立/).isVisible());
  assert.ok(await pack.getByText(/旅客ホール：通風.*湿度 45%/).isVisible());
  assert.ok(await pack.getByText(/旧遺失物庫：冷涼・多湿.*湿度 80%/).isVisible());
  await close();
  const prepared=await run(`(()=>{
   while(resizeFarm(-1)){}
   if(!persistProfile())throw Error('could not save shared condition');
   return {save:localStorage.getItem(saveKey),areas:ecologyReport().farms.slice(0,3).map(x=>[x.room,x.area])};
  })()`);
  assert.deepEqual(prepared.areas,[['hall',6],['workshop',4],['archive',0]]);
  return {save:prepared.save,wind:[hallFire,archiveFire]};
 });
}
async function outcome(h,save,restore){
 return withJourney(h,async({page,run,pack,open,close,reveal,travel,hour})=>{
  assert.equal(await run('importProfile(Expedition.readSave('+JSON.stringify(save)+'))'),true);
  assert.equal(await run('adventure.room'),'archive');
  const timeline=()=>run('Expedition.regionalHistoryReport(profile.world)');
  assert.deepEqual(await timeline(),{freight:[],market:[],residents:[]});
  if(restore){
   await open();
   for(let i=0;i<6;i++)await pack.getByRole('button',{name:'農地を拡張（木材1）',exact:true}).click();
   await close();
  }
  await hour();await hour();
  await open();
  assert.ok(await pack.getByText('食料配送',{exact:true}).isVisible());
  const freight=await run('ecologyReport().supply');
  const units=n=>(n/1000).toLocaleString('ja-JP',{maximumFractionDigits:3});
  assert.ok(await pack.getByText('前回 '+units(freight.last)+' / 累計 '+units(freight.total),{exact:false}).isVisible());
  const settled=await timeline();
  assert.ok(await pack.getByText('最近の世界変化',{exact:true}).isVisible());
  assert.ok(await pack.getByText(/Day 1 \d\d:\d\d .*設置 \d+セル/).first().isVisible(),'previous facility events stay in world changes');
  assert.ok(settled.freight.every(e=>e.from==='hall'&&e.to==='archive'));
  assert.equal(settled.freight.some(e=>e.amount>0),!restore);
  const latestFreight=settled.freight.at(-1);
  const stamp=M.worldTime(latestFreight.at).label;
  assert.equal(await pack.locator('[data-history-id="'+latestFreight.id+'"]').textContent(),
   stamp+' 食料配送：旅客ホール → 旧遺失物庫 ｜ 実移送 '+units(latestFreight.amount)+' ｜ '+(restore?'待機：配送先に十分な在庫':'減便：出荷元の食料が不足'));
  assert.equal(settled.freight.reduce((n,e)=>n+e.amount,0),freight.total);
  assert.ok(await pack.getByText('取引所の提示価格（記録時点）',{exact:true}).isVisible());
  const quoted=settled.market.at(-1);
  assert.equal(await pack.locator('[data-history-id="'+quoted.id+'"]').textContent(),M.worldTime(quoted.at).label+' 旅客ホール：探索者のコート ｜ 提示 '+quoted.price+'破片');
  assert.ok(await pack.getByText(/成約額ではありません/).isVisible());
  await close();
  await travel('hall');
  const quote=await run('shopReport().open&&shopReport().buy.find(o=>o.item.base==="coat").price');
  assert.ok(Number.isInteger(quote),'use the actual hall store after travelling back');
  assert.equal(quote,quoted.price,'the previously observed price is the real offer, not inferred from freight totals');
  await open();
  const market=pack.getByRole('region',{name:'旅客ホールの取引所'});
  await market.getByLabel('買う品',{exact:true}).selectOption('1');
  assert.ok(await market.getByRole('button',{name:'購入（'+quote+'破片）',exact:true}).isVisible());
  await close();

  // A new expedition resets hazard clearance. Only an adequately stocked
  // archive can receive the endangered hall resident through its real gate.
  await page.locator('#replay').click();
  assert.equal(await run("adventure.states.get('hall').cleared"),false);
  assert.equal(await reveal(),true);
  await travel('archive');
  await hour();await hour();
  const recent=()=>run(`(()=>{
   const report=ecologyReport(),r=report.residents.find(r=>r.id==='hall.trader');
   return {room:r.room,action:r.action,reason:r.lastMove,moves:r.moves,freight:report.supply.status};
  })()`);
  const after=await recent(),postDanger=await timeline();
  assert.deepEqual(postDanger.market,settled.market,'no newly predicted price when the real merchant is closed');
  assert.deepEqual(postDanger.freight.slice(-1).map(e=>[e.status,e.amount]),[['unsafe',0]]);
  assert.deepEqual(postDanger.residents.filter(e=>e.resident==='hall.trader').map(e=>[e.from,e.to,e.reason]),restore?[['hall','archive','danger']]:[]);
  const legacy=await run("persistProfile();JSON.parse(localStorage.getItem(saveKey))");
  delete legacy.world.regionalHistory;
  await run('persistProfile()');
  await page.reload();
  assert.deepEqual(await recent(),after,'the real report preserves resident movement and freight status');
  assert.deepEqual(await timeline(),postDanger,'reopening a real saved expedition does not replay events');
  await open();
  await pack.getByText('住民の暮らし',{exact:true}).click();
  const trader=pack.getByRole('region',{name:'ナギ',exact:true});
  assert.equal(await trader.getByText(/直近の転居：危険.*累計 1回/).isVisible(),restore);
  const last=postDanger.freight.at(-1);
  assert.equal(await pack.locator('[data-history-id="'+last.id+'"]').textContent(),M.worldTime(last.at).label+' 食料配送：旅客ホール → 旧遺失物庫 ｜ 実移送 0 ｜ 停止：通行の安全を確保できていない');
  if(restore){
   const moved=postDanger.residents.find(e=>e.resident==='hall.trader');
   assert.equal(await pack.locator('[data-history-id="'+moved.id+'"]').textContent(),M.worldTime(moved.at).label+' ナギの転居：旅客ホール → 旧遺失物庫 ｜ 危険');
  }
  await close();
  await run('importProfile(Expedition.readSave('+JSON.stringify(JSON.stringify(legacy))+'))');
  await run('settleResidentHour();persistProfile()');
  assert.deepEqual(await timeline(),{freight:[],market:[],residents:[]},'old real checkpoint resumes without invented or duplicate history');
  assert.deepEqual(await recent(),after);
  return {freight:freight.total,source:freight.source,target:freight.target,quote,after};
 });
}
async function fieldHistory(h){
 await withJourney(h,async({page,run,pack,open,close,hour})=>{
  const timeline=()=>run('Expedition.regionalHistoryReport(profile.world)');
  const water=()=>run("[utilityStatus(1,'tank').water,...profile.world.clock.regions.map(r=>[r.id,r.waterAt,r.remoteWater])]");
  await run(`(()=>{
   for(const e of enemies)defeatEnemy(e);expeditionStep();
   adventure.drops=[];adventure.states.get('hall').drops=[];
   p.x=92;p.y=96;profile.world.materials={wood:40,metal:80};
   if(!placeHome()||!changePart(1,'tank','metal',false,3)||!changePart(1,'pipe','metal',false,23)
      ||!changePart(1,'outlet','metal',false,41)||!operateUtility(1,'outlet'))throw Error('active home water fixture');
   const stock=profile.world.ecology.regions[0];stock.farmArea=0;stock.food=8;stock.foodCarry=0;profile.shards=100;
   battle.hp=40;persistProfile();
  })()`);
  const zero=await timeline(),beforeWater=await water();
  assert.deepEqual(zero,{freight:[],market:[],residents:[]});
  assert.equal(beforeWater[0],60);
  await open();
  const care=pack.getByRole('region',{name:'生活の行動'});
  await care.getByRole('button',{name:'食事（食料1 / HP最大12回復）',exact:true}).click();
  assert.deepEqual(await timeline(),zero,'a meal spends stock but does not advance the observation clock');
  assert.deepEqual(await water(),beforeWater);
  await care.getByRole('button',{name:'アジトで休息（1時間 / HP最大20回復）',exact:true}).click();
  const afterRest=await timeline(),settledWater=await water();
  assert.equal(afterRest.market.length,1);
  assert.equal(afterRest.market[0].at,M.vegetationPeriod);
  assert.equal(settledWater[0],0,'the real rest drains the connected tank once');
  const raw=await run('localStorage.getItem(saveKey)'),pending=JSON.parse(raw);
  assert.equal(pending.world.clock.ticks,M.vegetationPeriod);
  assert.equal(pending.world.clock.regions[0].waterAt,0);
  assert.equal(pending.world.supply.hour,0);
  assert.deepEqual(pending.world.regionalHistory,zero,'the one durable rest snapshot carries the pending interval');
  await close();
  await page.addInitScript(raw=>{
   if(new URLSearchParams(location.search).has('historyRest')){
    localStorage.setItem('particle-world-expedition-v1',raw);
   }
  },raw);
  await page.goto(h.url+'/?scene=adventure&historyRest=1');
  assert.deepEqual(await water(),settledWater,'loading the pending hour runs irrigation once and locally');
  assert.deepEqual(await timeline(),afterRest,'loading the exact pending hour recreates the same observation with its original ID');
  await run("settleCheckpointWorld();persistProfile()");
  assert.deepEqual(await timeline(),afterRest);
  const field=page.getByRole('dialog',{name:'現地の取引',exact:true});
  const stand=()=>run('p.x=expRoomBase()+197;p.y=96;p.dir=-1;vy=xrem=yrem=0;refreshExpeditionContext()');
  await stand();
  await page.keyboard.press('KeyE');
  assert.ok(await field.isVisible());
  const quote=afterRest.market[0].price;
  await field.getByLabel('買う品',{exact:true}).selectOption('1');
  assert.ok(await field.getByRole('button',{name:'購入（'+quote+'破片）',exact:true}).isVisible(),'the separate history price matches the real local counter');
  await page.keyboard.press('Escape');
  assert.deepEqual(await timeline(),afterRest,'viewing or closing a price makes no history entry');
  await run("profile.world.polity.relation=-25;profile.world.ecology.regions[0].food=1");
  await stand();await page.keyboard.press('KeyE');
  assert.equal(await field.isVisible(),false,'the live field market is blocked by current faction law');
  await hour();
  assert.deepEqual((await timeline()).market,afterRest.market,'no offer is invented in a restricted trading hour');
 });
}
(async()=>{
 historyModel();
 const h=await harness();
 try{
  const {save,wind}=await setup(h);
  const untouched=await outcome(h,save,false),replanted=await outcome(h,save,true);
  assert.ok(untouched.freight>replanted.freight,'production in the receiving region reduces demand for hall freight');
  assert.ok(replanted.target>untouched.target&&replanted.source>untouched.source);
  assert.ok(replanted.quote<untouched.quote,'retained stock changes the same hall coat quotation after settlement');
  assert.deepEqual(untouched.after,{room:'hall',action:'shelter',reason:null,moves:0,freight:'unsafe'});
  assert.deepEqual(replanted.after,{room:'archive',action:'evacuate',reason:'danger',moves:1,freight:'unsafe'});
  await fieldHistory(h);
  console.log('PASS SIM-006 scope: two-region journey, resource and specialty, climate and jurisdiction, remote farm→freight/quote, bounded clocked freight/offer/movement records, field market, pending rest water, legacy/restart',JSON.stringify({wind,untouched,replanted}));
 }finally{await h.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
