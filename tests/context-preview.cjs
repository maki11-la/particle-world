const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness(),page=h.page,errors=[];
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 const preview=page.locator('#contextPreview'),action=page.locator('#journeyAction');
 const room=()=>run('adventure.room');
 const press=()=>page.keyboard.press('KeyE');
 const update=()=>run('refreshExpeditionContext()');
 const stand=(x,dir=1,y=96)=>run(`p.x=expRoomBase()+${x};p.y=${y};p.dir=${dir};vy=0`);
 const state=()=>run('[controlSources.size,contextSources.size,!!keys.jump,!!keys.dash]');
 page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.addInitScript(()=>{
   window.requestAnimationFrame=()=>1;
   window.padFixture={id:'Context preview pad',index:0,mapping:'standard',connected:true,axes:[0],
    buttons:Array.from({length:17},()=>({pressed:false}))};
   Object.defineProperty(navigator,'getGamepads',{value:()=>[padFixture]});
  });
  await page.setViewportSize({width:320,height:740});
  await page.goto(h.url+'/?scene=adventure');
  await stand(62);await update();
  assert.match(await preview.textContent(),/保守通路・西/);
  assert.equal(await preview.evaluate(el=>{const r=el.getBoundingClientRect(),g=document.querySelector('#game').getBoundingClientRect();
   return r.width>0&&r.height>0&&r.left>=0&&r.right<=innerWidth&&r.bottom<=g.bottom&&getComputedStyle(el).pointerEvents==='none';
  }),true,'visible within the game on a narrow phone and not a tap blocker');
  assert.equal(await action.getAttribute('aria-describedby'),'contextPreview');
  const snapshot=()=>run(`JSON.stringify([profile,p.x,p.y,p.dir,tick,battle.hp,rngState,
   a.reduce((hash,v)=>Math.imul(hash^v,16777619),1),[...adventure.states.get(adventure.room).wall]])`);
  const unchanged=await snapshot();
  await page.evaluate(()=>{
   window.promptMutations=0;
   new MutationObserver(records=>promptMutations+=records.length).observe(document.querySelector('#contextPreview'),{childList:true,attributes:true});
  });
  await run('for(let i=0;i<10;i++)refreshExpeditionContext()');
  assert.equal(await page.evaluate(()=>promptMutations),0,'unchanged selection produces no DOM churn');
  assert.equal(await snapshot(),unchanged,'preview never changes terrain or expedition data');

  await stand(61);await update();
  assert.match(await preview.textContent(),/保守通路・西/,'retained close to the original bound');
  await stand(59);await update();assert.equal(await preview.textContent(),'ジャンプ');
  await stand(61);await update();assert.equal(await preview.textContent(),'ジャンプ','brief boundary movement does not flicker back in');
  await stand(62);await update();assert.match(await preview.textContent(),/保守通路・西/);

  await run('for(let y=100;y<109;y++)put(73,y,2,0)');
  await press();
  assert.equal(await room(),'hall');assert.equal(await run('vy'),0);
  assert.match(await preview.textContent(),/対象が変わりました/,'real E refuses a door made unreachable after rendering');
  await run('for(let y=100;y<109;y++)put(73,y,0)');
  await update();await stand(62,-1);
  await action.click();
  assert.equal(await room(),'hall');assert.equal(await run('vy'),0,'turning away also invalidates the old prompt');
  await stand(62);await update();
  await stand(62,1,78);await press();
  assert.equal(await room(),'hall');assert.equal(await run('vy'),0,'the old doorway cannot activate from the upper air');
  await stand(62);await update();

  // Switch from west directly to east without updating the displayed frame.
  await stand(240);await press();
  assert.equal(await room(),'hall','a different valid near target is not used under the stale west label');
  assert.match(await preview.textContent(),/対象が変わりました.*保守通路・東/);
  await press();assert.equal(await room(),'workshop','a deliberate fresh press takes the newly shown exit');

  await run("expEnter('hall');enemies=[];p.x=73;p.y=96;p.dir=1;refreshExpeditionContext()");
  await page.keyboard.down('KeyF');
  await action.click();
  assert.equal(await room(),'hall');assert.equal(await run('vy'),0);
  assert.match(await preview.textContent(),/攻撃・防御などが終わってから/);
  await page.keyboard.up('KeyF');
  await run('cancelPlayerAttack();cool=0;refreshExpeditionContext()');
  await page.keyboard.press('Shift');
  await press();
  assert.equal(await room(),'hall','the active parry window cannot trigger a door even after releasing Shift');
  await run('adventure.parryUntil=0;adventure.parryReady=0;expEnter("hall");p.x=73;p.y=96;p.dir=1;refreshExpeditionContext()');

  // Restore a live, imminent enemy without giving it a chance to update the
  // old door preview. Defense must not wait for a second input.
  await run(`(()=>{
   const k=enemyKinds.scout;
   window.liveThreat={...k,id:977,kind:'scout',hp:k.hp,max:k.hp,x:84,y:96,dir:-1,attackDir:-1,state:'wind',timer:2,vx:0,vy:0,remX:0,remY:0};
   enemies=[liveThreat];playerInv=0;playerStun=0;pollGamepad();
  })()`);
  await run('padFixture.buttons[3].pressed=true;pollGamepad()');
  assert.equal(await room(),'hall');assert.equal(await run('keys.dash'),true);
  assert.equal(await preview.textContent(),'防御');
  await run('tick++;combatStep();tick++;combatStep()');
  assert.ok(await run('counterActive()&&liveThreat.hp<liveThreat.max'));
  await page.keyboard.down('KeyE');
  assert.deepEqual(await state(),[2,2,false,true],'additional context source stays latched to defense');
  await page.keyboard.up('KeyE');await run('padFixture.buttons[3].pressed=false;pollGamepad()');
  assert.deepEqual(await state(),[0,0,false,false]);

  await run("expEnter('factory');p.x=expRoomBase()+93;p.y=96;p.dir=1;enemies=[];playerInv=0;cool=0;refreshExpeditionContext()");
  assert.match(await preview.textContent(),/昇降機/);
  await action.click();assert.ok(await run('adventure.pendingLift'));
  await page.keyboard.down('KeyF');await run('tick++;stepFloorLift()');
  assert.equal(await run('adventure.pendingLift'),null,'attacking while boarding cancels pending floor travel');
  await page.keyboard.up('KeyF');await run('cancelPlayerAttack();cool=0;refreshExpeditionContext()');
  await page.keyboard.down('KeyE');
  const trip=await run('adventure.pendingLift?.until');
  assert.ok(trip);
  await page.keyboard.down('KeyE');
  assert.equal(await run('adventure.pendingLift?.until'),trip,'holding the key does not repeat or cancel the command');
  await page.keyboard.up('KeyE');
  await run('for(let n=0;n<24;n++){tick++;stepFloorLift()}');
  assert.equal(await run('expCurrentUpperFloor()?.id'),2,'deliberate lift travel remains usable');

  await run(`expEnter('lab');enemies=[];adventure.states.get('lab').cleared=true;
   profile.world.runEvent={id:'signal',claimed:false};profile.world.materials.metal=1;
   p.x=expRoomBase()+233;p.y=96;p.dir=1;refreshExpeditionContext()`);
  assert.match(await preview.textContent(),/金属1で復旧/);
  const beforePay=await run('[profile.world.materials.metal,profile.shards]');
  await stand(233,-1);await action.click();
  assert.deepEqual(await run('[profile.world.materials.metal,profile.shards]'),beforePay);
  assert.equal(await run('profile.world.runEvent.claimed'),false,'a stale paid interaction cannot consume stock or award rewards');
  await stand(233);await action.click();
  assert.deepEqual(await run('[profile.world.materials.metal,profile.shards]'),beforePay,'an old jump prompt cannot pay the terminal');
  assert.match(await preview.textContent(),/対象が変わりました.*金属1で復旧/);
  await action.click();
  assert.deepEqual(await run('[profile.world.runEvent.claimed,profile.world.materials.metal,profile.shards]'),[true,0,beforePay[1]+7]);

  await page.setViewportSize({width:390,height:760});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await page.getByRole('button',{name:'戦闘',exact:true}).click();
  assert.equal(await preview.isVisible(),false,'test scenes have no expedition prompt');
  assert.deepEqual(errors,[]);
  console.log('PASS INPUT-002: live preview, pure/quiet updates, hysteresis, stale terrain/direction/height, combat priority, touch and pad, repeat-safe lift');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
