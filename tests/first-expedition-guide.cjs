const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
const M=require('../expedition.js');
const saveKey='particle-world-expedition-v1';
const guideKey='particle-world-expedition-guide-v1';

async function followFirstGuide(browser,url,errors){
 const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 const step=n=>run(`for(let i=0;i<${n};i++)sim()`);
 const stand=(x,dir)=>run(`p.x=expRoomBase()+${x};p.y=96;p.dir=${dir};vy=xrem=yrem=0;refreshExpeditionContext()`);
 const guide=page.locator('#firstExpeditionGuide'),hint=page.locator('#contextPreview');
 const action=page.locator('#journeyAction'),attack=page.locator('#hitButton');
 const state=()=>run('[adventure.room,battle.result,profile.runs,expAllClear()]');
 page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;Math.random=()=>.4;});
  await page.goto(url+'/?scene=adventure');
  assert.equal(await guide.evaluate(el=>el.open),true);
  assert.match(await hint.textContent(),/^ジャンプ$/);
  const x=await run('p.x');
  await page.keyboard.down('ArrowRight');await step(3);await page.keyboard.up('ArrowRight');
  assert.ok(await run('p.x')>x,'real movement works with the initial guide open');
  await action.tap();
  assert.ok(await run('vy<0'),'the visible contextual button jumps as previewed');
  assert.equal(await guide.evaluate(el=>el.open),true);
  await guide.getByRole('button',{name:'案内を閉じる',exact:true}).tap();

  // Stage only the first native enemy's recovery and HP. The browser tap
  // must generate the actual swing, defeat, drop and hands-free collection.
  await run(`for(const e of enemies)Object.assign(e,{state:'recover',timer:1000,vx:0,vy:0,remX:0,remY:0});
   enemies[0].hp=1`);
  await stand(99,1);
  await attack.tap();
  assert.equal(await run('!!activeSwing'),true);
  await run('for(let i=0;i<32&&enemies[0].hp>0;i++)sim()');
  assert.deepEqual(await run('[enemies[0].hp,adventure.drops.length,profile.inventory.length]'),[0,1,0]);
  const gear=await run('adventure.drops[0].item.id');
  await page.keyboard.down('ArrowRight');await step(14);await page.keyboard.up('ArrowRight');
  assert.deepEqual(await run('[adventure.drops.length,profile.inventory.map(i=>i.id)]'),[0,[gear]],
   'approach the actual glowing drop without an interact press');

  // Fast-forward the remaining guards, but navigate by the actual action
  // button at each nearby target, including the normal locked exit.
  const clear=()=>run('for(const e of enemies)if(e.hp>0)defeatEnemy(e);expeditionStep();adventure.drops.length=0');
  await run('for(let i=0;i<64&&contextFightBusy();i++)sim()');
  assert.equal(await run('contextFightBusy()'),false,'let the actual melee finish before trying a door');
  await clear();await stand(276,1);
  assert.match(await hint.textContent(),/^先に旅客ホール・保守工房の警備を停止$/);
  await action.tap();assert.deepEqual(await state(),['hall','',0,false]);
  await stand(64,1);
  assert.match(await hint.textContent(),/^保守通路・西へ移動$/);
  await action.tap();assert.deepEqual(await state(),['workshop','',0,false]);
  await clear();await stand(84,-1);await action.tap();
  assert.deepEqual(await state(),['hall','',0,true]);
  await stand(276,1);
  assert.match(await hint.textContent(),/^帰還する$/);
  await page.locator('#expeditionMap summary').tap();
  await page.locator('#expeditionMap .miniCursor').waitFor({state:'visible'});
  assert.match(await page.locator('#mapRoute').textContent(),/帰還口：この区画の東端/);
  await action.tap();assert.deepEqual(await state(),['hall','win',1,true]);
  assert.equal(await guide.evaluate(el=>el.open),false,'dismissed onboarding never gates or reopens to grant the real reward');
 }finally{await page.close()}
}
(async()=>{
 const h=await harness(),page=h.page,errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 const guide=page.locator('#firstExpeditionGuide'),summary=guide.locator('summary'),close=guide.getByRole('button',{name:'案内を閉じる'});
 const link=page.getByRole('link',{name:'遠征ガイド',exact:true});
 const shown=()=>guide.evaluate(el=>el.open);
 const pref=()=>page.evaluate(key=>localStorage.getItem(key),guideKey);
 const stored=()=>page.evaluate(key=>localStorage.getItem(key),saveKey);
 const state=()=>run("[gamePaused,expeditionUI.paused(),adventure?.room]");
 const begin=()=>page.goto(h.url+'/?scene=adventure');
 try{
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>0});
  await page.setViewportSize({width:390,height:844});
  await begin();
  assert.equal(await shown(),true);
  assert.deepEqual(await state(),[false,false,'hall']);
  assert.equal(await pref(),null,'default opening is not a recorded preference');
  assert.equal(await guide.evaluate(el=>el.contains(document.activeElement)),false,'initial guide does not steal focus');
  assert.equal(await guide.locator('li').count(),4);
  for(const [i,pattern] of [/移動.*左側.*地続き/,/攻撃.*近接.*アクション.*予告.*ジャンプ・防御・調べる/,
   /回収.*光る装備.*近づいて.*宝箱は攻撃.*触れて回収/,/帰還.*旅客ホールと保守工房.*保守扉.*ホール東端.*ミニマップ.*「帰還する」/].entries())
   assert.match(await guide.locator('li').nth(i).textContent(),pattern);
  assert.ok(await guide.evaluate(el=>Boolean(document.getElementById('journeyAction').compareDocumentPosition(el)&Node.DOCUMENT_POSITION_FOLLOWING)),
   'guide expansion is below the normal gameplay controls');

  for(const [width,height] of [[320,700],[390,844],[740,390],[1280,800]]){
   await page.setViewportSize({width,height});
   assert.ok(await guide.evaluate(el=>{
    const rect=el.getBoundingClientRect();
    return rect.left>=0&&rect.right<=innerWidth&&el.scrollWidth<=el.clientWidth;
   }),'guide fits '+width+'×'+height);
   assert.ok(await link.evaluate(el=>{
    const r=el.getBoundingClientRect();return r.width>0&&r.right<=innerWidth&&r.bottom<innerHeight;
   }),'guide entry is discoverable without scrolling at '+width+'×'+height);
  }
  // Verify live gameplay and the regular objective both remain active.
  const tickBefore=await run('tick');
  await run('frame(17)');
  assert.ok(await run('tick')>tickBefore);
  assert.match(await page.locator('#objective').textContent(),/旧環状線|旅客ホール/);

  const saveBefore=await stored();
  await close.focus();
  await page.keyboard.press('Enter');
  assert.equal(await shown(),false);
  assert.equal(await pref(),'closed');
  assert.equal(await summary.evaluate(el=>document.activeElement===el),true,'closing moves focus to the disclosure');
  assert.equal(await stored(),saveBefore,'preference never edits the expedition save');
  assert.deepEqual(await state(),[false,false,'hall']);
  await page.reload();
  assert.equal(await shown(),false,'dismissal persists on reload');
  await run('p.x=73;p.y=96;vy=0;keys.jump=false');
  await summary.focus();
  await page.keyboard.press('Space');
  assert.equal(await shown(),true);
  assert.equal(await pref(),'open');
  assert.equal(await run('vy'),0,'Space on the summary toggles it without jumping');

  await summary.evaluate(el=>el.blur());
  await page.keyboard.press('w');
  assert.ok(await run('vy<0'),'the guide does not lock the regular jump');
  await page.keyboard.press('i');
  await page.locator('#expeditionDialog').waitFor({state:'visible'});
  assert.deepEqual(await state(),[true,true,'hall'],'equipment can still pause normally');
  await page.keyboard.press('Escape');
  await page.locator('#expeditionDialog').waitFor({state:'hidden'});
  assert.deepEqual(await state(),[false,false,'hall']);
  assert.equal(await shown(),true);
  await page.locator('#pauseToggle').click();
  assert.deepEqual(await state(),[true,true,'hall']);
  await page.keyboard.press('Escape');
  assert.deepEqual(await state(),[false,false,'hall']);

  await close.click();assert.equal(await shown(),false);
  await link.focus();await page.keyboard.press('Enter');
  assert.equal(await shown(),true);
  assert.equal(await summary.evaluate(el=>document.activeElement===el),true,'header link opens the same guide and focuses its heading');
  assert.deepEqual(await state(),[false,false,'hall']);
  await page.reload();
  assert.equal(await shown(),true,'explicit reopening persists');
  await page.locator('#combatDemo').click();assert.equal(await guide.isVisible(),false);
  await page.locator('#buildingDemo').click();assert.equal(await guide.isVisible(),false);
  await page.locator('#adventureDemo').click();assert.equal(await shown(),true);
  assert.equal(await guide.isVisible(),true);
  await page.locator('#characterDemo').click();
  await page.waitForURL(/scene=character/);
  await page.locator('#characterScreen').waitFor({state:'visible'});
  assert.equal(await guide.isVisible(),false,'never appears in character creation');
  assert.equal(await link.isVisible(),false);

  const old=M.fresh();old.runs=2;
  await page.addInitScript(({old,guideKey,saveKey})=>{
   if(sessionStorage.getItem('guide-test-old-profile'))return;
   sessionStorage.setItem('guide-test-old-profile','1');
   localStorage.setItem(saveKey,JSON.stringify(old));localStorage.removeItem(guideKey);
  },{old,guideKey,saveKey});
  await begin();
  assert.equal(await shown(),false,'returning players can open the guide, but do not see it expanded by default');
  assert.equal(await summary.isVisible(),true);
  await summary.click();
  assert.equal(await shown(),true);
  assert.deepEqual(await state(),[false,false,'hall']);
  await page.evaluate(key=>localStorage.setItem(key,'invalid-preference'),guideKey);
  await page.reload();
  assert.equal(await shown(),false,'invalid preference falls back to normal eligibility');

  await page.evaluate(key=>localStorage.removeItem(key),guideKey);
  await page.addInitScript(key=>{
   const {setItem,getItem}=Storage.prototype;
   Storage.prototype.setItem=function(k,v){if(k===key)throw Error('disabled');return setItem.call(this,k,v)};
   Storage.prototype.getItem=function(k){if(k===key)throw Error('disabled');return getItem.call(this,k)};
  },guideKey);
  await page.reload();
  await summary.click();assert.equal(await shown(),true);
  await close.click();assert.equal(await shown(),false,'guide can still close without storage');
  assert.deepEqual(await state(),[false,false,'hall']);
  await followFirstGuide(h.browser,h.url,errors);
  assert.deepEqual(errors,[]);
  console.log('PASS UI-009: responsive opt-out guide, real movement/attack/automatic pickup, contextual travel and gated return, keyboard, pause and demo separation');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
