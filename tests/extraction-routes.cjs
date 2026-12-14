const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
const M=require('../expedition.js');
const trial=M.map.allRooms.find(r=>r.id==='trial');
assert.equal(M.map.rooms.some(r=>r.id==='trial'),false);
assert.ok(Math.abs(M.runEventInfo({runEvent:{id:'salvage',claimed:false}}).x-trial.extract)>=trial.extractRadius+14);
for(const variant of [0,1]){
 for(const restored of [false,true]){
  const doors=M.doors(trial,{routeVariant:variant,serviceRoute:{id:'outage',restored}},true);
  assert.ok(doors.every(d=>Math.abs(d.x-trial.extract)>=trial.extractRadius+13));
 }
}
(async()=>{
 const h=await harness(),page=h.page,errors=[],dialogs=[];
 page.on('pageerror',e=>errors.push(e.message));
 let accept=false;
 page.on('dialog',async dialog=>{dialogs.push(dialog.message());await (accept?dialog.accept():dialog.dismiss())});
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 const at=(id,x)=>run("expEnter('"+id+"',"+x+");persistProfile()");
 const stand=x=>run('p.x=expRoomBase()+'+x+'-p.w/2;p.y=112-p.h;tick=15;expeditionStep()');
 const press=()=>page.keyboard.press('KeyE');
 const stats=()=>run('[adventure.room,battle.result,profile.runs,expAllClear()]');
 const map=page.locator('#expeditionMap');
 const route=()=>run('expeditionMapInfo().route');
 const marker=state=>map.locator('.miniGoal'+(state==='locked'?'Locked':'')+' title').filter({hasText:'試験線の非常口'});
 const clear=id=>run("expEnter('"+id+"');for(const e of enemies)defeatEnemy(e);expeditionStep()");
 try{
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>1;Math.random=()=>.99});
  await page.goto(h.url+'/?scene=adventure');
  assert.match(await route(),/この区画の東端.*警備/);
  assert.doesNotMatch(await route(),/試験線/);
  await page.locator('#expeditionMap summary').click();
  // Locked service tunnel requires traversing the normal wing.
  await at('ruin',267);await press();
  assert.deepEqual(await stats(),['trial','',0,false]);
  assert.equal(await marker('locked').count(),1);
  const walked=await run(`(()=>{
   const base=expRoomBase(),cells=expRoom().upperDeck.flat();
   for(let n=0;n<340&&p.x+p.w/2-base<230;n++){
    const x=p.x-base,front=x+p.w;
    const next=cells.find(([left,,w])=>left+w>front&&left-front<11);
    if(next&&grounded()&&x<next[0])expeditionJump();
    keys.right=true;sim();
   }
   keys.right=false;
   for(let n=0;n<18&&!grounded();n++)sim();
   return [grounded(),expeditionExitNear(),expNearestDoor()?.to??null];
  })()`);
  assert.deepEqual(walked,[true,true,null],'reach the emergency exit by walking and jumping');
  await press();
  assert.match(await run('battle.notice'),/旅客ホール・保守工房.*停止/);
  assert.deepEqual(await stats(),['trial','',0,false]);
  assert.deepEqual(dialogs,[]);
  await clear('hall');
  await at('trial',253);
  await run("profile.world.runEvent={id:'salvage',claimed:false}");
  assert.match(await route(),/別の帰還口：試験線の非常口.*警備/);
  await press();
  assert.equal(await run('profile.world.runEvent.claimed'),true,'nearby salvage remains independently usable');
  assert.deepEqual(await stats(),['trial','',0,false]);
  await stand(233);await press();
  assert.deepEqual(await stats(),['trial','',0,false],'hall alone does not unlock either exit');
  await clear('workshop');
  await at('factory',59);
  assert.match(await route(),/^帰還口：旅客ホール東端.*別の帰還口：試験線の非常口/);
  assert.doesNotMatch(await route(),/「増設試験線への近道」/,'closed tunnel not used by exit guidance');
  await clear('factory');await stand(59);await press();
  assert.equal(await run('profile.world.serviceRoute.restored'),true);
  assert.match(await route(),/^帰還口：試験線の非常口.*「増設試験線への近道」/);
  await press();
  assert.deepEqual(await stats(),['trial','',0,true]);
  assert.equal(await marker('open').count(),1);
  const saved=await run("persistProfile();localStorage.getItem('particle-world-expedition-v1')");
  assert.ok(M.readSave(saved).checkpoint,'no new checkpoint field required');
  await page.reload();
  assert.deepEqual(await stats(),['trial','',0,true]);
  await stand(233);
  assert.match(await page.locator('#objective').textContent(),/試験線の非常口.*帰還/);
  const before=await run('profile.shards');
  const inject=room=>run("adventure.states.get('"+room+"').drops=[{x:80,y:96,vy:0,item:{id:'uncollected-rare',base:'coat',rarity:1,level:1,affixes:[]}}]");
  await inject('hall');await press();
  assert.match(dialogs.at(-1),/未回収.*旅客ホール/s);
  assert.deepEqual(await stats(),['trial','',0,true]);
  assert.equal(await run('profile.shards'),before);
  accept=true;await press();
  assert.deepEqual(await stats(),['trial','win',1,true]);
  assert.equal(await run('profile.shards'),before+10);
  await press(); // Starts another expedition rather than rewarding the same clearance again.
  assert.deepEqual(await stats(),['hall','',1,false]);
  assert.equal(await run('profile.shards'),before+10);
  // The original exit uses the same completion, confirmation and reward.
  await clear('hall');await clear('workshop');await at('hall',289);
  accept=false;await inject('workshop');await press();
  assert.match(dialogs.at(-1),/未回収.*保守工房/s);
  assert.deepEqual(await stats(),['hall','',1,true]);
  accept=true;await press();
  assert.deepEqual(await stats(),['hall','win',2,true]);
  assert.equal(await run('profile.shards'),before+20);
  await page.reload();
  assert.deepEqual(await stats(),['hall','',2,false]);
  assert.equal(await run('profile.shards'),before+20);
  assert.deepEqual(errors,[]);
  console.log('PASS MAP-011: playable second exit, separate encounter/transition, mandatory guards, live minimap routes, reload, rare loot confirmation and once-per-run rewards');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
