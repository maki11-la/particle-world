const assert=require('node:assert/strict');
const Expedition=require('../expedition.js');
const {harness}=require('./harness.cjs');

(async()=>{
 const h=await harness(),{page}=h;
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const state=()=>run('window.verticalQAState()');
 const raw=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('particle-world-expedition-v1')));
 const r='frontier8',viewDepth=132;

 async function sample(n){
  const stamps=await run(`(()=>{
   // This fixture advances gameplay by explicit ticks. Make the solver's
   // time budget deterministic too, so parallel browser load cannot change
   // which debris moves first. Native frame timings are measured separately.
   const nativeNow=performance.now;
   let now=0;
   performance.now=()=>now+=.1;
   try{return Array.from({length:${n}},()=>{sim();return window.verticalQAState()});}
   finally{performance.now=nativeNow;}
  })()`);
  assert.ok(stamps.every(p=>!p.intersects),JSON.stringify(stamps.filter(p=>p.intersects).slice(0,4)));
  assert.ok(stamps.every(p=>!p.result),JSON.stringify(stamps.at(-1)));
  return stamps;
 }
 const tick=async n=>(await sample(n)).at(-1);
 const press=k=>page.keyboard.press(k);
 async function move(k,n){
  await page.keyboard.down(k);
  try{return await tick(n)}finally{await page.keyboard.up(k)}
 }
 async function reach(k,condition){
  let pos=await state(),stuck=0;
  for(let i=0;i<165;i++){
   if(condition(pos))return pos;
   const last=pos;
   pos=await move(k,3);
   stuck=pos.x===last.x?stuck+1:0;
   if(stuck>3){await press('Space');pos=await move(k,16);stuck=0;}
  }
  assert.fail('Unable to reach destination via '+k+': '+JSON.stringify(pos));
 }
 // Dashes and the normal double-jump suffice for the old slopes either
 // way; this driver never edits position or collision geometry.
 async function cross(room,dir){
  const toward=dir>0?'KeyD':'KeyA',away=dir>0?'KeyA':'KeyD';
  let cur=await state(),stuck=0;
  for(let i=0;i<220;i++){
   if(cur.room===room)return cur;
   const prev=cur;cur=await move(toward,8);
   stuck=prev.x===cur.x?stuck+1:0;
   if(stuck<2)continue;
   await move(away,14);cur=await tick(25);
   if(cur.grounded){await press('Space');await tick(10);await press('Space');cur=await move(toward,36)}
   else{await press('Space');cur=await move(toward,20)}
   stuck=0;
  }
  assert.fail('No ordinary crossing into '+room+': '+JSON.stringify(cur));
 }
 const local=(room,x)=>p=>p.room===room&&(p.x-p.base>=x);
 const left=(room,x)=>p=>p.room===room&&(p.x-p.base<=x);
 const fixture=Expedition.fresh();
 fixture.world.materials={wood:3,metal:0};
 fixture.checkpoint={room:'frontier7',hp:100,archiveOpen:true,rooms:[{id:'frontier7',hp:[],wall:[],drops:[]}]};
 assert.ok(Expedition.readSave(JSON.stringify(fixture)));
 try{
  await page.setViewportSize({width:390,height:844});
  await page.addInitScript(fixture=>{
   Math.random=()=>.4;
   window.requestAnimationFrame=()=>0;
   const key='particle-world-expedition-v1';
   if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(fixture));
  },fixture);
  await page.goto(h.url+'/?scene=adventure');
  async function install(){
   await run(`window.verticalQAState=()=>({room:adventure.room,x:p.x,y:p.y,base:expRoomBase(),foot:p.y+p.h,
     grounded:grounded(),intersects:rectOccupied(p.x,p.y),blocked,result:battle.result,grid:[W,H]})`);
  }
  await install();
  const start=await state();
  assert.equal(start.room,'frontier7');
  assert.ok(start.grid[1]>132,'runtime grid extends below the original world');
  const surface=await reach('KeyD',local('frontier8',8));
  assert.ok(surface.foot<=113,'the boundary opens at the original surface level');
  await reach('KeyD',local('frontier8',90));
  const lower=await tick(24);
  assert.equal(lower.room,'frontier8');
  assert.ok(lower.grounded&&lower.y>=132&&lower.foot>=148,JSON.stringify(lower));
  const button=name=>page.getByRole('button',{name,exact:true});
  await page.locator('#packOpen').click();
  assert.ok(await button('ここに設置').isDisabled(),'the deep shelf does not accept an unsavable flag');
  await press('Escape');
  const viewport=()=>run(`(()=>{for(let i=0;i<40;i++)drawWithCamera(1,1000/60);return {
    top:expViewYPixel,target:Math.round(expViewYTarget()),w:c.width,h:c.height,px:p.x-expViewPixel,py:p.y-expViewYPixel,foot:p.y+p.h-expViewYPixel};})()`);
  const lowView=await viewport();
  assert.ok(lowView.top>0&&lowView.px>=0&&lowView.px<lowView.w&&lowView.py>=0&&lowView.foot<lowView.h,
   'the actual rendered camera contains the whole underground player: '+JSON.stringify(lowView));
  function readLowerPixels(){
   return run(`(()=>{
    for(let j=0;j<40;j++)drawWithCamera(1,1000/60);
    const wx=expRoomBase(Expedition.frontierRooms[8])+83;
    return [138,155].map(y=>({wx,y,x:wx-expViewPixel,sy:y-expViewYPixel,
      material:get(wx,y),rgba:[...g.getImageData(wx-expViewPixel,y-expViewYPixel,1,1).data]}));
   })()`);
  }
  function requireLowerPixels(pix){
   assert.deepEqual(pix.map(q=>q.material),[0,2],JSON.stringify(pix));
   assert.ok(pix.every(q=>q.y>=viewDepth&&q.sy>=0&&q.sy<132&&q.x>=0&&q.x<264),JSON.stringify(pix));
   assert.ok(pix.every(q=>q.rgba[3]===255));
   assert.notDeepEqual(pix[0].rgba,pix[1].rgba,'actual canvas distinguishes low air and solid rock');
  }
  const lowPixels=await readLowerPixels();requireLowerPixels(lowPixels);
  await reach('KeyD',local('frontier8',237));
  const upper=await tick(24);
  assert.ok(upper.room==='frontier8'&&upper.grounded&&upper.foot<=84,JSON.stringify(upper));
  const highView=await viewport();
  assert.ok(highView.top===highView.target&&highView.top<lowView.top&&highView.h===lowView.h&&highView.w===lowView.w&&highView.foot<highView.h,
   'the camera goes back up to the character without resizing the game: '+JSON.stringify(highView));
  await page.locator('#packOpen').click();
  assert.ok(await button('ここに設置').isEnabled(),'the upper terrace accepts an ordinary flag');
  await button('ここに設置').click();
  await button('床を設置（木材 1）').click({timeout:3000});
  await press('Escape');
  const construction=()=>run(`({home:profile.world.home,stock:profile.world.materials.wood,
    parts:profile.world.parts.map(part=>[part.kind,!!intactBody(part)])})`);
  const built=await construction();
  assert.equal(built.home.room,'frontier8');
  assert.equal(built.home.y+16,82);
  assert.equal(built.stock,2);
  assert.deepEqual(built.parts,[['floor',true]]);
  await reach('KeyA',left('frontier8',105));
  const lowerReturn=await tick(24);
  assert.ok(lowerReturn.grounded&&lowerReturn.y>=132,JSON.stringify(lowerReturn));
  const terrain=()=>run(`(()=>{const base=expRoomBase(Expedition.frontierRooms.find(room=>room.id==='frontier8'));
    return Array.from({length:90*10},(_,i)=>get(base+62+i%90,145+Math.floor(i/90)));
   })()`);
  const before=await terrain();
  await tick(44);
  assert.deepEqual(await terrain(),before,'the same new ground stays put without attacking');
  assert.ok(before.some(m=>m), 'physical cells exist below original terrain height');
  for(let i=0;i<12;i++)await press('KeyX');
  assert.equal(await run('Math.round(gunbladeAim()*180/Math.PI)'),60);
  await press('KeyG');await tick(50);
  assert.ok(await run("bulletMarks.some(m=>m.y>=132&&m.room==='frontier8')"),'attack physically contacted new lower terrain');
  // The shot scratches the shelf; the standard melee attack can lift soil.
  await press('KeyF');await tick(45);
  const after=await terrain(),holes=before.flatMap((m,i)=>m&&!after[i]?[i]:[]);
  assert.ok(holes.length>0,'actual downward attack vacates new deep terrain cells');
  const backing=()=>run('terrainBacking()');
  const bankPair=t=>{
   assert.equal(t.banks.length,2);
   return [[0,4650],[4650,4960]].map(([x0,x1])=>{const b=t.banks.find(o=>o.x0===x0);
    assert.deepEqual([b.x0,b.x1,b.y0,b.y1],[x0,x1,viewDepth,Expedition.terrainHeight]);return b;
   });
  };
  const principal=await backing();
  assert.notEqual(principal.mode,'dense');
  const full=Expedition.map.width*(Expedition.terrainHeight-viewDepth)*5;
  const [westernLower,miningLower]=bankPair(principal);
  assert.ok(!westernLower.resident&&miningLower.resident&&miningLower.bytes===full,JSON.stringify(principal));
  const oldWestRead=()=>run(`({
   lowMaterial:cellMaterial(2170+132*W),lowOwner:cellOwner(2170+132*W),
   surfaceMaterial:cellMaterial(2170+112*W),surfaceOwner:cellOwner(2170+112*W)
  })`);
  const oldWest=await oldWestRead();
  assert.deepEqual(oldWest,{lowMaterial:2,lowOwner:0,surfaceMaterial:2,surfaceOwner:0});
  assert.deepEqual(await backing(),principal,'cold western substrate reads do not inflate arrays');
  function parked(report,mineResident){
   const [old,mine]=bankPair(report);
   assert.ok(!old.resident&&old.bytes===westernLower.bytes,JSON.stringify(report));
   assert.equal(mine.resident,mineResident,JSON.stringify(report));
   assert.ok(mineResident?mine.bytes===full:mine.bytes<full,JSON.stringify(report));
  }
  // The impact and construction are complete before any unload. Walk
  // across the real boundaries until the mine block retires. Western
  // substrate already stays packed below the old playable height.
  await cross('frontier7',-1);
  await cross('frontier6',-1);
  const middle=await backing();parked(middle,false);
  await cross('frontier5',-1);await tick(24);
  const cold=await backing();parked(cold,false);
  assert.ok(cold.bytes<=middle.bytes&&middle.bytes<principal.bytes);
  assert.ok(bankPair(cold)[1].evictions>miningLower.evictions);
  assert.deepEqual(await oldWestRead(),oldWest);
  assert.deepEqual(await construction(),built,'above-cutoff floor stays valid while the deep bank is cold');
  const coldTerrain=await terrain();
  const stableHoles=holes.filter(i=>!coldTerrain[i]);
  assert.ok(stableHoles.length>0,'some actual excavations remain once loose debris settled');
  assert.deepEqual(await backing(),cold,'reading archived material must not inflate arrays');
  const worldBefore=await raw();
  assert.deepEqual([worldBefore.world.terrain.version,worldBefore.world.terrain.width,worldBefore.world.terrain.height],[1,4960,164]);
  assert.ok(!Object.hasOwn(worldBefore.world.terrain,'banks'));
  await page.reload();await install();
  assert.equal((await state()).room,'frontier5');
  const coldBoot=await backing();parked(coldBoot,false);
  const restored=await terrain();
  assert.ok(stableHoles.every(i=>!restored[i]),'pagehide saves actual deep excavations while its lower bank is cold');
  assert.deepEqual(await construction(),built);
  assert.deepEqual(await backing(),coldBoot);
  await cross('frontier6',1);
  parked(await backing(),false);
  await cross('frontier7',1);
  await cross(r,1);
  // Use an intact part of the shelf. The original standing point can
  // be raised by the same loose soil the attack produced.
  const revisited=await reach('KeyD',p=>p.room===r&&p.grounded&&p.y>=viewDepth);
  assert.ok(revisited.x-revisited.base<=132&&revisited.foot>=148,JSON.stringify(revisited));
  const afterBank=await backing();parked(afterBank,true);
  assert.ok(bankPair(afterBank)[1].loads>bankPair(coldBoot)[1].loads);
  assert.deepEqual(await oldWestRead(),oldWest);
  const revisitCells=await terrain();
  assert.ok(stableHoles.some(i=>!revisitCells[i]),'the deep shelf is still excavated after physically returning');
  assert.deepEqual(await construction(),built);
  const resumePixels=await readLowerPixels();requireLowerPixels(resumePixels);
  for(let k=0;k<2;k++)assert.ok(resumePixels[k].rgba.every((v,j)=>Math.abs(v-lowPixels[k].rgba[j])<=8),
   JSON.stringify({lowPixels,resumePixels}));
  assert.deepEqual(errors,[]);
  console.log('PASS deep banks: dig, build and cross; mine retires, reloads cold, returns and renders',
   {grid:start.grid,low:lower.foot,high:upper.foot,view:[lowView.top,highView.top,lowView.w,lowView.h],holes:holes.length,stable:stableHoles.length,
    bytes:[principal,middle,cold,coldBoot,afterBank].map(t=>[t.bytes,...bankPair(t).map(b=>b.bytes)]),built,lowPixels,resumePixels});
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
