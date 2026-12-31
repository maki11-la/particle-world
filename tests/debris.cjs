const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness();
 try{
  await h.page.goto(h.url+'/?scene=adventure&terrain=classic&seed=10');
  const hits=await h.page.evaluate(()=>window.__test.run(`(()=>{
   gamePaused=true;
   const e=enemies[0];e.x=130;e.y=75;
   function impact(m,v,y=78,size=36){
    e.hp=100;e.debrisUntil=0;
    const cells=Array.from({length:size},(_,i)=>({x:126+i%6,y:y+Math.floor(i/6),m,slot:i}));
    const s=rigidState(cells,v,0,0);
    stepRigid(s,()=>false);
    const first=100-e.hp;
    stepRigid(s,()=>false);
    if(100-e.hp!==first)throw Error('repeated damage from same contact');
    return first;
   }
   return [impact(4,4),impact(2,4),impact(2,1),impact(2,4,60),impact(2,4,78,ExpeditionCombat.DEBRIS_HURT_CELLS-1)];
  })()`));
  assert.ok(hits[0]>0&&hits[1]>hits[0]&&hits[1]<=32);
  assert.deepEqual(hits.slice(2),[0,0,0],'slow, missed and undersized chunks do nothing');
  const crush=await h.page.evaluate(()=>window.__test.run(`(()=>{
   expeditionInit();gamePaused=true;
   const e=enemies[0];
   e.x=130;
   const xp=profile.xp;
   function fall(y,m){
    e.hp=100;e.debrisUntil=0;e.y=y;
    const cells=Array.from({length:24},(_,i)=>({x:131+i%6,y:y-6+Math.floor(i/6),m,slot:i}));
    const s=rigidState(cells,0,4,0);
    stepRigid(s,solidAt);stepRigid(s,solidAt);
    return e.hp;
   }
   const air=fall(70,2),light=fall(97,4),ground=fall(97,2);
   return {air,light,ground,rewards:adventure.drops.length,xp:profile.xp-xp,kills:battle.cleared};
  })()`));
  assert.ok(crush.air>0&&crush.air<100&&crush.light>0&&crush.light<100);
  assert.deepEqual([crush.ground,crush.rewards,crush.xp,crush.kills],[0,1,1,1]);
  console.log('PASS falling debris and single reward',crush);
  console.log('PASS debris mass, cooldown, slow and missed contacts',hits);
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
