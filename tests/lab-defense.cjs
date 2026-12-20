const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
const M=require('../expedition.js');
const lab=M.map.allRooms.find(r=>r.id==='lab');
const fixture=(hp=30)=>{
 const s=M.fresh();
 s.checkpoint={room:'lab',hp:100,rooms:[{id:'factory',hp:[0],drops:[],wall:[]},{id:'lab',hp:[hp],drops:[],wall:[]}]};
 return s; // legacy slots, no new event flags
};
const labRecord=s=>s.checkpoint.rooms.find(r=>r.id==='lab');

const completedFixture=fixture(0);
labRecord(completedFixture).labDefense={wear:2,stopped:true};
assert.deepEqual(labRecord(M.readSave(JSON.stringify(completedFixture))).labDefense,{wear:2,stopped:true});
const legacyFixture=fixture(0);
assert.equal(labRecord(M.readSave(JSON.stringify(legacyFixture))).labDefense,undefined);
const badSource=fixture(9);
labRecord(badSource).labDefense={wear:-1,stopped:true};
assert.equal(labRecord(M.readSave(JSON.stringify(badSource))).labDefense,undefined);
labRecord(badSource).labDefense={wear:1,stopped:true};
assert.deepEqual(labRecord(M.readSave(JSON.stringify(badSource))).labDefense,{wear:1,stopped:false});
assert.deepEqual(M.map.allRooms.filter(r=>r.defense).map(r=>[r.id,r.defense.invader]),[['lab','lab.mid']]);

(async()=>{
 const h=await harness(),page=h.page,errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 const key=code=>page.keyboard.press(code);
 const save=()=>run('Expedition.readSave(localStorage.getItem(saveKey))');
 const state=()=>run(`(()=>{
  const room=expRoom(),state=adventure.states.get('lab'),e=state.enemies.find(e=>e.spawnId==='lab.mid');
  const pulse=adventure.labPulse;
  return {room:room.id,x:p.x-expRoomBase(),tick,hp:e?.hp??0,phase:adventure.phase,cleared:state.cleared,
   wear:state.labDefense?.wear||0,stopped:state.labDefense?.stopped===true,ragdoll:!!e?.ragdoll,
   wind:!!pulse?.wind,reply:!!pulse?.reply,flash:pulse?.flash?.until>tick?(pulse.flash.reply?'invader':'device'):null,
   xp:profile.xp,level:profile.level,inventory:profile.inventory.length,drops:state.drops.length,
   battleKills:battle.cleared,credited:adventure.rewarded.size,mainClear:expAllClear(),runs:profile.runs,
   playerHP:battle.hp,combo:feel.combo};
 })()`);
 const account=s=>[s.xp,s.level,s.inventory,s.drops,s.battleKills,s.credited,s.mainClear,s.runs,s.playerHP,s.combo];
 const step=n=>run(`(()=>{
  const now=performance.now;let t=0;performance.now=()=>t+=.05;
  try{for(let i=0;i<${n};i++)defenseFrame(last+17)}
  finally{performance.now=now}
 })()`);
 const until=async (accept,max=240)=>{
  for(let n=0;n<max;n+=4){
   const current=await state();
   if(accept(current))return current;
   await step(4);
  }
  assert.fail('live defense did not reach expected state: '+JSON.stringify(await state()));
 };
 const open=async(which='continue')=>{
  await page.goto(h.url+'/?scene=adventure&fixture='+which);
  await step(4);
 };
 const barrier=on=>run(`(()=>{
  const x=expRoomBase()+165;
  for(let dx=0;dx<2;dx++)for(let y=94;y<112;y++)put(x+dx,y,${on?6:0});
 })()`);
 const sourcePixel=()=>run(`(()=>{
  const {x,y}=labDefenseSite(expRoom());
  // The camera follows the character, so at spawn the device can sit
  // outside the first viewport. Centre the view on the device itself,
  // paint, read, then restore the snapped follow view.
  const savedCam=cam,savedX=expViewX,savedPixel=expViewPixel;
  cam=expViewX=expViewPixel=x-Math.floor(V/2);draw();
  const pixel=[...g.getImageData(Math.round(x-expViewPixel),y-1,1,1).data];
  cam=savedCam;snapExpeditionView();drawWithCamera(1,0);
  return pixel;
 })()`);
 try{
  await page.setViewportSize({width:390,height:844});
  await page.addInitScript(seeds=>{
   const name=new URLSearchParams(location.search).get('fixture');
   if(Object.hasOwn(seeds,name))localStorage.setItem('particle-world-expedition-v1',JSON.stringify(seeds[name]));
   requestAnimationFrame=fn=>{window.defenseFrame=fn;return 1};
   let seed=117; Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  },{main:fixture(),legacy:legacyFixture,duel:fixture(5)});
  await open('main');
  const before=await state(),none=account(before);
  assert.deepEqual([before.room,before.hp,before.phase,before.wear,before.stopped],['lab',30,'fight',0,false]);
  assert.deepEqual(none,[0,1,0,0,1,1,false,0,100,0]); // the starting save already cleared the optional factory
  assert.deepEqual(await sourcePixel(),[92,166,153,255],'the lab device is painted on the real canvas');

  await key('KeyE');await step(2);
  assert.equal((await state()).room,'factory','real context key uses the unchanged west door');
  await step(146);
  const absent=await state();
  assert.deepEqual([absent.hp,absent.wear,absent.stopped,absent.wind],[30,0,false,false]);
  assert.deepEqual(account(absent),none,'no off-room simulation or credit');
  await key('KeyE');await step(3);
  assert.equal((await state()).room,'lab');

  // Approach just far enough to see the in-world interaction guidance and
  // stop moving. From this point the two actors need no player actions.
  await page.keyboard.down('KeyD');await step(52);await page.keyboard.up('KeyD');
  const wind=await until(s=>s.wind&&!s.reply);
  assert.ok(wind.x>75&&wind.x<95,JSON.stringify(wind));
  assert.equal(wind.hp,30,'a live windup points to the machine before damaging it');
  assert.match(await page.locator('#objective').textContent(),/防衛装置.*自動で交戦/);
  await key('Escape');
  assert.equal(await page.getByRole('dialog',{name:'一時停止',exact:true}).isVisible(),true);
  await step(75);
  assert.deepEqual(await state(),wind,'the actual pause freezes the live defense tell and both participants');
  await key('Escape');
  assert.equal(await run('gamePaused'),false);

  // An actual steel wall in the pulse path cancels an already visible
  // windup. It is a controlled terrain fixture, not a fake target flag.
  await barrier(true);await step(104);
  const blocked=await state();
  assert.deepEqual([blocked.hp,blocked.wear,blocked.wind,blocked.flash],[30,0,false,null]);
  assert.deepEqual(account(blocked),none);
  await barrier(false);
  const first=await until(s=>s.flash==='device');
  assert.deepEqual([first.hp,first.wear,first.stopped],[20,0,false]);
  const reply=await until(s=>s.flash==='invader');
  assert.deepEqual([reply.hp,reply.wear,reply.stopped],[20,1,false],'the invader lands real return damage on the device');
  assert.deepEqual(account(reply),none);
  const lastWind=await until(s=>s.wind&&!s.reply&&s.hp===10&&s.wear===2,200);

  // The lethal pulse is gated by the real primary save. The earlier real
  // pulses stay real, but failure cannot clear the room or grant anything.
  assert.equal(lastWind.cleared,false);
  const raw=await run('localStorage.getItem(saveKey)');
  await run(`window.originalWrite=Storage.prototype.setItem;window.refusedWrites=0;
   Storage.prototype.setItem=function(key,value){
    if(key===saveKey){refusedWrites++;throw new DOMException('fixture quota','QuotaExceededError')}
    return originalWrite.call(this,key,value)
   }`);
  for(let i=0;i<18&&!await run('refusedWrites');i++)await step(4);
  assert.equal(await run('refusedWrites'),1);
  const refused=await state();
  assert.deepEqual([refused.hp,refused.wear,refused.stopped,refused.ragdoll,refused.cleared],[10,2,false,false,false]);
  assert.deepEqual(account(refused),none);
  assert.equal(await run('localStorage.getItem(saveKey)'),raw);
  await run('Storage.prototype.setItem=originalWrite');
  const finish=await until(s=>s.stopped&&s.cleared);
  assert.deepEqual([finish.hp,finish.wear,finish.ragdoll,finish.phase],[0,2,true,'explore']);
  assert.deepEqual(account(finish),none);
  assert.deepEqual(await sourcePixel(),[163,231,188,255]);
  const committed=labRecord(await save());
  assert.deepEqual([committed.spawnIds,committed.hp,committed.drops,committed.labDefense],
   [[lab.defense.invader],[0],[],{wear:2,stopped:true}]);
  assert.match(await run('battle.notice'),/防衛装置が侵入機を停止（報酬なし）/);

  // Real reload, then both actual door actions. Do not re-seed this save.
  await open();
  for(let i=0;i<2;i++){
   const renewed=await state();
   assert.deepEqual(account(renewed),none);
   assert.deepEqual([renewed.room,renewed.hp,renewed.stopped,renewed.wear],['lab',0,true,2]);
   await key('KeyE');await step(2);
   assert.equal((await state()).room,'factory');
   await key('KeyE');await step(28);
  }
  assert.deepEqual(labRecord(await save()).labDefense,{wear:2,stopped:true});

  await open('legacy');
  assert.deepEqual([(await state()).stopped,(await state()).battleKills],[false,2],
   'an old cleared lab remains an ordinary credited kill, never inferred to be a device victory');
  assert.equal(labRecord(await save()).labDefense,undefined);

  // Control: set only the starting combat stance next to the valid old
  // wounded slot in a fresh fixture. The user, not the device, lands
  // the actual ordinary game melee with the F key.
  await open('duel');
  await run(`(()=>{
   const e=enemies[0];p.x=e.x+e.w+6;p.y=96;p.dir=-1;
   refreshExpeditionContext();
  })()`);
  await key('KeyF');
  const credited=await until(s=>s.hp===0,54);
  assert.deepEqual([credited.stopped,credited.xp,credited.drops+credited.inventory,credited.battleKills,credited.credited],
   [false,1,1,2,2]);
  assert.equal(labRecord(await save()).labDefense,undefined);
  assert.deepEqual(errors,[]);
  console.log('PASS CIV-007: actual lab door, current-room-only defense, visible tells, real occlusion and return damage, quota-safe uncredited result, same-save reload and credited melee control');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
