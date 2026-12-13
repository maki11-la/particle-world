const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness(),errors=[];
 const run=code=>h.page.evaluate(code=>window.__test.run(code),code);
 h.page.on('pageerror',e=>errors.push(e.message));
 try{
  await h.page.goto(h.url+'/?scene=adventure');
  const unlocked=await run(`(()=>{
   gamePaused=true;
   expEnter('workshop');
   const base=expRoomBase();
   p.x=base+112;p.y=96;
   if(expNearestDoor())throw Error('closed vent is usable');
   for(const e of enemies)e.x=base+220;
   for(let i=0;i<2;i++){
    p.x=base+97;p.y=96;p.dir=1;
    expeditionQuickAttack();endAction('hit');
    for(let j=0;j<60;j++)sim();
    if(i===0&&adventure.shortcutOpen)throw Error('one hit opened vent');
   }
   return [adventure.shortcutOpen,adventure.archiveOpen,expAllClear()];
  })()`);
  assert.deepEqual(unlocked,[true,false,false]);
  await h.page.reload();
  const result=await run(`(()=>{
   gamePaused=true;
   p.x=expRoomBase()+112;p.y=96;
   const dest=expNearestDoor()?.arrival;
   expeditionInteract();
   const arrived=p.x+p.w/2;
   p.x=286;p.y=96;expeditionInteract();
   return [adventure.room,dest,arrived,battle.result,profile.runs];
  })()`);
  assert.deepEqual(result,['hall',273,273.5,'',0]);
  assert.equal(await run('expeditionInit();adventure.shortcutOpen'),false);
  assert.deepEqual(errors,[]);
  console.log('PASS vent, reload, eastern arrival, extraction gate and reset');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
