const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
const M=require('../expedition.js');
const layouts=new Set();
for(let seed=0;seed<2048;seed++){
 const course=M.generateTrialCourse(seed);
 assert.equal(M.validateTrialCourse(course),true);
 assert.deepEqual(M.generateTrialCourse(seed),course);
 layouts.add(JSON.stringify(course));
}
assert.ok(layouts.size>2000);
for(const bad of [[null],[[32,106,8,6,6]],[[74,103,12,9,6]],[[260,107,8,5,6]],[[75,106,8,6,6],[88,105,8,7,2]]]){
 assert.equal(M.validateTrialCourse(bad),false);
}
const trial=M.map.allRooms.find(r=>r.id==='trial');
assert.deepEqual(trial.upperDeck.flat(),M.generateTrialCourse(M.trialSeed));
assert.equal(M.map.rooms.includes(trial),false);
(async()=>{const h=await harness(),page=h.page,errors=[];page.on('pageerror',e=>errors.push(e.message));
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 try{
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>1});
  await page.goto(h.url+'/?scene=adventure');
  const traversals=[];
  for(const seed of [M.trialSeed,0,23,2026]){
   if(seed!==M.trialSeed)await run("profile.world.terrain=null;Expedition.map.allRooms.find(r=>r.id==='trial').upperDeck=Expedition.generateTrialCourse("+seed+").map(rect=>[rect]);expeditionInit()");
   await run("expEnter('ruin');p.x=expRoomBase()+264;p.y=96");
   await page.keyboard.press('KeyE');
   assert.equal(await run('adventure.room'),'trial');
   const course=await run(`(()=>{
    const room=expRoom(),base=expRoomBase(),cells=room.upperDeck.flat();
    const generated=cells.every(([x,y,,,m])=>a[base+x+y*W]===m&&owner[base+x+y*W]>0);
    let jumps=0,elapsed=0;
    for(;elapsed<360&&p.x+p.w/2-base<276;elapsed++){
     const x=p.x-base,front=x+p.w;
     const upcoming=cells.find(([left,,w])=>left+w>front&&left-front<11);
     if(upcoming&&grounded()&&x<upcoming[0]){expeditionJump();jumps++;}
     keys.right=true;sim();
    }
    keys.right=false;
    for(let n=0;n<18&&!grounded();n++)sim();
    return {generated,jumps,elapsed,position:p.x+p.w/2-base,door:expNearestDoor()?.label};
   })()`);
   assert.ok(course.generated);
   assert.ok(course.jumps>=2);
   assert.ok(course.position>=270&&course.position<=294,JSON.stringify(course));
   assert.equal(course.door,'試験線の戻り口');
   await page.keyboard.press('KeyE');
   assert.equal(await run('adventure.room'),'ruin');
   assert.equal(await run('expAllClear()'),false,'not a shortcut past mandatory extraction');
   traversals.push({seed,jumps:course.jumps,elapsed:course.elapsed});
  }
  assert.deepEqual(errors,[]);
  console.log('PASS MAP-001: 2048 deterministic valid courses, rejected impossible jumps, four live physics traversals and returns',JSON.stringify(traversals));
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
