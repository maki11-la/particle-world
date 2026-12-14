const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
const {strikeCache,stepOnCache}=require('./cache-fixture.cjs');
const M=require('../expedition.js');
const snapshot='[profile.shards,adventure.loot.cacheShards,profile.inventory.map(i=>i.id),profile.gearCatalog]';
(async()=>{
 const h=await harness(),page=h.page,errors=[];
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;Math.random=()=>.4});
  await page.setViewportSize({width:390,height:844});await page.goto(h.url+'/?scene=adventure');
  await run("expEnter('lab');p.x=expRoomBase()+62;p.y=96");
  assert.equal(M.map.rooms.some(r=>r.cache),false,'no normal-run room has an optional cache');
  const updatePreview=()=>run('tick+=(15-tick%15)%15;expeditionStep()');
  const context=page.locator('#contextPreview'),objective=page.locator('#objective');
  await updatePreview();
  assert.equal(await context.textContent(),'ジャンプ','a closed cache is not an action target');
  assert.match(await objective.textContent(),/補給箱：通常攻撃で開く/);
  await page.locator('#journeyAction').click();
  await run(stepOnCache);
  assert.deepEqual(await run(snapshot),[0,0,[],[]]);
  assert.equal(await run('rewardCache(expRoom()).open'),false,'both interacting and touching a closed box do nothing');

  const atDistance=d=>strikeCache.replace('r.cache.x-16','r.cache.x-'+d);
  await run(atDistance(80));
  assert.equal(await run('rewardCache(expRoom()).open'),false,'an ordinary attack out of reach misses');
  const boxPixels=await run(`(()=>{
   const r=expRoom(),local=r.cache.x;cam=expRoomBase();
   drawExpeditionBackdrop();const closed=[...g.getImageData(local,101,1,1).data];
   const r2=Expedition.map.allRooms.find(q=>q.id==='archive'),box=rewardCache(r2);
   ExpeditionView.drawExpeditionBackdrop(g,r2,0,V,new Map(),adventure,false,box);
   return [closed,[...g.getImageData(r2.cache.x,101,1,1).data]];
  })()`);
  assert.deepEqual(boxPixels,[[160,239,206,255],[255,225,149,255]],'standard and unique boxes have distinct real canvas trim');

  // A live weapon sweep reaches through the geometric box, but the ordinary
  // terrain line test must reject the interaction through a thick wall.
  await run(`(()=>{
   const x=expRoomBase()+45;
   for(let i=x;i<x+8;i++)for(let y=66;y<112;y++)put(i,y,6,0);
   const box=expRoomBase()+expRoom().cache.x,pose={angle:0,reach:0},origin={x:x-1,y:105};
   const s={dir:1,v:{kind:'sword',radius:37},pose,origin,pixels:[{lx:box-origin.x,ly:0}]};
   combatSweep(s,pose,{x:origin.x-1,y:origin.y});
  })()`);
  assert.equal(await run('rewardCache(expRoom()).open'),false,'solid terrain occludes a swept strike');
  await run(`for(let x=expRoomBase()+45;x<expRoomBase()+53;x++)for(let y=66;y<112;y++)put(x,y,0)`);
  await run("window.writeCache=writeSave;writeSave=()=>{throw Error('save fixture')}");
  assert.equal((await run(strikeCache)).open,false,'failed save leaves the lid closed');
  await run('writeSave=window.writeCache');
  assert.equal((await run(strikeCache)).open,true);
  await updatePreview();
  assert.equal(await context.textContent(),'ジャンプ','an opened cache does not advertise a pickup action');
  assert.match(await objective.textContent(),/床に落ちた光に触れて回収/);
  assert.deepEqual(await run(snapshot),[0,0,[],[]],'an opened ordinary box grants nothing before pickup');

  // Save via a different action while the regular cache remains unclaimed.
  // Use actual laboratory fixtures and the same E input as field play.
  const nearFurniture=(x,dir,impact)=>run(`(()=>{
   cancelPlayerAttack();const base=expRoomBase();
   if(${impact})gameShock(base+${impact},107,true);
   p.x=base+${x};p.y=96;p.dir=${dir};refreshExpeditionContext();
  })()`);
  const durableCache=()=>run('JSON.parse(localStorage.getItem(saveKey)).checkpoint.cacheStates?.lab');
  await nearFurniture(185,1,197);
  assert.match(await context.textContent(),/計測機器の作業台の建材を回収/);
  // Keep an independently held checkpoint snapshot so a failed projection
  // cannot silently swap its box map with the live run's map.
  await run(`window.beforeFurnitureCheckpoint=profile.checkpoint;
   window.beforeFurnitureBoxes=profile.checkpoint.cacheStates={...profile.checkpoint.cacheStates};
   window.beforeFurnitureRaw=localStorage.getItem(saveKey);
   window.cacheSetItem=Storage.prototype.setItem;window.failedFurnitureWrites=0;
   Storage.prototype.setItem=function(key,value){
    if(key===saveKey){window.failedFurnitureWrites++;throw new DOMException('furniture quota','QuotaExceededError')}
    return cacheSetItem.call(this,key,value);
   }`);
  await page.keyboard.press('KeyE');
  const failed=await run(`[failedFurnitureWrites,profile.checkpoint===beforeFurnitureCheckpoint,
   profile.checkpoint.cacheStates===beforeFurnitureBoxes,profile.checkpoint.cacheStates.lab,
   adventure.cacheStates.lab,localStorage.getItem(saveKey)===beforeFurnitureRaw,profile.world.removed]`);
  await run('Storage.prototype.setItem=cacheSetItem');
  await page.keyboard.press('KeyE');
  assert.deepEqual(await run('profile.world.removed'),['lab.instrument'],'the second E really saved furniture');
  assert.equal(await durableCache(),'open','a furniture checkpoint must preserve an open regular cache');
  assert.deepEqual(failed,[1,true,true,'open','open',true,[]],'failed furniture save cannot touch the active or durable box checkpoint');
  assert.equal(await run('profile.checkpoint.cacheStates===adventure.cacheStates'),false,'the saved box map does not alias the live run');
  await page.reload();
  assert.equal(await run('rewardCache(expRoom()).open'),true,'opened state survives reload separately');
  await run(strikeCache);
  assert.deepEqual(await run(snapshot),[0,0,[],[]],'attacking repeatedly cannot award anything');

  await run('profile.shards=999999');await run(stepOnCache);
  assert.equal(await run('rewardCache(expRoom()).shards'),2,'currency capacity preserves uncollected shards');
  const walked=await run(`(()=>{
   profile.shards=0;tick+=31;const r=expRoom(),base=expRoomBase();
   p.x=base+r.cache.x+3;p.y=96;p.dir=1;let before=p.x;
   keys.right=true;for(let i=0;i<12&&profile.shards===0;i++)sim();keys.right=false;
   return p.x-before;
  })()`);
  assert.ok(walked>0,'walking to the visible drop collects it without an action input');
  assert.deepEqual(await run(snapshot),[2,2,[],[]]);
  await nearFurniture(225,-1,220);
  assert.match(await context.textContent(),/試料保管庫の建材を回収/);
  await page.keyboard.press('KeyE');
  assert.deepEqual(await run('profile.world.removed'),['lab.instrument','lab.samples']);
  assert.equal(await durableCache(),'taken','saving a second fixture cannot forget the cache payout');
  await page.reload();
  assert.deepEqual(await run('[rewardCache(expRoom()).open,rewardCache(expRoom()).shards]'),[true,0]);
  await run(strikeCache);await run(stepOnCache);
  assert.deepEqual(await run(snapshot),[2,2,[],[]],'no new ordinary reward after both saves and a reload');
  await run("expEnter('factory');expEnter('lab')");await run(strikeCache);await run(stepOnCache);
  assert.deepEqual(await run(snapshot),[2,2,[],[]],'consumed regular chest cannot be replayed by room reentry');
  await page.reload();await run(stepOnCache);
  assert.deepEqual(await run(snapshot),[2,2,[],[]]);

  await run(`(()=>{
   expEnter('archive');
   const r=expRoom(),base=expRoomBase();
   p.x=base+204;p.y=96;p.dir=1;expeditionQuickAttack();endAction('hit');
   for(let i=0;i<65&&activeSwing;i++){tick++;advanceSwing()}
  })()`);
  assert.equal(await run('rewardCache(expRoom()).open'),false,'ordinary destructible furniture is not a reward cache');
  assert.equal((await run(strikeCache)).open,true);
  assert.deepEqual(await run(snapshot),[2,2,[],[]],'opening a legendary cache leaves inventory, rarity ledger and shards untouched');
  await run("window.writeCache=writeSave;writeSave=()=>{throw Error('save fixture')}");
  await run(stepOnCache);
  assert.deepEqual(await run(snapshot),[2,2,[],[]],'save failure preserves the entire cache');
  assert.equal(await run('rewardCache(expRoom()).relic'),true);
  await run('writeSave=window.writeCache');await run(stepOnCache);await run(stepOnCache);
  assert.deepEqual(await run(snapshot),[8,8,['archive-relic'],['archiveEcho']]);
  await nearFurniture(199,1,212);
  assert.match(await context.textContent(),/古い荷箱の建材を回収/);
  await page.keyboard.press('KeyE');
  assert.ok(await run("profile.world.removed.includes('archive.case')"));
  assert.deepEqual(await run(`(()=>{
   const cp=JSON.parse(localStorage.getItem(saveKey)).checkpoint;
   return [cp.cacheTaken,cp.cacheStates.archive,cp.cacheStates.lab];
  })()`),[true,'open','taken'],'the legacy archive bit and both lid states survive furniture saving');
  await page.reload();await run(stepOnCache);
  assert.deepEqual(await run(snapshot),[8,8,['archive-relic'],['archiveEcho']]);
  // Old saves distinguished passage-open and archive claimed without a lid field.
  await page.addInitScript(()=>{
   const key='particle-world-expedition-v1',s=JSON.parse(localStorage.getItem(key));
   delete s.checkpoint.cacheStates;s.checkpoint.cacheTaken=true;
   s.inventory=[];s.gearCatalog=[];s.checkpoint.loot.items=[];localStorage.setItem(key,JSON.stringify(s));
  });await page.reload();
  assert.deepEqual(await run('[adventure.archiveOpen,rewardCache(expRoom()).open,rewardCache(expRoom()).shards,rewardCache(expRoom()).relic]'),[true,true,0,true]);
  await run(stepOnCache);
  assert.deepEqual(await run('[profile.shards,profile.inventory.filter(i=>i.id==="archive-relic").length]'),[8,1]);
  assert.deepEqual(errors,[]);
  console.log('PASS FIELD-001: real contact, miss/block, no action opening, visual distinction, ledger, capacity, retries and legacy');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
