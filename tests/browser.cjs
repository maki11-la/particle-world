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
  // Expedition and destruction use the same projectile and structural shock path.
  assert.equal(await run('a[8+90*W]'),2,'expedition has real structural cells');
  assert.equal(await run('effectiveTool().gunblade'),true);
  await run('p.x=30;p.y=96;p.dir=-1;strikeAngle="auto";cool=0');
  await h.page.keyboard.press('g');
  assert.equal(await run('projectileMode(projectileSpecs.bullet)'), 'hitscan');
  assert.equal(await run('projectileMode(projectileSpecs.rocket)'), 'travel');
  await h.page.waitForFunction(()=>window.__test.run('adventure.fireDone&&bulletMarks.length>0'),{},{timeout:5000});
  assert.equal(await run('adventure.fireDone'),true,'two-tick firing stance precedes instant impact');
  assert.equal(await run('gameRockets.length'),0,'no visible bullet projectile');
  assert.equal(await run('pendingRocketContacts.length'),0,'normal bullet is not a rocket explosion');
  assert.equal(await run('effectiveTool().gunblade'),true,'shoot without swapping equipped weapon');
  await run('expeditionInit()');
  assert.equal(await run(`(()=>{p.x=90;p.y=96;p.dir=1;let e=enemies[0];e.x=104;e.y=97;e.state="wind";let hp=battle.hp,ehp=e.hp;expeditionParry();hurtPlayer(e);return battle.hp===hp&&e.hp<ehp&&e.state==="stun"&&counterActive()&&e.vx>5})()`),true,'front timed parry automatically damages and launches attacker');
  await run('expeditionInit()');
  assert.equal(await run(`(()=>{p.x=90;p.y=96;p.dir=1;let e=enemies[0];e.x=76;e.y=97;let hp=battle.hp;expeditionParry();hurtPlayer(e);return battle.hp<hp})()`),true,'rear attacks cannot be parried');
  await run('expeditionInit()');
  assert.equal(await run(`(()=>{p.x=90;p.y=96;p.dir=1;cool=0;expeditionQuickAttack();let started=!!activeSwing;cancelPlayerAttack();pendingCharge=null;p.y=78;vy=0;expeditionJump();let jumped=vy<0&&adventure.airJump;vy=-1;expeditionJump();return started&&jumped&&vy===-1})()`),true,'quick attack starts before release and air jump is single use');
  await run('expeditionInit()');
  assert.equal(await run(`(()=>{let cells=gunblade.pixels,s={v:gunblade,pixels:cells};return actorStrikeCells(s).length===cells.length&&actorStrikeCells(s).some(c=>!c.head&&c.lx<=0)&&!!sweptActorContact({x:0,y:5},{x:20,y:5},{x:9,y:4,w:2,h:2})&&!sweptActorContact({x:0,y:0},{x:20,y:0},{x:9,y:4,w:2,h:2})})()`),true,'whole weapon including handle and between-frame crossings are tested');
  assert.equal(await h.page.locator('#strikeAngle').isVisible(),false,'combat hides manual attack selection');
  await h.page.keyboard.press('q');
  assert.equal(await run('strikeAngle'),'auto','manual angle key has no effect in combat');
  assert.equal(await run(`(()=>{let x=110,y=112,i=x+y*W;impact(x,y,4,1,{contacts:[{x,y}],ux:0,uy:1,mode:'blunt',floorSurface:true,quietTerrain:true});return [...bondScars].every(([key,v])=>{let u=Math.floor(key/N),w=key%N;return Math.max((u/W)|0,(w/W)|0)<116||v<1})})()`),true,'floor impact leaves deep foundation bonds intact');
  await run('expeditionInit()');
  assert.equal(await run('Expedition.weaponVariants.filter(w=>w.special).length'),7);
  assert.equal(await run('Expedition.weaponVariants.filter(w=>w.special).every(w=>toolShapes[w.tool].pixels.length>0&&toolShapes[w.tool].special===w.special)'),true);
  // New loot is acquired through enemy reward and collection, not a free armory.
  await run('rewardEnemy(enemies[0]);');
  assert.equal(await run("Expedition.defs[adventure.drops[0].item.base].slot"),'weapon');
  assert.ok(await run("Expedition.weaponVariants.some(w=>w.key===adventure.drops[0].item.base)"));
  const acquired=await run('Expedition.defs[adventure.drops[0].item.base].name');
  await run('collectDrop(adventure.drops[0]);');
  assert.equal(await run('effectiveTool().gunblade'),true,'collecting does not silently replace current weapon');
  await h.page.getByRole('button',{name:'装備・所持品',exact:true}).click();
  await h.page.locator('.gearCard').filter({hasText:acquired}).click();
  await h.page.getByRole('button',{name:'装備する',exact:true}).click();
  assert.equal(await run('effectiveTool().name'),acquired);
  await h.page.locator('.gearCard').filter({hasText:'初期ガンブレード'}).click();
  await h.page.getByRole('button',{name:'初期ガンブレードを装備',exact:true}).click();
  assert.equal(await run('effectiveTool().gunblade'),true);
  await h.page.getByRole('button',{name:'編集を閉じる'}).click();
  await run('expeditionInit()');
  assert.equal(await run(`(()=>{heldTool=22;cool=0;p.x=90;p.y=65;p.dir=1;enemies[0].x=145;enemies[0].y=65;setFlameInput('F',true);tick+=3;stepFlameWeapon();let emitted=adventure.flamePackets.length>0;setFlameInput('F',false);let stopped=!flameActive()&&!activeSwing;let x=132,y=70;put(x,y,4,999);let before=heat.get(x+y*W)||0;flameContact({x,y});let warmed=(heat.get(x+y*W)||0)>before;let e=enemies[0];for(let i=0;i<4;i++)flameContact({e});return emitted&&stopped&&warmed&&e.burnUntil>tick})()`),true,'flame packets, hold/release, material heat and enemy burning');
  await run('expeditionInit()');
  assert.equal(await run(`(()=>{heldTool=22;p.x=90;p.y=96;p.dir=1;setFlameAngle(-Math.PI/2);let up=flamePose().angle;setFlameAngle(Math.PI/2);let pose=flamePose(),tip=posePoint({dir:p.dir},effectiveTool().muzzle,pose,grip());return up===-Math.PI/2&&pose.angle===Math.PI/2&&tip.y<112&&!solidAt(Math.floor(tip.x),Math.floor(tip.y))})()`),true,'manual vertical aiming and floor-safe nozzle');
  await run('expeditionInit()');
  assert.equal(await run(`(()=>{let x=100,y=55,i=x+y*W;put(x,y,4,999);put(x,y+1,4,999);flameContact({x,y},{x:x-1,y});flameContact({x,y},{x:x-1,y});return burning.has(i)&&flameAir.size>0})()`),true,'close contact ignites exposed fuel before heat diffusion');
  await run('expeditionInit()');
  assert.equal(await run(`(()=>{p.x=90;p.y=78;cool=0;heldTool=4;vy=-1;swing(1);let first=activeSwing;first.hit=true;first.age=2;expeditionQuickAttack();return activeSwing===first&&pendingCharge===1&&!first.aerial&&!first.slam&&vy===-1})()`),true,'no cancel or aerial-specific velocity changes');
  await run('expeditionInit()');
  assert.equal(await run(`(()=>{p.x=90;p.y=78;heldTool=4;cool=0;swing(1);activeSwing.hit=true;activeSwing.age=2;let first=activeSwing;return !fireGunblade()&&!expeditionParry()&&activeSwing===first})()`),true,'shooting and parry cannot interrupt melee');
  await run('expeditionInit()');
  assert.equal(await run(`(()=>{let e=enemies[0],f=enemies[1];e.x=120;e.y=75;f.x=e.x+e.w;f.y=e.y;let hp=f.hp;armActorImpact(e,30);return actorBodyImpact(e,1,0,3.5)&&f.hp<hp&&e.impactUntil===0})()`),true,'launched enemy collides with a second enemy');
  await run('expeditionInit()');
  assert.equal(await run(`(()=>{let e=enemies[0];e.x=120;e.y=70;for(let y=e.y;y<e.y+e.h;y++)put(e.x+e.w,y,4,999);rebuild();let hp=e.hp;armActorImpact(e,30);return actorTerrainImpact(e,1,0,3)&&e.hp<hp&&e.impactWall&&e.impactUntil===0})()`),true,'launched enemy impact damages terrain and actor');
  await run('expeditionInit()');
  assert.equal(await run(`(()=>{let e=enemies[0];e.x=110;e.y=46;e.vx=e.vy=0;let i=96+53*W;put(96,53,1,-1);flamePressure({x:90,y:53},0,1);let pushed=e.vx>0&&kicks.get(i)?.vx>0;e.vx=0;for(let y=40;y<67;y++)put(102,y,2,0);flamePressure({x:90,y:53},0,1);return pushed&&e.vx===0})()`),true,'directional pressure moves debris and actors but stops at walls');
  await run('expeditionInit()');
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
  await h.page.waitForURL('**/?scene=character');
  const externalRequests=[];
  h.page.on('request',request=>{
   if(!request.url().startsWith(h.url+'/')) externalRequests.push(request.url());
  });
  const completeCatalog=await h.page.evaluate(async()=>{
   const {width,height,bodies,accessories}=CharacterArt;
   const entries=bodies.flatMap(body=>[
    body.base,...['hair','face','eyes','brows','clothing'].flatMap(key=>body[key].filter(Boolean))
   ]).concat(accessories.filter(Boolean).map(item=>item.file));
   const files=entries.flatMap(file=>[file,file+'-mask']);
   return (await Promise.all(files.map(async file=>{
    const image=new Image();
    image.src='assets/characters/'+file+'.webp';
    await image.decode();
    return image.width===width && image.height===height;
   }))).every(Boolean);
  });
  assert.equal(completeCatalog,true,'each registered layer and mask has the common canvas dimensions');
  const portrait=h.page.locator('#editorPortrait canvas');
  const pixels=()=>portrait.evaluate(el=>el.toDataURL());
  await h.page.locator('#editorPortrait[data-ready=true]').waitFor();
  fs.mkdirSync('test-results',{recursive:true});
  await h.page.screenshot({path:'test-results/character-desktop.png',fullPage:true});
  assert.ok(await portrait.evaluate(el=>{
   const data=el.getContext('2d').getImageData(0,0,el.width,el.height).data;
   return data[3]===0 && data.some((value,i)=>i%4===3&&value===255);
  }),'portrait has both illustration and transparent background');
  for(const [label,value] of [['素体','1'],['髪型','2'],['表情','2'],['目','2'],['眉','0'],['衣服','1'],['アクセサリー','2']]){
   const previous=await pixels();
   await h.page.getByLabel(label,{exact:true}).selectOption(value);
   await h.page.waitForFunction(previous=>document.querySelector('#editorPortrait canvas').toDataURL()!==previous,previous);
  }
  const previous=await pixels();
  await h.page.getByLabel('髪の色',{exact:true}).fill('#eecfb7');
  await h.page.waitForFunction(previous=>document.querySelector('#editorPortrait canvas').toDataURL()!==previous,previous);
  await h.page.getByLabel('回転',{exact:true}).fill('45');
  const storedAppearance=()=>h.page.evaluate(()=>localStorage.getItem('particle-world-expedition-v1'));
  const saved=await storedAppearance();
  assert.equal(JSON.parse(saved).appearance.hair,2);
  await h.page.setViewportSize({width:320,height:720});
  assert.ok(await h.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'320px editor fits horizontally');
  await h.page.screenshot({path:'test-results/character-mobile.png',fullPage:true});
  await h.page.setViewportSize({width:1280,height:800});
  await h.page.reload();
  await h.page.locator('#editorPortrait[data-ready=true]').waitFor();
  assert.equal(await h.page.getByLabel('髪型',{exact:true}).inputValue(),'2');
  assert.equal(await h.page.getByLabel('回転',{exact:true}).inputValue(),'45');
  assert.equal(await storedAppearance(),saved,'reload preserves appearance, items and progression');
  await h.page.getByRole('button',{name:'ゲームプレイへ',exact:true}).click();
  await h.page.waitForURL('**/?scene=adventure');
  // A resumed expedition immediately advances its world clock. Compare
  // durable player data separately from the live simulation state.
  const resumed=JSON.parse(await run('JSON.stringify(profile)')),prior=JSON.parse(saved);
  for(const k of ['appearance','inventory','equipped','level','xp','shards','runs'])assert.deepEqual(resumed[k],prior[k],'game loads saved '+k);
  assert.ok(resumed.world.clock.ticks>=prior.world.clock.ticks,'resumed world time never goes backward');
  for(const k of ['home','homeOwner','outposts','removed','materials','storage','parts'])assert.deepEqual(resumed.world[k],prior.world[k],'saved land data '+k);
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
  assert.ok(await h.page.locator('dialog').evaluate(el=>el.getBoundingClientRect().right<=innerWidth&&el.scrollWidth<=el.clientWidth+1));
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
  assert.deepEqual(externalRequests,[],'portrait editing makes no external or local AI requests');
  assert.deepEqual(errors,[]);console.log('PASS browser: real attack -> loot; equip UI/pause; appearance and reload; two-room victory/replay; mobile viewport; separate demos; no runtime errors');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
