const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
async function scenario(page,url,mobile=false){
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 const field=page.getByRole('dialog',{name:'現地の取引',exact:true});
 const market=field.getByRole('region',{name:'旅客ホールの取引所',exact:true});
 const context=page.locator('#journeyAction'),hint=page.locator('#contextPreview');
 const buy=market.getByLabel('買う品',{exact:true}),sell=market.getByLabel('売る品',{exact:true});
 const press=()=>mobile?context.tap():page.keyboard.press('e');
 const view=()=>run('JSON.stringify([profile.shards,profile.world.market.stock,profile.inventory,profile.equipped])');
 const durable=()=>run('localStorage.getItem(saveKey)');
 const stand=(x=197,dir=-1)=>run(`p.x=expRoomBase()+${x};p.y=96;p.dir=${dir};vy=yrem=0;refreshExpeditionContext()`);
 const open=async()=>{await stand();await press();assert.ok(await field.isVisible());};
 const close=()=>field.getByRole('button',{name:'現地操作を閉じる',exact:true}).click();
 const commit=side=>market.getByRole('button',{name:new RegExp(side==='buy'?'^購入（':'^売却（')});
 await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;});
 await page.goto(url+'/?scene=adventure');
 await run(`window.packClicks=0;document.querySelector('#packOpen').addEventListener('click',()=>packClicks++)`);
 await stand();
 assert.doesNotMatch(await hint.textContent(),/取引所/);
 await press();
 assert.equal(await field.isVisible(),false,'no field trade in an uncleared hall');
 await run(`for(const e of enemies)defeatEnemy(e);expeditionStep();adventure.drops=[];profile.shards=80;
  profile.world.ecology.regions.find(r=>r.id==='hall').food=40;persistProfile()`);
 await stand(206,1);
 assert.match(await hint.textContent(),/^ナギと話す$/,'the market does not steal the representative');
 await stand();
 assert.match(await hint.textContent(),/^取引所を開く$/);
 const before=await view(),raw=await durable();
 if(mobile){
  await press();
  assert.ok(await field.isVisible());
  assert.ok(await field.evaluate(el=>{
   const rect=el.getBoundingClientRect(),button=el.querySelector('#panelClose').getBoundingClientRect();
   return rect.left>=0&&rect.right<=innerWidth+1&&button.height>=44&&el.scrollWidth<=el.clientWidth+1;
  }));
 }else{
  await page.keyboard.down('e');await page.keyboard.down('e');await page.keyboard.up('e');
  assert.ok(await field.isVisible());
  await press();
 }
 assert.equal(await field.locator('#panelContent > section').count(),1,'only the vendor panel, not equipment or life tools');
 assert.equal(await field.locator('#panelClose').evaluate(el=>el===document.activeElement),true);
 assert.equal(await view(),before);
 assert.equal(await durable(),raw);
 await buy.selectOption('1');
 assert.ok(await market.locator('.fieldMarketComparison').filter({hasText:'との比較'}).isVisible());
 assert.equal(await view(),before,'selecting an item is not consent to buy');
 if(mobile){await close();}else{await page.keyboard.press('Escape');}
 assert.equal(await field.isVisible(),false);
 assert.equal(await run('gamePaused'),false);
 assert.equal(await durable(),raw,'cancelling writes nothing');
 assert.equal(await view(),before);
 if(mobile){
  await open();await buy.selectOption('1');await commit('buy').tap();
  assert.match(await market.getByRole('status').textContent(),/購入しました/);
  assert.equal(await run('packClicks'),0);
  return;
 }

 // The same displayed offer can become stale in several independent ways.
 const fail=async(change,reset,notice)=>{
  await open();await buy.selectOption('1');
  const shown=await commit('buy').textContent();
  await run(change);
  const fresh=await view(),disk=await durable();
  assert.match(shown,/破片/);
  await commit('buy').click();
  assert.match(await market.textContent(),notice);
  assert.equal(await view(),fresh);
  assert.equal(await durable(),disk);
  await close();await run(reset);
 };
 await fail("profile.world.ecology.regions[0].food=0","profile.world.ecology.regions[0].food=40",/価格と在庫/);
 await fail("profile.world.polity.relation=-25","profile.world.polity.relation=24",/法域/);
 await fail("p.x=expRoomBase()+173;p.dir=1","p.x=expRoomBase()+197;p.dir=-1",/開き直してください/);
 await fail("p.dir=1","p.dir=-1",/開き直してください/);
 await fail("put(expRoomBase()+190,104,2,0)","put(expRoomBase()+190,104,0)",/開き直してください/);
 await fail("enemies.push({hp:1});","enemies.pop()",/開き直してください/);

 // Leaving the area invalidates an existing button, even if a callback
 // holding the old element fires after the actual room switch.
 await open();await buy.selectOption('1');
 await commit('buy').evaluate(button=>{window.oldMarketButton=button});
 await run("expEnter('workshop')");
 assert.equal(await field.isVisible(),false);
 const afterCross=await view();
 await page.evaluate(()=>oldMarketButton.click());
 assert.equal(await view(),afterCross);
 await run("expEnter('hall')");

 await open();await buy.selectOption('1');
 await run(`window.writeBefore=Storage.prototype.setItem;window.storedWrites=0;window.failSale=true;
  Storage.prototype.setItem=function(key,value){
   if(key===saveKey){storedWrites++;if(failSale)throw new DOMException('local test','QuotaExceededError');}
   return writeBefore.call(this,key,value)
  }`);
 const beforeBuy=await view(),beforeSave=await durable();
 await commit('buy').click();
 assert.match(await market.getByRole('status').textContent(),/保存できなかったため/);
 assert.equal(await view(),beforeBuy);
 assert.equal(await durable(),beforeSave);
 assert.equal(await run('storedWrites'),1);
 await run('window.failSale=false');
 await buy.selectOption('1');
 await commit('buy').evaluate(button=>{window.oldMarketButton=button});
 await commit('buy').click();
 await page.evaluate(()=>oldMarketButton.click());
 assert.match(await market.getByRole('status').textContent(),/購入しました/);
 assert.equal(await run('storedWrites'),2,'one save attempt per explicit confirm');
 assert.equal(await run("profile.inventory.filter(i=>i.id==='market-hall-0').length"),1);

 await sell.selectOption('1');
 await run("profile.equipped.armor='market-hall-0'");
 const equipped=await view();
 await commit('sell').click();
 assert.match(await market.getByRole('status').textContent(),/取引できません/);
 assert.equal(await view(),equipped,'equipping after the quote invalidates a sale');
 assert.equal(await run('storedWrites'),2);
 await run('profile.equipped.armor=null');
 await close();
 await open();await sell.selectOption('1');await commit('sell').click();
 assert.match(await market.getByRole('status').textContent(),/売却しました/);
 assert.equal(await run('storedWrites'),3);
 assert.equal(await run('packClicks'),0);
 const final=await view();
 await run('Storage.prototype.setItem=writeBefore');
 await page.reload();
 assert.equal(await view(),final);
 assert.equal(await field.isVisible(),false,'reloading never restores an unfinished choice');
}
(async()=>{
 const h=await harness(),errors=[];
 try{
  h.page.on('pageerror',e=>errors.push(e.message));
  await scenario(h.page,h.url);
  const mobile=await h.browser.newPage({viewport:{width:320,height:740},hasTouch:true,isMobile:true});
  mobile.on('pageerror',e=>errors.push(e.message));
  await scenario(mobile,h.url,true);
  assert.deepEqual(errors,[]);
  console.log('PASS FIELD-004 market: E/tap, local isolated comparisons, safe decline, held/stale inputs, guarded prices, sale rollback and reload');
 }finally{await h.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
