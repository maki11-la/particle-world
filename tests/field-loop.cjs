const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
const Expedition=require('../expedition.js');

(async()=>{
 const h=await harness(),page=h.page,errors=[],browserDialogs=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('dialog',dialog=>{browserDialogs.push(dialog.message());void dialog.dismiss()});
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 // Drive the real animation callback. Keep the per-frame maintenance
 // budget reproducible without depending on the machine running the test.
 const step=n=>run(`(()=>{
  const nativeNow=performance.now;let elapsed=0;
  performance.now=()=>elapsed+=.05;
  try{for(let i=0;i<${n};i++)qaFrame(last+17);}
  finally{performance.now=nativeNow;}
 })()`);
 const key=code=>page.keyboard.press(code);
 const prompt=page.locator('#contextPreview');
 const panel=page.locator('#expeditionDialog');
 const save=()=>run('Expedition.readSave(localStorage.getItem(saveKey))');
 const stock=()=>run('profile.world.materials');
 const position=()=>run(`(()=>{
  const px=p.x+p.w/2,py=p.y+p.h/2,target=expeditionContextAction(shownContext);
  const e=enemies.filter(e=>e.hp>0).sort((a,b)=>Math.abs(a.x-p.x)-Math.abs(b.x-p.x))[0];
  const d=adventure.drops[0];
  return {room:adventure.room,x:p.x,px,y:p.y,dir:p.dir,hp:battle.hp,tick,
   busy:!!(activeSwing||cool||playerStun),on:grounded(),
   threat:enemies.some(e=>ExpeditionCombat.imminentAttack(e,p,parryWindowTicks,lineClear,enemyTerrain)),
   enemy:e&&{x:e.x+e.w/2,y:e.y,hp:e.hp},drop:d&&{x:d.x,y:d.y,clear:lineClear(px,py,d.x,d.y)},
   kind:target?.kind,fixture:target?.fixtureId,phase:battle.result,kills:battle.cleared,gear:profile.inventory.length,blocked};
 })()`);
 let held='',stuck=0,previousX;
 const move=async code=>{
  if(held===code)return;
  if(held)await page.keyboard.up(held);
  held=code;
  if(code)await page.keyboard.down(code);
 };
 const steer=async(dx,dead=1.5)=>move(Math.abs(dx)<=dead?'':dx<0?'KeyA':'KeyD');
 async function navigate(s,goal){
  const dx=goal-s.px;
  await steer(dx);
  stuck=Math.abs(dx)>2&&Math.abs((previousX??s.x)-s.x)<1?stuck+1:0;previousX=s.x;
  if(s.kind==='ledge'&&Math.abs(dx)>2&&s.dir===Math.sign(dx))await key('KeyE');
  else if(stuck>=3&&s.on){await key('Space');stuck=0;}
 }
 async function fight(room,count){
  for(let i=0;i<340;i++){
   const s=await position();
   assert.equal(s.room,room,'combat stays in its current area');
   assert.equal(s.phase,'',JSON.stringify(s));
   if(s.kills>=count&&!s.enemy){await move('');return;}
   assert.ok(s.enemy);
   const dx=s.enemy.x-s.px;
   if(s.threat){await steer(dx,0);await key('ShiftLeft');}
   else if(Math.abs(dx)<26&&Math.abs(s.enemy.y-s.y)<23&&!s.busy){
    if(s.dir!==Math.sign(dx)&&Math.abs(dx)>1.5){await steer(dx,0);await step(2);}
    await move('');await key('KeyF');
   }else if(Math.abs(dx)>14)await navigate(s,s.enemy.x);
   else{await move('');if(s.on&&s.enemy.y+8<s.y)await key('Space');}
   await step(5);
  }
  assert.fail('combat could not finish: '+JSON.stringify(await position()));
 }
 async function collectGear(total){
  let flank=null;
  for(let i=0;i<160;i++){
   const s=await position();
   if(s.gear===total){await move('');return;}
   assert.ok(s.drop,'a real enemy drop must remain');
   if(s.kind==='drop'){await move('');await key('KeyE');await step(3);continue;}
   if(s.drop.clear)flank=null;
   if(flank===null&&!s.drop.clear&&Math.abs(s.px-s.drop.x)<18){
    // The same two-sided approach as the seeded gameplay runner. Never
    // move the drop or pick it through a wall.
    flank=await run(`(()=>{
     const d=adventure.drops[0],px=p.x+p.w/2,py=p.y+p.h/2,{lo,hi}=officeBounds();
     return [d.x-11,d.x+11].sort((a,b)=>Math.abs(a-px)-Math.abs(b-px)).find(x=>
      x-p.w/2>=lo&&x+p.w/2<hi&&
      (lineClear(x,py,d.x,d.y)||lineClear(x,112-p.h/2,d.x,d.y)))??null;
    })()`);
   }
   if(flank!==null&&Math.abs(s.px-flank)<2)flank=null;
   if(flank===null&&!s.drop.clear&&Math.abs(s.px-s.drop.x)<16&&s.on&&!s.busy){
    const dx=s.drop.x-s.px;
    if(Math.abs(dx)>2&&Math.sign(dx)!==s.dir){await steer(dx,0);await step(1);}
    await move('');await key('KeyF');
   }else await navigate(s,flank??s.drop.x);
   await step(4);
  }
  assert.fail('real gear pickup could not finish: '+JSON.stringify(await position()));
 }
 async function walkTo(goal,done,max=180){
  stuck=0;previousX=undefined;
  for(let i=0;i<max;i++){
   const s=await position();
   assert.equal(s.phase,'',JSON.stringify(s));
   if(done(s)){await move('');return s;}
   await navigate(s,goal);await step(3);
  }
  await move('');
  assert.fail('could not walk to '+goal+': '+JSON.stringify(await position()));
 }
 try{
  await page.setViewportSize({width:390,height:844});
  // Only the starting save is seeded: a legal flag and a keepsake from
  // a prior run. No stock, structure, or combat progress is seeded.
  const initial=Expedition.fresh(),site={room:'hall',x:265,y:96};
  const stored={id:'qa-003-vault',base:'charm',rarity:0,level:1,affixes:[]};
  initial.world.home=site;initial.world.storage=[stored];
  const raw=JSON.stringify(initial);
  assert.ok(Expedition.readSave(raw));
  const seed=117;
  await page.addInitScript(({raw,seed})=>{
   if(new URLSearchParams(location.search).has('seedQA'))localStorage.setItem('particle-world-expedition-v1',raw);
   let rng=seed;
   Math.random=()=>((rng=(Math.imul(rng,1664525)+1013904223)>>>0)/4294967296);
   requestAnimationFrame=fn=>{window.qaFrame=fn;return 1};
  },{raw,seed});
  await page.goto(h.url+'/?scene=adventure&seedQA=1');
  await run(`window.qaActions={packClicks:0,panels:[],conversations:0};
   document.getElementById('packOpen').addEventListener('click',()=>qaActions.packClicks++);
   const modal=document.getElementById('expeditionDialog'),talk=document.getElementById('fieldConversation');
   new MutationObserver(()=>{if(modal.open)qaActions.panels.push(document.getElementById('panelTitle').textContent)})
    .observe(modal,{attributes:true,attributeFilter:['open']});
   new MutationObserver(()=>{if(!talk.hidden)qaActions.conversations++})
    .observe(talk,{attributes:true,attributeFilter:['hidden']})`);
  assert.deepEqual(await stock(),{wood:0,metal:0});
  assert.deepEqual((await save()).world.storage,[stored]);
  assert.equal((await position()).kills,0);
  await fight('hall',2);await collectGear(2);
  assert.equal(await panel.isVisible(),false);
  assert.deepEqual(await stock(),{wood:0,metal:0});

  // Approach the original bench from the right, face left, and hit it
  // only after clearing combat. A second action during the swing is inert.
  const bench=()=>run("groups.filter(b=>b.fixture?.id==='hall.bench').map(b=>[b.cells.length,b.fixture.originalSize])");
  const intact=await bench();
  assert.deepEqual(intact,[[56,56]]);
  await walkTo(65,s=>s.room==='hall'&&s.x<=65&&s.dir===-1);
  await key('KeyF');await key('KeyE');
  assert.deepEqual(await stock(),{wood:0,metal:0});
  assert.equal(await panel.isVisible(),false);
  let offered=false;
  for(let i=0;i<18;i++){
   await step(9);
   const s=await position();
   if(s.fixture==='hall.bench'){offered=true;break;}
   if(!s.busy&&!s.phase){
    if(s.px>70){await move('KeyA');await step(2);await move('');}
    await key('KeyF');
   }
  }
  assert.ok(offered,'a normal melee attack must create a reachable damaged bench: '+JSON.stringify(await position()));
  assert.ok((await bench()).some(([n,original])=>n<original));
  assert.match(await prompt.textContent(),/待合ベンチの建材を回収/);
  const recovered={wood:0,metal:0},removed=[];
  async function recover(id,heldTest=false){
   const bundle=await run('salvageOffer()');
   assert.equal(bundle?.id,id);assert.ok(bundle.available&&bundle.wood+bundle.metal>0);
   if(heldTest){
    await page.keyboard.down('KeyE');await page.keyboard.down('KeyE');await page.keyboard.up('KeyE');
   }else await key('KeyE');
   await step(4);
   recovered.wood+=bundle.wood;recovered.metal+=bundle.metal;removed.push(id);
   assert.deepEqual(await stock(),recovered,'one explicit field action credits its entire visible yield exactly once');
   assert.deepEqual((await save()).world.removed,removed);
   assert.equal(await panel.isVisible(),false);
  }
  await recover('hall.bench',true);
  assert.ok(recovered.metal>0);
  assert.deepEqual(await bench(),[]);

  // Combat debris can move. If a crate's wreckage rolled right up to the
  // flag, clear the explicitly offered wreckage before asking for the build.
  // Try the adjacent legal stances rather than write a player's coordinates.
  let flag=null;
  for(const goal of [site.x+3.5,site.x+5.5,site.x+1.5,site.x+3.5]){
   const valid=s=>s.kind==='fieldService'&&Math.abs(s.x-site.x)<=3;
   let s=await walkTo(goal,s=>valid(s)||Math.abs(s.px-goal)<=1.5);
   while(s.kind==='furniture'&&Math.abs(s.x-site.x)<=3){
    assert.ok(!removed.includes(s.fixture),'cleared debris must not reappear');
    await recover(s.fixture);s=await position();
   }
   if(valid(s)){flag=s;break;}
  }
  assert.ok(flag&&flag.room==='hall','reachable flag after clearing actual nearby debris: '+JSON.stringify(await position()));
  assert.match(await prompt.textContent(),/^アジトの旗で増築する$/);
  const offers=await run('fieldBuildQuote(fieldBuildCandidate(expRoom())).options');
  const rejected=offers.find(option=>option.id==='place:1:floor:metal');
  const building=offers.find(option=>option.id==='place:-1:floor:metal');
  assert.ok(rejected?.disabled&&!rejected.token,'the east bay must be unsafe in this real terrain: '+JSON.stringify(offers));
  assert.match(rejected.detail,/通路・障害物・熱源を避けてください|平らな足場が必要です|作業位置を空けてください/);
  assert.ok(building&&!building.disabled&&building.token,'the west bay must be buildable in this real terrain: '+JSON.stringify(offers));
  const placeType={side:-1,kind:'floor',material:'metal'};
  const rect=Expedition.partRect(site,placeType),eastRect=Expedition.partRect(site,{...placeType,side:1});
  const cells=siteRect=>run(`Array.from({length:${siteRect.w}},(_,n)=>get(${siteRect.x}+n,${siteRect.y}))`);
  const floor=()=>cells(rect);
  const beforeBuild=await save(),eastBefore=await cells(eastRect);
  await run(`(()=>{
   const set=Storage.prototype.setItem;window.qaPrimaryWrites=0;
   Storage.prototype.setItem=function(key,value){
    if(this===localStorage&&key===saveKey)qaPrimaryWrites++;
    return set.call(this,key,value);
   };
  })()`);
  assert.deepEqual(await floor(),Array(rect.w).fill(0));
  const select=panel.getByLabel('工事する部材',{exact:true}),detail=panel.locator('#fieldOptionDetail');
  const apply=panel.getByRole('button',{name:'工事を確定',exact:true});
  const openBuild=async()=>{
   await key('KeyE');
   assert.equal(await page.getByRole('dialog',{name:'現地の建築・補修',exact:true}).isVisible(),true);
  };
  const selectSafe=async()=>{
   await select.selectOption(building.id);
   assert.match(await detail.textContent(),new RegExp('金属 '+rect.cost));
   assert.equal(await apply.isEnabled(),true);
  };
  // Select the obstructed bay using the actual field controls and try it
  // with the pointer. A disabled confirmation must change nothing.
  await openBuild();
  await select.selectOption(rejected.id);
  assert.equal(await detail.textContent(),rejected.detail+' ／ 現在は実行できません。');
  assert.equal(await apply.isDisabled(),true);
  const button=await apply.boundingBox();
  assert.ok(button,'the disabled confirmation is visible');
  await page.mouse.click(button.x+button.width/2,button.y+button.height/2);
  assert.equal(await panel.getByRole('status').textContent(),'');
  assert.equal(await panel.isVisible(),true);
  assert.equal(await run('qaPrimaryWrites'),0,'trying an unsafe site does not write the save');
  assert.deepEqual(await save(),beforeBuild);
  assert.deepEqual(await stock(),recovered);
  assert.deepEqual(await cells(eastRect),eastBefore);
  assert.deepEqual(await floor(),Array(rect.w).fill(0));
  await selectSafe();
  await key('Escape');
  assert.equal(await panel.isVisible(),false);
  assert.equal(await run('qaPrimaryWrites'),0,'leaving a quote unconfirmed does not write the save');
  assert.deepEqual(await save(),beforeBuild);
  assert.deepEqual(await floor(),Array(rect.w).fill(0));
  await openBuild();
  await selectSafe();
  await apply.click();
  assert.match(await panel.getByRole('status').textContent(),/増築しました/);
  assert.equal(await run('qaPrimaryWrites'),1,'only the executed build produces a primary write');
  const spent={wood:recovered.wood,metal:recovered.metal-rect.cost};
  assert.deepEqual(await stock(),spent);
  assert.deepEqual(await floor(),Array(rect.w).fill(6));
  const built=await save();
  assert.deepEqual(built.world.parts,[placeType]);
  assert.deepEqual(built.world.home,site);
  assert.deepEqual(built.world.storage,[stored]);
  await key('Escape');
  assert.equal(await panel.isVisible(),false);

  const east=await walkTo(327,s=>s.room==='workshop');
  assert.ok(east.x>=310&&east.x<=317,'workshop entered through the continuous physical boundary');
  assert.deepEqual(await stock(),spent);
  await fight('workshop',5);await collectGear(5);
  assert.equal(await panel.isVisible(),false);
  const west=await walkTo(289,s=>s.room==='hall');
  assert.ok(west.x+7<=310&&west.x+7>=303,'walked back across the same physical boundary');
  const exit=await walkTo(289,s=>s.room==='hall'&&s.kind==='exit');
  assert.equal(exit.kills,5);
  assert.match(await prompt.textContent(),/帰還する/);
  await key('KeyE');
  assert.equal(await run('battle.result'),'win');
  assert.deepEqual(browserDialogs,[],'no unexpected rare-item or other blocking confirmation');
  const returned=await save();
  assert.equal(returned.checkpoint,undefined);
  assert.equal(returned.runs,1);
  assert.equal(returned.inventory.length,5);
  assert.deepEqual(returned.world.materials,spent);
  assert.deepEqual(returned.world.removed,removed);
  assert.deepEqual(returned.world.storage,[stored]);
  assert.deepEqual(returned.world.home,site);
  assert.deepEqual(returned.world.parts,[placeType]);
  assert.equal(returned.world.polity.affiliation,null);
  assert.equal(returned.world.facility.events.filter(event=>event.id===`hall:built:${placeType.side}:floor`&&event.cause==='construction').length,1);
  const actions=await run('qaActions');
  assert.deepEqual(actions,{packClicks:0,panels:['現地の建築・補修','現地の建築・補修'],conversations:0});
  assert.equal((await floor()).every(material=>material===6),true);

  // A normal restart from that same browser's durable save. Do not pass
  // the fixture parameter again or reinsert construction on the new page.
  await page.goto(h.url+'/?scene=adventure');
  const restarted=await save();
  assert.equal(restarted.runs,1);
  assert.deepEqual(restarted.world.storage,[stored]);
  assert.deepEqual(restarted.world.home,site);
  assert.deepEqual(restarted.world.materials,spent);
  assert.deepEqual(restarted.world.parts,[placeType]);
  assert.deepEqual(restarted.world.removed,removed);
  assert.deepEqual(restarted.inventory,returned.inventory,'equipment also survives the same save/restart');
  const spawn=Expedition.map.rooms[0].spawn;
  const spawnState=await run('[adventure.room,p.x,p.y,rectOccupied(p.x,p.y)]');
  assert.deepEqual(spawnState.slice(0,2),['hall',spawn-Math.floor(7/2)],
   'starting the next run uses the normal room entrance, not the previous exit position');
  assert.ok(spawnState[2]>=64&&spawnState[2]<=96&&!spawnState[3],'a real obstruction may lift the default landing');
  assert.deepEqual(await floor(),Array(rect.w).fill(6));
  assert.deepEqual(await bench(),[]);
  assert.equal(await panel.isVisible(),false);
  assert.deepEqual(errors,[]);
  console.log('PASS QA-003, real combat → bench attack → field recovery → floor → return → restart',
   JSON.stringify({seed,recovered,spent,removed,storage:stored.id,placed:{x:rect.x,y:rect.y,w:rect.w},kills:exit.kills,gear:returned.inventory.length,packOpens:actions.packClicks,fieldPanels:actions.panels.length,unsafeBuildsRejected:1,misfires:0}));
 }finally{await move('').catch(()=>{});await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
