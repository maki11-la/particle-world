const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness();
 try{
  await h.page.goto(h.url+'/?scene=adventure');
  const hits=await h.page.evaluate(()=>window.__test.run(`(()=>{
   gamePaused=true;
   const e=enemies[0];e.x=130;e.y=75;
   function impact(m,v,y=78){
    e.hp=100;e.debrisUntil=0;
    const cells=Array.from({length:9},(_,i)=>({x:126+i%3,y:y+Math.floor(i/3),m,slot:i}));
    const s=rigidState(cells,v,0,0);
    stepRigid(s,()=>false);
    const first=100-e.hp;
    stepRigid(s,()=>false);
    if(100-e.hp!==first)throw Error('repeated damage from same contact');
    return first;
   }
   return [impact(4,4),impact(2,4),impact(2,1),impact(2,4,60)];
  })()`));
  assert.ok(hits[0]>0&&hits[1]>hits[0]&&hits[1]<=32);
  assert.deepEqual(hits.slice(2),[0,0]);
  console.log('PASS debris mass, cooldown, slow and missed contacts',hits);
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
