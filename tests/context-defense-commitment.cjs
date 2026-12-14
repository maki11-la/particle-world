'use strict';
const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
const Expedition=require('../expedition.js');

const width=Number(process.env.CONTEXT_WIDTH||390);
const touch=process.env.CONTEXT_TOUCH==='1',late=process.env.CONTEXT_CASE!=='ready';
const baseline=process.env.CONTEXT_EXPECT_STALE==='1',save=Expedition.fresh();
save.inventory=[{id:'context-stock-hammer',base:'boostHammer',rarity:0,level:1,affixes:[]}];
save.equipped.weapon=save.inventory[0].id;
save.checkpoint={room:'factory',hp:100,rooms:[{id:'factory',hp:[126],wall:[],drops:[]}]};
assert.ok(Expedition.readSave(JSON.stringify(save)));

(async()=>{
 const h=await harness();await h.page.close();
 const cx=await h.browser.newContext({viewport:{width,height:844},isMobile:touch,hasTouch:touch,deviceScaleFactor:1});
 const p=await cx.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 const run=code=>p.evaluate(code=>window.__test.run(code),code);
 const read=()=>run('defenseRead()'),frame=()=>run(`(()=>{
  const clock=performance.now;let time=0;performance.now=()=>time+=.05;
  try{const before=tick;defenseRAF(last+17);return {...defenseRead(),advanced:tick-before};}
  finally{performance.now=clock;}
 })()`);
 const act=(key,selector)=>touch?p.locator(selector).tap():p.keyboard.press(key);
 async function danger(n){
  for(let i=0;i<100;i++){
   const s=await frame();
   if(s.state==='wind'&&s.timer>0&&s.timer<=n)return s;
  }
  assert.fail('The normal factory boss never wound up a sweep');
 }
 async function display(expected){
  const hint=p.locator('#contextPreview'),box=await hint.boundingBox(),field=await p.locator('#playfield').boundingBox();
  assert.equal(await hint.textContent(),expected);
  assert.ok(await hint.isVisible()&&box&&field&&box.x>=0&&box.x+box.width<=width&&box.y>=field.y&&box.y+box.height<=field.y+field.height);
 }
 try{
  await p.addInitScript(seed=>{
   requestAnimationFrame=fn=>(window.defenseRAF=fn,1);Math.random=()=>.4;
   localStorage.setItem('particle-world-expedition-v1',JSON.stringify(seed));
   window.defenseKeys=[];
   for(const type of ['keydown','pointerdown'])window.addEventListener(type,e=>{
    const key=e.code||e.target.closest?.('button')?.id;
    if(['KeyE','KeyF','journeyAction','hitButton'].includes(key))defenseKeys.push([e.type,key,e.isTrusted]);
   },true);
  },save);
  await p.goto(h.url+'/?scene=adventure');
  // One initial position outside the resume grace. The actual boss then
  // telegraphs and resolves naturally; no HP, timer, motion or key is forced.
  await run(`p.x=expRoomBase()+172;p.y=96;p.dir=1;vy=0;playerInv=playerStun=0;refreshExpeditionContext();
   window.defenseRead=()=>({
    tick,x:p.x-expRoomBase(),y:p.y,hp:battle.hp,swing:!!activeSwing,ready:canExpeditionParry(),
    state:enemies[0].state,timer:enemies[0].timer,bossHP:enemies[0].hp,bossAttack:enemies[0].bossAttack,
    parry:Math.max(0,adventure.parryUntil-tick)||0,recharge:Math.max(0,adventure.parryReady-tick)||0,counter:counterActive(),
    hud:parryHUD.dataset.phase,ctx:{...shownContext},hint:document.getElementById('contextPreview').textContent
   });`);
  const initial=await read(),busy=[];
  if(!late){
   await danger(40);await act('KeyF','#hitButton');
   assert.equal((await read()).swing,true);
  }
  const imminent=await danger(7);
  assert.deepEqual([imminent.bossAttack,imminent.ctx.kind,imminent.ctx.action,imminent.ready],['sweep','defense','dash',true]);
  await display('防御');
  if(late){
   await act('KeyF','#hitButton');
   for(let i=0;i<3;i++)busy.push(await frame());
   assert.ok(busy.every(s=>s.advanced>0&&!s.ready&&s.swing&&s.state==='wind'&&s.timer>0&&s.hud==='busy'&&
      s.ctx.kind==='defense'&&s.ctx.action==='dash'&&s.hint===(baseline?'防御':'攻撃中：防御待機')));
   await display(baseline?'防御':'攻撃中：防御待機');
  }
  await act('KeyE','#journeyAction');
  const accepted=await read();
  assert.deepEqual([accepted.swing,accepted.parry,accepted.recharge],late?[true,0,0]:[false,8,24]);
  const result=[];
  for(let i=0;i<10;i++)result.push(await frame());
  const impact=result.find(s=>s.hp<100||s.counter);
  assert.ok(impact,JSON.stringify(result));
  assert.deepEqual([impact.hp,impact.counter,impact.recharge],late?[82,false,0]:[100,true,14]);
  const inputs=await p.evaluate(()=>defenseKeys);
  assert.deepEqual(inputs,touch?[['pointerdown','hitButton',true],['pointerdown','journeyAction',true]]:[['keydown','KeyF',true],['keydown','KeyE',true]]);
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({width,touch,late,initial,imminent,busy,accepted,result,impact,inputs}));
 }finally{await cx.close();await h.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
