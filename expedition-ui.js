/* Expedition panels and standalone character editor. */
// Fullscreen the document, not the canvas: touch controls and dialogs must remain usable.
function mountGameFullscreen(){
 const root=document.documentElement;
 const button=document.createElement('button'),status=document.createElement('small');
 button.id='fullscreenToggle';button.type='button';button.setAttribute('aria-describedby','fullscreenStatus');
 status.id='fullscreenStatus';status.setAttribute('role','status');
 document.querySelector('main > header').append(status,button);
 const current=()=>document.fullscreenElement||document.webkitFullscreenElement;
 let expanded=false,busy=false;
 function display(message=''){
  const native=current()===root,active=native||expanded;
  root.classList.toggle('gameExpanded',active);
  button.textContent=native?'全画面を終了':expanded?'元に戻す':'全画面';
  button.setAttribute('aria-pressed',String(active));
  status.textContent=message||(expanded?'全画面を使えないため、画面内で簡易表示中':'');
 }
 function changed(){
  expanded=false;busy=false;display();
 }
 function failed(){
  if(!busy)return;
  busy=false;expanded=!current();
  display(expanded?'':'全画面を終了できません。端末の戻る操作か Esc をお試しください。');
 }
 for(const name of ['fullscreenchange','webkitfullscreenchange'])document.addEventListener(name,changed);
 for(const name of ['fullscreenerror','webkitfullscreenerror'])document.addEventListener(name,failed);
 document.addEventListener('keydown',e=>{
  if(expanded&&e.key==='Escape'&&!e.defaultPrevented&&!e.isComposing&&!e.repeat&&!document.querySelector('dialog[open]')){
   e.preventDefault();changed(); // Only the top layer responds to this Escape.
  }
 });
 button.addEventListener('keydown',e=>{if(e.code==='Space')e.stopPropagation()});
 button.addEventListener('click',async e=>{
  if(e.detail)button.blur(); // Space after a pointer click should jump, not toggle again.
  if(busy)return;
  if(expanded){changed();return}
  if(current()&&current()!==root)return;
  busy=true;
  try{
   const standard=root.requestFullscreen&&document.exitFullscreen;
   const enter=standard?root.requestFullscreen:root.webkitRequestFullscreen;
   const exit=standard?document.exitFullscreen:document.webkitExitFullscreen;
   const enabled=standard?document.fullscreenEnabled:document.webkitFullscreenEnabled;
   if(!enter||!exit||(!current()&&enabled===false)){failed();return}
   // Older Safari uses events only; modern browsers also reject a Promise on denial.
   const operation=current()?exit.call(document):enter.call(root);
   if(operation){await operation;changed()}
  }catch{failed()}
 });
 display();
}

// Keep onboarding in document flow, separate from live combat and save data.
function mountFirstExpeditionGuide(parent,profile,storage){
 const key='particle-world-expedition-guide-v1';
 let preference=null;
 try{
  const value=storage().getItem(key);
  if(value==='open'||value==='closed')preference=value;
 }catch{} // Remain usable when browser storage is unavailable.
 const guide=document.createElement('details');
 guide.id='firstExpeditionGuide';
 guide.innerHTML='<summary>初めての遠征：移動・攻撃・回収・帰還</summary>'+
  '<ol>'+
   '<li><strong>移動</strong>：左側で左右に移動。地続きの通路はそのまま歩いて渡れる。</li>'+
   '<li><strong>攻撃</strong>：右側の攻撃を短く押すと近接攻撃。隣の「アクション」はゲーム画面下の予告に合わせて、ジャンプ・防御・調べる。</li>'+
   '<li><strong>回収</strong>：敵が落とした光る装備は近づいて拾う。寄り道の宝箱は攻撃で開き、落ちた中身に触れて回収。</li>'+
   '<li><strong>帰還</strong>：旅客ホールと保守工房の警備を停止。保守扉は近くで「アクション」。帰還口はホール東端。ミニマップで場所を確かめ、「帰還する」の予告が出たら「アクション」。</li>'+
  '</ol><button type="button">案内を閉じる</button>';
 const summary=guide.querySelector('summary'),close=guide.querySelector('button');
 const sync=()=>{guide.open=preference?preference==='open':profile.runs===0};
 const choose=open=>{
  preference=open?'open':'closed';sync();
  try{storage().setItem(key,preference)}catch{}
 };
 for(const control of [summary,close])control.addEventListener('keydown',e=>{if(e.code==='Space')e.stopPropagation()});
 summary.addEventListener('click',e=>{e.preventDefault();choose(!guide.open)});
 close.addEventListener('click',()=>{choose(false);summary.focus({preventScroll:true})});
 const link=document.createElement('a');
 link.id='firstGuideLink';link.href='#firstExpeditionGuide';link.textContent='遠征ガイド';
 link.addEventListener('click',e=>{e.preventDefault();choose(true);summary.focus()});
 document.querySelector('main > header').append(link);
 sync();parent.append(guide);
 return {sync};
}

window.createExpeditionUI=function(api){
 mountGameFullscreen();
 const M=Expedition,s=api.save,storage=api.storage||(()=>window.localStorage);
 const style=document.createElement('link');style.rel='stylesheet';style.href='expedition.css?v=91abab6cfb05570a';document.head.append(style);
 const frame=document.createElement('div');frame.id='playfield';document.getElementById('game').before(frame);frame.append(document.getElementById('game'));
 const pauseButton=document.createElement('button');
 pauseButton.id='pauseToggle';pauseButton.type='button';pauseButton.textContent='一時停止';
 pauseButton.setAttribute('aria-haspopup','dialog');pauseButton.setAttribute('aria-controls','expeditionDialog');
 pauseButton.setAttribute('aria-keyshortcuts','Escape');frame.append(pauseButton);
 pauseButton.addEventListener('keydown',e=>{if(e.code==='Space')e.stopPropagation()});
 const bar=document.createElement('section');bar.id='expeditionBar';bar.hidden=true;bar.innerHTML='<div class="row"><b id="journey">遠征</b><span id="progression"></span></div><p id="objective" aria-live="polite"></p><div class="buttons"><button id="packOpen">装備・所持品</button><button type="button" id="journeyAction">アクション</button><button id="replay">新しい遠征</button></div><small>同じ方向を2回でダッシュ。アクションでジャンプ・防御・調べる。パリィ成功で自動反撃、防御中は押したままでガード。火炎放射器は攻撃・射撃の長押し、または画面ドラッグ。光る装備へ近づくと回収。</small>';
 const directJump=document.querySelector('[data-key="jump"]'),directDash=document.querySelector('[data-key="dash"]');
 const context=bar.querySelector('#journeyAction');context.hidden=true;context.dataset.key='context';
 const contextHint=document.createElement('span');
 contextHint.id='contextPreview';contextHint.hidden=true;frame.append(contextHint);
 context.setAttribute('aria-describedby',contextHint.id);
 const conversation=node('div');conversation.id='fieldConversation';conversation.hidden=true;
 conversation.setAttribute('role','group');conversation.setAttribute('aria-labelledby','fieldQuestion');
 const question=node('p'),choices=node('div'),decline=node('button','','今はしない'),accept=node('button','','加入する');
 question.id='fieldQuestion';decline.type=accept.type='button';
 for(const [button,decision] of [[decline,false],[accept,true]]){
  button.addEventListener('keydown',e=>{
   if(e.code==='Space'||e.code==='Enter'){e.stopPropagation();if(e.repeat)e.preventDefault();}
  });
  button.onclick=()=>api.finishFieldMembership(decision);
 }
 choices.append(decline,accept);conversation.append(question,choices);frame.append(conversation);
 function contextPreview(text){
  if(contextHint.textContent!==text)contextHint.textContent=text;
  const hidden=!text||!conversation.hidden;
  if(contextHint.hidden!==hidden)contextHint.hidden=hidden;
 }
 function fieldConversation(text){
  if(text){question.textContent=text;conversation.hidden=false;contextHint.hidden=true;decline.focus({preventScroll:true});}
  else if(!conversation.hidden){
   if(conversation.contains(document.activeElement))context.focus({preventScroll:true});
   conversation.hidden=true;
   contextHint.hidden=!contextHint.textContent;
  }
 }
 context.setAttribute('aria-label','状況アクション：跳ぶ・防御・調べる');
 const actions=directJump.parentElement,touchRow=actions.closest('.row');
 const movement=touchRow.firstElementChild,attack=actions.querySelector('[data-key="hit"]');
 actions.append(context);api.bindContext(context);
 touchRow.classList.add('expeditionTouchRow');
 document.getElementById('combatHUD').after(bar);bar.before(touchRow);
 const touchLayoutKey='particle-world:touch-layout-v1';
 const touchOrders=new Map([
  ['standard',['標準：移動・攻撃・アクション',false,false]],
  ['action-first',['移動・アクション・攻撃',false,true]],
  ['move-right',['攻撃・アクション・移動',true,false]],
  ['move-right-swapped',['アクション・攻撃・移動',true,true]]
 ]);
 const touchGroups=new Map([['move','移動'],['attack','攻撃'],['context','状況アクション']]);
 const defaultTouchLayout={order:'standard',move:'standard',attack:'standard',context:'standard'};
 let touchLayout={...defaultTouchLayout};
 try{
  const saved=JSON.parse(storage().getItem(touchLayoutKey));
  if(touchOrders.has(saved?.order))touchLayout.order=saved.order;
  for(const group of touchGroups.keys())if(saved?.[group]==='large')touchLayout[group]='large';
 }catch{} // Malformed or unavailable browser storage must not disable gameplay.
 function applyTouchLayout(active){
  const current=active?touchLayout:defaultTouchLayout;
  const [,moveRight,contextFirst]=touchOrders.get(current.order);
  // Move existing controls in the DOM so reading/tab order follows the row.
  const first=moveRight?actions:movement,last=contextFirst?attack:context;
  if(touchRow.firstElementChild!==first)touchRow.prepend(first);
  if(actions.lastElementChild!==last)actions.append(last);
  for(const group of touchGroups.keys())
   touchRow.toggleAttribute('data-touch-'+group+'-large',current[group]==='large');
 }
 function cancelRotatedTouches(){
  if(!bar.hidden)api.cancelTouchLayoutInputs?.();
 }
 window.matchMedia?.('(orientation: portrait)')?.addEventListener?.('change',cancelRotatedTouches);
 if(window.screen?.orientation?.addEventListener)
  window.screen.orientation.addEventListener('change',cancelRotatedTouches);
 else window.addEventListener('orientationchange',cancelRotatedTouches);
 const mapPanel=document.createElement('details');mapPanel.id='expeditionMap';
 mapPanel.innerHTML='<summary>ミニマップ</summary><div id="mapLocation"></div><svg id="minimapGraphic" role="img" aria-labelledby="mapLocation mapRoute" aria-describedby="mapSurvey mapLinks mapSeams"></svg><div id="mapRoute"></div><div id="mapSeams" hidden></div><div id="mapSurvey"></div><div id="mapLinks" class="mapSrOnly"></div><small id="mapLegend">● 現在地　│ 扉　× 通行止め　◆ 階移動　▲ 帰還方向　━ 探索済み　┄ 未探索</small><ul id="mapAreas" aria-label="見つけた区画の探索状況"></ul>';
 const resultPanel=document.createElement('details');resultPanel.id='expeditionResult';resultPanel.hidden=true;
 resultPanel.innerHTML='<summary><strong>遠征結果</strong><span id="resultReward"></span></summary><p id="resultExit"></p><small id="resultHistory" hidden>回収履歴の一部は記録されていません。以下は確認できた分です。</small><h3 id="resultGearTitle"></h3><ul id="resultGear"></ul><p id="resultCollected"></p><small>途中の回収分は記載した3種類のみです。売買・手動分解・支出や現在の残高は含みません。</small>';
 resultPanel.querySelector('summary').addEventListener('keydown',e=>{if(e.code==='Space')e.stopPropagation()});
 // Keep live guidance and results below the menu buttons: a wrapped
 // notice must not move a button away from a finger already pressing it.
 bar.querySelector('.buttons').after(bar.querySelector('#objective'),resultPanel,mapPanel);
 const firstGuide=mountFirstExpeditionGuide(bar,s,storage);
 const dropPanel=document.createElement('aside');
 dropPanel.id='dropComparison';dropPanel.hidden=true;dropPanel.setAttribute('aria-label','ドロップ装備の比較');
 bar.after(dropPanel);
 let comparisonId=null,comparisonKey='',dismissedDrop=null;
 function previewDrop(data){
  if(!data||data.id===dismissedDrop){dropPanel.hidden=true;return}
  const key=JSON.stringify(data);
  if(key===comparisonKey){dropPanel.hidden=false;return}
  comparisonId=data.id;comparisonKey=key;
  const {base,rarity,level,comparison,ground,full,autoEquipped}=data;
  const top=node('div','dropCompareHead'),closeButton=node('button','','閉じる');
  closeButton.type='button';closeButton.setAttribute('aria-label','装備比較を閉じる');
  closeButton.addEventListener('keydown',e=>{if(e.code==='Space')e.stopPropagation()});
  closeButton.onclick=()=>{dismissedDrop=comparisonId;dropPanel.hidden=true};
  const prefix=ground?'近くのドロップ':'回収した装備';
  const title=node('b','',prefix+'：'+M.defs[base].name+' Lv.'+level+'（'+rarityNames[rarity]+'）');
  top.append(title,closeButton);
  const current=comparison.current;
  const reference=current?M.defs[current.base].name+' Lv.'+current.level:
   comparison.slot==='weapon'?'初期ガンブレード（装備補正なし）':'未装備';
  const context=node('span','dropCompareNote',slots[comparison.slot]+'：'+reference+
   (autoEquipped?'（回収直前。新しい装備を自動装備済み）':' と比較'));
  const list=node('ul','dropCompareValues');
  for(const {key:stat,from,to,delta} of comparison.rows){
   const sign=delta===0?'±0':delta>0?'+'+delta:String(delta);
   const unit=stat==='crit'?'%':'';
   list.append(node('li',delta>0?'gearPlus':delta<0?'gearMinus':'',labels[stat]+' '+from+unit+'→'+to+unit+'（'+sign+unit+'）'));
  }
  if(!comparison.rows.length)list.append(node('li','','表示する数値補正なし'));
  const notice=full?(rarity>0?'所持品満杯：地面に保持':'所持品満杯：回収時に自動分解'):'';
  dropPanel.replaceChildren(top,context,list);
  if(notice)dropPanel.append(node('span','gearMarks',notice));
  dropPanel.append(node('span','dropCompareNote','装備単体の補正差（武器の特性・固有効果・セット・スキルは含まない）'));
  dropPanel.hidden=false;
 }
 function clearDropComparison(){
  comparisonId=dismissedDrop=null;comparisonKey='';dropPanel.replaceChildren();dropPanel.hidden=true;
 }
 function result(data){
  resultPanel.hidden=!data;resultPanel.open=!!data;
  if(!data){$('resultGear').replaceChildren();return}
  $('resultReward').textContent='帰還報酬：破片 +'+data.reward;
  $('resultExit').textContent='帰還口：'+data.exit;
  $('resultHistory').hidden=!data.partial;
  $('resultGearTitle').textContent=(data.partial?'記録にある回収装備':'回収装備')+'：'+data.items.length+'個';
  $('resultGear').replaceChildren(...data.items.map(item=>{
   const status=item.kept?'':' ／ 帰還時は手元・保管庫になし';
   return node('li','',M.defs[item.base].name+' Lv.'+item.level+'（'+rarityNames[item.rarity]+'）'+status);
  }));
  const {overflowShards,cacheShards,eventShards}=data;
  $('resultCollected').textContent='途中の回収分：破片 '+(overflowShards+cacheShards+eventShards)+
   '（満杯時の自動分解 '+overflowShards+'／保管箱 '+cacheShards+'／イベント '+eventShards+'）';
 }
 let mapKey='',mapCursor,mapRoom='',mapLevel='';
 mapPanel.addEventListener('toggle',refreshMinimap);
 mapPanel.querySelector('summary').addEventListener('keydown',e=>{if(e.code==='Space')e.stopPropagation()});
 function refreshMinimap(){
  if(!mapPanel.open||bar.hidden){mapRoom=mapLevel='';return;}
  const info=api.mapInfo?.();if(!info)return;
  const svg=$('minimapGraphic');
  if(info.name!==mapRoom){mapRoom=info.name;mapLevel='';}
  if(info.footingLevel!==null)mapLevel=info.footingLevel;
  const loc='現在地：'+info.name+(mapLevel?' '+mapLevel:'');
  if($('mapLocation').textContent!==loc)$('mapLocation').textContent=loc;
  if($('mapRoute').textContent!==info.route)$('mapRoute').textContent=info.route;
  const seams=$('mapSeams'),hint=info.seams.length?
   '同じ面：'+info.seams.join(' / ')+'。足場は現地で確認。':'';
  if(seams.textContent!==hint){seams.textContent=hint;seams.hidden=!hint;}
  const lane=id=>id===2?9:info.hasUpper?25:14;
  const columns=M.mapSurveyColumns;
  const surveyed=(level,column)=>!!(info.survey&(1<<((level-1)*columns+column)));
  const seen=Array.from({length:columns},(_,i)=>surveyed(info.floor,i)).filter(Boolean).length;
  const coverage=(info.hasUpper?info.floor+'F':'この区画')+'：'+seen+'/'+columns+'区間を探索';
  if($('mapSurvey').textContent!==coverage)$('mapSurvey').textContent=coverage;
  const key=JSON.stringify([info.name,info.width,info.hasUpper,info.doors,info.stops,info.exit,info.exitLabel,info.cleared,info.survey,info.areas]);
  if(key!==mapKey){
   mapKey=key;svg.replaceChildren();svg.setAttribute('viewBox','-8 -5 '+(info.width+16)+' '+(info.hasUpper?39:32));
   const shape=(tag,attrs,css,label)=>{
    const el=document.createElementNS('http://www.w3.org/2000/svg',tag);
    for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);
    el.setAttribute('class',css);
    if(label){const title=document.createElementNS(el.namespaceURI,'title');title.textContent=label;el.append(title);}
    svg.append(el);return el;
   };
   const line=(x1,y1,x2,y2,css,label)=>shape('line',{x1,y1,x2,y2},css,label);
   for(const id of info.hasUpper?[1,2]:[1]){
    const y=lane(id);
    for(let i=0;i<columns;i++){
     const x=info.width*i/columns,right=info.width*(i+1)/columns;
     const track=line(x+.5,y,right-.5,y,surveyed(id,i)?'miniSurveyed':'miniUnsurveyed');
     track.dataset.floor=id;track.dataset.segment=i;
    }
   }
   $('mapLinks').textContent=info.doors.map(d=>d.label+(d.allowed?'':'：通行止め')).join('、');
   $('mapAreas').replaceChildren(...info.areas.map(area=>{
    const li=document.createElement('li');
    li.textContent=area.name+'：'+(area.visited?'訪問済み':'未探索');
    return li;
   }));
   const y=lane(1);
   for(const door of info.doors){
    const x=door.x;
    if(!door.allowed)shape('path',{d:'M '+(x-3)+' '+(y-4)+' l 6 8 M '+(x+3)+' '+(y-4)+' l -6 8'},'miniBlocked',door.label+'：通行止め');
    else if(door.returnRoute)shape('polygon',{points:x+','+(y-7)+' '+(x-5)+','+(y+5)+' '+(x+5)+','+(y+5)},'miniGoal',door.label+'：帰還方向');
    else line(x,y-5,x,y+5,'miniDoor',door.label);
   }
   for(const stop of info.stops){
    const {x,floor}=stop,y=lane(floor);
    shape('polygon',{points:x+','+(y-4)+' '+(x-4)+','+y+' '+x+','+(y+4)+' '+(x+4)+','+y},'miniFloor',floor+'Fの階移動');
   }
   if(info.exit!==undefined){
    const x=info.exit;shape('polygon',{points:x+','+(y-7)+' '+(x-5)+','+(y+5)+' '+(x+5)+','+(y+5)},info.cleared?'miniGoal':'miniGoalLocked',info.exitLabel+(info.cleared?'':'：警備停止後に利用'));
   }
   mapCursor=shape('circle',{r:4.5},'miniCursor','現在地');
  }
  mapCursor.setAttribute('cx',info.position);mapCursor.setAttribute('cy',lane(info.floor)-7);
 }
 const modal=document.createElement('dialog');modal.id='expeditionDialog';modal.setAttribute('aria-labelledby','panelTitle');modal.innerHTML='<div class="row"><b id="panelTitle"></b><button id="panelClose" aria-label="編集を閉じる">閉じる</button></div><div id="panelContent"></div>';document.body.append(modal);
 let panel='',fieldTarget=null,fieldMessage='',lastObjective='',packSlot='weapon',packSelected=null,packSort='default',packFilter='all';const iconCache=new Map();
 function renderObjective(){const warning=api.recovery?.()||(api.storageError?.()?'保存できません（このタブ内のみ保持）':'');$('objective').textContent=lastObjective+(warning?' / '+warning:'');refreshMinimap()}
 const $=id=>document.getElementById(id);
 function persist(){api.persist();refresh()}
 function close(){
  if(modal.contains(document.activeElement))document.activeElement.blur();
  if(panel==='field')$('panelContent').replaceChildren();
  panel='';fieldTarget=null;
  modal.close();api.pause(false);modal.classList.remove('pauseMenu','fieldServiceMenu');
 }
 function closeFieldService(){if(panel==='field')close();}
 function activeFieldService(target){return modal.open&&panel==='field'&&fieldTarget===target;}
 const fieldServiceTitles={market:'現地の取引',craft:'現地の製作',terrain:'現地の建築・補修'};
 function renderFieldService(){
  const target=fieldTarget,el=$('panelContent');
  el.replaceChildren();
  if(target?.service==='market')marketPanel(el,renderFieldService,(side,id,price)=>
   activeFieldService(target)?api.fieldShopTrade(target,side,id,price):'unavailable');
  else if(target)fieldOptionsPanel(el,target);
 }
 function fieldOptionsPanel(el,target){
  const offer=api.fieldServiceOffer(target);
  const section=node('section','homePanel');
  section.setAttribute('aria-label',offer?.title||fieldServiceTitles[target.service]);
  const status=node('small','',fieldMessage);status.setAttribute('role','status');
  if(!offer){
   if(!fieldMessage)status.textContent='この場所は現在利用できません。';
   section.append(status);el.append(section);return;
  }
  section.append(node('strong','',offer.title));
  const craft=target.service==='craft';
  const row=node('div','buildRow'),select=node('select'),apply=node('button','',craft?'製作を確定':'工事を確定');
  const detail=node('small');detail.id='fieldOptionDetail';
  select.setAttribute('aria-label',craft?'製作する装備':'工事する部材');
  apply.type='button';apply.setAttribute('aria-describedby',detail.id);
  select.add(new Option(craft?'作るものを選ぶ':'作業を選ぶ',''));
  for(const option of offer.options)select.add(new Option(option.label,option.id));
  const selected=()=>offer.options.find(option=>option.id===select.value);
  const sync=()=>{
   const option=selected();apply.disabled=!option||option.disabled;
   detail.hidden=!option;
   detail.textContent=option?option.detail+(option.disabled?' ／ 現在は実行できません。':''):'';
  };
  select.onchange=sync;sync();
  apply.onclick=()=>{
   const option=selected();
   if(!activeFieldService(target)||!apply.isConnected||!option||option.disabled)return;
   // Keep the exact provider quote, including any physical object identity.
   // The displayed label and costs are not authority to execute.
   const result=api.applyFieldService(target,option.id,option.token);
   fieldMessage=result.message;
   renderFieldService();
   $('panelContent').querySelector('select')?.focus();
  };
  row.append(select,apply);section.append(row,detail,status);el.append(section);
 }
 function openFieldService(target){
  if(modal.open||!Object.hasOwn(fieldServiceTitles,target?.service))return;
  panel='field';fieldTarget=target;marketMessage=fieldMessage='';
  api.pause(true);modal.classList.add('fieldServiceMenu');
  $('panelTitle').textContent=fieldServiceTitles[target.service];
  const back=$('panelClose');back.textContent='やめる';back.setAttribute('aria-label','現地操作を閉じる');
  renderFieldService();modal.showModal();back.focus();
 }
 modal.addEventListener('cancel',e=>{e.preventDefault();close()});
 modal.addEventListener('keydown',e=>{
  if(panel==='field'&&e.repeat&&(e.code==='Space'||e.code==='Enter')&&e.target.closest?.('button'))e.preventDefault();
 });
 $('panelClose').onclick=close;
 function open(kind){
  if(modal.open||(kind!=='pack'&&kind!=='pause'))return;
  panel=kind;api.pause(true);
  const pause=kind==='pause',closeButton=$('panelClose');
  modal.classList.toggle('pauseMenu',pause);
  $('panelTitle').textContent=pause?'一時停止':'装備';
  closeButton.textContent=pause?'再開':'閉じる';
  closeButton.setAttribute('aria-label',pause?'再開':'編集を閉じる');
  if(pause){
   const touch=api.touchMode&&api.setTouchMode?[touchSettings()]:[];
   const layout=bar.hidden?[]:[touchLayoutSettings()];
   $('panelContent').replaceChildren(node('p','','ゲームは一時停止中です。「再開」または Esc で続けられます。'),...touch,...layout,keyboardSettings());
  }else{
   packSlot='weapon';packSelected=s.equipped.weapon;packSort='default';packFilter='all';marketMessage='';lifestyleMessage='';pack();
  }
  modal.showModal();
 }
 function touchSettings(){
  const section=node('section','touchSettings'),label=node('label');
  const toggle=node('input');toggle.type='checkbox';toggle.id='touchStickSetting';toggle.checked=api.touchMode();
  const note=node('small','touchSettingsNote','左右だけを操作します。攻撃と状況アクション（跳ぶ・防御・調べる）は従来のボタンです。');
  const status=node('small','touchSettingsStatus');status.setAttribute('role','status');
  label.append(toggle,node('span','','左右移動を仮想スティックにする'));
  toggle.onchange=()=>{status.textContent=api.setTouchMode(toggle.checked)?'':'このタブ内でのみ有効です。'};
  section.append(label,note,status);return section;
 }
 function touchLayoutSettings(){
  const details=node('details','touchLayoutSettings'),status=node('small','touchSettingsStatus');
  const help=node('small','touchLayoutNote','並びは画面の左から右です。大きさは操作ごとに選べます。');
  const rows=node('div','touchLayoutRows'),controls=new Map();
  help.id='touchLayoutNote';status.setAttribute('role','status');
  function update(next,reset=false){
   touchLayout=next;applyTouchLayout(true);
   for(const [key,select] of controls)select.value=next[key];
   try{
    if(reset)localStorage.removeItem(touchLayoutKey);
    else storage().setItem(touchLayoutKey,JSON.stringify(next));
    status.textContent=reset?'配置とサイズを標準に戻しました。':'配置とサイズを保存しました。';
   }catch{status.textContent='保存できません。このタブ内でのみ有効です。';}
  }
  function choice(key,caption,options){
   const label=node('label'),select=node('select');
   select.setAttribute('aria-describedby',help.id);
   for(const [value,text] of options){const option=node('option','',text);option.value=value;select.append(option);}
   select.value=touchLayout[key];
   select.onchange=()=>update({...touchLayout,[key]:select.value});
   controls.set(key,select);label.append(node('span','',caption),select);rows.append(label);
  }
  choice('order','ボタンの並び',[...touchOrders].map(([key,[label]])=>[key,label]));
  for(const [key,label] of touchGroups)
   choice(key,label+'の大きさ',[['standard','標準'],['large','大きめ']]);
  const reset=node('button','','配置とサイズを標準に戻す');
  reset.type='button';reset.onclick=()=>update({...defaultTouchLayout},true);
  details.append(node('summary','','タッチ配置とサイズ'),help,rows,reset,status);
  return details;
 }
 function keyboardSettings(){
  const details=node('details','keyboardSettings'),status=node('small','keyBindStatus');
  status.id='keyBindStatus';status.setAttribute('role','status');
  const list=node('div','keyBindingList'),buttons=new Map();
  const help=node('small','','変更すると、その操作の標準キーが置き換わります。入力を取り消すには Esc。');
  details.append(node('summary','','キー割り当て'),help,list,status);
  let capture=null;
  function draw(){
   for(const row of api.keyboardBindingRows()){
    const button=buttons.get(row.action),active=capture===row.action;
    button.textContent=active?'キーを押す…':row.keys;
    button.setAttribute('aria-label',row.label+'：'+button.textContent);
   }
  }
  function stop(message=''){capture=null;status.textContent=message;draw()}
  for(const row of api.keyboardBindingRows()){
   const button=node('button');button.type='button';button.dataset.keyBinding=row.action;
   button.setAttribute('aria-describedby',status.id);buttons.set(row.action,button);
   list.append(node('span','',row.label),button);
   button.onclick=()=>{
    capture=row.action;status.textContent=row.label+'に使うキーを1つ押してください。';
    draw();button.focus();
   };
   button.addEventListener('blur',()=>{if(capture===row.action)stop('変更を取り消しました。')});
  }
  details.addEventListener('toggle',()=>{if(!details.open&&capture)stop()});
  details.addEventListener('keydown',e=>{
   if(!capture||e.target!==buttons.get(capture)||e.key==='Tab')return;
   e.stopPropagation();
   if(e.isComposing||e.keyCode===229||e.key==='Process'||e.key==='Dead'||e.ctrlKey||e.altKey||e.metaKey||e.shiftKey){
    status.textContent='変換中のキーや組み合わせは割り当てられません。';return;
   }
   e.preventDefault();
   if(e.repeat)return;
   if(e.key==='Escape'){stop('変更を取り消しました。');return}
   const result=api.bindKeyboard(capture,e.code);
   if(result==='conflict'){status.textContent='別の操作に使われているキーです。';return}
   if(result==='reserved'){status.textContent='そのキーは割り当てられません。';return}
   stop(result==='session'?'変更しました。このタブ内でのみ有効です。':'キーを変更しました。');
  });
  const reset=node('button','keyBindReset','標準のキーに戻す');reset.type='button';
  reset.onclick=()=>stop(api.resetKeyboard()==='session'?'標準に戻しました。このタブ内でのみ有効です。':'標準のキーに戻しました。');
  details.append(reset);draw();return details;
 }
 pauseButton.onclick=e=>{if(e.detail)pauseButton.blur();open('pause')};
 document.addEventListener('keydown',e=>{
  if(e.key!=='Escape'||e.defaultPrevented||e.isComposing||e.altKey||e.ctrlKey||e.metaKey||
     document.fullscreenElement||document.webkitFullscreenElement)return;
  if(e.repeat){e.preventDefault();return}
  if(modal.open||document.querySelector('dialog[open]')||document.body.classList.contains('demo-character'))return;
  e.preventDefault();
  if(!conversation.hidden){api.finishFieldMembership(false);return;}
  open('pause');
 });
 $('packOpen').onclick=()=>open('pack');$('replay').onclick=()=>api.start();
 const slots={weapon:'武器',armor:'防具',charm:'護符'},labels={damage:'攻撃',armor:'防御',health:'HP',crit:'会心',leech:'命中回復',fire:'熱'},rarityNames=['通常','レア','エピック','レジェンダリー'];
 const starter={id:null,base:'blade',rarity:0,level:1,affixes:[],starter:true};
 function node(tag,cls='',str=''){let el=document.createElement(tag);if(cls)el.className=cls;if(str)el.textContent=str;return el}
 function name(item){return item?.starter?'初期ガンブレード':item?M.defs[item.base].name:'未装備'}
 function uniqueCaption(base){
  const effect=M.defs[base].unique;
  if(!effect)return '';
  return '固有「'+effect.name+'」：パリィ成功で HP +'+effect.parryHeal+'。入手：'+effect.source;
 }
 function gearMarks(item){return [item.favorite&&'★ お気に入り',item.locked&&'分解ロック中'].filter(Boolean).join('　')}
 function flagControls(item){
  const row=node('div','gearFlags');
  for(const [key,label,mark] of [['favorite','お気に入り','★'],['locked','分解ロック','✓']]){
   const active=!!item[key],button=node('button','',active?mark+' '+label:label);
   button.type='button';
   button.setAttribute('aria-label',label);
   button.setAttribute('aria-pressed',String(active));
   button.onclick=()=>{
    if(!s.inventory.includes(item))return;
    item[key]=!active;
    persist();pack();
   };
   row.append(button);
  }
  return row;
 }
 function setEffects(set){return Object.entries(set.bonus).map(([key,value])=>labels[key]+' +'+value).join('　')}
 let expandedGearSets=false;
 function gearSetPanel(sets){
  const panel=node('details','gearSets'),active=sets.filter(set=>set.active);
  panel.open=expandedGearSets;
  panel.ontoggle=()=>{if(panel.isConnected)expandedGearSets=panel.open};
  panel.append(node('summary','',active.length?'セット効果 発動中：'+active.map(set=>set.name+'（'+setEffects(set)+'）').join(' / '):'セット効果：未発動'));
  panel.append(node('p','gearHint','同じシリーズの指定装備をすべて装備すると発動します。'));
  for(const set of sets){
   const series=node('section','gearSet');
   series.classList.toggle('gearSetActive',set.active);
   series.append(node('b','',set.name+'　'+(set.active?'発動中 ':'未発動 ')+set.equipped+'/'+set.pieces.length));
   series.append(node('span','gearHint','効果：'+setEffects(set)));
   const list=node('ul');
   for(const {base,equipped,carried} of set.pieces)
    list.append(node('li',equipped?'gearSetWorn':'',M.defs[base].name+'：'+(equipped?'装備中':carried?'未装備':'所持品になし')));
   series.append(list);panel.append(series);
  }
  return panel;
 }
 function values(item){return !item||item.starter?{}:M.itemStats(item)}
 function action(item){return item?.base==='blade'?'斬撃 / 即着射撃':M.weaponVariants.find(w=>w.key===item?.base)?.action||''}
 function weaponIcon(item){let key=item?.base||'none';if(!iconCache.has(key)){let c=document.createElement('canvas');c.width=120;c.height=64;let g=c.getContext('2d'),v=item&&api.weaponVisual?.(key);g.imageSmoothingEnabled=false;if(v?.pixels?.length){let minX=Math.min(...v.pixels.map(p=>p.lx)),maxX=Math.max(...v.pixels.map(p=>p.lx)),minY=Math.min(...v.pixels.map(p=>p.ly)),maxY=Math.max(...v.pixels.map(p=>p.ly)),z=Math.min(4,Math.floor(Math.min(104/(maxX-minX+1),48/(maxY-minY+1)))),ox=Math.round((120-(maxX-minX+1)*z)/2),oy=Math.round((64-(maxY-minY+1)*z)/2);for(let p of v.pixels){g.fillStyle=p.color||'#aebdc5';g.fillRect(ox+(p.lx-minX)*z,oy+(p.ly-minY)*z,z,z);}}else if(item){g.fillStyle='#7d9da8';if(key==='coat'){g.fillRect(45,13,30,41);g.fillRect(30,17,15,22);g.fillRect(75,17,15,22);g.fillStyle='#cee0e4';g.fillRect(57,14,5,39);}else{g.strokeStyle='#d5aa70';g.lineWidth=4;g.beginPath();g.arc(60,25,14,0,Math.PI*2);g.stroke();g.fillStyle='#e5cc91';g.fillRect(53,37,14,16);}}iconCache.set(key,c.toDataURL());}let img=node('img','gearIcon');img.src=iconCache.get(key);img.alt='';return img;}
 function currentItem(slot){return s.inventory.find(i=>i.id===s.equipped[slot])||(slot==='weapon'?starter:null)}
 // Sorting and filtering build a separate view array. The owned inventory itself is never sorted or spliced here.
 const packSorters={
  default:(a,b)=>Number(b.id===s.equipped[packSlot])-Number(a.id===s.equipped[packSlot])||b.rarity-a.rarity||b.level-a.level||M.defs[a.base].name.localeCompare(M.defs[b.base].name,'ja'),
  favorite:(a,b)=>Number(!!b.favorite)-Number(!!a.favorite)||packSorters.default(a,b),
  rarity:(a,b)=>b.rarity-a.rarity||b.level-a.level||M.defs[a.base].name.localeCompare(M.defs[b.base].name,'ja'),
  level:(a,b)=>b.level-a.level||b.rarity-a.rarity||M.defs[a.base].name.localeCompare(M.defs[b.base].name,'ja'),
  name:(a,b)=>M.defs[a.base].name.localeCompare(M.defs[b.base].name,'ja')||b.level-a.level
 };
 function packItems(){
  const owned=s.inventory.filter(i=>M.defs[i.base].slot===packSlot),visible=packFilter==='all'?owned.slice():owned.filter(i=>i.rarity===Number(packFilter));
  const equipped=owned.find(i=>i.id===s.equipped[packSlot]);
  if(equipped&&!visible.includes(equipped))visible.push(equipped);
  const showStarter=packSlot==='weapon'&&(packFilter==='all'||s.equipped.weapon===null);
  if(showStarter&&packSort==='favorite')visible.push(starter);
  visible.sort(packSorters[packSort]||packSorters.default);
  if(showStarter&&packSort!=='favorite')visible.unshift(starter);
  return visible;
 }

 let buildSide=1,buildMaterial='wood';
 function buildPanel(panel){
  const labels={wood:'木材',metal:'金属'},row=node('div','buildRow');
  const side=node('select'),material=node('select');
  side.setAttribute('aria-label','建築する側');
  material.setAttribute('aria-label','建材');
  for(const n of [-1,1])side.add(new Option(n===1?'旗の右':'旗の左',n,false,n===buildSide));
  for(const [id,label] of Object.entries(labels))material.add(new Option(label+' '+s.world.materials[id],id,false,id===buildMaterial));
  side.onchange=()=>{buildSide=Number(side.value);pack()};
  material.onchange=()=>{buildMaterial=material.value;pack()};
  row.append(side,material);
  panel.append(node('strong','','増築'),row,node('small','','床の上に壁と柱を置くと天井が載ります。元の位置に残った完全な部材は撤去・移設で建材に戻ります。'));
  for(const [kind,def] of Object.entries(M.homeParts)){
   const state=api.buildOptions(buildSide,kind,buildMaterial);
   const remove=!!state.existing,mat=remove?state.existing.material:buildMaterial;
   const button=node('button','',def.name+(remove?'を撤去':'を設置')+'（'+labels[mat]+(remove?'を回収':' '+state.site.cost)+'）');
   button.disabled=!!state.reason;
   button.onclick=()=>{if(api.changePart(buildSide,kind,mat,remove)){persist();pack()}};
   const line=node('div','buildRow');
   line.append(button);
   if(state.reason)line.append(node('small','',state.reason));
   panel.append(line);
  }
 }
 let furnitureKind='workbench',furnitureOffset=0,craftBase='blade',upgradeId='',rerollId='',rerollIndex=0;
 function furniturePanel(panel){
  const row=node('div','buildRow'),kind=node('select'),offset=node('select');
  kind.setAttribute('aria-label','家具');offset.setAttribute('aria-label','旗からの距離');
  for(const [id,label] of Object.entries(M.homeFurniture))kind.add(new Option(label,id,false,id===furnitureKind));
  for(let n=0;n<=48;n++)offset.add(new Option('距離 '+n,n,false,n===furnitureOffset));
  kind.onchange=()=>{furnitureKind=kind.value;pack()};
  offset.onchange=()=>{furnitureOffset=Number(offset.value);pack()};
  row.append(kind,offset);panel.append(node('strong','','家具'),node('small','','増築と同じ側・建材を使用。距離を変えて配置し、撤去して置き直せます。'),row);
  const state=api.buildOptions(buildSide,furnitureKind,buildMaterial,furnitureOffset);
  if(!state)return;
  const remove=!!state.existing,mat=remove?state.existing.material:buildMaterial;
  const button=node('button','',remove?'家具を撤去':'家具を設置（'+(mat==='wood'?'木材':'金属')+' '+state.site.cost+'）');
  button.disabled=!!state.reason;
  button.onclick=()=>{if(api.changePart(buildSide,furnitureKind,mat,remove,furnitureOffset)){persist();pack()}};
  panel.append(button);
  if(state.reason)panel.append(node('small','',state.reason));
  panel.append(node('strong','','製作・強化'));
  if(!api.workshopReady()){panel.append(node('small','','完全な作業台を設置すると利用できます。'));return}
  const costText=c=>'木材 '+c.wood+' / 金属 '+c.metal;
  const select=node('select');select.setAttribute('aria-label','製作する装備');
  for(const [base,def] of Object.entries(M.defs))if(M.recipe(s,base))select.add(new Option(def.name,base,false,base===craftBase));
  select.onchange=()=>{craftBase=select.value;pack()};
  const recipe=M.recipe(s,craftBase),make=node('button','','製作（'+costText(recipe)+'）');
  make.disabled=s.inventory.length>=M.inventoryLimit||!M.canPay(s,recipe);
  make.onclick=()=>{if(api.craftGear(craftBase)){persist();pack()}};
  const craftRow=node('div','buildRow');craftRow.append(select,make);panel.append(craftRow);
  const local=M.regionalRecipe(s,craftBase);
  if(local){
   const technique=M.regionalCulture(s.world.home.room).technique;
   const localMake=node('button','','特産製作（'+costText(local)+'）');
   localMake.disabled=s.inventory.length>=M.inventoryLimit||!M.canPay(s,local);
   localMake.onclick=()=>{if(api.craftGear(craftBase,true)){persist();pack()}};
   const line=node('div','buildRow');line.append(localMake,node('small','',technique+'で材料を1節約。同じ装備ができます。'));panel.append(line);
  }
  const items=s.inventory.filter(i=>i.level<99),upgradeSelect=node('select');upgradeSelect.setAttribute('aria-label','強化する装備');
  if(!items.some(i=>i.id===upgradeId))upgradeId=items[0]?.id||'';
  for(const i of items)upgradeSelect.add(new Option(name(i)+' Lv.'+i.level,i.id,false,i.id===upgradeId));
  upgradeSelect.onchange=()=>{upgradeId=upgradeSelect.value;pack()};
  const cost=M.upgradeCost(s,upgradeId),up=node('button','','強化 +1'+(cost?'（'+costText(cost)+'）':''));
  up.disabled=!cost||!M.canPay(s,cost);upgradeSelect.disabled=!items.length;
  const upgradeStatus=node('small');upgradeStatus.setAttribute('role','status');upgradeStatus.hidden=true;
  up.onclick=()=>{
   if(!modal.open||!up.isConnected)return;
   if(api.upgradeGear(upgradeSelect.value)){pack();return}
   upgradeStatus.hidden=false;
   upgradeStatus.textContent=api.storageError()?'保存できなかったため、装備と建材は変更していません。':'作業台・装備・建材を確認してください。';
  };
  const upgradeRow=node('div','buildRow');upgradeRow.append(upgradeSelect,up);panel.append(upgradeRow,upgradeStatus,rerollPanel());
 }
 function rerollPanel(){
  const panel=node('section','rerollPanel'),status=node('small','');
  panel.setAttribute('aria-label','特性再抽選');status.setAttribute('role','status');
  panel.append(node('strong','','特性再抽選'),
   node('small','','レア以上の特性を1枠だけ、その装備に付いていない別の特性へ変更。効果量は装備Lvに応じます。ユニーク・お気に入り・分解ロック中は対象外です。'));
  const items=s.inventory.filter(item=>item.rarity>0&&item.affixes.length&&!M.defs[item.base].unique);
  if(!items.length){panel.append(node('small','','再抽選できる特性付き装備がありません。'));return panel;}
  const item=items.find(i=>i.id===rerollId)||items[0];
  if(item.id!==rerollId){rerollId=item.id;rerollIndex=0;}
  if(!item.affixes[rerollIndex])rerollIndex=0;
  const select=node('select'),trait=node('select');
  select.setAttribute('aria-label','再抽選する装備');trait.setAttribute('aria-label','変更する特性');
  const caption=mod=>M.affixes[mod.key].name+'（'+labels[mod.key]+' +'+mod.value+(mod.key==='crit'?'%':'')+'）';
  for(const i of items)select.add(new Option(name(i)+' Lv.'+i.level+' '+rarityNames[i.rarity]+(gearMarks(i)?' '+gearMarks(i):''),i.id,false,i===item));
  for(const [index,mod] of item.affixes.entries())trait.add(new Option(caption(mod),String(index),false,index===rerollIndex));
  select.onchange=()=>{rerollId=select.value;rerollIndex=0;pack();$('panelContent').querySelector('.rerollPanel select')?.focus()};
  trait.onchange=()=>{rerollIndex=Number(trait.value);pack();$('panelContent').querySelector('.rerollPanel select+select')?.focus()};
  const quote=M.rerollQuote(s,item.id,rerollIndex),cost='木材 '+quote.cost.wood+' / 金属 '+quote.cost.metal;
  const apply=node('button','','再抽選（'+cost+'）');
  apply.type='button';apply.disabled=!!quote.reason;
  const why={protected:'お気に入り・分解ロックを解除すると再抽選できます。',materials:'建材が不足しています。'};
  status.textContent=why[quote.reason]||'';
  apply.onclick=()=>{
   if(quote.reason||!modal.open||!panel.isConnected)return;
   const ready=()=>{if(api.workshopReady())return true;status.textContent='利用できる作業台がありません。';return false};
   if(!ready()||!confirm(name(item)+' Lv.'+item.level+'の「'+caption(quote.before)+'」を '+cost+' で置き換えますか？ 元の特性には戻せません。')||!ready())return;
   const oldAffixes=item.affixes,materials={...s.world.materials},checkpoint=s.checkpoint;
   const result=M.rerollAffix(s,quote);
   if(!result){status.textContent='装備または建材が変わったため再抽選できませんでした。';return;}
   if(!api.persist()){
    item.affixes=oldAffixes;Object.assign(s.world.materials,materials);
    if(checkpoint===undefined)delete s.checkpoint;else s.checkpoint=checkpoint;
    status.textContent='保存できなかったため、特性と建材は変更していません。';
    return;
   }
   if(Object.values(s.equipped).includes(item.id))api.equipment();
   pack();
   const current=$('panelContent').querySelector('.rerollPanel');
   current.querySelector('[role=status]').textContent=caption(result.before)+' → '+caption(result.after);
   current.querySelector('select').focus();
  };
  const row=node('div','buildRow');
  row.append(select,trait,apply);panel.append(row,status);
  return panel;
 }
 let utilityKind='tank',utilityOffset=0,utilitySection=false;
 function utilityPanel(panel){
  const row=node('div','buildRow'),kind=node('select'),offset=node('select');
  kind.setAttribute('aria-label','設備');offset.setAttribute('aria-label','設備の距離');
  for(const [id,def] of Object.entries(M.utilities))kind.add(new Option(def.name,id,false,id===utilityKind));
  for(let n=0;n<=48;n++)offset.add(new Option('距離 '+n,n,false,n===utilityOffset));
  kind.onchange=()=>{utilityKind=kind.value;pack()};offset.onchange=()=>{utilityOffset=Number(offset.value);pack()};
  row.append(kind,offset);panel.append(node('strong','','給水・給電設備'),node('small','','金属で配置。タンク→配管→散水口、発電機→配線端子→照明・防衛タレット。各接続は22セル以内。タレットは敵対する警備装置を射撃。'),row);
  const state=api.buildOptions(buildSide,utilityKind,'metal',utilityOffset);
  if(!state)return;
  const status=api.utilityStatus(buildSide,utilityKind);
  const action=(label,disabled,fn)=>{const b=node('button','',label);b.disabled=!!disabled;b.onclick=()=>{if(fn()){persist();pack()}};panel.append(b)};
  if(!state.existing)action('設備を設置（金属 '+state.site.cost+'）',state.reason,()=>api.changePart(buildSide,utilityKind,'metal',false,utilityOffset));
  else{
   const info=status?.damaged?'破損':status?.connected?'接続済み':'未接続';
   panel.append(node('small','',info+(status?.water!==undefined?' / 水量 '+status.water+'/'+M.waterCapacity:'')));
   if(status?.damaged){
    const cost=M.partRect(s.world.home,state.existing).cost;
    action('設備を修理（金属 '+cost+'）',s.world.materials.metal<cost,()=>api.repairUtility(buildSide,utilityKind));
    action('破損設備を放棄',false,()=>api.discardUtility(buildSide,utilityKind));
   }else{
    action('設備を撤去',false,()=>api.changePart(buildSide,utilityKind,'metal',true,utilityOffset));
    if(utilityKind==='tank')action('給水タンクを補充（破片 1）',status.water>=M.waterCapacity||s.shards<1,()=>api.operateUtility(buildSide,utilityKind));
    if(utilityKind==='outlet')action(status.enabled?'散水停止':'散水開始',false,()=>api.operateUtility(buildSide,utilityKind));
   }
  }
  if(state.reason)panel.append(node('small','',state.reason));
  const view=node('button','',utilitySection?'外装表示に切替':'設備断面を表示');
  view.onclick=()=>{utilitySection=api.toggleUtilitySection();pack()};panel.append(view);
 }
 function storageRow(panel,deposit){
  const equipped=Object.values(s.equipped);
  const items=deposit?s.inventory.filter(i=>!equipped.includes(i.id)):s.world.storage;
  const full=(deposit?s.world.storage:s.inventory).length>=M.inventoryLimit;
  const row=node('div','storageRow'),select=node('select');
  select.setAttribute('aria-label',deposit?'預ける装備':'取り出す装備');
  for(const item of items){
   const stats=Object.entries(values(item)).map(([k,v])=>(labels[k]||k)+'+'+v).join(' ');
   select.add(new Option(name(item)+' Lv.'+item.level+' '+rarityNames[item.rarity]+' '+stats+' '+gearMarks(item),item.id));
  }
  if(!items.length)select.add(new Option(deposit?'預けられる装備なし':'収納は空です'));
  const button=node('button','',full?(deposit?'収納が満杯':'所持品が満杯'):deposit?'預ける':'取り出す');
  button.disabled=select.disabled=full||!items.length;
  button.onclick=()=>{
   const state=api.homeOptions();
   if(state?.here&&state.clear&&M.transfer(s,select.value,deposit)){persist();pack()}
  };
  row.append(select,button);
  panel.append(row);
 }
 let stationSide=-1,stationKind='column';
 function stationPanel(panel){
  if(!api.stationAccess())return;
  const row=node('div','buildRow'),side=node('select'),kind=node('select');
  side.setAttribute('aria-label','改装する側');kind.setAttribute('aria-label','改装する部材');
  for(const n of [-1,1])side.add(new Option(n===-1?'区画西側':'区画東側',n,false,n===stationSide));
  const options={column:'既存の柱',beam:'既存の梁',braceColumn:'補強柱',braceBeam:'補強梁'};
  if(stationSide===-1&&api.stationHasStairs?.())options.stair='非常階段（通路・支柱・踊り場）';
  if(stationSide===-1&&api.stationHasCellar?.()){
   options.cellarPlatform='外庭の地下室：足場';options.cellarSeal='外庭の地下室：主入口';
  }
  if(!Object.hasOwn(options,stationKind))stationKind='column';
  for(const [id,label] of Object.entries(options))kind.add(new Option(label,id,false,id===stationKind));
  side.onchange=()=>{stationSide=Number(side.value);pack()};kind.onchange=()=>{stationKind=kind.value;pack()};
  row.append(side,kind);panel.append(node('strong','','駅舎の改装'),node('small','','所有するクリア済み区画の既存構造を補修・増設。瓦礫や家具のある場所は先に片付けてください。石材の補修は金属を消費します。'),row);
  const state=api.stationStatus(stationSide,stationKind);
  if(!state)return;
  if(stationKind.startsWith('cellar'))panel.append(node('small','','外庭の土は攻撃で掘れます。主入口を塞ぐには、右側の予備口から地上へ出られる状態が必要です。'));
  panel.append(node('small','','欠損 '+state.missing+' / '+state.total+' セル、損傷 '+state.repair+' セル'));
  const operation={stair:'非常階段を増設・補修',cellarPlatform:'地下に足場を組む',cellarSeal:'主入口を木材で塞ぐ'}[stationKind]||
   (stationKind.startsWith('brace')?'補強材を設置・修理':'既存部材を補修');
  const button=node('button','',operation+'（木材 '+state.bill.wood+' / 金属 '+state.bill.metal+'）');
  button.disabled=!!state.reason;
  button.onclick=()=>{if(api.renovateStation(stationSide,stationKind))pack()};panel.append(button);
  if(state.reason)panel.append(node('small','',state.reason));
 }
 const residentPortraits=new Map();
 const moveReasons={danger:'危険',shortage:'食料不足',return:'元の居住地が回復'};
 const supplyLabels={locked:'停止：連絡路が未開通',unsafe:'停止：通行の安全を確保できていない',supplied:'待機：配送先に十分な在庫',no_stock:'停止：出荷元の食料が不足',partial:'減便：出荷元の食料が不足',running:'運行中'};
 const foodUnits=n=>(n/1000).toLocaleString('ja-JP',{maximumFractionDigits:3});
 function residentPanel(parent,residents,settlements){
  if(!residents?.length)return;
  const section=node('details');section.setAttribute('aria-label','住民の暮らし');
  section.append(node('summary','','住民の暮らし'));
  const acts={shelter:'身を隠す',eat:'食事',seek_food:'食料を探す',rest:'休息',trade:'店番',work:'整備',evacuate:'避難',return:'帰還',barred:'法域により仕事不可'};
  for(const s of settlements||[]){
   section.append(node('small','',s.name+'：住民 '+s.population+'、受け入れ '+s.refugees+'、定住 '+s.settled+(s.returned?'、帰還後の定住 '+s.returned:'')));
  }
  for(const resident of residents){
   const person=node('section','homePanel');person.setAttribute('aria-label',resident.name);
   const place=M.map.allRooms.find(r=>r.id===resident.room).name;
   person.append(node('strong','',resident.name+' ・ '+resident.job),
    node('small','',resident.faction+' / '+place+'・'+(resident.displaced?(resident.settled?'移転先に定住':'避難先'):resident.home)),
    node('small','','行動：'+acts[resident.action]+' ｜ 空腹 '+resident.hunger+' / 疲労 '+resident.fatigue),
    node('small','','職場 '+(resident.displaced?'避難先の手伝い':resident.workplace)+' ｜ 累計 '+resident.workHours+'時間'));
   if(resident.lastMove)person.append(node('small','','直近の転居：'+moveReasons[resident.lastMove]+' ｜ 累計 '+resident.moves+'回'));
   const portrait=node('button','',resident.name+'の立ち絵');portrait.type='button';
   portrait.onclick=()=>{
    if(!residentPortraits.has(resident.id)){
     const image=node('div');image.style.maxWidth='140px';
     createCharacterPortrait(image)(resident.portrait);
     image.querySelector('canvas').setAttribute('aria-label',resident.name+'の立ち絵');
     image.querySelector('canvas').style.cssText='max-width:100%;height:auto';
     residentPortraits.set(resident.id,image);
    }
    person.append(residentPortraits.get(resident.id));portrait.remove();
   };
   person.append(portrait);section.append(person);
  }
  parent.append(section);
 }
 function ecologyPanel(el){
  const state=api.ecologyReport();if(!state)return;
  const panel=node('section','homePanel');
  panel.append(node('strong','','植生・自然資源'),node('small','','地域ごとの木質資源。少量の焼失は灰で肥沃度を上げ、連続焼失は土地を劣化させます。土壌はゲーム内1時間ごとに回復します。'));
  for(const r of state.regions){
   panel.append(node('small','',r.name+'：'+r.vegetation+' '+r.biomass+'/'+r.capacity+'（再生 '+r.regrowth+'/時）'+(r.room===state.room?'　現在地':'')));
   panel.append(node('small','','肥沃度 '+r.fertility+' / 灰 '+r.ash+' / 劣化 '+r.soilDamage+' / 累計焼失 '+r.burned));
  }
  const current=state.regions.find(r=>r.room===state.room),gather=node('button','','植生から木材を採取（最大3）');
  gather.disabled=!state.canHarvest||!current?.biomass;
  gather.onclick=()=>{if(api.gatherVegetation())pack()};
  panel.append(gather);
  if(!state.canHarvest)panel.append(node('small','','区画クリア後、建材に空きがあると採取できます。'));
  panel.append(node('strong','','動物・食物連鎖'),node('small','','ゲーム内1日ごとに植生を食べる小動物と捕食動物の個体数を更新。餌不足で減少し、十分な餌があれば繁殖します。'));
  for(const w of state.wildlife){
   const r=state.regions.find(r=>r.room===w.room);
   panel.append(node('small','',r.name+'：小動物 '+w.prey+'/'+w.preyMax+' / 捕食動物 '+w.predators+'/'+w.predatorMax+' / 餌の植生 '+w.biomass));
  }
  panel.append(node('strong','','農業・食料在庫'),node('small','','農地面積・水分・気温・肥沃度・施設稼働率から毎時生産。正常な散水口からの給水で水分が増えます。'));
  for(const f of state.farms){
   const r=state.regions.find(r=>r.room===f.room);
   panel.append(node('small','',r.name+'：食料 '+f.food+' / 生産 '+(f.rate/1000).toFixed(2)+'/時 / 農地 '+f.area+'/'+f.maxArea));
   panel.append(node('small','','水分 '+f.moisture+'% / 温度適性 '+f.temperature+'% / 肥沃度 '+f.fertility+' / 施設 '+f.facility+'%'));
  }
  panel.append(node('strong','','地域経済・食料需給'),node('small','','食料を拠点がゲーム内1日ごとに消費。累計不足は満たせなかった食料量です。需要は拠点別の暫定値。'));
  for(const e of state.economy){
   panel.append(node('small','',e.name+'：在庫 '+foodUnits(e.foodMilli)+' / 予想日産 '+foodUnits(e.dailyProduction)+' / 日量需要 '+foodUnits(e.dailyDemand)+' / 累計不足 '+foodUnits(e.shortage)));
  }
  const supply=state.supply;
  if(supply){
   const name=supply.unlocked?'旅客ホール → 旧遺失物庫':'連絡路未確立';
   panel.append(node('strong','','食料配送'),node('small','',name+' ｜ '+supplyLabels[supply.status]));
   if(supply.unlocked)panel.append(node('small','','配送先在庫 '+foodUnits(supply.target)+' / 目標 '+foodUnits(supply.desired)+' ・ 不足 '+foodUnits(supply.gap)));
   panel.append(node('small','','前回 '+foodUnits(supply.last)+' / 累計 '+foodUnits(supply.total)+'　開通した安全な通路で1時間ごとに最大2。停止中の便は繰り越しません。'));
  }
  residentPanel(panel,state.residents,state.settlements);
  const farm=state.farms.find(f=>f.room===state.room),row=node('div','buildRow');
  const plus=node('button','','農地を拡張（木材1）'),minus=node('button','','農地を縮小');
  plus.disabled=!state.canFarm||farm.area>=farm.maxArea||s.world.materials.wood<1;
  minus.disabled=!state.canFarm||farm.area<=0;
  plus.onclick=()=>{if(api.resizeFarm(1))pack()};minus.onclick=()=>{if(api.resizeFarm(-1))pack()};
  row.append(plus,minus);panel.append(row);
  el.append(panel);
 }
 function factionPanel(parent,report,organization){
  if(!report)return;
  const section=node('details');section.setAttribute('aria-label','地域の勢力');
  const names=Object.fromEntries(report.factions.map(f=>[f.id,f.name]));
  const relations={cooperate:'協力',neutral:'中立',hostile:'敵対'};
  section.append(node('summary','','地域の勢力'),node('small','',report.relation.between.map(id=>names[id]).join(' と ')+'：'+relations[report.relation.state]+'（'+report.relation.value+'）'));
  section.append(node('small','','所属：'+(names[report.affiliation]||'なし')));
  const mood={friendly:'友好',neutral:'中立',wary:'警戒'};
  for(const event of report.history.slice().reverse()){
   section.append(node('small','',event.kind==='join'?'所属：'+names[event.faction]:'反応：'+names[event.faction]+'（'+mood[event.stance]+'）'));
  }
  for(const f of report.factions){
   const entry=node('section','homePanel');entry.setAttribute('aria-label',f.name);
   entry.append(node('strong','',f.name),node('small','','指導者 '+f.leader+' ｜ '+f.government),node('small','','政策：'+f.policy),
    node('small','','支配地域：'+(f.territories.join('、')||'なし')),node('small','','評判 '+(report.reputation[f.id]??0)),
    node('small','','統治力 '+f.governance+' ／ 警備力 '+f.security+' ／ 食料経済 '+f.economy));
   section.append(entry);
  }
  if(organization){
   const area=node('section','homePanel');area.setAttribute('aria-label','探索者の自治会');
   const active=organization.current,flag={founded:'結成済み',independent:'独立',disputed:'対立中'};
   area.append(node('strong','','探索者の自治会'),node('small','','状態：'+(active?flag[active.status]:'未結成')));
   if(organization.clear){
    for(const [kind,label,allowed] of [['found','自治会を結成',organization.canFound],['independent','独立を宣言',organization.canIndepend],['dissolve','自治会を解散',organization.canDissolve]]){
     if(kind==='found'&&active||kind==='independent'&&active?.status!=='founded'||kind==='dissolve'&&!active)continue;
     const b=node('button','',label);b.type='button';b.disabled=!allowed;
     b.onclick=()=>{if(api.changeOrganization(kind)){const reopened=section.open;pack();const details=parent.querySelector('details[aria-label="地域の勢力"]');if(details)details.open=reopened;}};
     area.append(b);
    }
   }
   area.append(node('small','','結成は自分の安全な拠点で。独立には1時間経過と食料在庫4以上が必要。'));
   section.append(area);
  }
  const historyLabels={found:'結成',independent:'独立',conflict:'対立',peace:'対立解消',dissolve:'解散・消滅'};
  for(const event of (report.organizationHistory||[]).slice().reverse()){
   const room=M.map.allRooms.find(r=>r.id===event.room);
   section.append(node('small','','自治会の履歴：'+room.name+'・'+historyLabels[event.kind]));
  }
  for(const event of report.succession||[]){
   section.append(node('small','',names[event.faction]+'：'+event.fromName+'の死亡後、'+event.toName+'が継承（'+event.policyName+'）'));
  }
  for(const t of report.territories){
   if(!t.owner)section.append(node('small','',t.name+'：中立'));
   section.append(node('small','',t.name+'の法域：'+t.law+' ｜ 来訪者の通行 '+(t.visitorEntry?'可':'不可')+' ・ 取引 '+(t.visitorTrade?'可':'不可')+' ・ 作業 '+(t.visitorWork?'可':'不可')));
   const local=M.regionalCulture(t.room);
   if(local)section.append(node('small','',t.name+'：'+local.culture+' ｜ '+local.technique+'（得意 '+slots[local.specialty]+'、選好 '+slots[local.preferred]+'）'));
  }
  section.append(node('small','','数値は地域の稼働率・食料在庫・所属住民を反映した指標です。'));
  parent.append(section);
 }
 function facilityPanel(el){
  const report=api.facilityReport();if(!report)return;
  factionPanel(el,report.polity,report.organization);
  const panel=node('section','homePanel');
  const clock=report.clock;
  panel.append(node('strong','','世界時計　'+clock.time.label+'　'+(clock.time.phase==='day'?'昼':'夜')));
  const duration=t=>{const m=Math.floor(t/M.worldTicksPerMinute);return Math.floor(m/60)+'時間'+m%60+'分'};
  for(const r of clock.regions){
   panel.append(node('small','',r.name+'：滞在 '+duration(r.local)+' / 不在 '+duration(r.away)+' / 最終現地更新 '+(r.local?M.worldTime(r.lastLocal).label:'未滞在')+' / 最終集計 '+M.worldTime(r.lastObserved).label+' / 遠隔給水処理 '+M.worldTime(r.waterAt).label+' / 遠隔排水 '+r.remoteWater+'単位'));
  }
  panel.append(node('small','','ゲーム内1分＝60更新。停止中・終了中は進みません。不在区画の水は粒子を生成せず集計・排水。再訪や保存時に未処理分を反映します。'));
  panel.append(node('strong','','地域の気候'));
  for(const c of report.climates){
   const room=M.map.allRooms.find(r=>r.id===c.room);
   panel.append(node('small','',room.name+'：'+c.climateName+' / '+c.temperature+'℃ / 湿度 '+Math.round(c.humidity*100)+'% / '+(c.wind>=0?'東向き':'西向き')+' '+Math.abs(c.wind).toFixed(2)));
  }
  panel.append(node('small','','温度・湿度・通風はゲーム内の環境係数。炎・酸素・煙・放熱・水接触に反映します。'));
  panel.append(node('strong','','地域の施設稼働率'));
  for(const r of report.rates){
   panel.append(node('small','',r.name+'　'+Math.round(r.rate*100)+'%（'+r.available+'/'+r.total+' セル）'));
  }
  panel.append(node('small','','構造・家具・設置部材の利用可能な物理セルから算出。経済活動そのものではありません。'));
  const labels={damage:'損傷',repair:'修理',recovery:'復旧',install:'設置',remove:'撤去'},causes={impact:'衝撃',explosion:'爆発',fire:'火災',collapse_or_displacement:'崩落・移動',renovation:'改装',repair:'修理',salvage:'回収',construction:'建築',dismantle:'解体',unknown:'不明'};
  const roomName=id=>M.map.allRooms.find(r=>r.id===id).name;
  const atLabel=at=>at==null?'時刻不明':M.worldTime(at).label;
  const route=e=>roomName(e.from)+' → '+roomName(e.to);
  const history=[
   ...report.events.map(e=>({at:e.at,text:roomName(e.room)+'：'+e.name+' '+labels[e.kind]+' '+e.quantity+'セル / '+causes[e.cause]+' / '+(e.actor==='player'?'自分':e.actor==='environment'?'環境':'行為者不明')})),
   ...report.regional.freight.slice(-4).map(e=>({...e,text:'食料配送：'+route(e)+' ｜ 実移送 '+foodUnits(e.amount)+' ｜ '+supplyLabels[e.status]})),
   ...report.regional.residents.slice(-4).map(e=>({...e,text:e.name+'の'+(e.reason==='return'?'帰還':'転居')+'：'+route(e)+' ｜ '+moveReasons[e.reason]}))
  ].sort((a,b)=>(b.at??-1)-(a.at??-1));
  if(history.length||report.regional.market.length)panel.append(node('strong','','最近の世界変化'));
  for(const e of history){
   const line=node('small','',atLabel(e.at)+' '+e.text);
   if(e.id)line.dataset.historyId=e.id;
   panel.append(line);
  }
  if(report.regional.market.length){
   panel.append(node('strong','','取引所の提示価格（記録時点）'));
   for(const e of report.regional.market.slice(-4).reverse()){
    const line=node('small','',atLabel(e.at)+' '+roomName(e.room)+'：'+M.defs[e.base].name+' ｜ '+(e.price===null?'基準品の店頭在庫なし':'提示 '+e.price+'破片'));
    line.dataset.historyId=e.id;panel.append(line);
   }
   panel.append(node('small','','成約額ではありません。食料や店の在庫など、複数の要因を反映します。'));
  }
  el.append(panel);
 }
 function homePanel(el){
  const state=api.homeOptions(true);
  if(!state)return;
  const home=s.world.home,room=M.map.allRooms.find(r=>r.id===home?.room);
  const panel=node('section','homePanel');
  panel.append(node('strong','',home?'アジト　'+room.name+' ・ '+home.x+', '+home.y:'アジトを設置'));
  if(home)panel.append(node('small','',state.owned?'所有者：プレイヤー':'所有者：警備勢力（操作不可）'));
  const hint=!state.clear?'この区画の敵を倒すと設置・移動できます。':
   state.here?'現在地はアジトです。':!state.place?'平らで熱くない足場に立ってください。':
   home&&!state.travel?'帰るにはアジトの区画をクリアし、足場を確保してください。':'場所は次の遠征にも残ります。';
  panel.append(node('small','',hint));
  if(!state.here){
   const place=node('button','',home?'ここに移設':'ここに設置');
   place.disabled=!state.place;
   place.onclick=()=>{if((!home||confirm('現在のアジトをここに移設しますか？ 元の位置に残った完全な部材は建材に戻ります。'))&&api.placeHome())pack()};
   panel.append(place);
   if(home){
    if(state.create){
     const create=node('button','','別のアジトを設置');
     create.onclick=()=>{if(api.createOutpost())pack()};panel.append(create);
    }
    const travel=node('button','','アジトに戻る');
    travel.disabled=!state.travel;
    travel.onclick=()=>{if(api.travelHome())close()};
    panel.append(travel);
    if(state.fallback){
     const nearby=node('button','','近くの安全地点に戻る');
     nearby.onclick=()=>{if(api.travelHome(true))close()};
     panel.append(nearby,node('small','','旗の位置は変えず、周辺の足場に降り立ちます。'));
    }
   }
  }
  if(state.outposts.length){
   panel.append(node('strong','','他の拠点'));
   for(const base of state.outposts){
    const r=M.map.allRooms.find(r=>r.id===base.room),row=node('div','buildRow');
    row.append(node('small','',r.name+' ・ '+base.x+' / '+(base.owner===M.playerOwner?'自分':'警備勢力')));
    const visit=node('button','','移動・切替');visit.disabled=!base.visit;
    visit.onclick=()=>{if(api.visitOutpost(base.room))close()};row.append(visit);
    if(base.fallback){
     const nearby=node('button','','周辺の安全地点へ移動・切替');
     nearby.onclick=()=>{if(api.visitOutpost(base.room,true))close()};row.append(nearby);
    }
    panel.append(row);
   }
  }
  if(state.here&&state.clear){
   panel.append(node('small','','収納 '+s.world.storage.length+' / '+M.inventoryLimit+'　装備中の品は預けられません。移設後も中身は残ります。'));
   storageRow(panel,true);
   storageRow(panel,false);
   if(state.workAllowed){buildPanel(panel);furniturePanel(panel);utilityPanel(panel);}
   else panel.append(node('small','','法域により建築・製作は制限中。収納は利用できます。'));
  }
  stationPanel(panel);
  el.append(panel);
  ecologyPanel(el);
  facilityPanel(el);
 }
 let marketMessage='';
 function marketPanel(el,redraw=pack,trade=api.shopTrade){
  const state=api.shopReport?.();if(!state)return;
  const section=node('section','homePanel');section.id='marketPanel';section.setAttribute('aria-label','旅客ホールの取引所');
  section.append(node('strong','','旅客ホールの取引所'));
  if(!state.open){section.append(node('small','',state.restricted?'法域により現在は取引できません。':'旅客ホールの敵を倒すと取引できます。'));el.append(section);return;}
  section.append(node('small','','残高 '+state.balance+'破片 ・ 店の在庫 '+state.buy.length+'/'+state.limit),
   node('small','','地域の食料が不足し、店の在庫が減ると値上がりします。装備中の品は売れません。'),
   node('small','','地域の選好：'+slots[state.preferred]+'には通常より高い値段が付きます。'));
  const regions={full_inventory:'所持品が満杯',shards:'破片が不足',equipped:'装備中',full_market:'店の在庫が満杯',full_shards:'破片の上限'};
  for(const [side,offers,label,verb] of [['buy',state.buy,'買う品','購入'],['sell',state.sell,'売る品','売却']]){
   const line=node('div','buildRow'),select=node('select'),button=node('button','',verb);
   button.type='button';select.setAttribute('aria-label',label);
   select.append(new Option(offers.length?label+'を選ぶ':(side==='buy'?'売り切れ':'売る品がありません'),''));
   for(const [i,o] of offers.entries())select.append(new Option(name(o.item)+' Lv.'+o.item.level+' ('+rarityNames[o.item.rarity]+') '+o.price+'破片'+(o.reason?' / '+regions[o.reason]:''),String(i+1)));
   const selected=()=>offers[Number(select.value)-1];
   const compare=panel==='field'?node('small','fieldMarketComparison'):null;
   const sync=()=>{
    const o=selected();button.disabled=!o||!!o.reason;button.textContent=o?verb+'（'+o.price+'破片）':verb;
    if(!compare)return;
    compare.hidden=!o;
    if(!o)return;
    const current=s.inventory.find(item=>item.id===s.equipped[M.defs[o.item.base].slot]);
    const chosen=values(o.item),worn=values(current);
    const differences=Object.keys(labels).flatMap(k=>{
     const n=chosen[k]||0,delta=n-(worn[k]||0);
     return n||side==='buy'&&delta?[labels[k]+' '+n+(side==='buy'&&delta?'（'+(delta>0?'+':'')+delta+'）':'')]:[];
    });
    compare.textContent=(side==='buy'?name(current)+'との比較：':name(o.item)+'：')+(differences.join(' / ')||'能力補正なし');
   };
   select.onchange=sync;sync();
   button.onclick=()=>{
    const o=selected();if(!o||o.reason||!button.isConnected)return;
    const result=trade(side,o.item.id,o.price);
    marketMessage=result==='ok'?name(o.item)+'を'+verb+'しました。':result==='save_failed'?'保存できなかったため、取引を取り消しました。':
     result==='unavailable'?'ここでは取引できません。取引所で開き直してください。':'取引できませんでした。価格と在庫を確認してください。';
    redraw();
   };
   line.append(select,button);section.append(line);if(compare)section.append(compare);
  }
  const message=node('div','',marketMessage);message.setAttribute('role','status');section.append(message);el.append(section);
 }
 let lifestyleMessage='';
 function lifestylePanel(el){
  const state=api.lifestyleReport?.();if(!state)return;
  const panel=node('section','homePanel');panel.setAttribute('aria-label','生活の行動');
  panel.append(node('strong','','生活の行動'),node('small','','どれも任意。食事や休息をしなくても遠征できます。'));
  if(!state.clear){panel.append(node('small','','区画が安全になると利用できます。'));el.append(panel);return;}
  const result=node('p','',lifestyleMessage);result.setAttribute('role','status');
  const act=(label,kind,enabled,id)=>{const b=node('button','',label);b.type='button';b.disabled=!enabled;
   b.onclick=()=>{lifestyleMessage=api.lifestyleAction(kind,id).message;pack()};return b;};
  const row=node('div','buildRow');
  row.append(act('食事（食料1 / HP最大12回復）','eat',state.canEat),
   act('アジトで休息（1時間 / HP最大20回復）','rest',state.canRest));
  panel.append(row);
  if(!state.here)panel.append(node('small','','休息は自分のアジトの旗の近くでできます。'));
  for(const resident of state.locals){
   panel.append(act(resident.name+'と話す','talk',true,resident.id));
   if(resident.join)panel.append(act(resident.faction+'に所属する','join',true,resident.id));
  }
  if(state.canTrade){
   const trade=node('button','','取引所を見る');trade.type='button';
   trade.onclick=()=>{const shop=$('marketPanel');shop.scrollIntoView({block:'nearest'});shop.querySelector('select')?.focus()};
   panel.append(trade);
  }
  panel.append(result);el.append(panel);
 }
 function bulkSalvagePanel(result){
  const section=node('section','gearBulk'),preview=node('div','gearBulkPreview'),status=node('small','gearHint',result);
  const show=node('button','','一括分解の確認');
  show.type='button';
  show.setAttribute('aria-expanded','false');
  preview.hidden=true;
  status.setAttribute('role','status');
  section.append(node('p','gearHint','タブや絞り込みに関係なく、所持装備全体が対象です。装備中・分解ロック中・お気に入りの品は除外します。'),show,preview,status);
  show.onclick=()=>{
   if(!preview.hidden){
    show.setAttribute('aria-expanded','false');preview.hidden=true;
    return;
   }
   status.textContent='';
   const quote=M.bulkSalvageQuote(s);
   preview.replaceChildren(node('strong','',quote.items.length+'個を分解 → 破片 +'+quote.reward));
   if(quote.items.length){
    const list=node('ul','gearBulkItems');
    for(const item of quote.items)list.append(node('li','',name(item)+' Lv.'+item.level+' / '+rarityNames[item.rarity]));
    preview.append(list);
   }
   if(quote.reason)preview.append(node('p','gearHint',quote.reason==='empty'?'分解できる装備がありません。':'破片の所持上限を超えるため、一括分解できません。'));
   const actions=node('div','gearBulkActions'),cancel=node('button','','キャンセル'),apply=node('button','','この'+quote.items.length+'個を分解する');
   cancel.type=apply.type='button';
   cancel.onclick=()=>{show.click();show.focus()};
   apply.disabled=!!quote.reason;
   apply.onclick=()=>{
    if(!modal.open||!section.isConnected||preview.hidden)return;
    const {inventory,shards}=s;
    if(!M.bulkSalvage(s,quote)){
     show.click();show.focus();
     status.textContent='所持品か破片の残高が変わりました。もう一度対象を確認してください。';
     return;
    }
    if(!api.persist()){
     s.inventory=inventory;s.shards=shards;
     status.textContent='保存できなかったため、分解していません。';
     return;
    }
    pack(quote.items.length+'個を分解し、破片を'+quote.reward+'個回収しました。');
    $('panelContent').querySelector('.gearBulk > button').focus();
   };
   actions.append(cancel,apply);
   preview.append(actions);show.setAttribute('aria-expanded','true');preview.hidden=false;cancel.focus();
  };
  return section;
 }
 let skillTreeExpanded=false;
 function skillTreePanel(){
  const tree=M.skillTreeReport(s),section=node('details','skillTree');
  section.open=skillTreeExpanded;
  section.ontoggle=()=>{if(section.isConnected)skillTreeExpanded=section.open};
  section.append(node('summary','','スキルツリー　残り '+tree.available+' pt'),
   node('p','gearHint','Lv.'+tree.pointLevels.join('・')+'で1 ptずつ（最大 '+tree.pointLevels.length+' pt）。各スキル1 pt。習得後は取り消せません。'));
  const branches=node('div','skillBranches'),status=node('p','gearHint');
  status.setAttribute('role','status');
  for(const branch of tree.branches){
   const group=node('section','skillBranch');
   group.append(node('h3','',branch.name));
   const list=node('ol');
   for(const skill of branch.nodes){
    const line=node('li',skill.status==='learned'?'skillLearned':'');
    const effects=Object.entries(skill.bonus).map(([key,value])=>(key==='health'?'最大HP':key==='crit'?'会心率':labels[key])+' +'+value+(key==='crit'?'%':'')).join('　');
    const action={learned:'習得済み',prerequisite:'前のスキルが必要',points:'ポイント不足',ready:'1 ptで習得'};
    const learn=node('button','',action[skill.status]);
    learn.type='button';learn.disabled=skill.status!=='ready';
    learn.setAttribute('aria-label',skill.name+'：'+action[skill.status]);
    line.append(node('b','',skill.name),node('small','gearHint',effects));
    if(skill.condition)line.append(node('small','gearHint','条件：'+skill.condition+'を習得'));
    line.append(learn);list.append(line);
    learn.onclick=()=>{
     if(!modal.open||!section.isConnected||!confirm(skill.name+'を1 ptで習得しますか？ 習得後は取り消せません。'))return;
     const previous=s.learnedSkills;
     if(!M.learnSkill(s,skill.id))return;
     if(!api.persist()){
      s.learnedSkills=previous;
      status.textContent='保存できなかったため、習得していません。';
      return;
     }
     api.equipment();
     skillTreeExpanded=true;
     pack();
     const current=$('panelContent').querySelector('.skillTree');
     current.querySelector('[role=status]').textContent=skill.name+'を習得しました。';
     current.querySelector('summary').focus();
    };
   }
   group.append(list);branches.append(group);
  }
  section.append(branches,status);
  return section;
 }
 function gearCatalogPanel(){
  const {entries,total}=M.catalogReport(s),panel=node('details','gearCatalog');
  panel.append(node('summary','','装備図鑑 '+entries.length+' / '+total),
   node('p','gearHint','Lv.5以降、敵がまれにレジェンダリー装備を落とします。'));
  if(!entries.length){
   panel.append(node('p','gearHint','回収・購入・制作で入手した装備がここに載ります。'));
   return panel;
  }
  panel.append(node('p','gearHint','Lv.1 の基準性能（ユニーク以外は通常品質）。手放した装備も残ります。'));
  const list=node('ul','gearCatalogItems');
  for(const {base,slot,rarity,stats} of entries){
   const line=node('li');
   line.append(node('b','',M.defs[base].name),node('span','gearHint',
    [slots[slot],rarityNames[rarity],...Object.entries(stats).map(([key,value])=>(labels[key]||key)+' +'+value)].join('　')));
   const special=uniqueCaption(base);
   if(special)line.append(node('span','gearMarks',special));
   list.append(line);
  }
  panel.append(list);
  return panel;
 }
 function pack(bulkResult=''){
  const el=$('panelContent');el.replaceChildren();const st=M.stats(s);
  const top=node('div','gearTop');top.append(node('span','','Lv.'+s.level+'　所持 '+s.inventory.length+'/'+M.inventoryLimit+'　破片 '+s.shards),node('span','gearTotals','攻撃 +'+st.damage+'　防御 +'+st.armor+'　HP +'+st.health));el.append(top,skillTreePanel(),gearCatalogPanel());
  lifestylePanel(el);
  marketPanel(el);
  const sets=M.gearSetReport(s);el.append(gearSetPanel(sets));
  const tabs=node('div','gearTabs');for(let slot of Object.keys(slots)){let b=node('button','',slots[slot]);b.type='button';b.setAttribute('aria-pressed',String(packSlot===slot));b.onclick=()=>{packSlot=slot;packSelected=s.equipped[slot];pack()};tabs.append(b);}el.append(tabs,bulkSalvagePanel(bulkResult));
  const current=currentItem(packSlot),items=packItems();let selected=items.find(i=>i.id===packSelected)||current||items[0];packSelected=selected?.id??null;
  const worn=node('section','gearCurrent');worn.append(weaponIcon(current));let wornText=node('div','gearInfo');wornText.append(node('small','','現在の装備'),node('b','',name(current)),node('span','gearHint',action(current)||Object.entries(values(current)).map(([k,v])=>(labels[k]||k)+' +'+v).join('　')||'なし'));worn.append(wornText);el.append(worn);
  const layout=node('div','gearLayout'),list=node('section','gearList');list.append(node('h3','','所持'+slots[packSlot]));
  const filters=node('div','gearFilters'),sort=node('select'),rarity=node('select');
  filters.style.cssText='display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;margin:0 0 8px';
  for(const [id,label] of [['default','装備中優先'],['favorite','お気に入り優先'],['rarity','レアリティ順'],['level','レベル順'],['name','名前順']])sort.add(new Option(label,id,false,id===packSort));
  for(const [id,label] of [['all','全レアリティ'],['3','レジェンダリーのみ'],['2','エピックのみ'],['1','レアのみ'],['0','通常のみ']])rarity.add(new Option(label,id,false,id===packFilter));
  sort.setAttribute('aria-label','所持品の並び順');rarity.setAttribute('aria-label','所持品のレアリティ絞り込み');
  sort.style.cssText=rarity.style.cssText='width:100%;min-height:42px;padding:4px 6px;font-size:13px';
  sort.onchange=()=>{packSort=sort.value;pack()};rarity.onchange=()=>{packFilter=rarity.value;pack()};
  filters.append(sort,rarity);
  if(packFilter!=='all'||packSort!=='default'){const reset=node('button','','並び順と絞り込みを解除');reset.type='button';reset.style.cssText='grid-column:1/-1;min-height:40px;font-size:12px';reset.onclick=()=>{packSort='default';packFilter='all';pack()};filters.append(reset)}
  list.append(filters,node('small','gearHint',items.length+'件表示 / 所持 '+s.inventory.length+'/'+M.inventoryLimit));
  if(!items.length)list.append(node('p','gearEmpty',packFilter!=='all'?'条件に合う装備はありません。':'まだありません。敵を倒して装備を回収しよう。'));
  if(packSlot==='weapon'&&items.length===1)list.append(node('p','gearEmpty','新しい武器は敵からドロップします。'));
  const grid=node('div','gearGrid');
  for(const item of items){
   const b=node('button','gearCard'),equipped=item.id===s.equipped[packSlot],marks=gearMarks(item);
   b.type='button';
   b.setAttribute('aria-pressed',String(item===selected));
   b.setAttribute('aria-label',name(item)+' Lv.'+item.level+(equipped?' 装備中':'')+(marks?' '+marks:''));
   b.style.setProperty('--rarity',M.rarities[item.rarity].color);
   b.append(weaponIcon(item),node('b','',name(item)),node('small','gearHint',action(item)||slots[packSlot]),node('span','gearMeta',item.starter?'初期装備':rarityNames[item.rarity]+' Lv.'+item.level+(M.defs[item.base].unique?' / ユニーク':'')));
   if(equipped)b.append(node('span','gearEquipped','装備中'));
   if(marks)b.append(node('span','gearMarks',marks));
   b.onclick=()=>{packSelected=item.id;pack()};
   grid.append(b);
  }
  list.append(grid);layout.append(list);
  const detail=node('section','gearDetail');detail.append(node('h3','','選択中'));
  if(selected){let title=node('div','gearDetailTitle');title.append(weaponIcon(selected),node('b','',name(selected)),node('small','gearHint',action(selected)||slots[packSlot]));detail.append(title);
   const special=uniqueCaption(selected.base);
   if(special)detail.append(node('p','gearMarks',special));
   const set=!selected.starter&&sets.find(set=>set.pieces.some(piece=>piece.base===selected.base));
   if(set)detail.append(node('p','gearHint',set.name+'：'+(set.active?'発動中':'未発動')+'（'+setEffects(set)+'）'));
   const a=values(selected),b=values(current),keys=[...new Set([...Object.keys(a),...Object.keys(b)])];if(keys.length){let table=node('div','gearStats');for(let k of keys){let diff=(a[k]||0)-(b[k]||0),row=node('div','gearStat');row.append(node('span','',labels[k]||k),node('b','',String(a[k]||0)),node('span',diff>0?'gearPlus':diff<0?'gearMinus':'gearHint',diff===0?'±0':(diff>0?'+':'')+diff));table.append(row);}detail.append(table);}else detail.append(node('p','gearHint','基本性能の武器'));
   let equipped=selected.id===s.equipped[packSlot],equip=node('button','gearEquip',equipped?'装備中':selected.starter?'初期ガンブレードを装備':'装備する');equip.disabled=equipped;equip.onclick=()=>{if(selected.starter)s.equipped.weapon=null;else M.equip(s,selected.id);api.equipment();persist();pack()};detail.append(equip);
   if(!selected.starter)detail.append(flagControls(selected));
   if(!selected.starter&&!equipped){
    const salvage=node('button','gearSalvage',selected.locked?'分解ロック中':'分解 +'+(2+selected.rarity*3)+'破片');
    salvage.disabled=!!selected.locked;
    salvage.onclick=()=>{if(M.salvage(s,selected.id)){packSelected=s.equipped[packSlot];persist();pack()}};
    detail.append(salvage);
   }
  }else detail.append(node('p','gearEmpty','装備を選択'));
  layout.append(detail);el.append(layout);
  const recover=node('button','gearRecovery','破片6でHPを40回復');recover.disabled=s.shards<6||!api.canHeal();recover.onclick=()=>{if(s.shards>=6&&api.canHeal()){s.shards-=6;api.heal(40);persist();pack()}};el.append(recover);
  const {wood,metal}=s.world.materials;
  const salvage=api.salvageOffer();
  if(wood||metal||salvage)el.append(node('p','gearHint','建材　木材 '+wood+'　金属 '+metal));
  if(salvage){
   const collect=node('button','gearRecovery',salvage.name+'の残骸を撤去して建材を回収');
   collect.disabled=!salvage.available;
   const outcome=node('p','gearHint','');outcome.hidden=true;outcome.setAttribute('role','status');
   collect.onclick=()=>{
    if(api.recoverFurniture(salvage.id))pack();
    else{
     outcome.hidden=false;
     outcome.textContent=api.storageError?.()?'保存できなかったため、建材は残骸に残しました。':'回収できません。';
    }
   };
   el.append(node('p','gearHint','回収予定：木材 '+salvage.wood+' ／ 金属 '+salvage.metal+(salvage.available?'':'（建材の空きが足りません）')),collect,outcome);
  }
  homePanel(el);
  if(api.demoLab)return;
  const controls=node('details','saveControls');
  controls.append(node('summary','','中断セーブ・バックアップ'));
  controls.append(node('p','','次回は区画の入口から再開します。HP・敵の残りHP・未回収品・背景の壁の損傷を保存します。アジトと収納、元の位置に残った完全な増築部材、撤去済みの家具と建材は次の遠征にも引き継ぎます。地形・破片・未回収の家具・現在地は初期化されます。'));
  const status=node('p','');status.setAttribute('role','status');
  const save=node('button','','今の進行を保存');
  save.onclick=()=>{status.textContent=api.persist()?'このブラウザに保存しました。':'保存できません。ファイルに書き出してください。'};
  const download=node('button','','ファイルに書き出す');
  download.onclick=()=>{
   api.persist();
   const a=node('a',''),url=URL.createObjectURL(new Blob([JSON.stringify(s)],{type:'application/json'}));
   a.href=url;a.download='particle-world-'+Date.now()+'.json';a.click();
   setTimeout(()=>URL.revokeObjectURL(url),10000);
  };
  const input=node('input','');input.type='file';input.accept='.json,application/json';input.hidden=true;
  const load=node('button','','ファイルから復元');load.onclick=()=>input.click();
  input.onchange=async()=>{
   const file=input.files[0];input.value='';if(!file)return;
   try{
    const next=file.size<=1024*1024&&M.readSave(await file.text());
    if(!next){status.textContent='セーブ形式が不正です。現在のデータは変更していません。';return}
    if(!load.isConnected||!modal.open||!confirm('Lv.'+next.level+'・所持品'+next.inventory.length+'個のデータで現在の進行を置き換えますか？'))return;
    if(!api.importProfile(next)){status.textContent='復元できません。ブラウザの保存容量を確認してください。';return}
    if(modal.open)close();
   }catch{status.textContent='ファイルを読み込めませんでした。'}
  };
  controls.append(save,download,load,input,status);el.append(controls);
 }
 function editor(el){
  el.innerHTML='<div class="characterLayout"><div id="editorPortrait"></div><div class="characterControls"><div class="buttons" id="presets" aria-label="プリセット"></div><div id="appearanceFields"></div></div></div>';
  const draw=createCharacterPortrait($('editorPortrait'));
  const inputs=new Map();
  const groups=[
   ['素体とパーツ',[
    ['sex','素体',['男性','女性']],['body','体型',['細身','標準','がっしり']],
    ['hair','髪型',CharacterArt.labels.hair],['face','表情',CharacterArt.labels.face],
    ['eyes','目',CharacterArt.labels.eyes],['brows','眉',CharacterArt.labels.brows],
    ['clothing','衣服',CharacterArt.labels.clothing],['accessory','アクセサリー',CharacterArt.labels.accessory]
   ]],
   ['色', [['skin','肌'],['hairColor','髪の色'],['eyeColor','瞳'],['clothColor','服の色'],['accent','差し色']]],
   ['アクセサリーの調整',[
    ['accessoryX','横位置',[-60,60,1]],['accessoryY','縦位置',[-60,60,1]],
    ['accessoryRotation','回転',[-180,180,1]],['accessoryScale','倍率',[.4,2,.05]]
   ]]
  ];
  const update=()=>{persist();draw(s.appearance)};
  M.presets.forEach((preset,i)=>{
   let button=document.createElement('button');
   button.textContent=['測量士','観測員','整備士'][i];
   button.onclick=()=>{
    s.appearance={...preset};
    for(const [key,input] of inputs) input.value=s.appearance[key];
    update();
   };
   $('presets').append(button);
  });
  for(const [title,fields] of groups){
   const group=document.createElement('fieldset');
   const legend=document.createElement('legend');
   legend.textContent=title;
   group.append(legend);
   for(const [key,name,options] of fields){
    const label=document.createElement('label');
    label.className='appearanceField';
    label.textContent=name;
    let input;
    if(typeof options?.[0]==='string'){
     input=document.createElement('select');
     options.forEach((text,i)=>input.add(new Option(text,i)));
    }else{
     input=document.createElement('input');
     input.type=options?'range':'color';
     if(options) [input.min,input.max,input.step]=options;
    }
    input.value=s.appearance[key];
    input.setAttribute('aria-label',name);
    input.oninput=()=>{
     s.appearance[key]=input.type==='color'?input.value:Number(input.value);
     update();
    };
    inputs.set(key,input);
    label.append(input);
    group.append(label);
   }
   $('appearanceFields').append(group);
  }
  draw(s.appearance);
 }
 function refresh(){let status=$('characterSave');if(status)status.textContent=api.storageError?.()?'保存できません。画面を移動すると編集内容が失われます。':'外見を自動保存済み（このブラウザ）';$('progression').textContent=`Lv.${s.level} · XP ${s.xp}/5 · 破片 ${s.shards} · 遠征成功 ${s.runs}`;renderObjective()}
 function mode(active){bar.hidden=context.hidden=!active;directJump.hidden=directDash.hidden=active;document.body.classList.toggle('expedition',active);if(active)firstGuide.sync();if(!active){fieldConversation(null);contextPreview('');result(null);clearDropComparison();if(modal.open)close()}refresh()}
 function characterMode(){const screen=document.createElement('section');screen.id='characterScreen';screen.innerHTML='<h1>キャラクタークリエイト</h1><p class="characterHelp">遠征に出る探索者の外見を選びます。</p><div id="standaloneEditor"></div><p id="characterSave" class="characterSave" role="status"></p><button id="characterPlay" class="characterPlay">ゲームプレイへ</button>';document.querySelector('main').append(screen);editor($('standaloneEditor'));$('characterPlay').onclick=()=>api.start();refresh()}
 return {mode:active=>{mode(active);applyTouchLayout(active)},refresh,result,contextPreview,fieldConversation,previewDrop,clearDropComparison,characterMode,objective:text=>{lastObjective=text;renderObjective()},open,openFieldService,closeFieldService,paused:()=>modal.open};
};
