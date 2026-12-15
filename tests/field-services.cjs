const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');

async function scenario(page,url,mobile=false){
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 const dialog=page.locator('#expeditionDialog'),hint=page.locator('#contextPreview'),action=page.locator('#journeyAction');
 const stock=()=>run('profile.world.materials');
 const save=()=>run('localStorage.getItem(saveKey)');
 const click=locator=>mobile?locator.tap():locator.click();
 const press=()=>mobile?action.tap():page.keyboard.press('e');
 const dismiss=()=>mobile?click(dialog.getByRole('button',{name:'現地操作を閉じる',exact:true})):page.keyboard.press('Escape');
 const open=async(label,title)=>{
  assert.match(await hint.textContent(),label);
  await press();
  assert.ok(await page.getByRole('dialog',{name:title,exact:true}).isVisible());
  assert.equal(await dialog.locator('#panelContent > section').count(),1);
  assert.equal(await dialog.locator('#panelClose').evaluate(e=>e===document.activeElement),true);
  if(mobile){
   for(const [width,height] of [[320,740],[390,844]]){
    await page.setViewportSize({width,height});
    assert.ok(await dialog.evaluate(el=>{
     const body=el.querySelector('#panelContent'),rect=el.getBoundingClientRect();
     const text=[...body.querySelectorAll('small,select,button')].filter(e=>e.getBoundingClientRect().height>0);
     return rect.left>=0&&rect.right<=innerWidth+1&&body.scrollWidth<=body.clientWidth+1
      &&text.every(e=>Number.parseFloat(getComputedStyle(e).fontSize)>=12);
    }),`${title}: field controls fit ${width}px without horizontal overflow or undersized text`);
   }
   await page.setViewportSize({width:320,height:740});
  }
 };
 await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;Math.random=()=>.4;});
 await page.goto(url+'/?scene=adventure');
 await run(`
  window.enterClear=room=>{
   expEnter(room);for(const e of enemies)if(e.hp>0)defeatEnemy(e);expeditionStep();adventure.drops.length=0;
  };
  window.stand=(x,dir=1)=>{p.x=expRoomBase()+x;p.y=96;p.dir=dir;vy=xrem=yrem=0;refreshExpeditionContext();};
  window.packOpens=0;document.getElementById('packOpen').addEventListener('click',()=>packOpens++);
  enterClear('workshop');stand(95);
  if(!placeHome())throw Error('place flag');
  profile.world.materials={wood:20,metal:20};
  if(!changePart(1,'workbench','wood',false,20))throw Error('place workbench');
  profile.world.materials={wood:20,metal:20};persistProfile();stand(113);
 `);
 const craftLabel=/^作業台で製作$/;
 const craftSelect=dialog.getByLabel('製作する装備',{exact:true});
 const craftCommit=dialog.getByRole('button',{name:'製作を確定',exact:true});
 await open(craftLabel,'現地の製作');
 assert.ok(await craftCommit.isDisabled());
 const beforeCraft=await save();
 await craftSelect.selectOption('regional:blade');
 assert.match(await dialog.locator('#fieldOptionDetail').textContent(),/木材 1.*金属 2.*設備の精密加工/);
 assert.deepEqual(await stock(),{wood:20,metal:20});
 await dismiss();
 assert.equal(await dialog.isVisible(),false);
 assert.equal(await save(),beforeCraft);
 await open(craftLabel,'現地の製作');
 await craftSelect.selectOption('regional:blade');await click(craftCommit);
 assert.match(await dialog.getByRole('status').textContent(),/製作しました/);
 assert.deepEqual(await stock(),{wood:19,metal:18});
 assert.equal(await run("profile.inventory.filter(i=>i.base==='blade').length"),1);
 assert.equal(await run('profile.equipped.weapon'),null);
 assert.ok(await craftCommit.isDisabled(),'repeat requires an explicit new selection');
 await dismiss();

 await open(craftLabel,'現地の製作');
 await craftSelect.selectOption('craft:charm');
 const crafted=await save();
 await run(`const desk=profile.world.parts.find(p=>p.kind==='workbench'),i=partSite(desk).cells[0];
  put(i%W,Math.floor(i/W),0);rebuild()`);
 await click(craftCommit);
 assert.match(await dialog.getByRole('status').textContent(),/対象が変わりました/);
 assert.deepEqual(await stock(),{wood:19,metal:18});
 assert.equal(await save(),crafted,'removing the live workbench invalidates a displayed quote');
 await dismiss();

 await run("enterClear('hall');stand(197,-1);profile.shards=60;persistProfile()");
 await open(/^取引所を開く$/,'現地の取引');
 const market=dialog.getByRole('region',{name:'旅客ホールの取引所',exact:true});
 await market.getByLabel('買う品',{exact:true}).selectOption('1');
 await click(market.getByRole('button',{name:/^購入（/}));
 assert.match(await market.getByRole('status').textContent(),/購入しました/);
 await dismiss();

 // With an owned home at this location, the real drop still wins over
 // the new field-building prompt, not a parallel competing action.
 await run(`stand(92);if(!createOutpost())throw Error('create second base');
  profile.world.materials={wood:20,metal:20};
  const item={id:'field-service-pickup',base:'charm',rarity:0,level:1,affixes:[]};
  adventure.drops.push({item,x:p.x+4,y:p.y+8,vy:0});refreshExpeditionContext()`);
 assert.match(await hint.textContent(),/^装備を回収$/);
 await press();
 assert.equal(await dialog.isVisible(),false);
 assert.equal(await run("profile.inventory.some(i=>i.id==='field-service-pickup')"),true);

 const buildSelect=dialog.getByLabel('工事する部材',{exact:true});
 const buildCommit=dialog.getByRole('button',{name:'工事を確定',exact:true});
 await run("stand(92)");
 await open(/^アジトの旗で増築する$/,'現地の建築・補修');
 await buildSelect.selectOption('place:1:post:wood');
 assert.ok(await buildCommit.isDisabled());
 assert.match(await dialog.locator('#fieldOptionDetail').textContent(),/先に床/);
 await buildSelect.selectOption('place:1:floor:wood');
 assert.match(await dialog.locator('#fieldOptionDetail').textContent(),/木材 1/);
 const beforeFloor=await save();
 assert.equal(await run('a[101+111*W]'),0);
 await dismiss();
 assert.equal(await save(),beforeFloor,'cancelling a selected construction leaves the checkpoint alone');
 assert.deepEqual(await stock(),{wood:20,metal:20});
 await open(/^アジトの旗で増築する$/,'現地の建築・補修');
 await buildSelect.selectOption('place:1:floor:wood');
 await click(buildCommit);
 assert.match(await dialog.getByRole('status').textContent(),/増築しました/);
 assert.deepEqual(await stock(),{wood:19,metal:20});
 assert.equal(await run('a[101+111*W]'),4);
 assert.notEqual(await save(),beforeFloor);
 await dismiss();

 await run(`put(8,95,0);rebuild();setCellDamage(9+95*W,.4);
  bondScars.set(gridKey(9+95*W,9+96*W),.35);persistProfile();stand(18,-1)`);
 await open(/^西側の駅舎を補修する$/,'現地の建築・補修');
 await buildSelect.selectOption('repair:column');
 const physical=()=>run('JSON.stringify([a[8+95*W],cellDamage(9+95*W),gridBond(9+95*W,9+96*W),profile.world.materials])');
 const beforeRepair=await save(),broken=await physical();
 await run(`window.setItemBefore=Storage.prototype.setItem;window.fieldWrites=0;window.fieldFault=true;
  Storage.prototype.setItem=function(key,value){
   if(key===saveKey){fieldWrites++;if(fieldFault)throw new DOMException('test quota','QuotaExceededError');}
   return setItemBefore.call(this,key,value)
  }`);
 await click(buildCommit);
 assert.match(await dialog.getByRole('status').textContent(),/保存に失敗|保存でき/);
 assert.equal(await physical(),broken);
 assert.equal(await save(),beforeRepair);
 assert.equal(await run('fieldWrites'),1);
 await run('fieldFault=false');
 await buildSelect.selectOption('repair:column');await click(buildCommit);
 assert.match(await dialog.getByRole('status').textContent(),/補修しました/);
 assert.deepEqual(await stock(),{wood:19,metal:19});
 assert.equal(await run('a[8+95*W]'),2);
 assert.equal(await run('fieldWrites'),2);
 await dismiss();
 assert.equal(await run('packOpens'),0);
 await run('Storage.prototype.setItem=setItemBefore');
 await page.reload();
 assert.equal(await dialog.isVisible(),false);
 assert.deepEqual(await stock(),{wood:19,metal:19});
 assert.deepEqual(await run('[a[8+95*W],a[101+111*W],profile.inventory.some(i=>i.base==="blade")]'),[2,4,true]);
}

(async()=>{
 const h=await harness(),errors=[];
 try{
  h.page.on('pageerror',e=>errors.push(e.message));await scenario(h.page,h.url);
  const mobile=await h.browser.newPage({viewport:{width:320,height:740},hasTouch:true,isMobile:true});
  mobile.on('pageerror',e=>errors.push(e.message));await scenario(mobile,h.url,true);
  assert.deepEqual(errors,[]);
  console.log('PASS FIELD-004 services: real E and 320px tap, craft/market/floor/repair without pack, and atomic confirmations');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
