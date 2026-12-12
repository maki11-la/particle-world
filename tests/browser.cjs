const assert=require('node:assert/strict');
const fs=require('node:fs');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness(),errors=[];h.page.on('pageerror',e=>errors.push(e.message));
 const run=code=>h.page.evaluate(code=>window.__test.run(code),code);
 try{
  await h.page.goto(h.url+'/?scene=adventure');
  await h.page.waitForTimeout(350);
  assert.equal(await run('!!adventure'),true);
  const poses=await run(`(()=>{
   const before={...p},phase=traveled;
   p.x=90;p.y=96;keys.right=true;traveled=0;
   let a=characterJoints();traveled=8;let b=characterJoints();
   keys.right=false;let idle=characterJoints();dash=4;let low=characterJoints();
   dash=0;traveled=phase;
   let stable=p.x===90&&p.y===96;Object.assign(p,before);
   return [a.front.x-a.back.x,b.front.x-b.back.x,low.head.y-idle.head.y,stable];
  })()`);
  assert.ok(poses[0]*poses[1]<0&&poses[2]>2&&poses[3],'feet alternate and dodge lowers head without shifting collision bounds');
  // Real keyboard swings must connect, kill, and produce a persistent reward.
  await run('p.x=95;p.y=96;p.dir=1;gamePaused=false;enemies[0].x=111;enemies[0].y=97;enemies[0].speed=0;enemies[0].power=0');
  for(let k=0;k<7&&await run('battle.cleared===0');k++){await run("p.dir=enemies[0].x>p.x?1:-1;keys.right=enemies[0].x-p.x>18");await h.page.keyboard.down('f');await h.page.waitForTimeout(120);await h.page.keyboard.up('f');await run('keys.right=false');await h.page.waitForTimeout(800)}
  assert.equal(await run('battle.cleared===0'),false,'real F attacks defeat first enemy');
  await run('let d=adventure.drops[0];if(d){p.x=Math.round(d.x)-3;p.y=Math.round(d.y)-8}');await h.page.waitForTimeout(100);
  assert.ok(await run('profile.inventory.length')>0,'walking collects dropped loot');
  await h.page.getByRole('button',{name:'装備・所持品',exact:true}).click();
  assert.equal(await h.page.locator('dialog').evaluate(el=>el.open),true);
  const tick=await run('tick');await h.page.waitForTimeout(100);assert.equal(await run('tick'),tick,'inventory pauses simulation');
  await h.page.getByRole('button',{name:'編集を閉じる'}).click();
  await h.page.getByRole('button',{name:'キャラクリ',exact:true}).click();
  await h.page.getByLabel('髪型',{exact:true}).selectOption('2');
  await h.page.getByLabel('回転',{exact:true}).fill('45');
  await h.page.goto(h.url+'/?scene=adventure');
  assert.equal(await run('profile.appearance.hair'),2);
  assert.equal(await run('profile.appearance.accessoryRotation'),45);
  assert.ok(await run('profile.inventory.length')>0);
  const saved=await run('JSON.stringify(profile)');
  await h.page.reload();assert.equal(await run('JSON.stringify(profile)'),saved,'reload preserves appearance, items and progression');
  // Exercise actual damage/reward path deterministically across remaining rooms.
  await run(`gamePaused=true;
   for(let room of Expedition.map.rooms){
    if(expRoom()!==room)throw Error('wrong door');
    p.x=expRoomBase()+90;p.y=96;
    for(let e of enemies){
     e.hp=1;e.x=p.x+12;e.y=p.y;
     let swing={origin:{x:p.x+7,y:p.y+8},dir:1,v:toolShapes[4],hitOwners:new Set()};
     if(!hitEnemy(swing,e,{x:e.x,y:e.y+8,speed:2,ux:1,uy:0}))throw Error("attack blocked in "+room.id);
    }
    expeditionStep();for(let d of [...adventure.drops])collectDrop(d);
    p.x=expRoomBase()+room.doors[0].x;expeditionInteract();
   }
   p.x=expRoomBase()+expRoom().extract;expeditionInteract();`);
  assert.equal(await run('battle.cleared'),5);
  assert.equal(await run('battle.result'),'win');assert.equal(await run('profile.runs'),1);
  assert.ok(await run('profile.shards')>=10);
  await h.page.getByRole('button',{name:'新しい遠征',exact:true}).click();
  assert.equal(await run('adventure.room'),'hall');assert.equal(await run('battle.result'),'');assert.equal(await run('gamePaused'),false);
  await h.page.setViewportSize({width:390,height:844});await h.page.getByRole('button',{name:'装備・所持品',exact:true}).click();
  assert.ok(await h.page.locator('dialog').evaluate(el=>el.getBoundingClientRect().right<=innerWidth));
  await h.page.getByRole('button',{name:'編集を閉じる'}).click();
  const touch=await h.page.context().newCDPSession(h.page);
  await touch.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
  const right=await h.page.locator('[data-key="right"]').boundingBox(),hit=await h.page.locator('[data-key="hit"]').boundingBox();
  await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:right.x+right.width/2,y:right.y+right.height/2,id:1},{x:hit.x+hit.width/2,y:hit.y+hit.height/2,id:2}]});
  await h.page.waitForTimeout(150);
  assert.equal(await run('keys.right&&keys.hit'),true,'two touch pointers hold move and attack together');
  await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  assert.equal(await run('!!keys.right||!!keys.hit'),false,'touch release clears both actions');
  fs.mkdirSync('test-results',{recursive:true});await h.page.screenshot({path:'test-results/adventure-mobile-viewport.png',fullPage:true});
  await h.page.getByRole('button',{name:'破壊テスト',exact:true}).click();assert.equal(await run('R'),2);assert.equal(await run('effectiveTool().kind'),'launcher');assert.equal(await run('adventure'),null);
  await h.page.getByRole('button',{name:'戦闘',exact:true}).click();assert.equal(await run('scene'),'combat');assert.equal(await run('adventure'),null);
  await h.page.addInitScript(()=>{Storage.prototype.setItem=()=>{throw new DOMException('Storage denied','QuotaExceededError')}});
  await h.page.goto(h.url+'/?scene=adventure');
  assert.equal(await run('!!adventure'),true,'denied storage does not prevent playing');
  assert.match(await h.page.locator('#objective').textContent(),/保存できません/,'storage failure stays visible with the objective');
  assert.deepEqual(errors,[]);console.log('PASS browser: real attack -> loot; equip UI/pause; appearance and reload; two-room victory/replay; mobile viewport; separate demos; no runtime errors');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
