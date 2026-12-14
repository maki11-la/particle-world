const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
const M=require('../expedition.js');
const old=M.fresh(),w=old.world,width=4*M.map.width,index=(x,y)=>x+y*width;
const factoryX=3*M.map.width;
M.advanceClock(w.clock,'factory',125);
for(const r of w.clock.regions.splice(4))delete w.polity.owners[r.id];
w.ecology.regions.splice(4);
w.terrain={version:1,width,height:M.terrainHeight,fixed:[[index(factoryX+155,112),1,0]],
 loose:[[index(factoryX+156,109),1,1]],
 bodies:[{fixture:'factory.rack',size:2,runs:[[index(factoryX+180,103),1,6],[index(factoryX+180,104),1,6]],feet:[]}],
 damage:[[index(factoryX+180,103),.75]],bonds:[[index(factoryX+180,103),index(factoryX+180,104),.125]]};
const migrated=M.readSave(JSON.stringify(old));assert.ok(migrated);
assert.equal(migrated.world.clock.regions.find(r=>r.id==='factory').local,125);
assert.deepEqual(migrated.world.clock.regions.slice(4,6).map(r=>[r.id,r.waterAt]),[['lab',125],['ruin',125]]);
assert.deepEqual(migrated.world.ecology.regions.slice(4,6).map(r=>[r.id,r.biomass]),[['lab',4],['ruin',9]]);
assert.ok(M.regionalClimate('lab',0).humidity>M.regionalClimate('factory',0).humidity);
assert.ok(M.regionalClimate('ruin',0).wind>M.regionalClimate('lab',0).wind);
(async()=>{const h=await harness(),page=h.page,errors=[];page.on('pageerror',e=>errors.push(e.message));
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 try{
  await page.setViewportSize({width:390,height:844});
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>1});
  await page.goto(h.url+'/?scene=adventure');
  assert.ok(await run('importProfile(Expedition.readSave('+JSON.stringify(JSON.stringify(old))+'))'));
  const readCells=`(()=>{
   const cell=(r,x,y)=>expRoomBase(Expedition.map.allRooms.find(v=>v.id===r))+x+y*W;
   const anchor=cell('factory',180,103);
   return [a[cell('factory',155,112)],a[cell('factory',156,109)],damage[anchor],gridBond(anchor,anchor+W),
    groups.some(b=>b.fixture?.id==='factory.rack'&&b.cells.includes(anchor)),
    a[cell('lab',100,74)],a[cell('ruin',78,100)],
    groups.some(b=>b.fixture?.id==='lab.samples'),groups.some(b=>b.fixture?.id==='ruin.box')];
  })()`;
  const intact=[0,1,.75,.125,true,7,2,true,true];
  assert.deepEqual(await run(readCells),intact);
  const traverse=async(room,x)=>{
   assert.equal(await run('adventure.room'),room);
   await run(`p.x=expRoomBase()+${x}-p.w/2;p.y=112-p.h;refreshExpeditionContext()`);
   await page.keyboard.press('KeyE');
   return run('adventure.room');
  };
  await run("expEnter('factory')");
  assert.equal(await traverse('factory',273),'lab');
  assert.deepEqual(await run("[expRoom().name,enemies[0].spawnId]"),['旧環境研究所','lab.mid']);
  assert.equal(await traverse('lab',274),'ruin');
  assert.deepEqual(await run("[expRoom().name,enemies[0].spawnId]"),['崩落した旧庁舎','ruin.east']);
  await page.reload();
  assert.equal(await run('adventure.room'),'ruin');
  assert.deepEqual(await run(readCells),intact);
  assert.ok(M.readSave(await run('JSON.stringify(profile)')));
  assert.equal(await traverse('ruin',31),'lab');
  assert.equal(await traverse('lab',29),'factory');
  assert.equal(await traverse('factory',28),'workshop');
  await run("for(const r of Expedition.map.rooms){expEnter(r.id);for(const e of enemies)defeatEnemy(e);expeditionStep()}");
  assert.equal(await run('expAllClear()'),true);
  assert.equal(await run("adventure.states.get('lab').cleared || adventure.states.get('ruin').cleared"),false);
  assert.deepEqual(errors,[]);
  console.log('PASS MAP-013: distinct physical lab/ruins, mobile-width keyboard round trip, optional combat, 4-region terrain/clock/ecology migration and checkpoint');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
