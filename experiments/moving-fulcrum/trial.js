// Layout and the slab's initial velocity only. No actor or body updates
// after boot except the stock simulation; no platform rider assist.
const fulcrumPickup='fulcrum-cargo';
function seedFulcrum(){
 const seed=Expedition.fresh();
 seed.checkpoint={room:'hall',hp:100,rooms:[{id:'hall',hp:[0,0],wall:[],drops:[]}]};
 profile=Expedition.readSave(JSON.stringify(seed));
 if(!profile)throw Error('Invalid drill profile.');
}
function setupFulcrum(mode,test){
 expeditionInit(true);
 const box=(x0,x1,y0,y1,m=2,id=0)=>{
  for(let x=x0;x<x1;x++)for(let y=y0;y<y1;y++)put(x,y,m,id);
 };
 box(0,310,0,H,0);
 box(0,211,112,H);box(211,310,130,H);
 box(0,6,0,112);box(295,310,0,130);
 // Both decks have real solid attachments to the side walls. The
 // right deck provides the longer, fixed route to the same left balcony.
 box(6,150,24,32);
 box(218,295,48,56);
 if(mode!=='absent')box(150,176,81,112,6,700);
 rebuild();
 if(mode==='moving'){
  const slab=groups.find(b=>b.id===owner[150+81*W]);if(!slab)throw Error('No physical practice slab.');
  slab.vx=2.05;if(slab.rigid)slab.rigid.vx=slab.vx;
 }
 p.x=129;p.y=96;p.dir=1;vy=xrem=yrem=recoil=dash=0;cam=0;
 adventure.stationUnderpass=false;adventure.stationFrames=null;
 adventure.drops.push({item:{id:fulcrumPickup,base:'boostHammer',level:1,rarity:0,affixes:[]},x:121,y:22,vy:0});
 snapExpeditionView();
 // Use the native tile, body, character and pickup renderers. Strip
 // unrelated Hall doors, furniture and NPC signs from this separate drill;
 // the flat backdrop and captions do not contribute any collisions.
 const displayRoom={id:'fulcrum-display',objects:[],doors:[]};
 drawExpeditionBackdrop=()=>{
  g.fillStyle='#17252e';g.fillRect(0,0,V,H);
  g.font='8px sans-serif';g.fillStyle='#aed2d5';
  g.fillText('荷物の棚',85-cam,42);
  g.fillText('固定桟橋',232-cam,67);
 };
 drawExpedition=()=>ExpeditionView.drawExpedition({g,adventure,cam,V,W,a,tick,p,gunblade,toolShapes,
  room:displayRoom,base:0});

 const context=expeditionContextAction;
 expeditionContextAction=previous=>{
  const target=context(previous);
  if(target?.action!=='interact'||target.kind==='drop'||target.kind==='traverse')return target;
  return {key:'hall:jump',room:'hall',kind:'jump',action:'jump',label:'ジャンプ'};
 };
 refreshExpeditionContext();
 const main=document.querySelector('main'),controls=document.getElementById('hitButton').closest('.row');
 const status=document.createElement('output');status.id='fulcrumStatus';status.setAttribute('aria-live','polite');
 for(const el of [document.getElementById('playfield'),controls,status])el.classList.add('fulcrum-visible');
 main.append(status);
 const render=()=>{const value=profile.inventory.some(i=>i.id===fulcrumPickup)?'荷物を回収しました':'荷物は左の上段。滑る荷台か、右の固定桟橋から折り返す。';
  if(value!==status.value)status.value=value;};
 const stockStep=expeditionStep;expeditionStep=()=>{stockStep();render();};render();
 const style=document.createElement('style');
 style.textContent='main>:not(.fulcrum-visible){display:none!important} main{padding:8px} #game{max-height:none} #pauseToggle,#fullscreenToggle{display:none!important} .expeditionTouchRow button{min-width:44px;min-height:44px} output{display:block;margin:.4rem 0;font-size:.85rem}';
 document.head.append(style);
 window.addEventListener('keydown',e=>{
  if(!e.ctrlKey&&!e.altKey&&!e.metaKey&&/^(Key[RI]|Digit[0-4]|BracketLeft|BracketRight|Escape)$/.test(e.code)){
   e.preventDefault();e.stopImmediatePropagation();
  }
 },true);
 if(test){
  const check=fn=>{try{fn();return 'unexpected access';}catch(e){return e.name;}};
  const read=()=>{
   let sx=310,sy=H,ex=-1,ey=-1,count=0,under=0;
   const foot=p.y+p.h;
   for(let x=120;x<245;x++)for(let y=55;y<130;y++)if(get(x,y)===6&&owner[x+y*W]>0){
    sx=Math.min(sx,x);sy=Math.min(sy,y);ex=Math.max(ex,x);ey=Math.max(ey,y);count++;
    if(y===foot&&x>=p.x&&x<p.x+p.w)under++;
   }
   return {tick,x:p.x,foot,v:vy,h:p.h,ground:grounded(),collision:rectOccupied(p.x,p.y),hp:battle.hp,room:adventure.room,
    cargo:profile.inventory.some(i=>i.id===fulcrumPickup),context:shownContext?.kind,sources:controlSources.size,under,
    slab:count?[sx,sy,ex,ey,count]:null};
  };
  window.fulcrumProbe={read,advance:n=>{
   const real=performance.now;let time=0;performance.now=()=>time+=.05;
   try{const samples=Array.from({length:n},()=>{sim();return read();});drawWithCamera(1,0);return samples;}finally{performance.now=real;}
  },isolation:()=>({origin:window.origin,read:check(()=>window.localStorage.getItem(saveKey)),
   write:check(()=>window.localStorage.setItem(saveKey,'no')),parent:check(()=>window.parent.localStorage.getItem(saveKey))})};
 }
}
