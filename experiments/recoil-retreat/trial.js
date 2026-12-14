// Inserted only into the sandbox preview at the #90 boot marker.
function setupRetreatTrial(mode,test,motion,other){
 'use strict';
 const contact=applySweptContact,drawEffects=drawExpeditionEffects;
 const mount=mode==='stock'?'supported':mode,enabled=mode!=='stock';
 let start,face,boss,pinCells=[],panelCells=[],firstSteel=null,braced=null;
 const status=document.createElement('output');
 status.setAttribute('aria-live','polite');
 c.before(status);
 status.value=mount==='loose'?'留め具が外れた板。':mount==='wall'?'連続した土台の普通の壁。':!enabled?'比較：通常の打撃。':'板の留め具が床とつながっている。';

 // Existing rigid body, narrow fixed support and live bonds only. No
 // fixture name, damage, projectile or body impulse path is changed.
 const alive=(b,i)=>!!a[i]&&owner[i]===b.id;
 function footing(b){
  if(!b||b.cells.length<20||b.cells.length>76)return null;
  let left=W,right=-1,top=H,bottom=-1,count=0;
  for(const i of b.cells)if(alive(b,i)){
   const x=i%W,y=(i/W)|0;
   left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);count++;
  }
  const w=right-left+1,h=bottom-top+1;
  if(count<20||w<4||w>8||h<4||h>11||count<w*h*.48)return null;
  const pins=Array.from(b.foundation||[]).filter(i=>alive(b,i)&&a[i+W]&&owner[i+W]===0),
   xx=[...new Set(pins.map(i=>i%W))];
  if(!pins.length||xx.length>2||xx.length/w>.60||xx.length===2&&Math.abs(xx[0]-xx[1])<2||
     pins.some(i=>((i/W)|0)<bottom-1))return null;
  return new Set(pins);
 }
 function bonded(b,i,pins){
  const visited=new Set([i]),remain=[i];
  for(let k=0;k<remain.length;k++){
   const j=remain[k];if(pins.has(j))return true;
   for(const next of neighborIndices(j))if(!visited.has(next)&&alive(b,next)&&gridBond(j,next)<1){
    visited.add(next);remain.push(next);
   }
  }
  return false;
 }
 applySweptContact=(s,contacts,floor)=>{
  let chosen=null;
  if(!floor&&s===activeSwing&&s.v?.special==='boost'&&grounded()){
   if(!firstSteel&&contacts.some(c=>c.x>=face&&c.x<face+5&&c.y>=98&&c.y<=104&&a[c.i]===6))
    firstSteel={tick,x:p.x,y:p.y};
   if(!s.retreatSpent){
    const cache=new Map();
    for(const c of contacts){
     const id=owner[c.i],approach=c.ux*s.dir*c.speed;
     if(id<=0||a[c.i]!==6||approach<2.5||solidAt(c.x-s.dir,c.y)||approach<=(chosen?.approach??0))continue;
     if(!cache.has(id)){const b=groups.find(v=>v.id===id);cache.set(id,{b,pins:footing(b)});}
     const {b,pins}=cache.get(id);
     if(pins&&bonded(b,c.i,pins))chosen={c,approach,pins};
    }
   }
  }
  contact(s,contacts,floor);
  if(chosen){
   s.retreatSpent=true;
   if(enabled)recoil=-s.dir*Math.min(3.6,1.1+chosen.approach*.63)*R;
   braced={tick,x:p.x,y:p.y,contact:[chosen.c.x,chosen.c.y],supports:chosen.pins.size,applied:enabled};
   if(enabled&&mount==='supported'&&chosen.c.x>=face&&chosen.c.x<face+5)motion?.supportedContact(s);
   if(enabled)status.value='反力で後退。板が外れた次の一撃では退かない。';
  }
 };
 drawExpeditionEffects=()=>{
  drawEffects();
  if(adventure?.room!=='factory')return;
  g.save();g.fillStyle='#e7bf65';g.fillRect(start-cam,114,7,1);
  g.fillStyle='#8ad1a9';g.fillRect(start-14-cam,120,7,1);g.restore();
 };

 // One private encounter initialization. After this block neither a
 // probe nor the variant controls move actors or edit terrain.
 profile.inventory.push({id:'retreat-stock-hammer',base:other?'blade':'boostHammer',rarity:0,level:1,affixes:[]});
 profile.equipped.weapon='retreat-stock-hammer';
 profile.world.removed=['factory.rack'];
 profile.checkpoint={room:'factory',hp:100,rooms:[{id:'factory',hp:[126],wall:[],drops:[]}]};
 profile=Expedition.readSave(JSON.stringify(profile));
 if(!profile)throw Error('The private Factory fixture does not satisfy the stock save reader.');
 expeditionInit(true);
 const base=expRoomBase(),west=base+124,east=base+213;
 start=base+145;face=start+24;boss=enemies.find(e=>e.spawnId==='factory.east');
 const panelId=Math.max(100,...groups.map(b=>b.id))+1;
 // The existing ground continues on both sides of this shallow retreat
 // step. All variants share the literal lower footing, no scripted dodge.
 for(const x of [west,east])for(let y=0;y<H;y++)put(x,y,2,0);
 for(let x=start-16;x<=start-2;x++)for(let y=112;y<119;y++)put(x,y,0);
 for(let x=face-1;x<=face+5;x++)for(let y=104;y<=112;y++)put(x,y,2,0);
 for(let x=face;x<face+5;x++)for(let y=98;y<=103;y++){
  put(x,y,6,panelId);panelCells.push(x+y*W);
 }
 const sockets=mount==='wall'?[0,1,2,3,4]:[1,3];
 for(const n of sockets){
  const i=face+n+104*W;pinCells.push(i);
  if(mount!=='loose')put(face+n,104,6,panelId);
 }
 const dais=base+175;
 for(let x=dais;x<dais+33;x++)for(let y=100;y<112;y++)put(x,y,2,0);
 rebuild();
 const panel=groups.find(b=>b.id===owner[panelCells[0]]);
 panel.foundation=Array.from(panel.cells).filter(i=>pinCells.includes(i)&&a[i+W]&&owner[i+W]===0);
 if(mount==='supported')for(const i of panel.foundation)bondScars.set(gridKey(i-W,i),.86);
 Object.assign(boss,{x:dais,y:100-boss.h,state:'recover',timer:84,vx:0,vy:0,remX:0,remY:0,dir:-1});
 p.x=start;p.y=96;p.dir=1;vy=xrem=yrem=recoil=0;
 playerInv=playerStun=0;cam=base;snapExpeditionView();
 // Keep the walkable range inside the visible side walls even if a
 // prototype strike fractures a wall. Leave stock collision in charge
 // inside those walls.
 const occupancy=expeditionOccupancyAllowed;
 expeditionOccupancyAllowed=(x,y)=>x>west&&x+p.w<=east&&occupancy(x,y);
 // Let native E and touch use the exact same stock jump, ledge and
 // defense selection. Only campaign interactions outside this drill
 // (including the normal replay action on defeat) are suppressed.
 const contextAction=expeditionContextAction;
 expeditionContextAction=previous=>{
  const target=contextAction(previous);
  if(target?.action!=='interact'||target.kind==='drop')return target;
  return {key:'factory:trial-only',room:'factory',kind:'trialOnly',action:'block',label:'やり直すには上の「もう一度」'};
 };
 refreshExpeditionContext();

 // Retain the actual canvas, combat HUD, original movement/strike buttons
 // and stock combat warning. Other demo/menu surfaces are not trial controls.
 const main=document.querySelector('main'),objective=document.getElementById('objective');
 main.append(objective);
 for(const el of [document.getElementById('playfield'),document.getElementById('combatHUD'),document.getElementById('hitButton').closest('.row'),objective,status])
  el.classList.add('retreat-visible');
 const style=document.createElement('style');
 style.textContent='main>:not(.retreat-visible){display:none!important} main{padding:8px} #game{max-height:none} #pauseToggle,#fullscreenToggle{display:none!important} .expeditionTouchRow button{min-width:44px;min-height:44px} #objective{margin:.35rem 0} output{display:block;margin:.35rem 0}';
 document.head.append(style);
 // Prevent unrelated demo/reset/menu keys from leaving the one-room trial.
 // Native movement, E/context, defense and F/J keep their original handlers.
 window.addEventListener('keydown',e=>{
  if(!e.ctrlKey&&!e.altKey&&!e.metaKey&&/^(Key[RGI]|Digit[0-4]|BracketLeft|BracketRight|Escape)$/.test(e.code)){
   e.preventDefault();e.stopImmediatePropagation();
  }
 },true);

 if(test){
  // Measure at ordinary script execution, not via browser debugging access.
  const check=fn=>{try{fn();return 'unexpected access'}catch(e){return e.name;}};
  const noRealStorage={
   origin:window.origin,
   read:check(()=>window.localStorage.getItem('trial-isolation-canary')),
   write:check(()=>window.localStorage.setItem('trial-isolation-canary','bad')),
   parent:check(()=>window.parent.localStorage.getItem('trial-isolation-canary'))
  };
  const wind=(q)=>({origin:q.o,pose:q.pose,dir:q.dir,weapon:q.v?.name??null,
   hand:q.hand,other:q.other,pixels:q.v?.pixels?.map(cell=>posePoint(q.s,cell,q.pose,q.o))??[]});
  const pixels=()=>{
   // Only the test explicitly requests a genuine stock canvas pass.
   const original=drawHeldTool;
   let applied=null;
   drawHeldTool=q=>{applied=wind(q);return original(q);};
   try{drawWithCamera(1,1000/60);}finally{drawHeldTool=original;}
   return {motion:motion?.read()??{phase:'stock'},held:applied};
  };
  function fieldFingerprint(){
   let material=2166136261,damageHash=2166136261;
   for(let i=0;i<N;i++){
    material=Math.imul(material^(a[i]+256*owner[i]),16777619);
    damageHash=Math.imul(damageHash^Math.floor(damage[i]*0x1000000),16777619);
   }
   return {material,damageHash,scars:[...bondScars],rigids:groups.map(b=>[
    b.id,b.vx,b.vy,b.omega,b.rigid?.x,b.rigid?.y,b.rigid?.vx,b.rigid?.vy,b.rigid?.angle
   ])};
  }
  const physics=()=>({
   p:{x:p.x,y:p.y,w:p.w,h:p.h,dir:p.dir},vx:xrem,vy,yrem,recoil,
   phase:adventure.phase,clock:profile.world.clock.ticks,xp:profile.xp,
   blade:wind(characterJoints()),pins:pinCells.map(i=>[a[i],owner[i],damage[i],bondScars.get(gridKey(i-W,i))??null]),
   terrain:fieldFingerprint()
  });
  window.retreatProbe={isolation:()=>noRealStorage,physics,pixels,read:()=>{
  const z=enemyAttackBox(boss),panel=groups.find(g=>g.cells.includes(panelCells[0]));
  const remaining=panel?.foundation?.filter(i=>pinCells.includes(i)).length??0;
  return {tick,room:adventure.room,x:p.x-base,y:p.y,w:p.w,on:grounded(),vy,hp:battle.hp,inv:playerInv,
   context:shownContext?.kind??null,parry:Math.max(0,adventure.parryUntil-tick)||0,counter:counterActive(),
   launcher:effectiveTool()?.special,swing:activeSwing?.age??null,wallPins:remaining,
   panelAtFace:panelCells.filter(i=>a[i]===6).length,
   face:face-base,boss:{id:boss.spawnId,x:boss.x-base,hp:boss.hp,state:boss.state,timer:boss.timer,flash:boss.attackFlash,
    strike:boss.bossAttack??null,box:{...z,x:z.x-base},
    hits:ExpeditionCombat.imminentAttack(boss,p,Infinity,lineClear,enemyTerrain)},
   firstSteel,braced,stored:!!Expedition.readSave(localStorage.getItem(saveKey))};
 },advance:n=>{
  const real=performance.now;let t=0;performance.now=()=>t+=.05;
  try{return Array.from({length:n},()=>{sim();return retreatProbe.read()});}finally{performance.now=real;}
 }};
 }
}
