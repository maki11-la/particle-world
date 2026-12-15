const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
const Expedition=require('../expedition.js');

const primary='particle-world-expedition-v1';
const view={width:390,height:844};
const frozen=page=>page.addInitScript(()=>{
 window.requestAnimationFrame=()=>0;Math.random=()=>.4;
 // The test manually advances simulation ticks. Keep boot terrain and the
 // per-tick group-work budget fixed, independently of machine scheduling.
 crypto.getRandomValues=value=>(value.fill(123456789),value);
 let clockReads=0;
 Object.defineProperty(performance,'now',{configurable:true,value:()=>++clockReads*.1});
});
function controls(page){
 const run=s=>page.evaluate(s=>window.__test.run(s),s);
 const press=code=>page.keyboard.press(code);
 const install=()=>run(`window.underState=()=>({room:adventure.room,x:p.x,y:p.y,foot:p.y+p.h,on:grounded(),
  intersects:rectOccupied(p.x,p.y),vy,context:shownContext?.kind,blocked});`);
 const pos=()=>run('underState()');
 const frames=n=>run(`Array.from({length:${n}},()=>{sim();return underState()})`);
 const walk=async(code,n)=>{
  await page.keyboard.down(code);
  try{return await frames(n)}
  finally{await page.keyboard.up(code)}
 };
 const terrain=()=>run(`Array.from({length:20},(_,j)=>Array.from({length:42},(_,k)=>{
  const i=284+k+(112+j)*W;
  return [a[i],Math.sign(owner[i])];
 }))`);
 const saved=()=>run('Expedition.readSave(localStorage.getItem(saveKey))');
 return {run,press,install,pos,frames,walk,terrain,saved};
}
function safe(path){
 assert.ok(path.every(s=>!s.intersects),JSON.stringify(path.filter(s=>s.intersects)));
}
function transition(path,from,to){
 const i=path.findIndex(s=>s.room===to);
 assert.ok(i>0,JSON.stringify(path));
 const a=path[i-1],b=path[i];
 assert.equal(a.room,from);
 assert.ok(a.y>=113&&b.y===a.y&&Math.abs(a.x-b.x)<=3&&b.on,JSON.stringify([a,b]));
 return b;
}
const mouth=`(()=>{
 for(let x=286;x<=290;x++)if(Array.from({length:7},(_,k)=>Array.from({length:16},(_,y)=>
  !solidAt(x+k,112+y)).every(Boolean)).every(Boolean))return true;
 return false;
})()`;

async function digAndCross(page,url){
 const c=controls(page);
 await frozen(page);
 await page.goto(url+'/?scene=adventure');
 await c.install();
 assert.deepEqual([(await c.pos()).x,(await c.pos()).y], [25,96],'start at the unmodified real entrance');
 const initial=await c.saved();
 assert.deepEqual([initial.world.terrain.version,initial.world.terrain.width,initial.world.terrain.height],[1,require('../expedition.js').terrainWidth,require('../expedition.js').terrainHeight],
  'first boot durably saves the new fixed terrain without a new save format');
 assert.deepEqual(await c.run(`[
  Array.from({length:11},(_,i)=>get(286+i,112)),
  [get(310,112),get(310,114),get(310,130),get(310,131)],
  [get(301,91),get(317,91),get(280,112)]
 ]`),[[1,1,1,1,1,0,0,0,0,0,0],[2,0,0,2],[6,6,2]]);
 assert.equal(await c.run(mouth),false,'the narrow vent is not an open entrance');
 // Isolate the field route from the combat random walk; preserve actor IDs,
 // real HP, inventory, progression and checkpoint. No player coordinate or
 // ground editing shortcut is used. The normal seeded combat run is separate.
 await c.run("for(const e of enemies){e.state='recover';e.timer=9999}");
 safe(await c.walk('KeyD',129));
 assert.deepEqual([(await c.pos()).x,(await c.pos()).y,(await c.pos()).on],[271,96,true]);
 await c.frames(16);
 assert.match(await page.locator('#objective').textContent(),/土の縁を攻撃/);

 // Use the same starter gunblade and the existing aim/attack the player has.
 for(let i=0;i<12;i++)await c.press('KeyX');
 assert.equal(await c.run('Math.round(gunbladeAim()*180/Math.PI)'),60);
 await c.press('KeyG');
 safe(await c.frames(40));
 assert.equal(await c.run(mouth),true,'the combat solver actually removed the obstructing soil');
 const hatchAfter=await c.run("Array.from({length:5},(_,i)=>get(286+i,112))");
 assert.ok(hatchAfter.every(m=>m===0),'dirt is visibly gone, not just a passage flag');
 assert.equal((await c.saved()).checkpoint.room,'hall');

 // The seven-cell body fits through an actual hole; release right while it falls.
 const entry=await c.walk('KeyD',11);safe(entry);
 assert.ok(entry.some(s=>s.room==='hall'&&s.y>96&&!s.on));
 const descent=await c.frames(24);safe(descent);
 const floor=await c.pos();
 assert.ok(floor.x>=286&&floor.x<=289&&floor.foot>=128&&floor.on,JSON.stringify(floor));
 assert.equal(await c.run('expeditionContextAction()?.kind==="exit"'),false,'the normal extraction above cannot be activated through the ground');
 assert.match(await page.locator('#objective').textContent(),/開口部でジャンプ/);

 // Same physical boundary enforces existing workshop visitor law, even below ground.
 await c.run('profile.world.polity.relation=-30');
 assert.deepEqual(await c.run("[visitorLaw('workshop','enter'),visitorLaw('hall','enter')]"),[false,true]);
 const blocked=await c.walk('KeyD',18);safe(blocked);
 assert.equal(blocked.at(-1).x,303);assert.equal(blocked.at(-1).room,'hall');
 assert.equal(blocked.at(-1).blocked,'立入制限');
 assert.equal((await c.saved()).checkpoint.rooms.length,1);

 await c.run('profile.world.polity.relation=24');
 // Observe an actual write attempt at the physical boundary. A failure
 // preserves the previous primary; it does not re-generate or act as a portal.
 const lastGood=await page.evaluate(key=>localStorage.getItem(key),primary);
 await c.run(`window.savedUnderpoints=[];window.realUnderWrite=Storage.prototype.setItem;
  Storage.prototype.setItem=function(key,value){
   if(key===saveKey){savedUnderpoints.push(JSON.parse(value).checkpoint.room);throw Error('test storage failure')}
   return realUnderWrite.call(this,key,value);
  };`);
 const fail=[await c.pos(),...await c.walk('KeyD',14)];safe(fail);
 const workshop=transition(fail,'hall','workshop');
 assert.equal(await page.evaluate(key=>localStorage.getItem(key),primary),lastGood);
 assert.equal(await c.run('saveWarning'),true);
 assert.deepEqual(await c.run('savedUnderpoints'),['workshop']);
 assert.equal(await c.run(mouth),true,'storage failure cannot un-dig live physics');
 await c.run('Storage.prototype.setItem=realUnderWrite;delete window.realUnderWrite');
 await c.frames(16);
 assert.ok(workshop.x>=310&&workshop.x<=312);

 // Hall has its existing safe-retreat rule. Return by walking, then jumping
 // physically through the same opening, with no input door or teleported Y.
 const west=await c.walk('KeyA',15);safe(west);
 transition(west,'workshop','hall');
 const shaft=await c.pos();
 assert.ok(shaft.x>=286&&shaft.x<=290&&shaft.y>=113&&shaft.on,JSON.stringify(shaft));
 assert.equal(await c.run(mouth),true);
 assert.equal((await c.pos()).context,'jump');
 await page.locator('#journeyAction').tap();
 const rise=await c.frames(11);safe(rise);
 assert.ok(rise.some(s=>s.x===shaft.x&&s.foot<112&&s.vy<0));
 const leave=await c.walk('KeyA',12);safe(leave);
 assert.ok(leave.at(-1).x<280&&leave.at(-1).foot===112&&leave.at(-1).on);
 const closed=await c.saved();
 assert.equal(closed.checkpoint.room,'hall');
 assert.equal(await c.run('saveWarning'),false);
 assert.deepEqual([closed.xp,closed.shards,closed.runs,closed.inventory],[initial.xp,initial.shards,initial.runs,initial.inventory]);
 assert.deepEqual(closed.checkpoint.rooms.map(r=>r.hp),[[34,30],[43,64,47]]);
 const exitedTerrain=await c.terrain();
 // Debris can still settle between the crossing save and the surface.
 // The normal pagehide write must match the live terrain at departure.
 const surfaceSnapshot=await c.run('captureTerrain(profile.world.removed,true)');
 await page.reload();await c.install();
 assert.deepEqual([(await c.pos()).room,(await c.pos()).x,(await c.pos()).y],['hall',25,96],
  'resume retains the established safe room entrance instead of an underground spawn');
 assert.deepEqual(await c.terrain(),exitedTerrain,'excavation and real rubble survive restart without new regeneration');
 assert.equal(await c.run(mouth),true);
 assert.deepEqual((await c.saved()).world.terrain,surfaceSnapshot);
}

async function legacySave(page,url){
 const c=controls(page);
 const old=Expedition.fresh();
 const home={room:'hall',x:286,y:96},part={side:1,kind:'floor',material:'wood'};
 const keepsake={id:'old-underpass-keepsake',base:'charm',rarity:0,level:1,affixes:[]};
 Object.assign(old.world,{home,parts:[part],storage:[keepsake],materials:{wood:2,metal:3}});
 old.checkpoint={room:'hall',hp:79,rooms:[{id:'hall',hp:[0,0],drops:[],wall:[]}]};
 assert.ok(Expedition.readSave(JSON.stringify(old)));
 await frozen(page);
 await page.addInitScript(({primary,old})=>{
  if(!sessionStorage.getItem('seed-original-underpass')){
   sessionStorage.setItem('seed-original-underpass','1');
   localStorage.setItem(primary,JSON.stringify(old));
  }
 },{primary,old});
 await page.goto(url+'/?scene=adventure');await c.install();
 assert.equal((await c.saved()).world.terrain,null,'an older compact save leaves the entire station floor untouched');
 const ownership=()=>c.run(`[profile.world.home,profile.world.parts,profile.world.storage,profile.world.materials,
  Array.from(intactBody(profile.world.parts[0]).cells).map(i=>a[i])]`);
 const owned=await ownership();
 assert.deepEqual(owned,[home,[part],[keepsake],{wood:2,metal:3},Array(10).fill(4)]);
 const limits=()=>c.run(`[adventure.stationUnderpass,get(286,112),get(310,114),get(310,130),get(310,131),get(290,125),
  cellDamage(300+122*W),battle.hp]`);
 assert.deepEqual(await limits(),[false,2,2,2,2,2,0,79]);

 // Fabricate only a legacy save fixture, not an excavation in the live
 // route. Original v1 delta, near the new candidate, alongside a private floor.
 const legacy=await c.run(`(()=>{
  const fixture=Expedition.readSave(localStorage.getItem(saveKey));
  const terrain=captureTerrain(),hole=290+125*W;
  terrain.fixed.push([hole,1,0]);terrain.fixed.sort((a,b)=>a[0]-b[0]);
  terrain.damage.push([300+122*W,.5]);terrain.damage.sort((a,b)=>a[0]-b[0]);
  fixture.world.terrain=terrain;
  return fixture;
 })()`);
 assert.ok(Expedition.readSave(JSON.stringify(legacy)));
 await page.evaluate(({primary,legacy})=>{
  // Prevent the outgoing pagehide save from replacing the injected old fixture.
  window.__test.run("window.removeEventListener('pagehide',persistProfile);persistProfile=()=>false;");
  localStorage.setItem(primary,JSON.stringify(legacy));
 },{primary,legacy});
 await page.reload();await c.install();
 assert.deepEqual(await ownership(),owned);
 assert.deepEqual(await limits(),[false,2,2,2,2,0,.5,79]);
 const saved=await c.saved();
 assert.deepEqual(saved.world.terrain,legacy.world.terrain);
}

(async()=>{
 const h=await harness(),errors=[];
 try{
  const phone=await h.browser.newPage({viewport:view,hasTouch:true,isMobile:true});
  phone.on('pageerror',e=>errors.push(e.message));
  await digAndCross(phone,h.url);
  h.page.on('pageerror',e=>errors.push(e.message));
  await legacySave(h.page,h.url);
  assert.deepEqual(errors,[]);
  console.log('PASS continuous station underpass: original game input digs, falls, crosses both ways under law, and jumps back to 1F; terrain writes and legacy builds remain intact');
 }finally{await h.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
