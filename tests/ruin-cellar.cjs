const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
const freeze=page=>page.addInitScript(()=>window.requestAnimationFrame=()=>0);
const sample='[p.x-expRoomBase(),p.y,p.y+p.h,grounded(),rectOccupied(p.x,p.y)]';
function driver(page){
 const run=code=>page.evaluate(s=>window.__test.run(s),code);
 const pos=()=>run(sample);
 const sim=n=>run(`Array.from({length:${n}},()=>{sim();return ${sample}})`);
 const dialog=page.locator('#expeditionDialog');
 const open=()=>page.locator('#packOpen').click();
 const close=()=>dialog.getByRole('button',{name:'編集を閉じる',exact:true}).click();
 const home=()=>dialog.getByRole('button',{name:'ここに設置',exact:true});
 const ask=async(kind)=>{await open();await dialog.getByLabel('改装する部材',{exact:true}).selectOption(kind)};
 const uiSeal=()=>dialog.getByRole('button',{name:/^主入口を木材で塞ぐ/});
 const uiPlatform=()=>dialog.getByRole('button',{name:/^地下に足場を組む/});
 const countWood=()=>run('profile.world.materials.wood');
 const room=()=>run('adventure.room');
 const assertSpace=path=>assert.ok(path.every(s=>!s[4]),'real actor never intersects rigid terrain');
 async function move(key,done,n=55){
  const points=[];
  await page.keyboard.down(key);
  try{
   for(let i=0;i<n;i++){
    const a=(await sim(1))[0];points.push(a);
    if(done(a))break;
   }
  }finally{await page.keyboard.up(key)}
  assertSpace(points);assert.ok(done(points.at(-1)),JSON.stringify(points.slice(-4)));
  return points.at(-1);
 }
 // Deterministic pre-shot position/angle only. Entering, using the
 // scaffold, and leaving the excavation below use real movement keys.
 const aim=(x,y,dir,angle)=>run(`p.x=expRoomBase()+${x};p.y=${y};p.dir=${dir};
  vy=xrem=yrem=recoil=0;setRangedAim(${angle===null?'null':angle+'*Math.PI/180'});refreshExpeditionContext()`);
 const fields=()=>run(`(()=>{
  const r=expRoom(),c=r.cellar,b=expRoomBase(),part=(x,y)=>groups.find(g=>g.id===owner[b+x+y*W]);
  return {site:adventure.courtyard||null,
   mouth:cellarClearRange(r,c.mouth,c.surface,c.surface+2),
   alternate:cellarClearRange(r,c.escape,c.landing.y-2,c.bed,true),
   seal:a[b+50+105*W],sealFeet:part(50,105)?.foundation?.length??0,
   platform:a[b+48+124*W],platformFeet:part(48,124)?.foundation?.length??0,
   estimate:stationStatus(-1,'cellarSeal')?.reason};
 })()`);
 return {run,pos,sim,open,close,home,ask,uiSeal,uiPlatform,countWood,room,move,aim,fields,assertSpace};
}
async function gameplay(page,url){
 const x=driver(page),jumpInput=()=>page.locator('#journeyAction').tap();
 await freeze(page);await page.setViewportSize({width:390,height:844});await page.goto(url+'/?scene=adventure');
 await x.run(`expEnter('ruin');for(const e of enemies)e.hp=0;adventure.states.get('ruin').cleared=true;adventure.phase='explore';adventure.drops=[];
  refreshExpeditionContext();profile.world.materials.wood=20`);
 assert.deepEqual(await x.run('[W,H,p.w,p.h]'),[require('../expedition.js').terrainWidth,require('../expedition.js').terrainHeight,7,16]);
 assert.deepEqual(await x.pos(),[28,96,112,true,false]);
 assert.equal(await x.run('stationStatus(-1,"cellarPlatform")'),null,'ownership remains required');
 await x.open();await x.home().click();await x.close();
 assert.deepEqual(await x.fields(),{site:'ruin',mouth:false,alternate:false,seal:0,sealFeet:0,
  platform:0,platformFeet:0,estimate:'先に主入口の土を掘ってください'});
 await x.aim(37,90,1,67);
 await page.keyboard.press('g');await x.sim(55);
 assert.deepEqual([(await x.fields()).mouth,(await x.fields()).alternate],[true,false],'ordinary starter fire digs only the first usable opening');
 await x.ask('cellarSeal');
 assert.equal(await x.uiSeal().isEnabled(),false);
 assert.ok(await page.getByText('先に予備口を掘り、地上までの脱出路を確保してください',{exact:true}).isVisible());
 assert.equal(await x.countWood(),20);
 await x.close();

 // Enter the real cavity, not a room switch or a floor teleport.
 await x.move('ArrowRight',s=>s[0]>=46&&s[0]<=50&&!s[3]);
 x.assertSpace(await x.sim(42));
 assert.ok((await x.pos())[2]>=127);
 assert.equal(await x.room(),'ruin');
 await x.move('ArrowRight',s=>s[0]>=56&&s[3]);
 await x.ask('cellarPlatform');
 const platform=await x.run('stationStatus(-1,"cellarPlatform").bill.wood');
 assert.ok(platform>0&&await x.uiPlatform().isEnabled());
 await x.uiPlatform().click();
 assert.equal(await x.countWood(),20-platform);
 assert.equal(await x.uiPlatform().isEnabled(),false,'the same platform cannot charge twice');
 await x.close();
 const tread=await x.move('ArrowLeft',s=>s[0]>=46&&s[0]<=47&&s[2]===124&&s[3]);
 assert.equal(tread[1],108,'the actor fits beneath the real outdoor soil surface');
 assert.equal((await x.fields()).platformFeet,2);

 // Go through the open main shaft to the surface; then shoot open the
 // independent east vent from the real old stair approach.
 await jumpInput();x.assertSpace(await x.sim(14));
 await x.move('ArrowRight',s=>s[0]>=65&&s[2]<=106);
 x.assertSpace(await x.sim(45));
 await x.aim(64,90,-1,65);await page.keyboard.press('g');await x.sim(160);
 assert.deepEqual([(await x.fields()).mouth,(await x.fields()).alternate],[true,true]);
 assert.equal((await x.fields()).estimate,'');
 // Approach the new east hole from the old upper stair approach and
 // release movement once aligned. The 1-cell settled debris can be used.
 await x.move('ArrowLeft',s=>s[0]>=56&&s[0]<=58&&!s[3]);
 x.assertSpace(await x.sim(45));
 assert.ok((await x.pos())[2]>=127);
 await x.ask('cellarSeal');
 const seal=await x.run('stationStatus(-1,"cellarSeal").bill.wood');
 assert.ok(seal>0&&await x.uiSeal().isEnabled());
 await x.uiSeal().click();
 assert.equal(await x.countWood(),20-platform-seal);
 assert.equal(await x.uiSeal().isEnabled(),false,'the same intact cover cannot charge twice');
 await x.close();
 let saved=await x.fields();
 assert.deepEqual([saved.seal,saved.sealFeet,saved.alternate,saved.mouth],[4,3,true,true]);
 assert.equal(await x.run('persistProfile()'),true);

 // Escape a closed main entrance using the independently cleared shaft.
 await jumpInput();
 const jump=await x.sim(14);x.assertSpace(jump);
 assert.ok(jump.some(s=>s[2]<106),'actual jump rises above the exterior');
 await x.move('ArrowRight',s=>s[0]>=67&&s[2]<=106);
 x.assertSpace(await x.sim(35));
 assert.equal(await x.room(),'ruin');
 await page.reload();
 assert.deepEqual(await x.pos(),[28,96,112,true,false]);
 assert.equal(await x.countWood(),20-platform-seal);
 const visited=await x.fields();
 assert.deepEqual([visited.seal,visited.sealFeet,visited.platform,visited.platformFeet],[4,3,4,2]);
 await x.sim(480);
 const lasting=await x.fields();
 assert.deepEqual([lasting.seal,lasting.sealFeet,lasting.platform,lasting.platformFeet,lasting.alternate],[4,3,4,2,true],
  'both built pieces retain real supports under load and restored debris settles into a usable launch surface');

 // Later collapse can obstruct both routes. Existing safe checkpoint
 // recovery returns to the open room entrance without undoing the seal.
 await x.run(`(()=>{
  const floor=expRoomBase();
  for(let x=55;x<=65;x++)put(floor+x,106,1,0);
  p.x=floor+58;p.y=114;vy=xrem=yrem=0;rebuild();refreshExpeditionContext();
  if(rectOccupied(p.x,p.y))p.y=113;
  return persistProfile();
 })()`);
 assert.equal((await x.fields()).alternate,false);
 await page.reload();
 assert.deepEqual(await x.pos(),[28,96,112,true,false]);
 assert.equal((await x.fields()).seal,4);
 assert.equal(await x.countWood(),20-platform-seal);

 // Reopen the real built cap from outside through ordinary starter
 // attacks, rather than toggling a state flag or getting materials back.
 let clear;
 for(const [at,angle,key] of [[40,55,'g'],[41,null,'f'],[39,null,'f'],[42,null,'f']]){
  await x.aim(at,90,1,angle);await page.keyboard.press(key);await x.sim(60);
  clear=await x.run(`(()=>{
   const r=expRoom();return cellarClearRange(r,r.cellar.mouth,r.cellar.surface-1,r.cellar.surface+2);
  })()`);
  if(clear)break;
 }
 assert.equal(clear,true,'the physical seal was breached by normal input');
 assert.equal(await x.countWood(),20-platform-seal,'opening is destruction, not a material refund');
 await x.sim(40);
 const lanes=await x.run(`(()=>{
  const b=expRoomBase(),out=[];
  for(let x=46;x<=47;x++)if(Array.from({length:p.w},(_,i)=>x+i).every(i=>
   [105,106,107].every(y=>!solidAt(b+i,y))))out.push(x);
  return out;
 })()`);
 assert.ok(lanes.length,'the reopened cap has a full-width lane');
 await x.move('ArrowRight',s=>lanes.includes(s[0])&&!s[3]);
 const returnPath=await x.sim(68);x.assertSpace(returnPath);
 const inside=returnPath.at(-1);
 assert.ok(inside[1]>106&&inside[3],JSON.stringify({lanes,inside}));
 assert.equal(await x.room(),'ruin','the entire actor reentered below the local outdoor surface');
}
async function serviceArrival(page,url){
 const x=driver(page),act=()=>page.keyboard.press('e');
 await freeze(page);await page.goto(url+'/?scene=adventure');
 for(const [variant,hazard,other] of [[0,'fire','factory'],[1,'flood','trial']]){
  await x.run(`Object.assign(profile,Expedition.fresh());delete profile.checkpoint;
   profile.world.routeVariant=${variant};profile.world.serviceRoute={id:'${hazard}',restored:false};
   expeditionInit();expEnter('ruin',31);
   for(const e of enemies)defeatEnemy(e);expeditionStep();`);
  await x.move('ArrowRight',s=>s[0]===56&&s[2]===106&&s[3]);
  assert.equal(await x.run('shownContext?.door?.x'),59,'the original service marker is reachable on the raised street');
  await act();assert.equal(await x.run('adventure.serviceRoute.restored'),true);
  await act();assert.equal(await x.room(),other);
  await act();assert.equal(await x.room(),'ruin');
  assert.deepEqual((await x.pos()).slice(0,4),[56,90,106,true],'an intact roof keeps the exact ordinary arrival');

  // The normal attack still changes terrain; only the subsequent service
  // arrival is moved, not normal exterior walking through an excavated hole.
  await x.aim(37,90,1,67);await page.keyboard.press('g');await x.sim(55);
  await x.aim(64,90,-1,65);await page.keyboard.press('g');await x.sim(160);
  assert.equal((await x.fields()).alternate,true);
  assert.equal(await x.run(`(()=>{
   const b=expRoomBase(),c=expRoom().cellar;
   return Array.from({length:p.w},(_,i)=>56+i).every(i=>!solidAt(b+i,c.surface)&&!solidAt(b+i,112));
  })()`),true,'the former destination really has a hole');
  await x.move('ArrowLeft',s=>s[0]>=65&&s[0]<=66&&s[3]);
  assert.equal(await x.run('shownContext?.door?.x'),59);
  await act();assert.equal(await x.room(),other);
  await act();assert.equal(await x.room(),'ruin');
  const landed=await x.pos();
  assert.ok(landed[0]!==56&&landed[2]<=112&&landed[3]&&!landed[4],JSON.stringify(landed));
  assert.ok(await x.run("safeHomeSite({room:'ruin',x:p.x-expRoomBase(),y:p.y})"),
   'post-excavation return has full clearance and full-width real support');
  const settled=await x.sim(30);x.assertSpace(settled);
  assert.equal(settled.at(-1)[2],landed[2],'no hidden fall into the shaft follows the tunnel arrival');
  if(await x.run('shownContext?.door?.x!==59')){
   const key=landed[0]+3.5<59?'ArrowRight':'ArrowLeft';
   await x.move(key,s=>Math.abs(s[0]+3.5-59)<11&&s[3]);
  }
  await act();assert.equal(await x.room(),other,'the original return action is within reach of the safe landing');
  if(variant===0){
   await x.run(`(()=>{
    const base=expRoomBase(Expedition.map.allRooms.find(r=>r.id==='ruin'));
    for(let x=42;x<=76;x++)if(x<56||x>62)put(base+x,98,2,0);
    rebuild();
   })()`);
   await act();assert.deepEqual(await x.pos(),[28,96,112,true,false],
    'if all nearby landings are obstructed, use the existing supported room entrance');
  }
 }
}
async function legacy(page,url){
 const x=driver(page);
 await freeze(page);await page.goto(url+'/?scene=adventure');
 const before=await x.run(`(()=>{
  const r=Expedition.map.allRooms.find(r=>r.id==='ruin');delete r.cellar;
  Object.assign(profile,Expedition.fresh());delete profile.checkpoint;expeditionInit();expEnter('ruin');
  for(const e of enemies)e.hp=0;adventure.states.get('ruin').cleared=true;adventure.phase='explore';adventure.drops=[];
  const b=expRoomBase();p.x=b+42;p.y=96;
  if(!placeHome())throw Error('old home');
  profile.world.materials.wood=12;
  if(!changePart(1,'floor','wood',false))throw Error('old floor');
  put(b+241,112,0);rebuild();persistProfile();
  const saved=JSON.parse(localStorage.getItem(saveKey)),empty={...saved,world:{...saved.world,terrain:null}};
  return [JSON.stringify(saved),JSON.stringify(empty)];
 })()`);
 const seed=async(name,raw)=>{
  await page.addInitScript(({name,raw})=>{
   if(sessionStorage.getItem(name))return;
   sessionStorage.setItem(name,'1');localStorage.setItem('particle-world-expedition-v1',raw);
  },{name,raw});await page.reload();
 };
 const parts=()=>x.run(`(()=>{
  const b=expRoomBase();return [adventure.courtyard||null,cellarPresent(expRoom()),a[b+52+117*W],
   profile.world.home.x,!!intactBody(profile.world.parts[0]),profile.world.materials.wood,a[b+241+112*W],
   stationStatus(-1,'cellarPlatform')];
 })()`);
 await seed('map016-legacy-edited',before[0]);
 assert.deepEqual(await parts(),[null,false,2,42,true,11,0,null],'old physical snapshot and owner build persist byte-for-cell');
 await seed('map016-legacy-null',before[1]);
 assert.deepEqual(await parts(),[null,false,2,42,true,11,2,null],'an older pristine snapshot cannot overwrite its own building footprint');
}
(async()=>{
 const h=await harness(),errors=[];
 try{
  const phone=await h.browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  phone.on('pageerror',e=>errors.push(e.message));
  await gameplay(phone,h.url);
  const old=await h.browser.newPage();
  old.on('pageerror',e=>errors.push(e.message));await legacy(old,h.url);
  const route=await h.browser.newPage();
  route.on('pageerror',e=>errors.push(e.message));await serviceArrival(route,h.url);
  assert.deepEqual(errors,[]);
  console.log('PASS MAP-016: real digging and exit, build and seal under legal support, paid once, safe reload and legacy footprint');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1;});
