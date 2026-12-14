// Run the normal melee motion on the existing simulation clock, not a direct cache API.
const strikeCache=`(()=>{
 const r=expRoom();cancelPlayerAttack();p.x=expRoomBase()+r.cache.x-16;p.y=96;p.dir=1;cool=0;
 expeditionQuickAttack();endAction('hit');
 for(let i=0;i<60&&activeSwing;i++){tick++;advanceSwing()}
 return rewardCache(r);
})()`;
const stepOnCache=`(()=>{
 gamePaused=false;const r=expRoom();
 p.x=expRoomBase()+rewardCache(r).pickupX-p.w/2;p.y=112-p.h;
 tick+=31;expeditionStep();
})()`;
module.exports={strikeCache,stepOnCache};
