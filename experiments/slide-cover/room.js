(() => {
 'use strict';
 const query=new URLSearchParams(location.search);
 const mode=['pinned','absent'].includes(query.get('case'))?query.get('case'):'free';
 const slab={x:188,y:99,width:4,height:13},original=new Set();
 // Tiny independent training fixture. Original tile/AI/input code, room ID,
 // floor and the Hall's ordinary eastern maintenance door remain in use.
 for(let y=82;y<112;y++)for(let x=102;x<298;x++)if(get(x,y))put(x,y,0,0);
 p.x=175;p.y=96;p.dir=1;xrem=yrem=vy=recoil=0;
 const gunner=enemies.find(e=>e.kind==='gunner');
 // Both use the existing unmodified gunner archetype.
 const post=(side,x)=>({...gunner,spawnId:'practice.screen.'+side,id:++enemySeq,x,y:97});
 enemies=[post('west',121),post('east',242)];
 adventure.states.get('hall').enemies=enemies;
 if(mode!=='absent'){
  const id=Math.max(...groups.map(b=>b.id))+1;
  for(let x=slab.x;x<slab.x+slab.width;x++)for(let y=slab.y;y<slab.y+slab.height;y++){
   put(x,y,4,id);original.add(x+y*W);
  }
 }
 rebuild();
 if(mode==='pinned'){
  const sameBody=groups.find(b=>b.cells.includes(slab.x+slab.y*W));
  sameBody.foundation=Array.from(sameBody.cells).filter(i=>i+W<N&&a[i+W]&&owner[i+W]===0);
 }
 function screen(){
  if(!original.size)return null;
  return groups.filter(b=>b.rigid?.ref.some(c=>original.has(c.artX+c.artY*W))||b.cells.some(i=>original.has(i))).sort((a,b)=>b.cells.length-a.cells.length)[0]||null;
 }
 function bounds(b){
  if(!b)return null;
  let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
  for(const i of b.cells){const x=i%W,y=Math.floor(i/W);minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);}
  return {minX,minY,maxX,maxY,cells:b.cells.length};
 }
 const title='遮蔽物をずらせ';
 const help='右へ歩いて茶色い板を押し、向こう側の射線が通る前に東の保守通路へ。別のやり方は、先に跳び越えて板を左へ押し、右を向いて撃つ。やり直すときはページ再読込。';
 function briefing(){
  const card=document.createElement('aside');
  card.className='screen-brief';const strong=document.createElement('strong');strong.textContent=title;
  const body=document.createElement('p');body.textContent=help;card.append(strong,body);return card;
 }
 const style=document.createElement('style');
 style.textContent='.screen-brief{margin:5px 0;padding:5px 8px;border:1px solid #7a9a8d;border-radius:4px;color:#fff2c4;background:#222d33}.screen-brief p{margin:.2em 0;font-size:.87em;line-height:1.45}#expeditionDialog:not(.pauseMenu)>.screen-brief{display:none}';
 document.head.append(style);document.querySelector('main > header').after(briefing());
 refreshExpeditionContext();
 // Use the stock pause UI so that taking time to read is not punished.
 expeditionUI.open('pause');
 document.getElementById('panelTitle').parentElement.after(briefing());
 function sample(){
  const part=screen(), box=bounds(part);
  const wall=part&&new Set(part.cells);
  function sightCrosses(e,y){
   if(!wall)return false;
   const from=e.x+e.w*.5,to=p.x+p.w*.5,d=Math.max(1,Math.ceil(Math.abs(to-from)));
   for(let k=1;k<d;k++)if(wall.has(Math.round(from+(to-from)*k/d)+y*W))return true;
   return false;
  }
  const actors=adventure.room!=='hall'?[]:enemies.map(e=>{
   const y=e.y+Math.floor(e.h*.48),ex=e.x+e.w*.5,px=p.x+p.w*.5;
   return {id:e.spawnId,x:e.x,y:e.y,hp:e.hp,state:e.state,timer:e.timer,flash:e.attackFlash,
    eye:lineClear(ex,e.y+e.h*.55,px,p.y+p.h*.5),ray:lineClear(ex,y,px,y),slabInRay:sightCrosses(e,y),
    imminent:ExpeditionCombat.imminentAttack(e,p,1e6,lineClear,enemyTerrain)};
  });
  return {tick,room:adventure.room,x:p.x,y:p.y,grounded:grounded(),hp:battle.hp,invincible:playerInv,
   paused:gamePaused,dir:p.dir,door:shownContext?.door?.to??null,kind:shownContext?.kind,slab:box,
   actors,occupied:rectOccupied(p.x,p.y),shotCooldown:adventure.shotUntil||0,
   stored:localStorage.getItem(saveKey)!==null||localStorage.getItem('particle-world-expedition-v1')!==null};
 }
 if(query.has('probe'))window.slideProbe={sample,ticks:n=>{
  const real=performance.now;let ms=0;performance.now=()=>ms+=.05;
  try{return Array.from({length:Math.min(n,350)},()=>{if(!gamePaused)sim();return sample()})}finally{performance.now=real}
 }};
})();
