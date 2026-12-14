const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
const M=require('../expedition.js');
const old=M.fresh(),legacyWidth=M.map.width*3,idx=(x,y)=>x+y*legacyWidth;
const w=old.world;
M.advanceClock(w.clock,'hall',42);
for(const r of w.clock.regions.splice(3))delete w.polity.owners[r.id];w.ecology.regions.splice(3);
w.ecology.regions[0].biomass=7;
w.terrain={version:1,width:legacyWidth,height:M.terrainHeight,
 fixed:[[idx(12,112),1,0]],loose:[[idx(928,100),4,3]],
 bodies:[{fixture:'hall.case',size:2,runs:[[idx(183,106),1,4],[idx(183,107),1,4]],feet:[idx(183,107)]}],
 damage:[[idx(183,106),2.125]],bonds:[[idx(183,106),idx(183,107),.35]]};
const parsed=M.readSave(JSON.stringify(old));
assert.ok(parsed);
assert.deepEqual(parsed.world.clock.regions.find(r=>r.id==='factory'),{id:'factory',local:0,lastLocal:0,lastObserved:0,waterAt:42,remoteWater:0});
assert.equal(parsed.world.ecology.regions[0].biomass,7);
assert.ok(parsed.world.ecology.regions.some(r=>r.id==='factory'));
assert.equal(parsed.world.polity.owners.factory,null);
const bad=structuredClone(old);bad.world.terrain.bodies[0].fixture='factory.rack';
assert.equal(M.readSave(JSON.stringify(bad)),null);
(async()=>{const h=await harness(),page=h.page,errors=[];page.on('pageerror',e=>errors.push(e.message));
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 try{
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>1});
  await page.goto(h.url+'/?scene=adventure');
  assert.equal(await run('importProfile(Expedition.readSave('+JSON.stringify(JSON.stringify(old))+'))'),true);
  const state=`(()=>{
   const i=(x,y)=>x+y*W;
   return [W,a[i(12,112)],a[i(928,100)],a[i(929,100)],a[i(0,101)],a[i(1,101)],a[i(930,100)],
    owner[i(183,106)]>0,damage[i(183,106)],gridBond(i(183,106),i(183,107)),
    groups.find(b=>b.fixture?.id==='hall.case')?.foundation,
    groups.some(b=>b.fixture?.id==='factory.rack'),a[i(930+72,80)]]
  })()`;
  const expected=[M.terrainWidth,0,3,3,3,3,0,true,2.125,.35,[183+107*M.terrainWidth],true,6];
  assert.deepEqual(await run(state),expected);
  assert.ok(M.readSave(await run('JSON.stringify(profile)')));
  const traverse=(room,x)=>run(`expEnter('${room}');p.x=expRoomBase()+${x}-p.w/2;p.y=112-p.h;expeditionInteract();adventure.room`);
  assert.equal(await traverse('workshop',285),'factory');
  assert.deepEqual(await run('[expRoom().theme,enemies.map(e=>expRoom().enemies[e.spawnIndex][2]),expAllClear()]'),['factory',['factory.east'],false]);
  await page.reload();
  assert.equal(await run('adventure.room'),'factory');
  assert.deepEqual(await run(state),expected);
  assert.equal(await traverse('factory',28),'workshop');
  assert.equal(await run("for(const name of ['hall','workshop'])adventure.states.get(name).cleared=true;expAllClear()"),true);
  assert.equal(await traverse('workshop',285),'factory');
  assert.equal(await run("adventure.states.get('factory').cleared"),false);
  assert.deepEqual(errors,[]);
  console.log('PASS MAP-003: optional round trip, extraction, checkpoint, old map width, loose runs across rows, fixture, foundation, damage, bonds, and full factory structure');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
