const assert=require('node:assert/strict');
const Expedition=require('../expedition.js');
const {harness}=require('./harness.cjs');

(async()=>{
 const h=await harness(),{page}=h;
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const state=()=>run('window.verticalQAState()');
 async function sample(n){
  const stamps=await run(`Array.from({length:${n}},()=>{sim();return window.verticalQAState()})`);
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
  if(process.env.CAPTURE_PREFIX)await page.screenshot({path:process.env.CAPTURE_PREFIX+'-below.png'});
  await reach('KeyD',local('frontier8',237));
  const upper=await tick(24);
  assert.ok(upper.room==='frontier8'&&upper.grounded&&upper.foot<=84,JSON.stringify(upper));
  const highView=await viewport();
  assert.ok(highView.top===highView.target&&highView.top<lowView.top&&highView.h===lowView.h&&highView.w===lowView.w&&highView.foot<highView.h,
   'the camera goes back up to the character without resizing the game: '+JSON.stringify(highView));
  if(process.env.CAPTURE_PREFIX)await page.screenshot({path:process.env.CAPTURE_PREFIX+'-above.png'});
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
  // pagehide invokes normal game persistence, not a testing hook.
  await page.reload();
  await install();
  assert.equal((await state()).room,'frontier8');
  const restored=await terrain();
  assert.ok(holes.every(i=>!restored[i]),'all vacated new cells stay empty on reload');
  assert.deepEqual(await construction(),built,'upper construction and material balance survive reload');
  // The checkpoint lands near the room entrance; revisit the low shelf by input.
  await reach('KeyD',local('frontier8',91));
  const revisited=await tick(24);
  // A single settled fragment can raise the excavated shelf by one cell.
  // The pristine descent above still requires the entire actor below y=132.
  assert.ok(revisited.grounded&&revisited.y>=131&&revisited.foot>=147,JSON.stringify(revisited));
  const revisitCells=await terrain();
  assert.ok(holes.some(i=>!revisitCells[i]),'shelf remains altered after physically returning');
  await reach('KeyA',p=>p.room==='frontier7');
  assert.deepEqual(errors,[]);
  console.log('PASS vertical frontier ascent, descent, real attack, reload, and return', {grid:start.grid,low:lower.foot,high:upper.foot,view:[lowView.top,highView.top,lowView.w,lowView.h],holes:holes.length});
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
