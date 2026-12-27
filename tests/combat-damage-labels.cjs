const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');

function checkLabels(labels){
 for(const [i,a] of labels.entries()){
  assert.ok(a.left>=0&&a.right<=264&&a.top>=24&&a.bottom<=132,'text and outline fit the playfield');
  for(const b of labels.slice(0,i)){
   assert.ok(a.right<=b.left||b.right<=a.left||a.bottom<=b.top||b.bottom<=a.top,
    'overlapping damage labels: '+JSON.stringify([a,b]));
  }
 }
}
(async()=>{
 const h=await harness(),page=h.page,errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 try{
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>1});
  await page.setViewportSize({width:390,height:844});
  await page.goto(h.url+'/?scene=adventure&terrain=classic&seed=10');
  // Capture actual text metrics at draw time, including one pixel of outline per side.
  await run(`window.captureDamage=()=>{
   const labels=[],fill=g.fillText;
   g.fillText=function(text,x,y){
    const m=g.measureText(text);
    if(/^(CRIT )?[0-9]+$/.test(text))labels.push({text,color:g.fillStyle,alpha:g.globalAlpha,left:x-m.actualBoundingBoxLeft-1,
     right:x+m.actualBoundingBoxRight+1,top:y-m.actualBoundingBoxAscent-1,bottom:y+m.actualBoundingBoxDescent+1});
    fill.call(this,text,x,y);
   };
   try{drawBattleOverlay()}finally{g.fillText=fill}
   return labels;
  };true`);
  const fire=await run(`(()=>{
   const room=expRoom();
   const e=enemies[0],hp=e.hp;cam=e.x-64;
   tick=12;e.burnUntil=48;expeditionStep();const labels=captureDamage(),loss=hp-e.hp;
   expEnter(Expedition.frontierRooms.find(r=>r.id!==room.id).id);
   return {loss,labels,remaining:damageLabels.length};
  })()`);
  assert.equal(fire.loss,5);
  assert.equal(fire.labels[0].color,'#ffc27b');
  assert.equal(fire.remaining,0,'room change clears all hits');
  const hits=await run(`(()=>{
   expeditionInit();cam=0;const e=enemies[0];Object.assign(e,enemyKinds.scout,{kind:'scout',x:100,y:90,max:300,hp:300});for(let x=90;x<125;x++)for(let y=70;y<112;y++)put(x,y,0);rebuild();
   for(let i=0;i<8;i++){
    // Label stacking uses unbroken hits; posture/break has its own regression suite.
    e.posture=0;e.postureBreakUntil=0;
    const q={x:e.x+4,y:e.y+4,speed:1.25};
    hitEnemy({v:{kind:'bullet',actorPower:10+i},dir:1,origin:q},e,q);
    combatStep();
   }
   const hp=e.hp,labels=captureDamage(),life=damageLabels.map(d=>d.t);
   p.x=e.x;hurtPlayer(e);const playerHP=battle.hp;
   const other={...e,id:e.id+1,x:e.x+1};actorImpactDamage(other,9);
   addDamageLabel(other.id,{x:e.x+5,y:e.y-5,n:231,t:38,critical:true,color:'#fff3b5'});
   const state=JSON.stringify(damageLabels),mixed=captureDamage(),again=captureDamage();
   return {hp,labels,life,playerHP,other:other.hp,mixed,again,unchanged:state===JSON.stringify(damageLabels)};
  })()`);
  assert.equal(hits.hp,192,'all eight hits deal damage even when older text is displaced');
  assert.deepEqual(hits.life,[34,35,36,37]);
  assert.deepEqual(hits.labels.map(d=>d.text),['17','16','15','14']);
  checkLabels(hits.labels);
  assert.equal(hits.playerHP,88);
  assert.equal(hits.other,183);
  assert.ok(hits.unchanged);assert.deepEqual(hits.mixed,hits.again);
  checkLabels(hits.mixed);
  for(const [text,color] of [['CRIT 231','#fff3b5'],['12','#ff9a85'],['17','#ffdf82'],['9','#ffcc9b']]){
   assert.ok(hits.mixed.some(d=>d.color===color&&d.text===text),text+' visible alongside other hits');
  }
  const high=await run(`(()=>{
   damageLabels=[];feelNotice('PARRY COUNTER');
   addDamageLabel(1,{x:V/2,y:30,n:33,t:20,color:'#ffdf82'});
   const labels=captureDamage();feel.notices=[];return labels;
  })()`);
  assert.equal(high.length,1);assert.ok(high[0].top>34,'high hit stays clear of the notice');
  const stress=await run(`(()=>{
   damageLabels=[];cam=100;
   for(let id=0;id<100;id++)addDamageLabel(id,{x:id%2?100:363,y:32,n:id,t:12,critical:true,color:'#fff3b5'});
   const count=damageLabels.length,edges=captureDamage();
   cam=364;const hidden=captureDamage();cam=100;
   for(let i=0;i<6;i++)combatStep();const faded=captureDamage();
   for(let i=0;i<6;i++)combatStep();const expired=damageLabels.length;
   actorImpactDamage(enemies[0],1);expEnter(Expedition.frontierRooms.find(r=>r.id!==adventure.room).id);
   return {count,edges,hidden,faded,expired,reset:damageLabels.length};
  })()`);
  assert.equal(stress.count,24);
  checkLabels(stress.edges);
  for(const n of [98,99])assert.ok(stress.edges.some(d=>d.text==='CRIT '+n));
  assert.deepEqual(stress.hidden,[]);
  assert.ok(stress.faded.length&&stress.faded.every(d=>d.alpha===.5));
  assert.equal(stress.expired,0);assert.equal(stress.reset,0);
  assert.deepEqual(errors,[]);
  console.log('CBT-012: clustered hits, player, impact, burn, critical, crowd bounds, fade and scene reset OK');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
