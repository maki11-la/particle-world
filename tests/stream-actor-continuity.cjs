const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;Math.random=()=>.4});
  const run=s=>page.evaluate(s=>window.__test.run(s),s);
  const boot=async()=>{await page.goto(h.url+'/?scene=adventure&seed=456&terrain=natural');await page.waitForFunction(()=>window.__test?.run('!!adventure'))};
  await boot();
  const setup=await run(`(()=>{
    streamStart(2200,30);
    const s=adventure.stream,site={id:'-2400,200',x:-2400,f:200,kind:'water',ruin:false};
    const rec=ecoState(site);rec.x=s.x+p.x+110;rec.y=s.y+p.y;
    ecoEnemy(site,rec);const e=enemies.find(q=>q.ecoId===site.id);if(!e)throw Error('fixture spawn blocked');
    e.hp=21;e.vx=.73;e.vy=-.42;e.remX=.31;e.state='wind';e.timer=15;
    keys.hit=true;beginCharge();chargeTicks=37;chargeUI();
    const before={id:e.id,hp:e.hp,x:s.x+e.x,y:s.y+e.y,vx:e.vx,vy:e.vy,state:e.state,timer:e.timer,charge:chargeTicks};
    streamRecord(s);streamLoad(s,2510,46);
    const after=enemies.find(q=>q.ecoId===site.id);
    return {before,after:after?{id:after.id,hp:after.hp,x:s.x+after.x,y:s.y+after.y,vx:after.vx,vy:after.vy,state:after.state,timer:after.timer,charge:chargeTicks}:null,charge:chargeTicks};
  })()`);
  console.log('overlap',setup);assert.deepEqual(setup.after,setup.before);assert.equal(setup.charge,37);
  const park=await run(`(()=>{
    const s=adventure.stream,id='-2400,200';
    streamRecord(s);streamLoad(s,7000,30);
    const unloaded=!enemies.some(e=>e.ecoId===id);
    streamRecord(s);streamLoad(s,2200,30);
    const e=enemies.find(q=>q.ecoId===id);
    persistProfile();
    return {unloaded,count:enemies.filter(e=>e.ecoId===id).length,hp:e?.hp,x:e&&s.x+e.x,y:e&&s.y+e.y,charge:chargeTicks,bytes:localStorage.getItem(saveKey).length};
  })()`);
  console.log('park/revisit',park);assert.ok(park.unloaded);assert.equal(park.count,1);assert.equal(park.hp,21);assert.equal(park.x,setup.before.x);assert.equal(park.y,setup.before.y);assert.equal(park.charge,37);assert.ok(park.bytes<100000);
  await boot();
  const reload=await run(`(()=>{const s=adventure.stream,e=enemies.find(q=>q.ecoId==='-2400,200');return{count:enemies.filter(q=>q.ecoId==='-2400,200').length,hp:e?.hp,x:e&&s.x+e.x,y:e&&s.y+e.y,charge:chargeTicks};})()`);
  console.log('reload',reload);assert.equal(reload.count,1);assert.equal(reload.hp,21);assert.equal(reload.x,setup.before.x);assert.equal(reload.y,setup.before.y);assert.equal(reload.charge,-1,'do not fabricate a physically held attack on fresh input session');
  // Dead actors never return; a moved reward survives independently of its
  // original site and is not duplicated by repeated restoration.
  const loot=await run(`(()=>{
    const s=adventure.stream,id='-2400,200',e=enemies.find(q=>q.ecoId===id);
    defeatEnemy(e);const d=adventure.drops.find(q=>q.ecoId===id);if(!d)throw Error('no reward');
    d.x+=21;d.y+=8;const pos=[s.x+d.x,s.y+d.y],item=d.item.id;
    streamRecord(s);streamLoad(s,7000,30);
    streamRecord(s);streamLoad(s,2200,30);ecoWakeActors(s);ecoWakeActors(s);
    const matches=adventure.drops.filter(q=>q.ecoId===id),drop=matches[0];
    const saved=profile.world.ecology.sites[id];
    return {count:matches.length,alive:enemies.some(q=>q.ecoId===id&&q.hp),actual:drop&&[s.x+drop.x,s.y+drop.y],pos,actualItem:drop?.item.id,item,hp:saved.hp};
  })()`);
  console.log('parked reward',loot);assert.equal(loot.count,1);assert.equal(loot.alive,false);assert.equal(loot.hp,0);assert.deepEqual(loot.actual,loot.pos);assert.equal(loot.actualItem,loot.item);
  // Gunblade long press is aim rather than the hammer's charge. Both
  // input states must survive an actual automatic chunk transition.
  await page.goto(h.url+'/?scene=adventure&seed=777&terrain=natural');await page.waitForFunction(()=>window.__test?.run('!!adventure'));
  await run('streamStart(2200,-440);vy=xrem=yrem=0;0');
  await page.keyboard.down('f');
  const aim=await run(`(()=>{
    const s=adventure.stream;let last=s.y,aimedRebases=0,cancelled=0;
    for(let i=0;i<65;i++){const before=adventure.aiming;sim();if(s.y!==last){if(before){aimedRebases++;if(!adventure.aiming)cancelled++;}last=s.y}}
    return {aimedRebases,cancelled,aim:adventure.aiming,held:keys.hit};
  })()`);
  console.log('falling held aim',aim);assert.ok(aim.aimedRebases>2&&aim.aim&&aim.held);assert.equal(aim.cancelled,0);
  await page.keyboard.up('f');
  assert.equal(await run('!!adventure.aiming'),false);
  // Real key press, actual falling and repeated automatic vertical rebases.
  await page.goto(h.url+'/?scene=adventure&seed=42&terrain=natural');await page.waitForFunction(()=>window.__test?.run('!!adventure'));
  await run(`(()=>{profile.inventory.push({id:'continuity-hammer',base:'boostHammer',rarity:0,level:1,affixes:[]});Expedition.equip(profile,'continuity-hammer');applyEquipment(false);streamStart(2200,-580);vy=xrem=yrem=0;return effectiveTool().name})()`);
  await page.keyboard.down('f');
  const held=await run(`(()=>{
    const s=adventure.stream;let last=s.y,rebases=0,afterCharge=0,drops=0,max=-1;
    for(let i=0;i<100;i++){const before=chargeTicks;sim();if(s.y!==last){rebases++;if(before>=0){afterCharge++;if(chargeTicks<before)drops++;}last=s.y}max=Math.max(max,chargeTicks)}
    return {rebases,afterCharge,drops,max,charge:chargeTicks,held:keys.hit};
  })()`);
  console.log('falling held attack',held);assert.ok(held.rebases>5&&held.afterCharge>=2&&held.held);assert.equal(held.drops,0);assert.equal(held.charge,60);
  await page.keyboard.up('f');
  const release=await run('({charge:chargeTicks,mult:activeSwing?.charge??pendingCharge,held:keys.hit})');
  console.log('release',release);assert.deepEqual(release,{charge:-1,mult:3,held:false});
  assert.deepEqual(errors,[]);console.log('PASS stream actor overlap, parked position/revisit/reload, reward and actual held charge continuity');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exit(1)});
