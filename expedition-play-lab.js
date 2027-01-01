/* Mobile-first controls for the ordinary expedition engine, not a second simulation. */
(function(root){
'use strict';
const presets=[
 ['free','自由実験室','設備を置いたり、敵・粒子を組み合わせて試す'],
 ['fracture','構造・破壊・光と影','木・石・鉄の構造を切断。足場、倒壊、破断と遮光を見る'],
 ['fire','燃焼・煙・空気','木を燃やし、煙の流れ、消火、水を重ねて蒸気を試す'],
 ['natural-chemistry','自然素材・物質反応','左から吸水・石灰岩の溶解・溶岩と雪・灰の生成・鉄の酸化・泥の乾燥。実際の粒子と熱を観察する'],
 ['nature-gases','気体と霧・胞子','炭酸ガス・火山蒸気・地霧・胞子の上下、風、壁と熱の反応を観察'],
 ['utilities','配管・電源・増築','設置済みの配管、照明、発電機と建築を壊す／直す'],
 ['boost-hammer-aim','ブーストハンマー：全方向照準','攻撃ボタンをドラッグして離す。マウスで狙って長押しも可能。土・石・鉄の床や壁を攻撃して反力を比較する'],
 ['chain-sword','チェーンブレード：節剣','攻撃を1回押すと節が開いてしなり、命中で接続、空振りで直剣に戻る'],
 ['chain-sword-traction','チェーンブレード：全方向・引き寄せ','タップまたは狙う方向へドラッグして離すと武器を振る。遠くの敵や地形に先端で命中すると接続。敵に近づくと追撃キック。地形は小さな欠損なら近くに掛け直す。左右で振り子、ジャンプまたは再タップで解除。'],
 ['chain-sword-cover','チェーンブレード：遮蔽','鉄の壁に止められる節と、手前の折り返しを比較する'],
 ['ledge-mantle','パルクール：段差を上る','段差の前で状況ボタン（E）。手をついて上がる'],
 ['parry','パリィ・体勢・反撃','眼前の敵とパリィタイミングを確認する'],
];
const tools=[
 ['play','通常操作（配置しない）'],['enemy','敵を出す'],['material','粒子・素材を置く'],
 ['water','水を流す'],['fire','着火'],['heat','加熱'],['cool','消火'],['freeze','強冷却（水を凍らせる）'],
 ['gas-mineral','炭酸ガス'],['gas-volcanic','火山蒸気'],['gas-fog','地霧'],['gas-spore','胞子'],
 ['cut','切断'],['blast','衝撃を加える'],
];
function build({canvas,rooms,enemies,materials,visit,reset,place,clear,pause,weapon,weapons,where,applyPreset,wind,clock}){
 const panel=document.createElement('section');panel.id='playLabPanel';panel.className='playLabPanel';
 const n=(tag,text)=>{const el=document.createElement(tag);if(text)el.textContent=text;return el;};
 const status=n('output','通常操作。物を置くには「タップで配置」を選択。');status.setAttribute('role','status');
 const choose=(key,name,opts)=>{
  const label=n('label',name),select=n('select');select.id=key;
  for(const [value,text] of opts)select.add(new Option(text,value));
  label.append(select);return {label,select};
 };
 const button=(text,fn)=>{const b=n('button',text);b.type='button';b.addEventListener('click',fn);return b;};
 const notice=value=>{status.textContent=value;};
 const header=n('div');header.className='playLabHeader';
 header.append(n('h1','現象ラボ'),n('small','本編と同じ仕組み。キャンペーン・設定は読み書きせず、閉じると実験は消えます。'));
 const load=choose('playLabPreset','実験',presets.map(([id,title])=>[id,title]));
 const room=choose('playLabRoom','区画',rooms),equip=choose('playLabWeapon','武器',weapons);
 const windControl=choose('playLabWind','風', [['','区画の風'],[-1.1,'左向き'],[0,'無風'],[1.1,'右向き']]);
 windControl.select.addEventListener('change',()=>notice(wind(windControl.select.value)));
 const instructions=n('p',presets[0][2]);
 const setup=n('details');setup.id='playLabSetup';setup.append(n('summary','実験・区画・武器を選ぶ'));
 const start=button('実験を開く',()=>{
  stopped=false;pause(false);stop.textContent='一時停止';
  kind.select.value='play';updateTool();
  notice(applyPreset(load.select.value));room.select.value=where();equip.select.value=load.select.value==='boost-hammer-aim'?'boostHammer':load.select.value.startsWith('chain-sword')?'chainBlade':'blade';windControl.select.value='';setup.open=false;
 });
 load.select.addEventListener('change',()=>{instructions.textContent=presets.find(p=>p[0]===load.select.value)[2];});
 room.select.addEventListener('change',()=>{notice(visit(room.select.value));});
 equip.select.addEventListener('change',()=>{notice(weapon(equip.select.value));});
 const commands=n('div');commands.className='playLabActions';let stopped=false;
 const stop=button('一時停止',()=>{stopped=!stopped;pause(stopped);stop.textContent=stopped?'再開':'一時停止';notice(stopped?'一時停止中。配置できます。':'再開しました。');});
 commands.append(stop,button('敵を消す',()=>notice(clear())),button('まっさらにする',()=>{
  reset();stopped=false;pause(false);stop.textContent='一時停止';room.select.value=where();load.select.value='free';equip.select.value='blade';windControl.select.value='';
  kind.select.value='play';updateTool();instructions.textContent=presets[0][2];notice('ラボを初期化しました。');
 }));
 const kind=choose('playLabTool','タップで配置',tools),enemy=choose('playLabEnemy','敵',enemies),
  material=choose('playLabMaterial','素材',materials),size=choose('playLabSize','大きさ',[[1,'1 粒子'],[4,'4 × 4'],[8,'8 × 8']]);
 function updateTool(){
  enemy.label.hidden=kind.select.value!=='enemy';
  material.label.hidden=size.label.hidden=kind.select.value!=='material';
  canvas.classList.toggle('labPlacement',kind.select.value!=='play');
 }
 kind.select.addEventListener('change',()=>{updateTool();notice(kind.select.value==='play'?'通常操作に戻りました。':'ゲーム画面の置きたい場所をタップ。');});
 canvas.addEventListener('pointerdown',e=>{
  if(kind.select.value==='play'||!e.isPrimary||e.button!==0)return;
  e.preventDefault();e.stopImmediatePropagation();
  notice(place(e,kind.select.value,enemy.select.value,Number(material.select.value),Number(size.select.value)));
 },{capture:true});
 const placement=n('div');placement.className='playLabControls';
 placement.append(kind.label,enemy.label,material.label,size.label);
 const open=n('div');open.className='playLabControls';open.append(load.label,room.label,equip.label,windControl.label,button("時刻を1時間進める",()=>notice(clock())));
 const guide=n('details');guide.append(n('summary','本編の現象と試し方'));
 for(const [,title,note] of presets.slice(1))guide.append(n('p',title+'：'+note));
 guide.append(n('p','回収・クラフト・商取引・組織・環境など、メニューや地域の条件がある現象は通常操作で進めます。敵を消してから安全に探索できます。全イベントを直接呼び出すボタンはありません。'));
 setup.append(open,instructions,start);
 panel.append(header,placement,commands,status,setup,guide);
 canvas.parentElement.before(panel);room.select.value=where();updateTool();
}
root.ExpeditionPlayLab={build};
})(window);
