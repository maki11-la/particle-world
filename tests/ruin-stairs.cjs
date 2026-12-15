const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
function driver(page){
 const run=code=>page.evaluate(source=>window.__test.run(source),code);
 const step=n=>run(`(()=>{
  // The real maintenance budget still applies, but the host's CPU speed
  // must not change how many body updates a deterministic fixture gets.
  const now=performance.now;let elapsed=0;
  performance.now=()=>elapsed+=.05;
  try{return Array.from({length:${n}},()=>{sim();return [p.x-expRoomBase(),p.y+p.h,grounded(),shownContext?.kind,rectOccupied(p.x,p.y)]})}
  finally{performance.now=now}
 })()`);
 const stand=(x,y=96,dir=1)=>run(`p.x=expRoomBase()+${x};p.y=${y};p.dir=${dir};vy=xrem=yrem=recoil=0;refreshExpeditionContext()`);
 const pos=()=>run('[p.x-expRoomBase(),p.y+p.h,grounded(),adventure.room]');
 const physical=()=>run(`[67,76,84,92,99,124,142,143,155].map(x=>{
  const base=expRoomBase(),y=Array.from({length:43},(_,i)=>70+i).find(y=>solidAt(base+x,y)),
  b=groups.find(b=>b.id===owner[base+x+y*W]);
  return [x,y,b?.foundation?.length,b?.cells.length];
 })`);
 const act=()=>page.keyboard.press('e');
 async function move(key,stop,useStairs=false,touch=false){
  const trace=[await pos()];let climb=0;
  await page.keyboard.down(key);
  try{
   for(let n=0;n<115;n++){
    const point=(await step(1))[0],last=trace.at(-1);
    assert.equal(point[4],false,'the entire actor clears the solid grid');
    assert.ok(Math.abs(point[0]-last[0])<=3&&Math.abs(point[1]-last[1])<=6,'no E floor teleport or corner jump');
    trace.push(point);
    if(stop(point))return {point,trace,climb};
    if(useStairs&&point[3]==='ledge'){
     if(touch)await page.locator('#journeyAction').tap();else await act();
     climb++;
    }
   }
   throw Error('walk did not reach its expected landing: '+JSON.stringify(trace.slice(-4)));
  }finally{await page.keyboard.up(key)}
 }
 const ascend=(until=(s=>s[0]>=155&&s[1]===72&&s[2]),touch=false)=>move('ArrowRight',until,true,touch);
 const descend=()=>move('ArrowLeft',s=>s[0]<66&&s[1]===112&&s[2]);
 const init=()=>run(`expEnter('ruin');for(const e of enemies)e.hp=0;
  adventure.states.get('ruin').cleared=true;adventure.phase='explore';adventure.drops=[];refreshExpeditionContext()`);
 const dialog=page.locator('#expeditionDialog');
 const openPack=()=>page.locator('#packOpen').click();
 const closePack=()=>dialog.getByRole('button',{name:'編集を閉じる',exact:true}).click();
 const repair=()=>dialog.getByRole('button',{name:/^非常階段を増設・補修/});
 async function showRepair(){
  await openPack();
  await dialog.getByLabel('改装する部材',{exact:true}).selectOption('stair');
 }
 return {run,step,stand,pos,physical,act,move,ascend,descend,init,dialog,openPack,closePack,repair,showRepair};
}
const freeze=page=>page.addInitScript(()=>window.requestAnimationFrame=()=>0);
async function walkingAndRepair(page,url){
 const x=driver(page);
 await freeze(page);await page.setViewportSize({width:390,height:844});await page.goto(url+'/?scene=adventure');await x.init();
 const expected=[106,99,91,83,76,76,76,72,72],original=await x.physical();
 assert.deepEqual(original.map(s=>s[1]),expected);
 assert.deepEqual(original.map(s=>s[2]),[9,3,16,16,16,16,16,8,8]);
 assert.equal(await x.run('stationAccess()'),false,'ordinary ownership still controls renovation');
 await x.step(680);assert.deepEqual(await x.physical(),original,'680 idle ticks under regular load do not fracture or sink a stair');

 // Take the same trip twice, once saving partway, once saving after
 // walking onto the real 2F floor. Only actual 2F becomes the resume stop.
 const part=await x.ascend(s=>s[0]>=111&&s[1]===76&&s[2]);
 assert.equal(part.climb,4);
 assert.deepEqual(await x.run('battle.hp=71;persistProfile();[profile.checkpoint.room,profile.checkpoint.floor]'),['ruin',undefined]);
 const midClock=await x.run('profile.world.clock.ticks');
 await page.reload();
 assert.deepEqual(await x.pos(),[28,112,true,'ruin']);
 assert.deepEqual(await x.run('[battle.hp,profile.world.clock.ticks]'),[71,midClock]);
 const up=await x.ascend();
 assert.equal(up.climb,4);
 assert.deepEqual(up.point.slice(0,3),[155,72,true]);
 assert.deepEqual(await x.run('persistProfile();[profile.checkpoint.room,profile.checkpoint.floor,battle.hp]'),['ruin',2,71]);
 const upClock=await x.run('profile.world.clock.ticks');
 await page.reload();
 assert.deepEqual(await x.pos(),[155,72,true,'ruin']);
 assert.deepEqual(await x.run('[profile.world.clock.ticks,battle.hp,expCurrentUpperFloor()?.id,Math.abs(expViewPixel-expViewTarget())<=.5&&p.x>=expViewPixel&&p.x+p.w<=expViewPixel+V]'),[upClock,71,2,true]);
 assert.ok((await x.descend()).trace.some(p=>!p[2]),'descent uses natural falling, not the existing shortcut');

 // Build from an owned, cleared room using existing placement rules.
 await x.openPack();
 await x.dialog.getByRole('button',{name:'ここに設置',exact:true}).click();
 await x.closePack();
 await x.run('profile.world.materials={wood:12,metal:65};persistProfile()');
 await x.ascend();
 const deck=await x.move('ArrowLeft',s=>s[0]<=126&&s[1]===76&&s[2]);
 assert.ok(deck.point[0]>=123,'stand on the uncut middle band by walking');
 const roomClock=await x.run('profile.world.clock.ticks');

 // Sever the two outside seams of the tread in the real bond graph.
 // The middle becomes a falling body, not deleted or moved by the fixture.
 const severed=await x.run(`(()=>{
  const base=expRoomBase(),center=base+125+76*W,id=owner[center],b=groups.find(g=>g.id===id),graph=worldBondGraph();
  let cuts=0;
  for(const x of [117,133])for(let y=76;y<79;y++){
   const i=base+x+y*W,edge=graph.edges(i).find(e=>e.to===i+1);
   if(edge){graph.set(edge,1);cuts++;}
  }
  rebuild(new Set([id]));
  const released=groups.find(g=>g.id===owner[center]);
  return [cuts,b.foundation.length,released?.foundation?.length??0,Array.from(released?.cells||[]).length,p.y+p.h];
 })()`);
 assert.deepEqual(severed,[6,16,0,48,76]);
 const fall=await x.step(75);
 assert.ok(fall.some(p=>!p[2])&&fall.at(-1)[1]>=104&&fall.every(p=>!p[4]),'the separated tread and player fall without tunneling');
 assert.ok(await x.run('safeHomeSite(floorSite(expRoom(),expRoom().floorStops[1]))'),'unrelated 2F landing remains independently supported');
 assert.equal(await x.run('profile.world.clock.ticks'),roomClock+75,'no hidden room transition or elapsed-time reset');
 assert.equal(await x.run('persistProfile()'),true);
 const broken=await x.run('stationStatus(-1,"stair")');
 assert.ok(broken.missing>=48&&!broken.reason,JSON.stringify(broken));

 // Use the actual station upgrade twice. Failure exists only in the live
 // tab under the current renovation policy; it cannot update the disk,
 // spend materials on reload, or reposition the player.
 const stock=await x.run('profile.world.materials'),samePosition=await x.pos(),raw=await x.run('localStorage.getItem(saveKey)');
 assert.match(await x.run('profile.world.materials.metal=0;stationStatus(-1,"stair").reason'),/建材が不足/);
 await x.run(`profile.world.materials.metal=${stock.metal}`);
 await x.showRepair();assert.ok(await x.repair().isEnabled());
 await x.run(`window.realWrite=Storage.prototype.setItem;window.stairWrites=0;
  Storage.prototype.setItem=function(k,v){if(k===saveKey){stairWrites++;throw new DOMException('stair test','QuotaExceededError')}
   return realWrite.call(this,k,v)};`);
 await x.repair().click();
 assert.equal(await x.run('stairWrites'),1);
 assert.equal(await x.run('localStorage.getItem(saveKey)'),raw);
 assert.deepEqual(await x.pos(),samePosition,'failed local renovation never moves the actor or selects 2F');
 assert.equal(await x.run('profile.checkpoint.floor'),undefined);
 assert.match(await page.locator('#objective').textContent(),/保存できません/);
 await page.reload();
 assert.deepEqual(await x.run('profile.world.materials'),stock);
 assert.deepEqual(await x.pos(),[28,112,true,'ruin']);
 assert.equal(await x.run('stationStatus(-1,"stair").missing'),broken.missing);
 await x.showRepair();await x.repair().click();
 assert.deepEqual(await x.run('profile.world.materials'),{wood:stock.wood-broken.bill.wood,metal:stock.metal-broken.bill.metal});
 assert.equal(await x.run('stationStatus(-1,"stair").missing'),0);
 assert.equal(await x.repair().isEnabled(),false,'a second repair cannot charge again');
 await x.closePack();
 const rebuilt=await x.ascend();
 assert.equal(rebuilt.climb,4);
 assert.deepEqual(rebuilt.point.slice(0,3),[155,72,true]);

 // The same live stair material responds to the ordinary weapon path,
 // separately from the controlled support/seam fixtures above.
 await x.stand(124,60,-1);
 await x.run(`(()=>{
  const hammer={id:'map015-test-hammer',base:'boostHammer',rarity:0,level:1,affixes:[]};
  profile.inventory.push(hammer);profile.equipped.weapon=hammer.id;applyEquipment();
 })()`);
 const stairGaps=()=>x.run(`[...adventure.stationFrames.get('ruin:-1')].filter(([i,c])=>c.kind==='stair'&&!a[i]).length`);
 assert.equal(await stairGaps(),0,'this strike starts with an intact stair footprint');
 await page.keyboard.press('g');
 assert.equal(await x.run('activeSwing?.boost'),true,'G begins a real boost-hammer swing');
 await x.step(70);
 // The renovation plan stops scanning at obstructing rubble. Inspect
 // all physical stair cells rather than that potentially partial count.
 assert.ok(await stairGaps()>0,'an actual weapon command removes real stair material');
}
async function supportCutAndTouch(page,url){
 const x=driver(page);
 await freeze(page);await page.goto(url+'/?scene=adventure');await x.init();
 const up=await x.ascend(undefined,true);
 assert.equal(up.climb,4,'all four climbs also take actual mobile taps at 320px');
 await x.move('ArrowLeft',s=>s[0]<=124&&s[1]===76&&s[2]);
 const release=await x.run(`(()=>{
  const base=expRoomBase();
  for(const x of [102,103,104,105,139,140,141,142])for(let y=88;y<=108;y++)put(base+x,y,0);
  rebuild();
  const bridge=groups.find(b=>b.id===owner[base+124+76*W]),landing=groups.find(b=>b.id===owner[base+155+72*W]);
  return [bridge?.foundation?.length??0,landing?.foundation?.length,bridge?.id!==landing?.id];
 })()`);
 assert.deepEqual(release,[0,8,true]);
 const fallen=await x.step(80);
 assert.ok(fallen.some(p=>p[1]>=90)&&fallen.every(p=>!p[4]),'cutting the real posts releases the deck and the player');
 await x.stand(121);await x.act();
 assert.deepEqual(await x.pos(),[155,72,true,'ruin'],'the old E escape still works when its independent landing is sound');
}
async function legacy(page,url){
 const x=driver(page);
 await freeze(page);
 // Start this historical geometry fixture from a v1 save without a
 // terrain snapshot, not from the newly generated station underpass.
 await page.addInitScript(raw=>{
  const key='particle-world-expedition-v1';
  if(localStorage.getItem(key)===null)localStorage.setItem(key,raw);
 },JSON.stringify(require('../expedition.js').fresh()));
 await page.goto(url+'/?scene=adventure');
 await x.run(`(()=>{
  const r=Expedition.map.allRooms.find(r=>r.id==='ruin');
  delete r.cellar; // This snapshot predates the outdoor courtyard.
  r.upperDeck[0]=[[76,99,18,3,2],[84,91,19,3,2],[92,83,19,3,2],[99,76,12,3,2],[102,79,4,33,2]];
  r.upperDeck[1]=[...r.legacyUpperLanding,...r.upperDeck[1].slice(3)];
  r.floorSupports=r.floorSupports.filter(([x])=>x>=148&&x<=151);
  expeditionInit();expEnter('ruin');for(const e of enemies)e.hp=0;
  adventure.states.get('ruin').cleared=true;adventure.phase='explore';adventure.drops=[];
  const b=expRoomBase();p.x=b+55;p.y=96;if(!placeHome())throw Error('legacy home');
  profile.world.materials={wood:14,metal:17};
  if(!changePart(1,'floor','wood',false))throw Error('legacy player-built floor');
  put(b+252,112,0);rebuild();persistProfile();
  window.legacyIntact=JSON.stringify(profile);
  put(b+149,111,0);rebuild();setCellDamage(b+151+108*W,.32);persistProfile();
  window.legacyCut=JSON.stringify(profile);
 })()`);
 const seed=async(name,raw)=>{
  await page.addInitScript(({name,raw})=>{
   if(sessionStorage.getItem(name))return;
   sessionStorage.setItem(name,'1');localStorage.setItem('particle-world-expedition-v1',raw);
  },{name,raw});
  await page.reload();
 };
 const cut=await x.run('legacyCut');
 // The previously supported untagged original body is anchored only if
 // its complete old footprint matches. This adds no new support material.
 const untagged=await x.run(`(()=>{
  const old=JSON.parse(legacyIntact),base=expRoomBase(),cell=base+155+72*W;
  old.world.terrain.bodies.find(b=>b.runs.some(([i,n])=>i<=cell&&cell<i+n)).feet=[];
  return JSON.stringify(old);
 })()`);
 await seed('map015-untagged',untagged);
 const summary=()=>x.run(`(()=>{
  const b=expRoomBase(),upper=groups.find(g=>g.id===owner[b+155+72*W]);
  return [a[b+67+106*W],a[b+124+76*W],a[b+149+111*W],a[b+252+112*W],
   upper?.foundation?.length,!!intactBody(profile.world.parts[0]),profile.world.materials,Math.round(cellDamage(b+151+108*W)*100)];
 })()`);
 assert.deepEqual(await summary(),[0,0,2,0,4,true,{wood:13,metal:17},0]);
 assert.match(await x.run('stationStatus(-1,"stair").reason'),/瓦礫・家具/,'old construction is never overwritten by the new repair blueprint');
 const unsupported=await x.run(`(()=>{
  const v=JSON.parse(${JSON.stringify(untagged)});
  v.world.terrain.fixed.push([expRoomBase()+148+112*W,4,0]);
  v.world.terrain.fixed.sort((a,b)=>a[0]-b[0]);v.checkpoint.floor=2;
  return JSON.stringify(v);
 })()`);
 await seed('map015-unsupported',unsupported);
 assert.deepEqual(await x.pos(),[28,112,true,'ruin'],'intact but floating cells cannot resume at 2F before physics');
 assert.equal((await summary())[4],0,'matching the old body cannot recreate destroyed foundation ground');
 await seed('map015-cut',cut);
 assert.deepEqual(await summary(),[0,0,0,0,3,true,{wood:13,metal:17},32],'old missing foot, fatigue, unrelated hole and player floor survive untouched');
 await x.stand(121);await x.act();assert.deepEqual(await x.pos(),[155,72,true,'ruin']);
 const unsafe=await x.run(`for(let x=152;x<164;x++)for(let y=72;y<76;y++)put(expRoomBase()+x,y,0);
  rebuild();persistProfile();profile.checkpoint.floor=2;JSON.stringify(profile)`);
 await seed('map015-unsafe',unsafe);
 assert.deepEqual(await x.pos(),[28,112,true,'ruin'],'an unsafe old 2F resume falls back to the safe area entrance');
 assert.equal(await x.run('profile.checkpoint.floor'),undefined);
 assert.equal(await x.run('!!intactBody(profile.world.parts[0])'),true);
}
(async()=>{
 const h=await harness(),errors=[];
 try{
  h.page.on('pageerror',e=>errors.push(e.message));
  await walkingAndRepair(h.page,h.url);
  const phone=await h.browser.newPage({viewport:{width:320,height:740},hasTouch:true,isMobile:true});
  phone.on('pageerror',e=>errors.push(e.message));await supportCutAndTouch(phone,h.url);
  const old=await h.browser.newPage({viewport:{width:390,height:844}});
  old.on('pageerror',e=>errors.push(e.message));await legacy(old,h.url);
  assert.deepEqual(errors,[]);
  console.log('PASS MAP-015: real stair ascent/descent, stable footings, fracture and renovation, mobile, safe checkpoint and legacy terrain');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
