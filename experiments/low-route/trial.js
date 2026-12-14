// Private MOVE-003 fixture: no button, portal, pose snap or extra speed.
const lineCrouchHeight=10;
function lineBodyClear(x,foot,height){
 for(let y=foot-height;y<foot;y++)for(let j=x;j<x+p.w;j++)if(solidAt(j,y))return false;
 return true;
}
function lineRoofAhead(dir,foot,full){
 // A generous approach window. This is a swept clearance check, independent
 // of authored locations and elapsed time; low floors and walls are not roofs.
 for(let n=1;n<=12;n++){
  const x=p.x+dir*n;
  if(!lineBodyClear(x,foot,lineCrouchHeight))return false;
  if(!lineBodyClear(x,foot,full))return true;
 }
 return false;
}
function lineSlideOffer(){
 const dir=(keys.right?1:0)-(keys.left?1:0);
 if(!adventure?.lineTrial||adventure.lineSlide||!dir||dir!==p.dir||!grounded()||vy<0||dash||contextFightBusy())return false;
 return lineRoofAhead(dir,p.y+p.h,p.h);
}
function beginLineSlide(){
 if(!lineSlideOffer())return;
 const full=p.h;p.y+=full-lineCrouchHeight;p.h=lineCrouchHeight;
 adventure.lineSlide={dir:p.dir,full,entered:false,braked:false,glide:1};
}
function stepLineSlide(dir){
 const s=adventure?.lineSlide;if(!s)return 1;
 const foot=p.y+p.h,clear=lineBodyClear(p.x,foot,s.full);
 if(!clear)s.entered=true;
 if(dir!==s.dir){s.braked=true;s.glide=Math.max(.42,s.glide-.22);}
 else s.glide=Math.min(1,s.glide+.035);
 if(clear&&(s.entered||s.braked||!lineRoofAhead(dir,foot,s.full))){
  p.h=s.full;p.y=foot-s.full;adventure.lineSlide=null;
  return 1;
 }
 return s.glide;
}
// Loaded only in the generated opaque document, before the first render.
function seedLowRoute(mode,weapon){
 const seed=Expedition.fresh();
 seed.checkpoint={room:'hall',hp:100,rooms:[{id:'hall',hp:[0,0],wall:[],drops:[]}]};
 if(weapon!=='blade'){
  seed.equipped.weapon='practice-equipped';
  seed.inventory=[{id:'practice-equipped',base:weapon,level:1,rarity:0,affixes:[]}];
 }
 // Bound the drill by the existing Hall jurisdiction, not invisible
 // movement clamps; unrelated campaign actions are not practice controls.
 seed.world.polity.owners.workshop='maintenance';
 seed.world.polity.relation=-30;
 profile=Expedition.readSave(JSON.stringify(seed));
 if(!profile)throw Error('Invalid low-route practice profile.');
}
function setupLowRoute(mode,weapon,test){
 expeditionInit(true);
 const near=mode==='restricted',fall=mode==='fallen',x0=near?272:161,x1=near?299:210;
 const far=near?620:310,west=x0-130;
 for(let x=0;x<far;x++)for(let y=0;y<H;y++)put(x,y,0);
 for(let x=0;x<far;x++)for(let y=112;y<H;y++)put(x,y,2,0);
 for(let x=west;x<x1;x++)for(let y=62;y<67;y++)put(x,y,6,0);
 for(let x=west;x<west+4;x++)for(let y=67;y<112;y++)put(x,y,6,0);
 for(let x=x1-6;x<x1;x++)for(let y=67;y<90;y++)put(x,y,6,0);
 for(let x=x0;x<x1;x++)for(let y=90;y<99;y++)put(x,y,6,0);
 // Start with the validated plate's support already severed. The original
 // solver settles the actual plate; the launcher never moves it afterward.
 if(fall)for(let x=227;x<240;x++)for(let y=99;y<107;y++)put(x,y,6,700);
 const lowerId='practice-floor-pickup',upperId='practice-upper-pickup';
 // The two item routes belong to the ordinary and fallen-steel drill.
 // The boundary drill tests the original gate without an item intercepting E.
 if(!near)adventure.drops.push(
  {item:{id:lowerId,base:'blade',level:1,rarity:0,affixes:[]},x:189,y:110,vy:0},
  {item:{id:upperId,base:'boostHammer',level:1,rarity:0,affixes:[]},x:185,y:89,vy:0}
 );
 p.x=near?241:130;p.y=96;p.dir=1;vy=xrem=yrem=recoil=dash=0;cam=Math.max(0,p.x-100);
 adventure.stationUnderpass=false;adventure.stationFrames=null;adventure.lineTrial=true;
 rebuild();snapExpeditionView();

 const route=expeditionContextAction;
 expeditionContextAction=previous=>{
  const target=route(previous);
  if(target?.action!=='interact'||target.kind==='drop'||target.kind==='lineSlide')return target;
  return {key:'hall:practice-only',room:'hall',kind:'practiceOnly',action:'block',label:'試験中は遠征の移動・取引なし'};
 };
 refreshExpeditionContext();
 const main=document.querySelector('main'),objective=document.getElementById('objective');
 const launcher=document.getElementById('expeditionLauncher'),controls=document.getElementById('hitButton').closest('.row');
 const status=document.createElement('output');status.id='lowPracticeStatus';status.setAttribute('aria-live','polite');
 main.append(objective,status,launcher);
 for(const el of [document.getElementById('playfield'),controls,objective,status,launcher]){
  el.classList.add('low-practice-visible');
 }
 const describe=()=>{
  const got=id=>profile.inventory.some(i=>i.id===id);
  const items='拾得：床 '+(got(lowerId)?'済':'未')+' ／ 上 '+(got(upperId)?'済':'未');
  const local=adventure.lineSlide?'低い姿勢':p.x>=x1?'立てる退避スペース':'';
  const text=(near?'境界の試験：先に入れない':items)+(local?' ｜ '+local:'');
  if(status.value!==text)status.value=text;
 };
 const stockStep=expeditionStep;
 expeditionStep=()=>{stockStep();describe();};
 describe();
 const style=document.createElement('style');
 style.textContent='main>:not(.low-practice-visible){display:none!important} main{padding:8px} #game{max-height:none} #pauseToggle,#fullscreenToggle{display:none!important} .expeditionTouchRow button{min-width:44px;min-height:44px} #objective,output{margin:.4rem 0} output{display:block;font-size:.85rem} #expeditionLauncher{min-height:44px}';
 document.head.append(style);

 // Pure display projection of the walking silhouette, not attack geometry:
 // first-person weapon/hand coordinates and every authored swing stay stock.
 const joints=characterJoints;
 characterJoints=()=>{
  const q=joints(),slide=adventure?.lineSlide;
  if(slide&&!activeSwing&&adventure.fireUntil<=tick&&!flameActive()){
   for(const k of ['hip','shoulder','head','front','back','frontKnee','backKnee','frontHip','backHip','frontToe','backToe'])
    if(q[k])q[k]={...q[k],y:p.y+(q[k].y-p.y)*p.h/slide.full};
  }
  return q;
 };
 // The public app can keep these shortcuts. Here the wrapper owns retry
 // and exit; stock movement, jump, defense, context, F/J and G are untouched.
 window.addEventListener('keydown',e=>{
  if(!e.ctrlKey&&!e.altKey&&!e.metaKey&&/^(Key[RI]|Digit[0-4]|BracketLeft|BracketRight|Escape)$/.test(e.code)){
   e.preventDefault();e.stopImmediatePropagation();
  }
 },true);

 if(test){
  const check=fn=>{try{fn();return 'unexpected access';}catch(e){return e.name;}};
  const isolation={origin:window.origin,
   read:check(()=>window.localStorage.getItem('particle-world-expedition-v1')),
   write:check(()=>window.localStorage.setItem('particle-world-expedition-v1','cannot-write')),
   parent:check(()=>window.parent.localStorage.getItem('particle-world-expedition-v1'))};
  const read=()=>{
   const xs=[],ys=[];
   if(fall)for(let x=210;x<251;x++)for(let y=99;y<112;y++)if(get(x,y)===6&&owner[x+y*W]>0){xs.push(x);ys.push(y);}
   const slab=xs.length?[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys),xs.length]:null;
   const saved=Expedition.readSave(localStorage.getItem(saveKey));
   return {tick,room:adventure.room,x:p.x,foot:p.y+p.h,h:p.h,ground:grounded(),collision:rectOccupied(p.x,p.y),
    hp:battle.hp,slide:!!adventure.lineSlide,context:shownContext?.kind,keys:{...keys},sources:controlSources.size,
    entry:visitorLaw('workshop','enter'),blocked,lower:profile.inventory.some(i=>i.id===lowerId),
    upper:profile.inventory.some(i=>i.id===upperId),weapon:effectiveTool().name,slab,
    hit:!!activeSwing,fired:!!adventure.fireDone,boost:!!activeSwing?.boost,flame:flameActive(),saved:saved?.checkpoint?.room};
  };
  window.lowRouteProbe={isolation:()=>isolation,read,advance:n=>{
   const real=performance.now;let time=0;performance.now=()=>time+=.05;
   try{return Array.from({length:n},()=>{sim();return read();});}finally{performance.now=real;}
  }};
 }
}
