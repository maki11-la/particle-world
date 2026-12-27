const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');

(async()=>{
 const h=await harness(),page=h.page,errors=[];
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>0});
  await page.setViewportSize({width:320,height:650});
  await page.goto(h.url+'/?scene=adventure&terrain=classic');
  const hud=page.getByRole('group',{name:'パリィのタイミング'});
  const dodge=page.locator('#dodgeStatus');
  assert.ok(await hud.isVisible());assert.equal(await dodge.isVisible(),false);
  const fits=await hud.evaluate(el=>{
   const bounds=el.getBoundingClientRect();
   return bounds.left>=0&&bounds.right<=innerWidth&&el.clientWidth===el.scrollWidth&&
    [...el.children].every(child=>child.getBoundingClientRect().right<=bounds.right&&
     child.scrollWidth<=child.clientWidth+1);
  });
  assert.ok(fits,'320px mobile HUD fits, including both gauge labels');
  assert.equal(await hud.locator('[aria-live], [role="status"]').count(),0,'no live announcements for per-tick changes');

  await run('enemies=[];tick=101');
  const step=async n=>run(`for(let i=0;i<${n};i++){tick++;combatStep();}`);
  async function assertHUD(phase,label,window,recovery){
   const state=await hud.evaluate(el=>[el.dataset.phase,el.querySelector('b').textContent,
    ...[...el.querySelectorAll('.parryFill')].map(fill=>Number(fill.style.transform.match(/scaleX\((.*)\)/)[1]))]);
   assert.deepEqual(state.slice(0,2),[phase,label]);
   assert.ok(Math.abs(state[2]-window)<.00001,'window fill '+state[2]+' / '+window);
   assert.ok(Math.abs(state[3]-recovery)<.00001,'recovery fill '+state[3]+' / '+recovery);
  }
  await assertHUD('ready','パリィ可能',0,1);
  await page.keyboard.press('Shift');
  assert.deepEqual(await run('[adventure.parryUntil-tick,adventure.parryReady-tick]'),[8,24]);
  await assertHUD('open','パリィ受付中',1,0);
  await step(4);
  await assertHUD('open','パリィ受付中',.5,4/24);
  const samePhaseWrites=await run(`(()=>{
   const changes=new MutationObserver(()=>{});
   changes.observe(parryPhase,{childList:true,characterData:true,subtree:true});
   tick++;combatStep();const count=changes.takeRecords().length;changes.disconnect();return count;
  })()`);
  assert.equal(samePhaseWrites,0,'fills animate without rewriting the same status');
  await step(2);
  await assertHUD('open','パリィ受付中',1/8,7/24);
  await step(1);
  await assertHUD('cooldown','パリィ回復中',0,8/24);
  await step(15);
  await assertHUD('cooldown','パリィ回復中',0,23/24);
  assert.equal(await run('expeditionParry()'),false);
  await step(1);
  await assertHUD('ready','パリィ可能',0,1);

  await run('dash=2');
  await step(1);
  await assertHUD('busy','パリィ待機中',0,0);
  assert.equal(await run('expeditionParry()'),false);
  await run('dash=0');
  await step(1);
  await assertHUD('ready','パリィ可能',0,1);

  const counter=await run(`(()=>{
   p.x=80;p.dir=1;const kind='scout',k=enemyKinds[kind];
   const e={id:501,kind,...k,hp:100,max:100,x:90,y:p.y,state:'wind',dir:-1,attackDir:-1};
   expeditionParry();const hp=battle.hp;hurtPlayer(e);
   return {protected:battle.hp===hp,window:adventure.parryUntil,cooldown:adventure.parryReady-tick};
  })()`);
  assert.deepEqual(counter,{protected:true,window:0,cooldown:14},'successful counter still shortens cooldown to 14');
  await assertHUD('cooldown','パリィ回復中',0,0);
  await step(7);await assertHUD('cooldown','パリィ回復中',0,.5);
  await step(7);await assertHUD('ready','パリィ可能',0,1);

  await run('expeditionParry();clearExpeditionInput()');
  await assertHUD('cooldown','パリィ回復中',0,0);
  await run('expEnter(Expedition.map.allRooms.find(r=>r.id!==adventure.room).id)');
  await assertHUD('ready','パリィ可能',0,1);
  await run('expeditionParry();battle.result="lose"');
  await step(1);await assertHUD('ended','戦闘終了',0,0);
  await run('combatInit()');
  assert.equal(await hud.isVisible(),false,'not shown for the dodge-only combat demo');
  assert.equal(await dodge.textContent(),'回避可能');
  assert.ok(await dodge.isVisible());
  await run('expeditionInit()');
  await assertHUD('ready','パリィ可能',0,1);
  assert.deepEqual(errors,[]);
  console.log('PASS CBT-003: mobile dual parry gauges, exact window/recharge, counter, input and scene resets');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
