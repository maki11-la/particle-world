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
  // Real keyboard swings must connect, kill, and produce a persistent reward.
  await run('p.x=30;p.y=96;p.dir=1;gamePaused=false;enemies[0].x=53;enemies[0].y=97;enemies[0].speed=0;enemies[0].power=0');
  const scout=await run('enemies[0].id');
  const scoutAlive=()=>run("enemies.some(e=>e.id==="+scout+"&&e.hp>0)");
  for(let k=0;k<7&&await scoutAlive();k++){await h.page.keyboard.down('f');await h.page.waitForTimeout(120);await h.page.keyboard.up('f');await h.page.waitForTimeout(800)}
  assert.equal(await scoutAlive(),false,'real F attacks defeat first enemy');
  await run('if(adventure.drops.length){p.x=adventure.drops[0].x-3;p.y=96}');await h.page.waitForTimeout(100);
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
  assert.equal(await run('JSON.stringify(profile)'),saved,'game loads the saved appearance');
  // Exercise the current linked rooms, loot, and extraction via the game handlers.
  await run(`gamePaused=true;
   for(const room of Expedition.map.rooms){
    if(adventure.room!==room.id)throw Error("wrong room "+adventure.room);
    for(const e of enemies){
     p.x=expRoomBase(room)+65;p.y=75;e.hp=1;e.x=p.x+12;e.y=p.y;
     const swing={origin:{x:p.x+7,y:p.y+8},dir:1,v:toolShapes[4],hitOwners:new Set()};
     if(!hitEnemy(swing,e,{x:e.x,y:e.y+8,speed:2,ux:1,uy:0}))throw Error("test attack blocked in "+room.id);
    }
    expeditionStep();
    for(const drop of [...adventure.drops])collectDrop(drop);
    p.x=expRoomBase(room)+room.doors[0].x-Math.floor(p.w/2);p.y=112-p.h;expeditionInteract();
   }
   p.x=expRoomBase(expRoom())+expRoom().extract-Math.floor(p.w/2);p.y=112-p.h;expeditionInteract();`);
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
  assert.deepEqual(externalRequests,[],'portrait editing makes no external or local AI requests');
  assert.deepEqual(errors,[]);console.log('PASS browser: real attack -> loot; equip UI/pause; appearance and reload; two-room victory/replay; mobile viewport; separate demos; no runtime errors');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
