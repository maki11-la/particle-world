const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');

(async()=>{
 const h=await harness(),page=h.page,errors=[];
 const run=source=>page.evaluate(source=>window.__test.run(source),source);
 const key=page.keyboard,attack=page.locator('#hitButton'),hint=page.locator('#contextPreview');
 const snapshot=()=>run('movementSample()');
 const step=n=>run('movementFrames('+n+')');
 const reset=(room,x,top,right)=>run('movementFixture('+[JSON.stringify(room),x,top,right].join(',')+')');
 const cut=(from,to,y)=>run('breakMovementDeck('+[from,to,y].join(',')+')');
 const holdToAim=async()=>{
  // Keep the opening slash horizontal so this fixture's support only breaks at the cut.
  await run('for(const e of enemies)e.x=expRoomBase()+15');
  await key.down('KeyF');
  assert.equal(await run('(()=>{for(let i=0;i<64&&!adventure.aiming;i++)sim();return !!adventure.aiming})()'),true,
   'the usual long press enters shot aim after the opening slash');
  assert.equal(await attack.textContent(),'離して射撃');
 };
 page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;Math.random=()=>.4;});
  await page.goto(h.url+'/?scene=adventure');
  await run(`
   window.movementFixture=(room,x,top,right)=>{
    expeditionInit();if(room!=='hall')expEnter(room);
    const base=expRoomBase();
    for(const e of enemies)Object.assign(e,{state:'recover',timer:10000,vx:0,vy:0,remX:0,remY:0});
    for(let i=x-17;i<right+20;i++)for(let y=57;y<112;y++)if(a[base+i+y*W])put(base+i,y,0);
    if(top<112)for(let i=x-5;i<right;i++)for(let y=top;y<top+3;y++)put(base+i,y,6,0);
    rebuild();p.x=base+x;p.y=top-p.h;p.dir=1;vy=xrem=yrem=0;refreshExpeditionContext();
   };
   window.stageMovementDeck=(from,to,top)=>{
    const base=expRoomBase();
    for(let x=from;x<=to;x++)for(let y=top;y<top+3;y++)put(base+x,y,6,0);
    rebuild();p.y=top-p.h;vy=xrem=yrem=0;return grounded();
   };
   window.breakMovementDeck=(from,to,y)=>{
    const base=expRoomBase();
    // Use the real cutting/loose-material path and rebuild collision.
    cutLine(base+from,y+1,base+to,y+1,2);rebuild();
    return Array.from({length:to-from+1},(_,i)=>get(base+from+i,y)).every(m=>!m);
   };
   window.movementSample=()=>({x:p.x-expRoomBase(),y:p.y,on:grounded(),room:adventure.room,hit:!!keys.hit,defend:!!keys.dash,
    move:!!keys.right,swing:activeSwing?{age:activeSwing.age,dir:activeSwing.dir,aim:activeSwing.aim}:null,
    dr:dash,dir:p.dir,inv:playerInv,aiming:!!adventure.aiming,angle:manualRangedAim(),
    fire:adventure.fireUntil>tick,fired:!!adventure.fireDone,parry:adventure.parryUntil>tick,
    counter:counterActive(),hp:battle.hp,blocked:rectOccupied(p.x,p.y)});
   window.movementFrames=n=>Array.from({length:n},()=>{sim();return movementSample()});
   window.movementThreat=()=>{
    const e=enemies[0];
    Object.assign(e,{x:p.x+p.w+2,y:p.y+2,dir:-1,attackDir:-1,state:'wind',timer:1,vx:0,vy:0,remX:0,remY:0});
    playerInv=0;
    return {hp:e.hp,damage:Expedition.incomingDamage(e.power,Expedition.stats(profile).armor,true),
     imminent:ExpeditionCombat.imminentAttack(e,p,parryWindowTicks,lineClear,enemyTerrain)};
   };`);

  await reset('hall',142,78,225);
  await key.down('ArrowRight');await step(1);await key.press('KeyF');
  const initial=(await step(2)).at(-1);
  assert.ok(initial.on&&initial.move&&initial.swing&&initial.x>142);
  assert.equal(await cut(136,225,78),true);
  const slash=await step(23);await key.up('ArrowRight');
  const air=slash.filter(r=>!r.on),land=slash.find(r=>r.on&&r.y>initial.y);
  assert.ok(air.length>8&&land&&land.y>initial.y&&land.x>initial.x+20,'walk continues while falling to the lower floor');
  assert.ok(slash.every((r,i)=>r.move&&r.room==='hall'&&!r.blocked&&r.x>=(slash[i-1]??initial).x));
  assert.ok(air.every(r=>r.swing?.dir===initial.swing.dir&&r.swing.aim===initial.swing.aim));
  assert.ok(land.swing?.age>initial.swing.age&&!land.fire,'landing does not restart the moving slash or select a different attack');

  await reset('workshop',68,112,167);
  const aim=page.getByRole('slider',{name:'射撃の照準'});
  await aim.evaluate(el=>{el.value='30';el.dispatchEvent(new Event('input',{bubbles:true}));});
  await holdToAim();
  assert.ok((await snapshot()).on,'old long press aims from the ground');
  assert.equal(await run('stageMovementDeck(62,167,75)'),true);
  const standing=await snapshot();
  await key.down('ArrowRight');assert.equal(await cut(62,167,75),true);
  const falling=await step(9);
  assert.ok(falling.some(r=>!r.on)&&falling.every(r=>r.move&&r.hit&&r.aiming&&!r.fire&&r.angle===Math.PI/6),JSON.stringify(falling));
  assert.ok(falling.at(-1).x>standing.x&&falling.at(-1).y>standing.y);
  assert.match(await page.locator('#flameAngleValue').textContent(),/手動 \+30°/);
  await key.up('KeyF');
  assert.deepEqual(await run('[adventure.fireDir,adventure.fireAngle,adventure.fireDone]'),[1,Math.PI/6,false]);
  assert.deepEqual((await step(3)).map(r=>r.fired),[false,true,true],'the same release dispatches just one existing shot');
  await key.up('ArrowRight');await step(22);
  assert.equal((await snapshot()).on,true);
  assert.match(await attack.textContent(),/^近接 \/ 長押し射撃$/);

  await reset('hall',135,112,220);
  await holdToAim();assert.equal(await run('stageMovementDeck(129,220,76)'),true);
  const before=await snapshot();
  assert.equal(await cut(129,220,76),true);
  assert.ok((await step(7)).at(-1).aiming,'ground loss itself leaves aim armed');
  assert.equal(await run('movementThreat().imminent'),true);
  const foeHealth=await run('enemies[0].hp');
  await key.down('KeyE');
  assert.match(await hint.textContent(),/^防御$/,'live imminent defense wins the stale, non-defense preview');
  assert.deepEqual(await run('[adventure.aiming,keys.hit,keys.dash,controlSources.get("keyboard:KeyE")]'),[false,true,true,'dash']);
  assert.equal(await attack.textContent(),'近接 / 長押し射撃','cancelled aim must stop advertising release-to-fire immediately, not on release');
  const retaliation=(await step(1))[0];
  assert.ok(retaliation.counter&&retaliation.hp===before.hp&&await run('enemies[0].hp')<foeHealth);
  await key.up('KeyF');
  const counterLanding=await step(38);
  assert.equal(await run('controlSources.get("keyboard:KeyE")'),'dash','held action is not reassigned when the preview changes');
  await key.up('KeyE');
  assert.ok(counterLanding.every(r=>!r.fire&&!r.fired),'releasing F after the automatic counter cannot send a stale shot');
  assert.ok(counterLanding.some(r=>r.on),'the guard input remains linked through landing');

  await reset('hall',142,78,225);
  await key.press('KeyD');await key.down('KeyD');await key.press('KeyF');
  assert.deepEqual(await run('[dash,pendingCharge,playerInv]'),[8,1,0]);
  assert.equal(await cut(136,225,78),true);
  const dashPath=await step(8);
  assert.deepEqual(dashPath.map(r=>r.dr),[7,6,5,4,3,2,1,0]);
  assert.ok(dashPath.every(r=>r.move&&!r.on&&!r.swing&&!r.inv));
  assert.ok((await step(1))[0].swing,'the queued normal attack starts only after dash recovery');
  await key.up('KeyD');

  await reset('hall',135,76,220);
  await key.down('Shift');assert.equal(await cut(129,220,76),true);await step(10);
  const guarding=await snapshot(),threat=await run('movementThreat()');
  assert.ok(guarding.defend&&!guarding.parry&&!guarding.on&&threat.imminent);
  const guarded=(await step(1))[0];await key.up('Shift');
  assert.equal(guarded.hp,guarding.hp-threat.damage,'same front guard after parry window expires in a fall');
  assert.equal(guarded.counter,false);await step(28);
  assert.ok((await snapshot()).on);

  await reset('hall',150,112,190);
  await run('for(let x=157;x<167;x++)for(let y=104;y<112;y++)put(x,y,2,0);rebuild();refreshExpeditionContext()');
  assert.equal(await hint.textContent(),'段差を越える');
  assert.equal(await cut(157,166,104),true);
  await key.down('KeyE');
  assert.match(await hint.textContent(),/対象が変わりました.*ジャンプ/);
  assert.deepEqual(await run('[adventure.room,vy,!!keys.jump,!!adventure.traverse]'),['hall',0,false,false]);
  await step(3);await key.up('KeyE');
  assert.equal((await snapshot()).y,96,'lost climb geometry cannot silently reuse the press for a jump');
  assert.deepEqual(errors,[]);
  console.log('PASS MOVE-002: moving slash, held aim and release, fall/landing, actual parry/guard, uninterrupted dash and stale climb preview');
 }finally{await h.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
