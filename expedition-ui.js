/* Original reusable editor. All edits compose existing SVG layers locally. */
window.createExpeditionUI=function(api){
 const M=Expedition,s=api.save;
 const style=document.createElement('link');style.rel='stylesheet';style.href='expedition.css';document.head.append(style);
 const frame=document.createElement('div');frame.id='playfield';document.getElementById('game').before(frame);frame.append(document.getElementById('game'));
 const portrait=document.createElement('div');portrait.id='portrait';portrait.hidden=true;frame.append(portrait);
 const bar=document.createElement('section');bar.id='expeditionBar';bar.hidden=true;bar.innerHTML='<div class="row"><b id="journey">遠征</b><span id="progression"></span></div><p id="objective" aria-live="polite"></p><div class="buttons"><button id="packOpen">装備・所持品</button><button id="journeyAction">周囲を調べる</button><button id="replay">新しい遠征</button></div><small>移動 A/D・←/→　跳ぶ Space　回避 Shift　攻撃 F（長押しで溜め）。光る装備へ近づくと回収。外見は能力に影響しません。</small>';
 document.getElementById('combatHUD').after(bar);bar.before(document.querySelector('[data-key]').closest('.row'));
 const modal=document.createElement('dialog');modal.id='expeditionDialog';modal.innerHTML='<div class="row"><b id="panelTitle"></b><button id="panelClose" aria-label="編集を閉じる">閉じる</button></div><div id="panelContent"></div>';document.body.append(modal);
 let panel='',lastObjective='';
 function renderObjective(){const warning=api.storageError?.()?'保存できません（このタブ内のみ保持）':'';$('objective').textContent=lastObjective+(warning?' / '+warning:'')}
 const $=id=>document.getElementById(id);
 function persist(){api.persist();refresh()}
 function close(){modal.close();api.pause(false);panel=''}
 modal.addEventListener('cancel',e=>{e.preventDefault();close()});$('panelClose').onclick=close;
 function open(kind){panel=kind;api.pause(true);$('panelTitle').textContent=kind==='pack'?'装備と所持品':'探索者の外見';kind==='pack'?pack():editor();if(!modal.open)modal.showModal()}
 $('packOpen').onclick=()=>open('pack');$('journeyAction').onclick=()=>api.interact();$('replay').onclick=()=>api.start();
 function describe(item){if(!item)return '未装備';let r=M.rarities[item.rarity],values=M.itemStats(item);return `${M.defs[item.base].name} · ${r.name} Lv.${item.level} / ${Object.entries(values).map(([k,v])=>(M.affixes[k]?.unit||k)+' +'+v).join(' / ')}`}
 function pack(){
  const el=$('panelContent');el.replaceChildren();
  const info=document.createElement('p');let stats=M.stats(s);info.textContent=`Lv.${s.level} / 破片 ${s.shards} / 所持 ${s.inventory.length}/36 ｜ 攻撃 +${stats.damage} 防御 +${stats.armor} HP +${stats.health} 会心 ${stats.crit}% 命中回復 ${stats.leech} 熱 ${stats.fire}`;el.append(info);
  const help=document.createElement('p');help.textContent='装備を選ぶと現在の同部位と比較。吸収は命中回復、火花は接触地形を加熱、堅牢は被ダメージ軽減。装備中の品は分解できません。';el.append(help);
  for(let slot of ['weapon','armor','charm']){let row=document.createElement('p');row.textContent=({weapon:'武器',armor:'防具',charm:'護符'})[slot]+'：'+describe(s.inventory.find(i=>i.id===s.equipped[slot]));el.append(row)}
  const recover=document.createElement('button');recover.textContent='破片 6 → HPを40回復';recover.disabled=s.shards<6||!api.canHeal();recover.onclick=()=>{if(s.shards>=6&&api.canHeal()){s.shards-=6;api.heal(40);persist();pack()}};el.append(recover);
  if(!s.inventory.length){let p=document.createElement('p');p.textContent='敵を倒して、落ちた装備を回収しよう。';el.append(p)}
  for(let item of s.inventory){
   const card=document.createElement('article');card.className='item';card.style.borderColor=M.rarities[item.rarity].color;
   let title=document.createElement('b');title.textContent=describe(item);title.style.color=M.rarities[item.rarity].color;card.append(title);
   let current=s.inventory.find(i=>i.id===s.equipped[M.defs[item.base].slot]),diff=document.createElement('p'),a=M.itemStats(item),b=M.itemStats(current);diff.textContent='装備との差：'+[...new Set([...Object.keys(a),...Object.keys(b)])].map(k=>(M.affixes[k]?.unit||k)+' '+((a[k]||0)-(b[k]||0)>=0?'+':'')+((a[k]||0)-(b[k]||0))).join(' / ');card.append(diff);
   let equip=document.createElement('button');equip.textContent=current===item?'装備中':'装備する';equip.disabled=current===item;equip.onclick=()=>{M.equip(s,item.id);api.equipment();persist();pack()};card.append(equip);
   let salvage=document.createElement('button');salvage.textContent=`分解 +${2+item.rarity*3}破片`;salvage.disabled=current===item;salvage.onclick=()=>{if(M.salvage(s,item.id)){persist();pack()}};card.append(salvage);el.append(card);
  }
 }
 function editor(el=$('panelContent')){
  el.innerHTML='<div class="characterLayout"><div id="editorPortrait"></div><div><div class="buttons" id="presets"></div><div id="appearanceFields"></div></div></div>';
  M.presets.forEach((preset,i)=>{let button=document.createElement('button');button.textContent='プリセット '+(i+1);button.onclick=()=>{s.appearance={...preset};persist();editor(el)};$('presets').append(button)});
  const selects={face:['細い','標準','丸い'],eyes:['切れ長','標準','丸い'],brows:['上がり','標準','下がり'],hair:['ショート','ロング','スパイク'],body:['細身','標準','がっしり'],clothing:['襟付き','胸当て','ベスト'],accessory:['なし','髪飾り','ゴーグル']};
  const labels={face:'輪郭',eyes:'目',brows:'眉',hair:'髪型',body:'体型',clothing:'服',accessory:'アクセサリー',skin:'肌',hairColor:'髪色',eyeColor:'瞳',clothColor:'服の色',accent:'差し色',accessoryX:'アクセサリー X',accessoryY:'アクセサリー Y',accessoryRotation:'回転',accessoryScale:'倍率'};
  for(let key of Object.keys(s.appearance)){let label=document.createElement('label');label.className='appearanceField';label.textContent=labels[key];let input;if(selects[key]){input=document.createElement('select');selects[key].forEach((name,i)=>{let option=document.createElement('option');option.value=i;option.textContent=name;input.append(option)})}else{input=document.createElement('input');input.type=typeof s.appearance[key]==='string'?'color':'range';if(input.type==='range'){let [lo,hi,step]=key==='accessoryScale'?[.4,2,.05]:key==='accessoryRotation'?[-180,180,1]:[-60,60,1];input.min=lo;input.max=hi;input.step=step}}input.value=s.appearance[key];input.setAttribute('aria-label',labels[key]);input.oninput=()=>{s.appearance[key]=input.type==='color'?input.value:Number(input.value);persist();$('editorPortrait').innerHTML=M.portrait(s.appearance)};label.append(input);$('appearanceFields').append(label)}
  $('editorPortrait').innerHTML=M.portrait(s.appearance);
 }
 function refresh(){if(!portrait.hidden)portrait.innerHTML=M.portrait(s.appearance);let status=$('characterSave');if(status)status.textContent=api.storageError?.()?'保存できません。画面を移動すると編集内容が失われます。':'外見を自動保存済み（このブラウザ）';$('progression').textContent=`Lv.${s.level} · XP ${s.xp}/5 · 破片 ${s.shards} · 遠征成功 ${s.runs}`;renderObjective()}
 function mode(active){bar.hidden=portrait.hidden=!active;document.body.classList.toggle('expedition',active);if(!active&&modal.open)close();refresh()}
 function characterMode(){const screen=document.createElement('section');screen.id='characterScreen';screen.innerHTML='<h1>キャラクタークリエイト</h1><p class="characterHelp">外見専用デモ。編集したキャラクターはゲームプレイに反映されます。</p><div id="standaloneEditor"></div><p id="characterSave" class="characterSave" role="status"></p><button id="characterPlay" class="characterPlay">ゲームプレイへ</button>';document.querySelector('main').append(screen);editor($('standaloneEditor'));$('characterPlay').onclick=()=>api.start();refresh()}
 return {mode,refresh,characterMode,objective:text=>{lastObjective=text;renderObjective()},open,paused:()=>modal.open};
};
