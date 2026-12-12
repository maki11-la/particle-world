/* Expedition panels and standalone character editor. */
window.createExpeditionUI=function(api){
 const M=Expedition,s=api.save;
 const style=document.createElement('link');style.rel='stylesheet';style.href='expedition.css';document.head.append(style);
 const frame=document.createElement('div');frame.id='playfield';document.getElementById('game').before(frame);frame.append(document.getElementById('game'));
 const bar=document.createElement('section');bar.id='expeditionBar';bar.hidden=true;bar.innerHTML='<div class="row"><b id="journey">遠征</b><span id="progression"></span></div><p id="objective" aria-live="polite"></p><div class="buttons"><button id="packOpen">装備・所持品</button><button id="journeyAction">周囲を調べる</button><button id="replay">新しい遠征</button></div><small>移動 A/D・←/→　Space 二段ジャンプ　Shift パリィ（長押しガード）　F 斬撃・3段コンボ（ガンブレードは長押しして離すと射撃）　G 射撃／特殊攻撃。光る装備へ近づくと回収。</small>';
 document.getElementById('combatHUD').after(bar);bar.before(document.querySelector('[data-key]').closest('.row'));
 const modal=document.createElement('dialog');modal.id='expeditionDialog';modal.innerHTML='<div class="row"><b id="panelTitle"></b><button id="panelClose" aria-label="編集を閉じる">閉じる</button></div><div id="panelContent"></div>';document.body.append(modal);
 let panel='',lastObjective='';
 function renderObjective(){const warning=api.storageError?.()?'保存できません（このタブ内のみ保持）':'';$('objective').textContent=lastObjective+(warning?' / '+warning:'')}
 const $=id=>document.getElementById(id);
 function persist(){api.persist();refresh()}
 function close(){modal.close();api.pause(false);panel=''}
 modal.addEventListener('cancel',e=>{e.preventDefault();close()});$('panelClose').onclick=close;
 function open(kind){if(kind!=='pack')return;panel=kind;api.pause(true);$('panelTitle').textContent='装備と所持品';pack();if(!modal.open)modal.showModal()}
 $('packOpen').onclick=()=>open('pack');$('journeyAction').onclick=()=>api.interact();$('replay').onclick=()=>api.start();
 function describe(item){if(!item)return '未装備';let r=M.rarities[item.rarity],values=M.itemStats(item);return `${M.defs[item.base].name} · ${r.name} Lv.${item.level} / ${Object.entries(values).map(([k,v])=>(M.affixes[k]?.unit||k)+' +'+v).join(' / ')}`}
 function pack(){
  const el=$('panelContent');el.replaceChildren();
  const info=document.createElement('p');let stats=M.stats(s);info.textContent=`Lv.${s.level} / 破片 ${s.shards} / 所持 ${s.inventory.length}/36 ｜ 攻撃 +${stats.damage} 防御 +${stats.armor} HP +${stats.health} 会心 ${stats.crit}% 命中回復 ${stats.leech} 熱 ${stats.fire}`;el.append(info);
  const help=document.createElement('p');help.textContent='装備を選ぶと現在の同部位と比較。吸収は命中回復、火花は接触地形を加熱、堅牢は被ダメージ軽減。装備中の品は分解できません。';el.append(help);
  for(let slot of ['weapon','armor','charm']){let row=document.createElement('p');row.textContent=({weapon:'武器',armor:'防具',charm:'護符'})[slot]+'：'+(slot==='weapon'&&!s.equipped.weapon?'初期ガンブレード':describe(s.inventory.find(i=>i.id===s.equipped[slot])));el.append(row)}
  const starter=document.createElement('button');starter.textContent=s.equipped.weapon?'初期ガンブレードを装備':'初期ガンブレード装備中';starter.disabled=!s.equipped.weapon;starter.onclick=()=>{s.equipped.weapon=null;api.equipment();persist();pack()};el.append(starter);
  const arsenal=document.createElement('div');arsenal.className='buttons';for(let w of M.weaponVariants.filter(w=>w.special)){let b=document.createElement('button');let item=s.inventory.find(i=>i.base===w.key);b.textContent=w.name+'｜'+w.action;b.disabled=!!item&&s.equipped.weapon===item.id||!item&&((s.claimedWeapons||[]).includes(w.key)||s.inventory.length>=36);b.onclick=()=>{let i=s.inventory.find(i=>i.base===w.key);if(!i){if(!s.claimedWeapons)s.claimedWeapons=[];if(s.claimedWeapons.includes(w.key)||s.inventory.length>=36)return;i={id:'arsenal-'+w.key,base:w.key,rarity:0,level:1,affixes:[]};s.inventory.push(i);s.claimedWeapons.push(w.key);}M.equip(s,i.id);api.equipment();persist();pack()};arsenal.append(b);}let arsenalTitle=document.createElement('p');arsenalTitle.textContent='新武器：試用装備（各種1回無料支給）';el.append(arsenalTitle,arsenal);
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
 function mode(active){bar.hidden=!active;document.body.classList.toggle('expedition',active);if(!active&&modal.open)close();refresh()}
 function characterMode(){const screen=document.createElement('section');screen.id='characterScreen';screen.innerHTML='<h1>キャラクタークリエイト</h1><p class="characterHelp">遠征に出る探索者の外見を選びます。</p><div id="standaloneEditor"></div><p id="characterSave" class="characterSave" role="status"></p><button id="characterPlay" class="characterPlay">ゲームプレイへ</button>';document.querySelector('main').append(screen);editor($('standaloneEditor'));$('characterPlay').onclick=()=>api.start();refresh()}
 return {mode,refresh,characterMode,objective:text=>{lastObjective=text;renderObjective()},open,paused:()=>modal.open};
};
