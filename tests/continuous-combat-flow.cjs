'use strict';
const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
const M=require('../expedition.js');
const key='particle-world-expedition-v1';
const record=(id,hp)=>({id,hp,drops:[],wall:[]});
function fixture({targetHP=43,weapon,law=24,lab=false}={}){
 const s=M.fresh();
 if(weapon){
  const item={id:'seam-training-'+weapon,base:weapon,rarity:0,level:1,affixes:[]};
  s.inventory.push(item);s.equipped.weapon=item.id;
 }
 s.world.polity.relation=law;
 s.checkpoint={room:lab?'lab':'hall',hp:100,rooms:lab?
  [record('factory',[0]),record('lab',[1])]:
  [record('hall',[34,30]),record('workshop',[targetHP,64,47])]};
 assert.ok(M.readSave(JSON.stringify(s)),'test boots from a valid ordinary v1 checkpoint');
 return s;
}
const fixtures={melee:fixture(),harpoon:fixture({weapon:'harpoon'}),gun:fixture({targetHP:1}),
 denied:fixture({law:-30}),lab:fixture({lab:true})};
const room=(save,id)=>save?.checkpoint?.rooms.find(r=>r.id===id);

(async()=>{
 const h=await harness(),page=h.page,errors=[],failures=[];
 page.on('pageerror',e=>errors.push(e.message));
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 const step=n=>run('flowFrames('+n+')');
 const snapshot=()=>run('flowSnapshot()');
 const press=code=>page.keyboard.press(code);
 const hold=async(code,n)=>{await page.keyboard.down(code);try{return await step(n)}finally{await page.keyboard.up(code)}};
 const saved=()=>run('Expedition.readSave(localStorage.getItem(saveKey))');
 const raw=()=>run('JSON.parse(localStorage.getItem(saveKey))');
 async function lane(name,fn){
  try{await fn();console.log('PASS '+name)}
  catch(error){failures.push(new Error(name+': '+error.message,{cause:error}));console.error('FAIL '+name+': '+error.message)}
 }
 async function until(test,limit,label){
  let v=await snapshot();
  for(let i=0;i<limit&&!test(v);i++)[v]=await step(1);
  assert.ok(test(v),label+': '+JSON.stringify(v));
  return v;
 }
 async function install(){
  await run('('+(()=>{
   // Stock Hall/Workshop seam at the Workshop anchor, x=310 in v1.
   // No provisional MAP-017 entrypoint, fixture flag or router is invoked.
   const workshop=Expedition.map.allRooms.find(r=>r.id==='workshop');
   window.flowEdge=expRoomBase(workshop);
   window.flowTarget=null;
   window.flowSnapshot=()=>({
    x:p.x,y:p.y,on:grounded(),vy,room:adventure.room,move:!!keys.right,
    age:activeSwing&&!activeSwing.recover?activeSwing.age:null,
    targetHP:flowTarget?.hp??null,tether:adventure.tether?.enemy?.spawnId??null,
    flight:gameRockets.filter(q=>q.spec?.impact==='harpoon').map(q=>[q.x,q.y,q.life]),
    fire:!!adventure.fireDone,parryLeft:Math.max(0,adventure.parryReady-tick),
    notice:recoveryMessage,playerHP:battle.hp,xp:profile.xp,kills:battle.cleared,
    credits:adventure.rewarded.size,shards:profile.shards,inventory:profile.inventory.map(i=>i.id),
    labDefense:adventure.states.get('lab')?.labDefense??null
   });
   window.flowFrames=n=>{
    const now=performance.now;let budget=0;performance.now=()=>++budget*.05;
    try{return Array.from({length:n},()=>{sim();return flowSnapshot()})}
    finally{performance.now=now}
   };
   window.flowStand=offset=>{
    p.x=flowEdge+offset;p.y=112-p.h;p.dir=1;
    // Move only the initial fixture pose. All assertions after inputs read
    // real physics/combat state. Nothing calls damage, reward or room entry.
    vy=xrem=yrem=recoil=0;refreshExpeditionContext();
   };
   window.flowStage=(start,target,{relativeRoom='workshop',lowDeck=false,alert=false}={})=>{
    const room=Expedition.map.allRooms.find(r=>r.id===relativeRoom),state=adventure.states.get(room.id);
    if(adventure.room!=='hall'||!state)throw Error('Fixture requires Hall plus the named known roster');
    for(const [i,e] of enemies.entries())Object.assign(e,{x:70+32*i,state:'recover',timer:1000,vx:0,vy:0,remX:0,remY:0});
    flowTarget=(relativeRoom==='hall'?enemies:state.enemies).find(e=>e.spawnId===room.enemies[0][2]);
    Object.assign(flowTarget,{x:flowEdge+target,y:112-flowTarget.h,state:alert?'approach':'recover',timer:1000,vx:0,vy:0,remX:0,remY:0});
    if(lowDeck){
     // A narrow 12-cell-deep floor depression, leaving the opening,
     // load-bearing canopy and both rooms' original actors untouched.
     for(let x=flowEdge-6;x<=flowEdge+34;x++)for(let y=112;y<124;y++)put(x,y,0);
     rebuild();
    }
    flowStand(start);
    return flowSnapshot();
   };
  }).toString()+')()');
 }
 async function open(name){
  await page.goto(h.url+'/?scene=adventure&flowFixture='+name);
  // Real reloads must read the primary save emitted by the game, never re-seed.
  await page.evaluate(()=>history.replaceState(null,'',location.pathname+'?scene=adventure'));
  await install();
 }
 async function aimStraight(){
  await page.getByRole('slider',{name:'射撃の照準',exact:true}).evaluate(el=>{
   el.value='0';el.dispatchEvent(new Event('input',{bubbles:true}));
  });
  assert.equal(await run('manualRangedAim()'),0);
 }
 const stage=(start,to,opts={})=>run('flowStage('+[start,to,JSON.stringify(opts)].join(',')+')');
 const walk=samples=>samples.every((v,i)=>!i||Math.abs(v.x-samples[i-1].x)<=4);
 const print=(label,trace)=>label+' '+JSON.stringify(trace);
 const credits=s=>[s.xp,s.kills,s.credits,s.shards];
 try{
  await page.addInitScript(({key,seeds})=>{
   const name=new URLSearchParams(location.search).get('flowFixture');
   if(Object.hasOwn(seeds,name)){
    localStorage.removeItem(key+'-backup');localStorage.setItem(key,JSON.stringify(seeds[name]));
   }
   window.requestAnimationFrame=()=>1;
   let rng=117;
   Math.random=()=>((rng=(Math.imul(rng,1664525)+1013904223)>>>0)/4294967296);
  },{key,seeds:fixtures});
  await page.setViewportSize({width:390,height:844});

  await lane('F melee keeps its age, controls and contact across the open shared seam',async()=>{
   await open('melee');
   const same=await stage(-48,-26,{relativeRoom:'hall'});
   await press('KeyF');
   const local=await step(16);
   assert.ok(local.at(-1).targetHP<same.targetHP,'calibration: the same unmodified F reaches an ordinary local target');
   await open('melee');
   const initial=await stage(-12,19,{alert:true});
   await press('KeyF');await step(1);
   const path=await hold('KeyD',16),edge=path.findIndex(s=>s.room==='workshop');
   assert.ok(edge>0&&walk(path),print('held D must actually cross without a warp:',path.map(x=>[x.room,x.x,x.y])));
   assert.ok(path[edge-1].move&&path[edge].move&&Number.isInteger(path[edge-1].age)&&path[edge].age===path[edge-1].age+1,
    print('the very same F swing must advance through the crossing, not reset:',path.slice(edge-1,edge+1).map(x=>[x.room,x.x,x.age,x.move])));
   assert.ok(path.some(s=>s.targetHP<initial.targetHP),'the continuing melee must physically hit the existing Workshop construct');
  });

  await lane('G traveling anchor crosses the cell boundary under real input',async()=>{
   await open('harpoon');
   const initial=await stage(-34,36);await aimStraight();
   await press('KeyG');
   const launched=await snapshot(),trace=await step(7);
   const edge=await run('flowEdge');
   assert.ok(launched.flight.length===1&&launched.flight[0][0]<edge,'calibration: G launches a real anchor on the Hall side');
   assert.ok(trace.some(s=>s.room==='hall'&&s.flight.some(a=>a[0]>=edge)),
    print('projectile must remain live after crossing the open seam:',trace.map(s=>[s.room,s.flight,s.targetHP])));
   assert.ok(trace.some(s=>s.room==='hall'&&s.targetHP<initial.targetHP&&s.tether==='workshop.west'),
    'the actual traveling projectile damages and tethers the existing actor, not an empty preview');
   assert.deepEqual(credits(trace.at(-1)),[0,0,0,0],'a nonlethal hit grants no rewards');
  });

  await lane('G in-flight anchor survives the player falling and changing region',async()=>{
   await open('harpoon');
   const initial=await stage(-7,96,{lowDeck:true});await aimStraight();
   await press('KeyG');
   const launched=await snapshot(),trace=await hold('KeyD',19);
   const edge=trace.findIndex(s=>s.room==='workshop');
   assert.ok(edge>0&&walk(trace)&&!trace[edge].on&&trace[edge].vy>trace[edge-1].vy,
    print('held D must cross in flight and preserve fall acceleration:',trace.map(s=>[s.room,s.x,s.y,s.vy])));
   assert.ok(trace.slice(edge+1).some(s=>s.on&&s.y===108),'the real lower floor catches the player');
   assert.ok(launched.flight.length===1&&trace[edge-1].flight.length===1&&trace[edge].flight.length===1&&
      trace[edge].flight[0][0]>trace[edge-1].flight[0][0]&&trace[edge].flight[0][2]===trace[edge-1].flight[0][2]-1,
    print('one G projectile must advance at the region switch, not vanish or restart:',{launch:launched.flight,around:trace.slice(edge-1,edge+1).map(s=>[s.room,s.flight])}));
   assert.ok(trace.some(s=>s.targetHP<initial.targetHP&&s.tether==='workshop.west'),'the surviving shot actually connects');
  });

  await lane('G boundary kill writes exactly one Workshop loot and XP to a valid primary save',async()=>{
   await open('gun');
   const initial=await stage(-24,27);await aimStraight();
   assert.equal(initial.targetHP,1);
   assert.deepEqual(credits(initial),[0,0,0,0]);
   const beforeSave=await saved();
   assert.deepEqual([room(beforeSave,'hall').hp,room(beforeSave,'workshop').hp],[[34,30],[1,64,47]]);
   await press('KeyG');
   const fire=await step(7),after=fire.at(-1);
   assert.ok(fire.some(s=>s.fire),'actual virtual firearm discharged; do not replace with a test hit');
   assert.equal(after.room,'hall','the player did not obtain the kill by first changing region');
   assert.equal(after.targetHP,0,print('the live legal cross-seam shot must finish the staged target:',{hp:after.targetHP,xp:after.xp,room:after.room}));
   assert.deepEqual(credits(after),[1,1,1,0]);
   assert.deepEqual(after.inventory,[],'the unreachable-at-this-distance reward is still on the ground');

   const exactRaw=await raw(),valid=await saved();
   assert.equal(exactRaw.checkpoint.room,'hall');
   assert.equal(room(exactRaw,'hall').drops.length,0,'active/firing room must not receive the foreign drop');
   assert.deepEqual(room(exactRaw,'hall').hp,[34,30]);
   assert.deepEqual(room(exactRaw,'workshop').hp,[0,64,47]);
   assert.equal(room(exactRaw,'workshop').drops.length,1,'target room owns exactly one standard drop');
   const id=room(exactRaw,'workshop').drops[0].item.id;
   assert.ok(valid,'the real primary, not a fallback or in-memory object, parses');
   assert.equal(room(valid,'workshop').drops[0].item.id,id);

   await page.reload();await install();
   const reloaded=await snapshot();
   assert.deepEqual([reloaded.room,reloaded.notice,credits(reloaded),reloaded.inventory],['hall','',[1,1,1,0],[]]);
   assert.equal(room(await saved(),'workshop').drops[0].item.id,id,'reload preserves the item in its real room');
   await run('flowStand(-23)');
   const enter=await hold('KeyD',27);
   assert.ok(enter.some(s=>s.room==='workshop')&&walk(enter));
   let collected=await until(s=>s.inventory.includes(id),40,'walking into the item collects the same persisted loot');
   assert.deepEqual([collected.inventory,credits(collected)],[[id],[1,1,1,0]]);
   await hold('KeyA',34);
   assert.equal((await snapshot()).room,'hall');
   await hold('KeyD',34);
   assert.equal((await snapshot()).room,'workshop');
   assert.equal(room(await saved(),'workshop').drops.length,0,'room revisit does not regenerate picked-up loot');
   await page.reload();await install();
   collected=await snapshot();
   assert.deepEqual([collected.notice,collected.inventory,credits(collected)],['',[id],[1,1,1,0]]);
   assert.deepEqual(room(await saved(),'workshop').hp,[0,64,47]);
  });

  await lane('closed jurisdiction still stops the player at the shared boundary',async()=>{
   await open('denied');
   await stage(-11,33);
   assert.equal(await run("visitorLaw('workshop','enter')"),false);
   const edge=await run('flowEdge'),w=await run('p.w'),trace=await hold('KeyD',23);
   assert.equal(trace.at(-1).x,edge-w);
   assert.ok(trace.every(s=>s.room==='hall'&&s.x+w<=edge));
   assert.deepEqual(credits(trace.at(-1)),[0,0,0,0]);
  });

  await lane('actual separate-plane E door resets, and lab defense stays uncredited after reload',async()=>{
   await open('lab');
   await step(3);assert.equal((await snapshot()).room,'lab');
   const counts=credits(await snapshot());
   assert.deepEqual(counts,[0,1,1,0],'factory was already cleared in the source save');
   await press('Shift');await step(10);
   assert.ok((await snapshot()).parryLeft>0,'real parry recharge must still be running before the door');
   assert.match(await page.locator('#contextPreview').textContent(),/旧組立工場/);
   const pre=(await snapshot()).x;
   await press('KeyE');const away=(await step(2)).at(-1);
   assert.equal(away.room,'factory');
   assert.ok(Math.abs(pre-away.x)>16,'explicit legacy portal still uses its separate arrival');
   assert.equal(away.parryLeft,0,'true door retains existing combat reset');
   await step(80);
   assert.equal(room(await saved(),'lab').hp[0],1,'the lab does not resolve its device while on another plane');
   await press('KeyE');await step(3);
   assert.equal((await snapshot()).room,'lab','real E uses the reciprocal factory door');
   await hold('KeyD',52);
   const finish=await until(s=>s.labDefense?.stopped,182,'existing lab device finishes the invader by itself; no attack keys');
   assert.deepEqual(credits(finish),counts);
   assert.deepEqual(finish.inventory,[]);
   const lab=room(await saved(),'lab');
   assert.deepEqual([lab.hp,lab.drops,lab.labDefense.stopped],[[0],[],true]);
   await page.reload();await install();
   const restored=await snapshot();
   assert.deepEqual([restored.notice,credits(restored),restored.labDefense?.stopped,restored.inventory],['',counts,true,[]]);
  });

  assert.deepEqual(errors,[],'no uncaught browser errors');
  if(failures.length)throw new AggregateError(failures,failures.length+' continuous combat acceptance check(s) failed');
 }finally{await h.close()}
})().catch(error=>{console.error(error.message);if(!error.errors)console.error(error);process.exitCode=1});
