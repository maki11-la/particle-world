// Opt-in fictional experiment; never included in ordinary campaign boot.
function setupTemporaryTack(mode,test){
 'use strict';
 const armed=mode==='tack'||mode==='no-seat';
 profile.inventory=[{id:'tack-stock-hammer',base:'boostHammer',rarity:0,level:1,affixes:[]}];
 profile.equipped.weapon=profile.inventory[0].id;
 profile.checkpoint={room:'factory',hp:100,rooms:[{id:'factory',hp:[0],wall:[],drops:[]}]};
 if(mode==='owned'){profile.world.home={room:'factory',x:109,y:96};profile.world.materials={wood:20,metal:20};}
 profile=Expedition.readSave(JSON.stringify(profile));
 if(!profile)throw Error('Invalid trial-only save');
 expeditionInit(true);
 const base=expRoomBase(),at=x=>base+x,idx=(x,y)=>at(x)+y*W;
 const start=121,face=142,shelfEnd=155,sole=92,left=92,right=190;
 const joinLeft=152,joinRight=155,markX=145;
 for(let x=left;x<=right;x++)for(let y=65;y<112;y++)put(at(x),y,0);
 for(const x of [left,right])for(let y=0;y<H;y++)put(at(x),y,2,0);
 const id=Math.max(100,...groups.map(b=>b.id))+1;
 // Existing fixed shoulder connected to the floor at the far bay post.
 // Only the literal underneath cells are ablated, not the fragment.
  for(let x=156;x<=158;x++)for(let y=76;y<112;y++)put(at(x),y,2,0);
 // The ordinary falling load has a real upper chute: walls stop lateral
 // hammer splinters, but the lower mouth is open if the shelf drops.
 for(let x=144;x<=157;x++)put(at(x),77,2,0);
 for(const x of [144,150])for(let y=78;y<=85;y++)put(at(x),y,2,0);
 if(mode!=='no-seat'){
  for(let x=joinLeft;x<156;x++)for(let y=sole;y<sole+3;y++)put(at(x),y,6,0);
 }
 const slab=[];
 for(let x=face;x<=shelfEnd;x++)for(let y=88;y<sole;y++){
  put(at(x),y,6,id);slab.push(idx(x,y));
 }
 // Small real payload on the shelf's overhang.
 for(let x=145;x<=149;x++)for(let y=86;y<88;y++)put(at(x),y,4,id+1);
 rebuild();
 const plate=groups.find(b=>b.id===owner[slab[0]]);
 // Same initial settled solver state in all trials, with no foundation on
 // the fragment. The real support contact is later rechecked by the solver.
 plate.rest=6;
 p.x=at(start);p.y=96;p.dir=1;vy=xrem=yrem=recoil=0;
 playerInv=playerStun=0;cam=base;snapExpeditionView();
 const status=document.createElement('p');
 status.id='temporaryTackStatus';status.setAttribute('role','status');
 const stockContact=applySweptContact,stockWalk=expeditionOccupancyAllowed,stockContext=expeditionContextAction,
  stockFX=drawExpeditionEffects,stockSim=sim;
 let tack=null,tackSwing=null,contact=null,release=null,joined=null,lastReadable='',sealLost=false,running=false;
 const readable={tack:'待機中。右向きのままFで開始。黄：受け / 緑：点検印。',stock:'通常ハンマー。右向きのままFで開始し、棚の下へ進めるか比べる。',
  'no-seat':'受けのない棚。落ちても仮止めにはならない。',owned:'既存建築の比較。左の旗に寄り、Eで工事を開く。'}[mode];
 const strikes=[];
 const isShelf=b=>!!b&&(b===plate||b.rigid?.ref.some(v=>v.artX>=at(face)&&v.artX<=at(shelfEnd)&&v.artY>=88&&v.artY<sole));
 const payload=b=>!!b&&b.rigid?.ref.some(v=>v.artX>=at(145)&&v.artX<=at(149)&&v.artY>=86&&v.artY<88);
 const seat=i=>a[i]===6&&i+W<N&&a[i+W]===6&&owner[i+W]===0&&Math.floor(i/W)===sole-1&&i%W>=at(joinLeft)&&i%W<=at(joinRight);
 function ownerAt(i){return groups.find(b=>b.id===owner[i]);}
 function current(){
  if(!tack)return null;
  const b=ownerAt(tack[0]);
  return isShelf(b)&&tack.every(i=>owner[i]===b.id&&seat(i)&&b.foundation.includes(i))?b:null;
 }
 function drop(reason){
  if(!tack)return;
  // Rebuild can split the two end cells into distinct bodies. Never
  // leave behind a permanent anchor on either separated fragment.
  for(const b of groups)if(b.foundation?.some(i=>tack.includes(i)))b.foundation=b.foundation.filter(i=>!tack.includes(i));
  release={tick,reason,lastStrike:strikes.at(-1)??null};
  tack=null;tackSwing=null;
 }
 applySweptContact=(s,contacts,floor)=>{
  let desired=null;
  const target=!floor&&s===activeSwing&&s.v?.special==='boost'&&grounded()&&
   contacts.find(c=>a[c.i]===6&&isShelf(ownerAt(c.i)));
  const held=current();
  const jointContact=held&&s!==tackSwing&&!floor&&s===activeSwing&&grounded()&&contacts.find(q=>ownerAt(q.i)===held);
  if(target||jointContact){
   const q=jointContact||target;
   strikes.push({tick,x:q.x-base,y:q.y,welded:ownerAt(q.i)===held,earlierSwing:s===tackSwing});
  }
  if(!jointContact&&target&&!s.tackTestSeen){
   s.tackTestSeen=true;
   const b=ownerAt(target.i);
   contact={tick,x:target.x-base,y:target.y,feet:b.foundation?.length??0};
   if(armed&&!tack&&!b.foundation?.length&&b.cells.length>=32&&s.dir>0){
    const feet=Array.from(b.cells).filter(seat).sort((a,b)=>b-a);
    const rightFoot=feet.find(i=>feet.includes(i-1));
    if(rightFoot!==undefined)desired=[rightFoot-1,rightFoot]; // one seam, two neighbouring cells
   }
  }
  const result=stockContact(s,contacts,floor);
  // Let the actual hit reach the seam while it is still carrying load.
  // Free it afterwards; do not use this second blow to throw the shelf.
  if(jointContact){
   // A later contact from this same swing cannot tack the freed shelf again.
   s.tackTestSeen=true;
   drop('actual-strike-release');
  }
  // Native contact caused its original fracture/force first. No changed
  // contact material, weapon damage, impulse strength, or body relocation.
  if(desired){
   const b=ownerAt(desired[0]);
   if(isShelf(b)&&desired.every(i=>owner[i]===b.id&&seat(i))){
    tack=desired;tackSwing=s;b.foundation=desired.slice();
    joined={tick,ends:desired.map(i=>i%W-base)};
   }
  }
  return result;
 };
 expeditionOccupancyAllowed=(x,y)=>x>at(left)&&x+p.w<=at(right)&&stockWalk(x,y);
 expeditionContextAction=prev=>{
  const q=stockContext(prev);
  return !q||q.action!=='interact'||mode==='owned'&&q.service==='terrain'?q:{key:'factory:tack-only',room:'factory',kind:'trialOnly',action:'block',label:'上の「やり直す」へ'};
 };
 // Wait at the starting layout until the first ordinary game input. The
 // whole room waits (no invisible anchor or timeout); afterward all stepping
 // and reactions are the same engine, including the unpinned comparisons.
 function step(){
  if(tack&&!current()){sealLost=true;drop('physical-end-lost');}
  stockSim();
  const reached=tack&&p.x>=at(markX)&&p.y>=94&&p.y<=96&&grounded();
  const text=reached?'棚を留めたまま、下の点検位置に着いた。':
   tack?'棚を仮止めした。点検位置へ進むか、もう一度打って外す。':
   release?'仮止めが外れた。重力が働く。左へ退ける。':
   mode==='stock'&&contact?'普通に打った。棚は留まらない。右へ進んで比べる。':
   running&&mode==='tack'?'棚を右向きに打つ。黄：受け / 緑：点検印。':readable;
  if(lastReadable!==text){status.textContent=text;lastReadable=text;}
 }
 sim=()=>{if(running)step();};
 drawExpeditionEffects=()=>{
  stockFX();
  if(mode==='owned')return;
  g.save();
  const full=(x,y)=>[at(x)-cam,y];
  // Contrast labels point to unchanged terrain, not invisible triggers.
  const tag=(label,x,y,tipX,tipY,color)=>{
   g.font='bold 9px sans-serif';g.textBaseline='middle';
   const w=g.measureText(label).width+8;
   g.strokeStyle='#111d24';g.lineWidth=3.4;g.beginPath();g.moveTo(tipX,tipY);g.lineTo(x+w/2,y+7);g.stroke();
   g.strokeStyle=color;g.lineWidth=1.4;g.stroke();
   g.fillStyle='#111d24';g.fillRect(x,y,w,14);
   g.strokeStyle=color;g.lineWidth=1;g.strokeRect(x,y,w,14);
   g.fillStyle=color;g.fillText(label,x+4,y+7);
   g.fillRect(tipX-1,tipY-1,3,3);
  };
  if(mode!=='no-seat'){
   const x=at(joinLeft)-cam;
   tag(tack?'留まった棚':'受け',x+12,67,x+2,tack?sole-2:sole,'#ffe07e');
  }
  const [mx,my]=full(markX,111);
  tag('点検',mx+19,99,mx,my,'#a3ffcb');
  g.restore();
 };
 const main=document.querySelector('main'),objective=document.getElementById('objective');
 status.textContent=lastReadable=readable;
 main.prepend(status);main.append(objective);
 [status,objective,document.getElementById('playfield'),document.getElementById('combatHUD'),
  document.getElementById('hitButton').closest('.row')].forEach(n=>n.classList.add('tack-visible'));
 const style=document.createElement('style');
 style.textContent='main>:not(.tack-visible){display:none!important}#game{max-height:none}#pauseToggle,#fullscreenToggle{display:none!important}';
 document.head.append(style);
 window.addEventListener('keydown',e=>{
  if(/^(Key[RGI]|Digit[0-4]|BracketLeft|BracketRight|Escape)$/.test(e.code)){e.preventDefault();e.stopImmediatePropagation();return;}
  if(e.isTrusted&&/^(Key[ADFEW]|Arrow(Left|Right|Up)|Space|Shift(Left|Right))$/.test(e.code))running=true;
 },true);
 window.addEventListener('pointerdown',e=>{
  if(e.isTrusted&&e.target.closest?.('[data-key],#expeditionLauncher,#touchStick'))running=true;
 },true);
 refreshExpeditionContext();
 if(test){
  const bodies=fn=>groups.filter(fn).map(b=>({n:b.cells.length,x:bodyCenter(b).x-base,y:bodyCenter(b).y,
   high:Math.min(...Array.from(b.cells,i=>Math.floor(i/W))),low:Math.max(...Array.from(b.cells,i=>Math.floor(i/W))),
   f:b.foundation?.length??0,vx:b.rigid?.vx??b.vx,vy:b.rigid?.vy??b.vy,rest:b.rigid?.rest??b.rest}));
  const sample=()=>({
   mode,tick,running,x:p.x-base,y:p.y,ground:grounded(),hp:battle.hp,contact,joined,release,active:!!current(),sealLost,
   shelf:bodies(isShelf),load:bodies(payload),strikes:strikes.slice(),loadContacts:groups.filter(payload).reduce((n,b)=>n+Array.from(b.cells).filter(i=>i+W<N&&isShelf(ownerAt(i+W))).length,0),anchoredLoadContacts:current()?groups.filter(payload).reduce((n,b)=>n+Array.from(b.cells).filter(i=>owner[i+W]===current().id).length,0):0,marked:p.x>=at(markX),blocked,tool:effectiveTool()?.special,anchorDebug:[152,153,154,155].map(x=>{const i=idx(x,sole-1);return [x,a[i],owner[i],a[i+W],owner[i+W],ownerAt(i)?.foundation.includes(i)??false];}),
   work:stationAccess(),home:profile.world.home?.room??null,materials:{...profile.world.materials},
   context:shownContext?.kind,service:shownContext?.service??null,parts:profile.world.parts.map(p=>({...p}))
  });
  window.tackProbe={sample,advance:n=>{
   const clock=performance.now;let t=0;performance.now=()=>t+=.05;
   try{return Array.from({length:n},()=>{step();return sample()});}finally{performance.now=clock;}
  }};
 }
}
