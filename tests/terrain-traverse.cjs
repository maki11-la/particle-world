const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
async function exercise(page,url,touch=false){
 const run=code=>page.evaluate(source=>window.__test.run(source),code);
 const hint=page.locator('#contextPreview');
 const action=page.locator('#journeyAction');
 const press=()=>touch?action.tap():page.keyboard.press('e');
 const reset=(rise=0,dir=1)=>run(`fixtureReset(${rise},${dir})`);
 const pos=()=>run('[p.x,p.y,grounded(),!!adventure.traverse]');
 const steps=n=>run(`Array.from({length:${n}},()=>{sim();return [p.x,p.y,grounded(),!!adventure.traverse,rectOccupied(p.x,p.y)]})`);
 const refresh=()=>run('refreshExpeditionContext()?.kind');
 const ledge=async()=>{
  assert.equal(await refresh(),'ledge');
  assert.equal(await hint.textContent(),'段差を越える');
 };
 const landed=async(start=[150,96],destination=[157,88,true,false])=>{
  const path=await steps(12);
  let last=start;
  for(const point of path){
   assert.equal(point[4],false,'each simulation position is outside the solid grid');
   assert.ok(Math.abs(point[0]-last[0])+Math.abs(point[1]-last[1])<=2,'no terrain snap');
   last=point;
  }
  assert.deepEqual(await pos(),destination);
 };
 await page.addInitScript(()=>{window.requestAnimationFrame=()=>1;});
 await page.goto(url+'/?scene=adventure');
 await run(`window.fixtureReset=(rise=0,dir=1)=>{
  expeditionInit();enemies=[];adventure.phase='explore';adventure.states.get('hall').cleared=true;
  for(let x=145;x<=175;x++)for(let y=55;y<112;y++)if(a[x+y*W])put(x,y,0);
  if(rise)for(let x=dir>0?157:154;x<(dir>0?167:164);x++)
   for(let y=112-rise;y<112;y++)put(x,y,2,0);
  rebuild();p.x=dir>0?150:164;p.y=96;p.dir=dir;
  vy=xrem=yrem=0;refreshExpeditionContext();
 }`);
 await reset(8);
 await ledge();
 if(touch){
  assert.equal(await action.isVisible(),true);
  assert.equal(await hint.isVisible(),true);
  assert.ok(await hint.evaluate(e=>e.getBoundingClientRect().right<=innerWidth));
 }
 const physicalHash=()=>run(`JSON.stringify([p.x,p.y,vy,rngState,stackStamp,groups.map(b=>[b.id,b.vx,b.vy,b.rigid?.rest]),
  a.reduce((h,v)=>Math.imul(h^v,16777619),1),profile.world.materials])`);
 const before=await physicalHash();
 const reads=await run(`(()=>{
  const test=solidAt;let reads=0;
  try{solidAt=(x,y)=>{reads++;return test(x,y)};for(let i=0;i<20;i++)expeditionLedge();return reads/20;}
  finally{solidAt=test;}
 })()`);
 assert.ok(reads>0&&reads<=220,'bounded local terrain checks per candidate');
 assert.equal(await physicalHash(),before,'preview does not push terrain, jump, emit dust or spend material');
 await press();
 assert.deepEqual(await pos(),[150,96,true,true],'press schedules movement rather than teleporting');
 await landed();
 if(touch)return;

 // Ordinary input still walks 2/6 cells, but never scales a 7-cell face on its own.
 for(const rise of [2,6,7]){
  await reset(rise);
  await page.keyboard.down('ArrowRight');await steps(1);await page.keyboard.up('ArrowRight');
  const [x,y,on,active]=await pos();
  assert.equal(active,false);
  assert.deepEqual([x,y,on],rise<=6?[152,96-rise,true]:[150,96,true]);
 }
 await reset(8,-1);await ledge();await press();await landed([164,96]);

 for(const failure of ['tall','ceiling','hole','loose','airborne','away']){
  await reset(failure==='tall'?11:8);
  await run(`(()=>{
   if('${failure}'==='ceiling')put(153,92,2,0);
   if('${failure}'==='hole')put(162,104,0);
   if('${failure}'==='loose')put(162,104,4,-1);
   if('${failure}'==='airborne'){p.y=95;vy=.2}
   if('${failure}'==='away')p.dir=-1;
  })()`);
  assert.equal(await refresh(),'jump',failure+' is ordinary jump, never a climb');
  assert.equal(await run('expeditionLedge()'),null);
 }
 // A 6-cell step with no headroom remains a blocked walk, not a ramp.
 await reset(6);await run('put(153,92,2,0)');
 await page.keyboard.down('ArrowRight');await steps(1);await page.keyboard.up('ArrowRight');
 assert.deepEqual(await pos(),[150,96,true,false]);
 // Existing direct jump remains available even behind an outstanding climb hint.
 await reset(8);await page.keyboard.press('Space');assert.ok(await run('vy<0&&!adventure.traverse'));
 await steps(3);assert.ok((await pos())[1]<96);

 // A fixed deck and real collapsed body use precisely the same geometry,
 // but only once the rubble comes to rest on the deck under it.
 await reset();
 const rubble=await run(`(()=>{
  for(let x=157;x<167;x++){
   for(let y=105;y<112;y++)put(x,y,2,0);
   put(x,100,4,989);
  }
  rebuild();
  let moving=false,ready=false;
  for(let n=0;n<220;n++){
   sim();
   const cell=owner[157+104*W],b=groups.find(b=>b.id===cell);
   if(cell>0&&b?.rigid?.rest<6){moving=true;if(expeditionLedge())throw Error('moving fragment selected')}
   if(expeditionLedge()){ready=true;break;}
  }
  return {moving,ready};
 })()`);
 assert.deepEqual(rubble,{moving:true,ready:true});
 await ledge();await press();await landed();

 // Revalidate on the actual key event, and again throughout the motion.
 await reset(8);await ledge();await run('put(162,104,0)');
 await press();assert.deepEqual(await pos(),[150,96,true,false]);
 assert.match(await hint.textContent(),/対象が変わりました.*ジャンプ/);
 await reset(8);await ledge();await press();await steps(2);
 await run('for(let x=157;x<167;x++)for(let y=104;y<112;y++)put(x,y,0)');
 await steps(40);assert.deepEqual(await pos(),[150,96,true,false]);
 await reset(8);await ledge();await press();await steps(2);
 await run('put(153,90,2,0)');
 await steps(1);assert.deepEqual(await pos(),[150,91,false,false],'new head obstruction aborts before penetration');
 await steps(40);assert.deepEqual(await pos(),[150,96,true,false]);
 await reset(8);await ledge();await page.keyboard.down('e');await steps(2);
 await page.keyboard.down('ArrowLeft');await steps(1);await page.keyboard.up('ArrowLeft');
 assert.equal((await pos())[3],false,'reverse input cancels an active ascent');
 await steps(35);assert.equal((await pos())[1],96);
 await page.keyboard.up('e');
 await reset(8);await ledge();await press();await steps(2);
 await page.keyboard.press('Space');await steps(1);
 assert.ok(await run('!adventure.traverse&&vy<0&&adventure.airJump'),'even a quick direct jump takes priority during a climb');
 await reset(8);await ledge();await press();await steps(2);
 await page.keyboard.press('f');await steps(1);
 assert.ok(await run('!adventure.traverse&&activeSwing'),'an attack takes priority rather than following the scripted path');
 await reset(8);await ledge();await press();await steps(2);
 await page.keyboard.press('Escape');
 assert.equal(await run('gamePaused&&!adventure.traverse'),true);
 await page.keyboard.press('Escape');await steps(30);
 assert.deepEqual(await pos(),[150,96,true,false],'resuming does not revive a half-finished climb');
 await reset(8);await ledge();
 await run(`(()=>{
  const k=enemyKinds.scout;
  enemies=[{...k,id:977,kind:'scout',hp:k.hp,max:k.hp,x:138,y:96,dir:1,attackDir:1,state:'wind',timer:2,vx:0,vy:0,remX:0,remY:0}];
  playerInv=0;
 })()`);
 await press();
 assert.equal(await hint.textContent(),'防御','imminent defense takes priority even over a displayed climb');
 assert.ok(await run('adventure.parryUntil>tick&&!adventure.traverse'));

 // A real broken bench and an independently climbable ledge can
 // coexist: the FIELD-002 interaction wins, then the ledge reappears.
 await reset();
 assert.deepEqual(await run(`(()=>{
  gameShock(40,107,true);p.x=29;p.y=96;p.dir=1;vy=0;
  for(let x=36;x<43;x++)put(x,104,2,0);
  const offer=furnitureSalvagePlan(13);
  return [expeditionLedge()?.x,offer?.target.id,refreshExpeditionContext()?.kind];
 })()`),[36,'hall.bench','furniture']);
 const materialsBefore=await run('profile.world.materials');
 const recovery=await run('salvageOffer()');
 assert.match(await hint.textContent(),/待合ベンチの建材を回収/);
 await press();
 assert.deepEqual(await pos(),[29,96,true,false],'first press recovers furniture, never starts the simultaneous climb');
 assert.equal(await run("profile.world.removed.includes('hall.bench')"),true);
 assert.deepEqual(await run('profile.world.materials'),
  {wood:materialsBefore.wood+recovery.wood,metal:materialsBefore.metal+recovery.metal});
 await ledge();await press();await landed([29,96],[36,88,true,false]);

 // Place a real, saveable wood floor. Removing its underlying deck
 // breaks support and does not leave the character stuck at its old level.
 await reset(7);
 assert.equal(await run(`(()=>{
  p.x=148;p.y=89;
  for(let x=148;x<157;x++)for(let y=105;y<112;y++)put(x,y,2,0);
  if(!placeHome())return 'home';
  profile.world.materials.wood=2;
  if(!changePart(1,'floor','wood',false))return 'floor';
  for(let x=148;x<157;x++)for(let y=105;y<112;y++)put(x,y,0);
  rebuild();p.x=150;p.y=96;p.dir=1;
  for(let n=0;n<120;n++)sim();
  return !!intactBody(profile.world.parts[0]);
 })()`),true);
 await ledge();await press();await landed();
 assert.equal(await run("profile.world.materials.wood"),1);
 await run('p.x=150;p.y=96;vy=0;refreshExpeditionContext()');
 await press();await steps(2);
 assert.equal(await run('!!adventure.traverse&&persistProfile()'),true);
 await page.reload();
 assert.equal(await run("!!intactBody(profile.world.parts[0])&&!adventure.traverse&&p.x===expRoom().spawn-Math.floor(p.w/2)"),true,
  'save retains the physical floor and ordinary checkpoint spawn, not the half-finished climb');
 await run('p.x=157;p.y=88;vy=0');
 assert.deepEqual(await pos(),[157,88,true,false]);
 await run('for(let x=157;x<167;x++)for(let y=105;y<112;y++)put(x,y,0);rebuild()');
 await steps(90);
 assert.ok(await run('p.y>88 && grounded() && !adventure.traverse'),'normal fall/landing when the self-built support collapses');
}
(async()=>{
 const h=await harness(),errors=[];
 try{
  h.page.on('pageerror',e=>errors.push(e.message));
  await exercise(h.page,h.url);
  const phone=await h.browser.newPage({viewport:{width:320,height:740},hasTouch:true,isMobile:true});
  phone.on('pageerror',e=>errors.push(e.message));
  await exercise(phone,h.url,true);
  assert.deepEqual(errors,[]);
  console.log('PASS MOVE-001: keyboard/touch bounded climb, stable/unstable rubble and construction, safe release/fall, ordinary walk/jump and save');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
