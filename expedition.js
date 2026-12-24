/* Original Particle World progression data and reusable portrait layers. No remote assets. */
(function(root){
'use strict';
const archiveRelic='archiveEcho';
const defs={
 blade:{name:'残光のガンブレード',slot:'weapon',tool:4,damage:5},
 coat:{name:'探索者のコート',slot:'armor',armor:3,health:10},
 charm:{name:'炉心の護符',slot:'charm',health:8},
 [archiveRelic]:{name:'残響の護符',slot:'charm',health:3,
  unique:Object.freeze({name:'残響の守り',parryHeal:3,source:'旧遺失物庫の保管箱（1回限り）'})}
};
// Shared data definitions: fictional weapon variants use the existing four animation families.
const weaponVariants=[
 {"key":"boostHammer","name":"ブーストハンマー","tool":16,"family":"hammer","special":"boost","power":10,"cooldown":25,"duration":13,"weight":95,"damage":6,"actorPower":25,"tint":"#f0b76b","action":"推進打撃","scaleX":1,"scaleY":1},
 {"key":"shotgun","name":"ショットガン","tool":17,"family":"hammer","special":"shotgun","power":4,"cooldown":18,"duration":8,"weight":32,"damage":3,"actorPower":12,"tint":"#b9ccd7","action":"散弾射撃","scaleX":1,"scaleY":1},
 {"key":"chainBlade","name":"チェーンブレード","tool":18,"family":"sword","special":"chain","power":7,"cooldown":16,"duration":8,"weight":55,"damage":4,"actorPower":16,"tint":"#e9bc72","action":"節剣で斬る","scaleX":1,"scaleY":1},
 {"key":"gravityGun","name":"グラビティガン","tool":19,"family":"hammer","special":"gravity","power":3,"cooldown":16,"duration":8,"weight":34,"damage":2,"actorPower":10,"tint":"#67e9e2","action":"吸引 / 射出","scaleX":1,"scaleY":1},
 {"key":"harpoon","name":"インパクトアンカー","tool":20,"family":"hammer","special":"harpoon","power":8,"cooldown":19,"duration":12,"weight":64,"damage":4,"actorPower":21,"tint":"#a4ceda","action":"アンカー射出","scaleX":1,"scaleY":1},
 {"key":"powerFist","name":"バーストアーム","tool":21,"family":"hammer","special":"fist","power":7,"cooldown":14,"duration":8,"weight":50,"damage":4,"actorPower":19,"tint":"#e2a269","action":"衝撃波射出","scaleX":1,"scaleY":1},
 {"key":"flamethrower","name":"火炎放射器","tool":22,"family":"hammer","special":"flame","power":0,"cooldown":12,"duration":8,"weight":48,"damage":3,"actorPower":0,"tint":"#d9a261","action":"持続放射・加熱・延焼","scaleX":1,"scaleY":1}
];
for(const w of weaponVariants)defs[w.key]={name:w.name,slot:'weapon',tool:w.tool,damage:w.damage};
const gearKeys=Object.keys(defs);
const weaponKeys=gearKeys.filter(k=>defs[k].slot==='weapon');
const otherKeys=gearKeys.filter(k=>defs[k].slot!=='weapon'&&!defs[k].unique);
// Set membership lives on base keys, never on rolled instances or save data.
const gearSets=[
 {id:'expedition',name:'遠征隊シリーズ',pieces:['blade','coat'],bonus:{armor:2,health:4}},
 {id:'furnace',name:'炉心整備シリーズ',pieces:['boostHammer','charm'],bonus:{damage:2}}
];
const retiredWeapons=new Set(['maul','lance','axe','dagger','sabre','claymore','rapier','halberd','mace','scythe','pike']);
const map={
 name:'旧環状線・第七中継所',story:'閉鎖された地下交通施設。表側は旅客ホール、奥側は保守工房。無人の警備装置が残る。',
 width:310,
 rooms:[
  {id:'hall',name:'旅客ホール',depth:0,description:'旧改札・待合区画。奥へ続く保守扉が二つある。',theme:'station',palette:['#15232c','#314552','#59717b','#c6a66d'],spawn:28,doors:[{x:76,to:'workshop',arrival:76,label:'保守通路・西',direction:'奥へ'},{x:245,to:'workshop',arrival:245,label:'保守通路・東',direction:'奥へ'}],extract:289,extractLabel:'旅客ホール東端',
   passage:{flag:'archiveOpen',hint:'壁にひびが入っている。金色の印に向かって通常攻撃。',color:'#ffda84',x:135,to:'archive',arrival:60,label:'旧遺失物庫',direction:'倉庫へ'},
   // Hall mezzanine and storage box. Each tier has its own bonds.
   upperDeck:[
    [[11,62,28,3,4],[12,65,3,11,4],[35,65,3,11,4]],
    [[18,53,14,2,4],[18,55,2,5,4],[30,55,2,5,4],[18,60,14,2,4]]
   ],
   objects:[{id:'hall.bench',type:'bench',x:40,name:'待合ベンチ'},{id:'hall.case',type:'crate',x:167,name:'手荷物箱'},{id:'hall.upper-case',type:'crate',x:167,raise:5,name:'積まれた手荷物箱'}],
   enemies:[['scout',117,'hall.west'],['gunner',211,'hall.east']]},
  {id:'workshop',name:'保守工房',depth:1,description:'電力設備・部品庫・作業台。旅客ホールの奥に広がる。',theme:'industrial',palette:['#211f29','#433a45','#736069','#d2a66c'],spawn:76,doors:[{x:76,to:'hall',arrival:76,label:'保守通路・西',direction:'手前へ'},{x:245,to:'hall',arrival:245,label:'保守通路・東',direction:'手前へ'},{x:285,to:'factory',arrival:28,label:'旧組立工場',direction:'工場へ'}],
   sprinkler:{x:156,radius:25},
   passage:{flag:'shortcutOpen',hint:'青い通風口に向かって通常攻撃。ホール東端への近道が開く。',
    color:'#87f2ed',x:115,to:'hall',arrival:273,label:'東端への近道',direction:'東端へ'},
   objects:[{id:'workshop.parts',type:'crate',x:45,name:'部品箱'},{id:'workshop.bench',type:'workbench',x:146,name:'作業台'},{id:'workshop.tools',type:'crate',x:151,raise:6,name:'作業台上の部品箱'},{id:'workshop.cabinet',type:'cabinet',x:211,name:'工具棚'}],
   enemies:[['charger',119,'workshop.west'],['guard',189,'workshop.mid'],['shield',270,'workshop.east']]}
 ]
};
// Optional areas do not affect the extraction requirement in map.rooms.
const archive={
 id:'archive',name:'旧遺失物庫',depth:2,theme:'archive',spawn:60,
 description:'中央に固有品の保管箱。攻撃で開き、落ちた報酬に触れて回収する。',
 palette:['#1b2027','#443e39','#846e50','#ffcf86'],
 doors:[{x:60,to:'hall',arrival:135,label:'旧改札',direction:'戻る'}],
 cache:{x:152,shards:6,relic:archiveRelic,name:'固有品の保管箱'},enemies:[],
 objects:[{id:'archive.records',type:'cabinet',x:89,name:'書類棚'},{id:'archive.case',type:'crate',x:210,name:'古い荷箱'}]
};
const factory={
 id:'factory',name:'旧組立工場',depth:3,theme:'factory',spawn:28,
 description:'荷物用昇降機で架台の上へ行ける。搬送路の東側に大型警備機「組立重機」がいる。',
 floorAccess:'lift',
 floorStops:[{id:1,x:96,foot:112},{id:2,x:96,foot:68,span:[89,107]}],
 floorSupports:[[72,6],[73,6],[74,6],[127,6],[128,6],[129,6]],
 palette:['#172725','#2a4942','#578174','#edcf75'],
 doors:[{x:28,to:'workshop',arrival:285,label:'保守工房',direction:'工房へ'},{x:273,to:'lab',arrival:29,label:'旧環境研究所',direction:'研究所へ'}],
 upperDeck:[
  [[71,68,62,3,6],[72,71,3,41,6],[127,71,3,41,6]],
  [[78,63,11,5,4],[108,64,13,4,4]]
 ],
 objects:[{id:'factory.rack',type:'cabinet',x:153,name:'組立部品棚'},{id:'factory.pallet',type:'crate',x:229,name:'未出荷の荷箱'}],
 // Preserve the original guard checkpoint slot, including cleared saves.
 enemies:[['boss',192,'factory.east']]
};
const lab={
 id:'lab',name:'旧環境研究所',depth:4,theme:'lab',spawn:29,
 description:'観測槽と天井下の計測台が残る。東西の連絡扉から隣の区画へ進める。',
 palette:['#131f34','#2b4568','#65a5c3','#a9eeff'],
 doors:[{x:29,to:'factory',arrival:273,label:'旧組立工場',direction:'工場へ'},{x:274,to:'ruin',arrival:31,label:'崩落した旧庁舎',direction:'廃ビルへ'}],
 upperDeck:[
  [[93,78,28,2,6],[93,80,2,32,6],[119,80,2,32,6],[97,70,20,8,7]],
  [[145,63,44,2,4],[146,65,2,47,6],[185,65,2,47,6]]
 ],
 cache:{x:63,shards:2,name:'補給箱'},
 defense:{x:172,y:101,invader:'lab.mid',integrity:3},
 objects:[{id:'lab.instrument',type:'workbench',x:195,name:'計測機器の作業台'},{id:'lab.samples',type:'cabinet',x:218,name:'試料保管庫'}],
 enemies:[['gunner',158,'lab.mid']]
};
// Local floor contacts of the stair flight. The original 2F landing
// keeps its own separate body and supports, including in old saves.
const ruinLegacyLanding=[[143,72,31,4,2],[148,76,4,36,2]];
const ruinLanding=[...ruinLegacyLanding,[146,109,8,3,2]];
const ruinStairFeet=[67,68,69,70,71,72,73,74,75,77,78,79,
 100,101,102,103,104,105,106,107,136,137,138,139,140,141,142,143,146,147,148,149,150,151,152,153];
// One local exposed courtyard. Its real soil surface rises to 106;
 // the existing grid and the rest of the ruin keep their original heights.
const ruinCellar={
 west:38,east:66,surface:106,bed:130,inside:[44,65],mouth:[46,53],escape:[55,65],
 landing:{x:67,y:90},liner:[43,66],linerTop:120,
 platform:[[44,124,9,1,4],[44,125,2,5,4]],platformFeet:[44,45],
 seal:[[43,105,12,1,4]],sealFeet:[43,44,45]
};
const ruin={
 id:'ruin',name:'崩落した旧庁舎',depth:5,theme:'ruin',spawn:31,
 description:'外壁の抜けた廃ビル。非常階段があり、東側をエリート警備機が巡回している。',
 floorAccess:'emergency',
 floorStops:[{id:1,x:124,foot:112},{id:2,x:158,foot:72,span:[143,174]}],
 stairDeck:0,stairLanding:ruinLanding,legacyUpperLanding:ruinLegacyLanding,cellar:ruinCellar,
 floorSupports:ruinStairFeet.map(x=>[x,2]),
 palette:['#302723','#57483d','#a18363','#ffd895'],
 doors:[{x:31,to:'lab',arrival:274,label:'旧環境研究所',direction:'研究所へ'},{x:267,to:'trial',arrival:31,label:'増設試験線',direction:'試験線へ'}],
 upperDeck:[
  // The first tread is a regular walking step; the original risers use
  // the context climb. The bridge and upper landing are independent:
  // real broad footings share their loads instead of crushing narrow feet.
  [[67,106,9,6,2],[76,99,18,3,2],[77,101,3,11,2],
   [84,91,19,3,2],[92,83,19,3,2],[99,76,12,3,2],[102,79,4,33,2],
   [111,76,32,3,2],[139,79,4,33,2],[100,109,8,3,2],[136,109,8,3,2]],
  [...ruinLanding,[190,80,22,4,2],[203,84,4,28,2]]
 ],
 objects:[{id:'ruin.desk',type:'bench',x:165,name:'窓口の古い机'},{id:'ruin.box',type:'crate',x:248,name:'残された保管箱'}],
 // Keep the original scout slot. v1 checkpoints reuse its HP and reward
 // record, including saves made before the elite replaced it.
 enemies:[['elite',213,'ruin.east']]
};
// The optional test track has a traversable floor and isolated, short
// hurdles. These constraints reserve a launch, clearance and landing for
// every jump. Destruction can later alter the track like any other area.
const trialEntry=31,trialReturn=282,trialSeed=0x394a17;
function validateTrialCourse(rects){
 if(!Array.isArray(rects)||rects.length>5)return false;
 if(rects.some(r=>!Array.isArray(r)||r.length!==5||!r.every(Number.isInteger)))return false;
 let pad=trialEntry;
 for(const [x,y,w,h,m] of [...rects].sort((a,b)=>a[0]-b[0])){
  if(x-pad<24||w<5||w>11||h<3||h>7||y+h!==112||![2,4,6].includes(m))return false;
  pad=x+w;
 }
 return trialReturn-pad>=24;
}
function generateTrialCourse(seed){
 let value=seed>>>0;
 const pick=limit=>{value=(Math.imul(value,1664525)+1013904223)>>>0;return (value>>>16)%limit;};
 const course=[72,118,164,210].map(bay=>{
  const x=bay+pick(8),w=5+pick(7),h=3+pick(5);
  return [x,112-h,w,h,[2,4,6][pick(3)]];
 });
 if(!validateTrialCourse(course))throw Error('Invalid trial track');
 return course;
}
const trial={
 id:'trial',name:'増設試験線',depth:6,theme:'trial',spawn:trialEntry,
 description:'障害物を越えた先に非常口と戻り口がある。さらに右へ進むと広い開拓地へ続く。',
 // The clear gap beyond the last obstacle leaves room for both the
 // emergency exit and the salvage encounter at x=253.
 extract:233,extractRadius:6,extractLabel:'試験線の非常口',
 palette:['#262135','#483858','#806b99','#e3cdff'],
 doors:[{x:trialEntry,to:'ruin',arrival:267,label:'旧庁舎への入口',direction:'入口へ戻る'},
  {x:trialReturn,to:'ruin',arrival:273,label:'試験線の戻り口',direction:'旧庁舎へ帰る'}],
 upperDeck:generateTrialCourse(trialSeed).map(rect=>[rect]),objects:[],enemies:[]
};
// Stable appended slots preserve v1 region coordinates and IDs.
const frontierSeed=0x54d19a27,frontierGenerationCurrent=3;
const frontierTypes=[
 ['荒野の入口','grassland',['#293e4a','#769496','#536d52','#d7d2a1']],
 ['根の森','forest',['#192f34','#5c8067','#354e3d','#b3c78e']],
 ['錆の集落','settlement',['#493e41','#ad8970','#715953','#eac291']],
 ['断層地帯','cliffs',['#3b4658','#99a8a9','#637078','#e0d4ad']],
 ['水の低地','wetland',['#223e47','#759d9c','#416e6c','#bee4cd']],
 ['旧採掘区','mine',['#36353e','#82746e','#55505b','#deb28c']],
 ['砂礫の平原','desert',['#56443d','#c6a77b','#8a6d54','#f4dca6']],
 ['風の台地','plateau',['#303c50','#8493b1','#566779','#cedde7']],
 ['段丘の採掘跡','terrace',['#263039','#636575','#6b5b51','#e1c395']]
];
const frontierRooms=frontierTypes.map(([name,biome,palette],i)=>({
 id:'frontier'+i,name,depth:7+i,theme:'frontier',biome,frontier:i,palette,spawn:28,
 description:i===8?'地下の採掘跡と高台を、地続きの坂で往復できる。':'地続きの未開拓地。地形・資源・廃構造物はワールドシードから生成される。',
 doors:[],objects:[],enemies:[],
 ...(i>=7?{extract:i===8?303:280,extractLabel:name+'の帰還地点'}:{})
}));
map.allRooms=[...map.rooms,archive,factory,lab,ruin,trial,...frontierRooms];
// Pure, order-independent generation. Segments are internal storage, not rooms
// that require doors. The flat margins and gradual slopes permit walking.
function generateFrontier(seed,index){
 if(!Number.isInteger(index)||index<0||index>=frontierRooms.length)throw RangeError('frontier index');
 let v=(seed^Math.imul(index+1,0x9e3779b9))>>>0;
 const pick=n=>{v=(Math.imul(v,1664525)+1013904223)>>>0;return (v>>>8)%n;};
 const biome=frontierRooms[index].biome,heights=Array(310).fill(112),rects=[];
 // The vertical proof area uses authored collision terraces in the runtime.
 if(biome==='terrace')return {heights,rects,cave:false,biome};
 const amp=[7,10,4,19,4,10,12,16][index],peaks=Array.from({length:6},()=>pick(amp+1));
 for(let x=24;x<286;x++){
  const t=(x-24)/262*5,k=Math.min(4,Math.floor(t)),f=t-k;
  const margin=Math.min(1,(x-24)/20,(286-x)/20);
  heights[x]=112-Math.round((peaks[k]*(1-f)+peaks[k+1]*f)*margin);
 }
 // Open shafts and an actual subterranean tunnel (only on suitable terrain).
 const cave=index===1||index===3||index===5||index===7;
 if(cave){
  for(let x=152;x<=250;x++)heights[x]=112;
  // Keep the transitions climbable; the cavity is below the surface.
  for(let x=132;x<152;x++)heights[x]=Math.round(heights[132]+(112-heights[132])*(x-132)/20);
  for(let x=251;x<271;x++)heights[x]=Math.round(112+(heights[271]-112)*(x-251)/20);
 }
 // Deterministic natural pillars, wooden trees, mine supports and abandoned
 // buildings are real cells, not background art. Leave an open route beneath.
 for(let n=0;n<4;n++){
  const x=38+n*61+pick(12),y=heights[x];
  if(cave&&x>=138&&x<260)continue;
  if(biome==='forest'||biome==='grassland'||biome==='wetland'){
   const h=12+pick(15);
   rects.push([x,y-h,3,h,4],[x-6,y-h-5,15,7,5]);
  }else if(biome==='settlement'||biome==='mine'){
   const w=23+pick(11),h=15+pick(11),floor=Math.min(...heights.slice(x,x+w));
   rects.push([x,floor-h,3,y-floor+h,6],[x+w-3,floor-h,3,heights[x+w-1]-floor+h,6],
    [x,floor-h,w,3,biome==='mine'?4:2]);
  }else{
   const h=4+pick(7);rects.push([x,y-h,5+pick(7),h+2,2]);
  }
  // Exposed mineral seams can be struck with the existing weapons.
  rects.push([x+10,heights[x+10]+1,5+pick(4),3,6]);
 }
 return {heights,rects,cave,biome};
}
// Generation 3: one terrain envelope spans two former storage regions.
// A walkable high route and a lower route share two open mouths. Storage
// boundaries are not generation boundaries. Older seeds keep v1/v2 geometry.
function generateBranchingFrontier(seed){
 if(!Number.isSafeInteger(seed)||seed<0||seed>0xffffffff)throw RangeError("frontier seed");
 const width=620,heights=Array(width).fill(112),lower=Array(width).fill(0);
 let v=(seed^0x29c4b8d1)>>>0;
 const pick=n=>{v=(Math.imul(v,1664525)+1013904223)>>>0;return (v>>>8)%n;};
 const west=84+pick(12),east=510+pick(12),mouthWidth=32;
 const nodes=[[0,112],[24,112],[west,91],[west+mouthWidth,87],[west+68,72+pick(7)],
  [230,73+pick(8)],[310,73+pick(8)],[400,73+pick(8)],[east-35,83],
  [east,87],[east+mouthWidth,91],[590,112],[619,112]];
 let k=0;
 for(let x=0;x<width;x++){
  while(k<nodes.length-2&&x>nodes[k+1][0])k++;
  const [a,y]=nodes[k],[b,z]=nodes[k+1];
  heights[x]=Math.round(y+(z-y)*(x-a)/(b-a));
  if(x>=west&&x<east+mouthWidth){
   const entry=x<west+mouthWidth,exit=x>=east;
   // The mouths are open from above, with inclined floors. The tunnel
   // is wide enough for the existing 7 x 16 actor and crosses x=310.
   const floor=entry?92+Math.min(20,x-west):exit?112-Math.max(0,x-east-(mouthWidth-21)):112;
   lower[x]=floor;
  }
 }
 // Rear rock supports represent the thickness of the cliff beyond this slice.
 const anchors=[west+mouthWidth+16,230,310,400,east-16].map(x=>({x,y:91}));
 return {width,heights,lower,west,east,mouthWidth,ceiling:94,anchors};
}

// Generation 2 adds this small, seeded section in the ninth frontier only.
// The old generator and original layout remain the source for v1 worlds.
function generateTerraceAddon(seed){
 if(!Number.isSafeInteger(seed)||seed<0||seed>0xffffffff)throw RangeError('frontier seed');
 let v=(seed^0xc26bc25d)>>>0;
 const pick=n=>{v=(Math.imul(v,1664525)+1013904223)>>>0;return (v>>>8)%n;};
 const shaft={x:245+pick(3),width:12,roofY:82,lip:1};
 const chamber={x0:236+pick(3),x1:265+pick(2),ceiling:89+pick(3),floor:110+pick(3)};
 const seam={x:chamber.x0+1+pick(3),y:chamber.floor,w:4+pick(2),h:2};
 const timber={x:chamber.x1-3,y:chamber.ceiling,w:2,h:chamber.floor-chamber.ceiling};
 return {shaft,chamber,seam,timber};
}
// Generation 5 (procgen v2): a surface-only world whose space graph is
// genuinely generated from the seed, following docs/WORLD_SPEC.md as
// decided on 2026-12-22. There are no layers, rooms, doors, sealed
// shortcuts or authored gimmicks: the world is one continuous
// heightfield (datum row 112) plus placed structures, and every route
// is a natural route.
//
// The graph is built out of terrain features, so graph and terrain
// agree by construction:
// - Segments in west-east order each contribute one core node; the
//   surface path through consecutive anchors is the spine.
// - A "hill" segment is a raised stretch with a datum-level tunnel
//   carved through it. The tunnel is a chord edge between the anchors
//   at the hill's feet, so every hill closes a loop (over the top, or
//   through the hill at datum level). A world with no hill is a linear
//   chain and is rejected.
// - A "balcony" is two floating steps and a shelf attached to a
//   plain core anchor; its far end is a dead-end leaf node holding a
//   cache.
// Roles: the west anchor is the start (it doubles as the base
// clearing), the east anchor is the single extract, exactly one
// middle anchor is the service node (the pipe site for a later
// stage), and dead ends hold the caches. Enemies keep the slice's
// absolute roster (guard / charger / shield / scout / gunner, one
// each) on nodes at graph distance >= 2 from the start; a boss or an
// elite joins them on some seeds at a far ground node.
// Validation re-proves the graph shape (connected, looped, dead end,
// role counts and separations) and full raster reachability with the
// approximate actor from the spec: walk with a step up of at most 1,
// drop onto the first landing (<= 44 rows), jump up <= 18 rows over
// 2-6 columns, gap cross 7-15 columns landing at most 6 rows below.
const procgenWidth=1240,procgenGround=112;
function procgenSolidGrid(plan){
 const solid=new Uint8Array(procgenWidth*132);
 for(let x=0;x<procgenWidth;x++)for(let y=plan.heights[x];y<132;y++)solid[x+y*procgenWidth]=1;
 for(const [x,y,w,h] of plan.carves)for(let dx=0;dx<w;dx++)for(let dy=0;dy<h;dy++)
  if(x+dx>=0&&x+dx<procgenWidth&&y+dy>=0&&y+dy<132)solid[x+dx+(y+dy)*procgenWidth]=0;
 for(const [x,y,w,h] of plan.rects)for(let dx=0;dx<w;dx++)for(let dy=0;dy<h;dy++)
  if(x+dx>=0&&x+dx<procgenWidth&&y+dy>=0&&y+dy<132)solid[x+dx+(y+dy)*procgenWidth]=1;
 if(plan.plug)for(let dx=0;dx<plan.plug.w;dx++)for(let dy=0;dy<plan.plug.h;dy++)
  if(plan.plug.x+dx>=0&&plan.plug.x+dx<procgenWidth&&plan.plug.y+dy>=0&&plan.plug.y+dy<132)
   solid[plan.plug.x+dx+(plan.plug.y+dy)*procgenWidth]=1;
 // Stage B: pipe walls are real cells too, so the reachability proof
 // below covers "the pipes block no natural route" directly.
 if(plan.pipeCells)for(const [x,y,w,h] of plan.pipeCells)for(let dx=0;dx<w;dx++)for(let dy=0;dy<h;dy++)
  if(x+dx>=0&&x+dx<procgenWidth&&y+dy>=0&&y+dy<132)solid[x+dx+(y+dy)*procgenWidth]=1;
 return solid;
}
function procgenGraph(plan){
 const byId=new Map(plan.nodes.map(n=>[n.id,n]));
 const degree=new Map(plan.nodes.map(n=>[n.id,0])),adjacent=new Map(plan.nodes.map(n=>[n.id,[]]));
 let naturalEdges=0;
 for(const [a,b] of plan.edges){
  if(!byId.has(a)||!byId.has(b)||a===b)continue;
  naturalEdges++;degree.set(a,degree.get(a)+1);degree.set(b,degree.get(b)+1);
  adjacent.get(a).push(b);adjacent.get(b).push(a);
 }
 const distance={start:0},todo=['start'];
 while(todo.length){const id=todo.shift();for(const next of adjacent.get(id)||[])
  if(distance[next]===undefined){distance[next]=distance[id]+1;todo.push(next)}}
 return {byId,degree,adjacent,distance,naturalEdges};
}
function validateProcgenWorld(plan){
 if(!plan||plan.width!==procgenWidth||!Array.isArray(plan.heights)||plan.heights.length!==procgenWidth)return false;
 if(!plan.heights.every(h=>Number.isInteger(h)&&h>=60&&h<=procgenGround))return false;
 const nodes=plan.nodes;
 if(!Array.isArray(nodes)||nodes.length<8||nodes.length>14)return false;
 const graph=procgenGraph(plan),{byId,degree,distance,naturalEdges}=graph;
 if(byId.size!==nodes.length)return false;
 if(plan.edges.some(e=>!byId.has(e[0])||!byId.has(e[1])||e[0]===e[1]))return false;
 // Roles: exactly one start, one extract and one service node.
 if(byId.get('start')?.role!=='start'||byId.get('extract')?.role!=='extract')return false;
 if(nodes.filter(n=>n.role==='extract').length!==1)return false;
 const service=nodes.filter(n=>n.role==='service');
 if(service.length!==1)return false;
 // Graph shape: connected, at least one loop (edges >= nodes; a
 // linear chain is rejected), at least one dead end besides the
 // start and the extract, and the extract / service nodes well
 // separated from the start.
 if(Object.keys(distance).length!==nodes.length||naturalEdges<nodes.length)return false;
 if(![...degree].some(([id,d])=>d===1&&id!=='start'&&id!=='extract'))return false;
 if(!(distance.extract>=3)||!(distance[service[0].id]>=2))return false;
 // Flat clearings at both ends.
 for(let x=plan.start.x-16;x<=plan.start.x+44;x++)if(plan.heights[x]!==procgenGround)return false;
 // The extract apron runs to the world's east edge: the
 // anchor sits 24..44 columns short of it, so the +36 end of
 // the check can fall past the last column — clamp it, or
 // every candidate with the anchor in the eastern part of
 // its range fails on an out-of-bounds read.
 for(let x=plan.extract.x-16;x<=Math.min(plan.extract.x+36,procgenWidth-1);x++)if(plan.heights[x]!==procgenGround)return false;
 // Raster reachability with the approximate actor (see the header).
 // The search runs over the solid grid plus an optional extra
 // blocked-cell predicate, so the Stage B flood check can re-run it
 // with the flooded low point treated as solid.
 const solid=procgenSolidGrid(plan);
 const key=(x,f)=>x*1000+f;
 const search=extra=>{
  const at=(x,y)=>x<0||x>=procgenWidth||y>=132?1:(extra&&extra(x,y)?1:solid[x+y*procgenWidth]);
  const standable=(x,f)=>f>=17&&f<=131&&at(x,f)===1&&!at(x,f-1)&&!at(x,f-8)&&!at(x,f-15);
  if(!standable(plan.start.x,plan.start.foot))return null;
  const visited=new Set([key(plan.start.x,plan.start.foot)]),walk=[[plan.start.x,plan.start.foot]];
  while(walk.length){
   const [x,f]=walk.pop();
   const visit=(nx,nf)=>{if(nx<0||nx>=procgenWidth||!standable(nx,nf))return;const k=key(nx,nf);
    if(!visited.has(k)){visited.add(k);walk.push([nx,nf])}};
   for(const dx of [-1,1]){
    const nx=x+dx;
    for(let nf=f-1;nf<=f;nf++)visit(nx,nf);
    for(let nf=f+1;nf<=Math.min(131,f+44);nf++)if(at(nx,nf)){if(standable(nx,nf))visit(nx,nf);break}
    for(let jx=2;jx<=6;jx++)for(let nf=f-18;nf<=f+2;nf++)visit(x+dx*jx,nf);
    // Gap cross: cross a pit at speed — in the real physics a falling
    // actor cannot step up, so a wide pit is crossed by jumping it;
    // the landing must be at most 6 rows below the take-off, and every
    // crossed column must be clear in the body's swept band.
    for(let jx=7;jx<=15;jx++){
     const gx=x+dx*jx;let clear=true;
     for(let cx=x+dx;cx!==gx&&clear;cx+=dx)
      for(let ry=f-15;ry<=f+6;ry++)if(at(cx,ry)){clear=false;break}
     if(clear)for(let nf=f;nf<=f+6;nf++)visit(gx,nf);
    }
   }
  }
  return visited;
 };
 const visited=search(null);
 if(!visited)return false;
 const standable=(x,f)=>f>=17&&f<=131&&solid[x+f*procgenWidth]===1&&
  !solid[x+(f-1)*procgenWidth]&&!solid[x+(f-8)*procgenWidth]&&!solid[x+(f-15)*procgenWidth];
 for(const node of nodes)if(!visited.has(key(node.x,node.foot)))return false;
 // Tunnel edges must be real passages, not just graph claims: the
 // datum cell under the hilltop anchor is standable only inside the
 // carved passage, and it must have been reached (through a mouth,
 // along the datum row) by the same search.
 for(const [a,b,kind] of plan.edges){
  if(kind!=='tunnel')continue;
  const ax=byId.get(a).x,bx=byId.get(b).x;
  const top=nodes.find(n=>n.x>ax&&n.x<bx&&n.role!=='leaf');
  if(!top||plan.heights[top.x]>94||!visited.has(key(top.x,procgenGround)))return false;
 }
 // Placement rules: the base roster appears exactly once each, at
 // most one heavy (boss / elite) joins, every post keeps its graph
 // distance and stands on real ground, and caches sit at dead ends
 // in distinct storage slots (cache state is keyed by room).
 const counts={};let heavy=0;
 for(const e of plan.enemies){
  counts[e.kind]=(counts[e.kind]||0)+1;
  if(e.kind==='boss'||e.kind==='elite')heavy++;
  if(!(distance[e.node]>=2)||e.node==='start'||e.node==='extract')return false;
  if(!standable(e.x,e.foot))return false;
 }
 if(heavy>1||['guard','charger','shield','scout','gunner'].some(k=>counts[k]!==1))return false;
 const cacheSlots=new Set();
 for(const c of plan.caches){
  if(degree.get(c.node)!==1)return false;
  const slot=Math.floor(c.x/310);
  if(cacheSlots.has(slot))return false;
  cacheSlots.add(slot);
 }
 // Registered supports anchor the masses the carves sever (the
 // tunnel roofs above all); every registered cell must be solid in
 // the final grid.
 if(!Array.isArray(plan.supports)||plan.supports.length<2)return false;
 for(const s of plan.supports){
  if(!Array.isArray(s)||s.length!==2||!Number.isInteger(s[0])||!Number.isInteger(s[1]))return false;
  if(s[0]<0||s[0]>=procgenWidth||s[1]<0||s[1]>=132||!solid[s[0]+s[1]*procgenWidth])return false;
 }
 // A balcony rect whose underside clears the walker's head by at
 // most one row (the first step of every leaf) forbids any step-up
 // while the walker is beneath it: the step routine first lifts
 // the body in place, and the trailing head column meets the
 // underside. The abstract BFS step does not model that lift, so
 // the layout itself must keep the ground flat for a body width
 // on both sides of such a rect.
 for(const r of plan.rects){
  const f=plan.heights[r[0]];
  if(r[1]+r[3]<f-16)continue;
  for(let x=Math.max(0,r[0]-7);x<=Math.min(procgenWidth-1,r[0]+r[2]+6);x++)
   if(plan.heights[x]!==f)return false;
 }
 // Stage B: the generated pipe network. Its wall cells are already
 // in the solid grid, so the reachability proof above shows they
 // block no natural route; what remains is the network's own shape:
 // the supply chain (source -> draw point feed) and the drainage
 // chain (feed -> rise -> apex -> fall -> drain) connected, the apex
 // higher than both ends of its line, the drain discharging into a
 // real tunnel low point, and — with that low point deeply flooded —
 // the valves, the pump and the draw point still reachable without
 // crossing the water.
 const pipes=plan.pipes;
 if(!pipes||pipes.version!==1||!Array.isArray(plan.pipeCells))return false;
 const edgeById=new Map();
 for(const e of pipes.edges||[]){if(edgeById.has(e.id))return false;edgeById.set(e.id,e)}
 if(!['supply','feed','rise','apex','fall','drain'].every(id=>edgeById.has(id)))return false;
 const rectOk=r=>Array.isArray(r)&&r.length===4&&r.every(Number.isInteger)&&r[0]>=0&&r[1]>=0&&r[2]>0&&r[3]>0&&r[0]+r[2]<=procgenWidth&&r[1]+r[3]<=132;
 const cellKeys=new Set(plan.pipeCells.map(r=>Array.isArray(r)?r.join(','):''));
 for(const e of edgeById.values()){
  if(!Array.isArray(e.cells)||!e.cells.length)return false;
  for(const r of e.cells)if(!rectOk(r)||!cellKeys.has(r.join(',')))return false;
 }
 if(!Array.isArray(pipes.sourceCells)||!pipes.sourceCells.length||!Array.isArray(pipes.pumpCells)||!pipes.pumpCells.length)return false;
 for(const r of [...pipes.sourceCells,...pipes.pumpCells])if(!rectOk(r)||!cellKeys.has(r.join(',')))return false;
 const touches=(a,b)=>a[0]-1<=b[0]+b[2]&&b[0]-1<=a[0]+a[2]&&a[1]-1<=b[1]+b[3]&&b[1]-1<=a[1]+a[3];
 const linked=(cellsA,cellsB)=>cellsA.some(a=>cellsB.some(b=>touches(a,b)));
 if(!linked(pipes.sourceCells,edgeById.get('supply').cells))return false;
 if(!linked(edgeById.get('supply').cells,edgeById.get('feed').cells))return false;
 if(!linked(edgeById.get('feed').cells,edgeById.get('rise').cells))return false;
 if(!linked(edgeById.get('rise').cells,edgeById.get('apex').cells))return false;
 if(!linked(edgeById.get('apex').cells,edgeById.get('fall').cells))return false;
 if(!linked(edgeById.get('fall').cells,edgeById.get('drain').cells))return false;
 const topY=cells=>Math.min(...cells.map(r=>r[1]));
 if(!(topY(edgeById.get('apex').cells)<topY(edgeById.get('feed').cells)))return false;
 if(!(topY(edgeById.get('apex').cells)<topY(edgeById.get('drain').cells)))return false;
 // The flood site is the enclosed datum span of a carved tunnel and
 // the drain run discharges into it at the passage floor.
 const flood=pipes.flood;
 if(!flood||flood.floor!==procgenGround||!Number.isInteger(flood.x0)||!Number.isInteger(flood.x1)||!(flood.x0<flood.x1))return false;
 for(const x of [flood.x0,Math.floor((flood.x0+flood.x1)/2),flood.x1]){
  if(plan.heights[x]>94||solid[x+100*procgenWidth])return false;
 }
 if(!edgeById.get('drain').cells.some(r=>r[1]===111&&r[3]===1&&r[0]<=flood.x1&&r[0]+r[2]-1>=flood.x0))return false;
 // The service clearing's core stays flat; the pipe structures and
 // the interaction points stand on it.
 const svc=pipes.service,svcNode=nodes.find(n=>n.role==='service');
 if(!svc||!svcNode||svc.x!==svcNode.x||svc.foot!==plan.heights[svc.x])return false;
 for(let x=svc.x-12;x<=svc.x+12;x++)if(plan.heights[x]!==svc.foot)return false;
 // With the low point flooded to full depth (14 rows: above the
 // actor's waist, so the passage is impassable), every remedy point
 // must still be reachable from the start without crossing it.
 const flooded=search((x,y)=>x>=flood.x0&&x<=flood.x1&&y>=procgenGround-14&&y<procgenGround);
 if(!flooded)return false;
 for(const pt of [pipes.supplyValve,pipes.apexValve,pipes.pump,pipes.supplyPoint]){
  if(!pt||!Number.isInteger(pt.x)||!Number.isInteger(pt.foot))return false;
  if(pt.foot!==plan.heights[pt.x])return false;
  if(!flooded.has(key(pt.x,pt.foot)))return false;
 }
 return true;
}
// A terrain-following horizontal pipe run between two columns:
// the bottom row never exceeds the local clearance limit, rises to
// meet a tighter limit immediately, and descends at most 1 row per
// column — the terrain gradient. A steeper staircase (3 per column)
// is a wall to the 7-wide walker even though the abstract BFS jump
// crosses it: its body spans seven columns, so the effective slope
// across the body is what the step-up limit sees.
function procgenPipeRun(x0,x1,startBottom,bottomAt){
 const step=x1>=x0?1:-1,rects=[],bottoms=new Map();
 let prev=startBottom,first=true,segStart=x0,segTop=null,segBot=null;
 // Each column's span covers both its own bottom and the previous
 // column's bottom, so neighbouring columns always share a row:
 // a plain 3-tall band whose bottom steps by 3 would meet the next
 // band only diagonally, and the runtime physics would shear the
 // run into falling rigid bodies at every step.
 const close=endX=>{if(segBot!==null)rects.push([Math.min(segStart,endX),segTop,Math.abs(endX-segStart)+1,segBot-segTop+1])};
 for(let x=x0;;x+=step){
  const bottom=Math.min(bottomAt(x),prev+1);
  bottoms.set(x,bottom);
  const top=first?bottom-2:Math.min(bottom,prev)-2,bot=first?bottom:Math.max(bottom,prev);
  if(segBot===null){segTop=top;segBot=bot}
  else if(bot!==segBot||top!==segTop){close(x-step);segStart=x;segTop=top;segBot=bot}
  prev=bottom;first=false;
  if(x===x1)break;
 }
 close(x1);
 return {rects,bottoms};
}
// Stage B pipe layout for a generated world. The drainage line keeps
// the legacy composition (feed / rise / apex inverted-U / fall /
// drain) fitted around the service clearing in legacy proportions;
// its fall then runs with the terrain to the nearest hill tunnel —
// the datum passage on the natural route where water actually
// pools — and drops into that tunnel's mouth. A supply line runs
// from a finite world-side reservoir (a solid tank block grounded
// on the clearing's edge) to a draw point at the service node and
// joins the feed, so one shutoff valve charges the whole network.
// All geometry derives from the finished heightfield and the placed
// nodes / enemies / slabs, so the network follows this world's
// terrain instead of reusing fixed coordinates.
function buildProcgenPipes(rng,{heights,anchors,nodes,enemies,rects,serviceAnchor}){
 const sx=serviceAnchor.x,fs=serviceAnchor.foot;
 let tunnel=null,tunnelDist=Infinity;
 for(const a of anchors){
  if(!a.tunnel)continue;
  const d=Math.abs((a.tunnel.first+a.tunnel.last)/2-sx);
  if(d<tunnelDist){tunnelDist=d;tunnel=a.tunnel}
 }
 if(!tunnel)return null;
 const dir=tunnel.first+tunnel.last>=sx*2?1:-1;
 // Ground structures (reservoir, pump) are placed first: they
 // stand clear of every node and enemy post column and sit on
 // spans flat enough to ground a solid block (the block extends
 // down to the span's lowest ground), and the pipe runs must
 // clear them like any other slab.
 const blockedColumn=(x,extra)=>nodes.some(n=>Math.abs(x-n.x)<=1)||enemies.some(e=>Math.abs(x-e.x)<=1)||
  (extra||[]).some(([a,b])=>x>=a&&x<=b);
 const findSpan=(width,rangeMax,firstX,lastX,extra)=>{
  for(let rx=firstX;rx<=lastX&&rx+width-1<procgenWidth;rx++){
   let lo=Infinity,hi=-Infinity,ok=true;
   for(let x=rx;x<rx+width;x++){lo=Math.min(lo,heights[x]);hi=Math.max(hi,heights[x]);if(blockedColumn(x,extra))ok=false}
   if(ok&&hi-lo<=rangeMax)return {x:rx,lo,hi};
  }
  return null;
 };
 // The pipe cluster (feed / rise / apex cap) is offset to the
 // side of the service anchor toward the drain tunnel, so the
 // cap never covers the anchor itself: a walker funnelled onto
 // the pipe tops can drop off the cap's far end and still reach
 // the anchor on the ground. cx is the cap's west end. The tank
 // and the pump stand clear of the cluster's columns: a ground
 // block under the hanging junction or the feed hanger funnels
 // the surface walker onto the pipe tops (stand on the block,
 // head meets the junction, jump, land on the cap), so spans
 // touching the cluster zone are rejected. The anchor's own
 // columns are a clear zone too: a block ending a few columns
 // from the anchor leaves the walker standing on it, inside the
 // anchor's stop window but one block-height above its foot.
 // The cluster sits on the tunnel side of the anchor — unless
 // the tunnel's near mouth is close on that side: then the
 // cap/fall/drop stack wedges into the mouth ditch and the
 // drop, standing under the cap with less than a body's
 // height between them, seals the only exit. In that case the
 // cluster flips to the far side and the fall crosses over
 // the anchor at cap height (a ceiling, not a wall) on its
 // way to the leg.
 const nearMouth=dir>0?tunnel.m0:tunnel.m1;
 const clusterDir=Math.abs(nearMouth-sx)<56?-dir:dir;
 const cx=clusterDir>0?sx+11:sx-36;
 // Balcony columns are excluded too: a ground block under a
 // leaf shelf forces a jump whose arc the shelf caps, trapping
 // the surface walker against the block (the abstract BFS jump
 // does not model the arc, so only placement can prevent it).
 // The margin is a full actor width, not a hair: a ground
 // block ending just past a shelf's end leaves the walker on
 // the block top in a one-column trap — trailing column still
 // under the shelf (jump capped) while the supply riser on
 // the block blocks the step east.
 const rectRanges=rects.map(r=>[r[0]-9,r[0]+r[2]+8]);
 // Tunnel carve spans are excluded as well: inside a mouth
 // trench the profile height is not the ground (the trench
 // floor is the datum), so a block placed there gets a foot
 // the walker can never stand at, and its mass refills the
 // trench the route drops through.
 const carveRanges=anchors.filter(a=>a.tunnel).map(a=>[a.tunnel.m0-2,a.tunnel.m1+2]);
 const reservoir=findSpan(12,2,cx-24,cx-24,[[cx-10,cx+35],[sx-22,sx+22],...rectRanges,...carveRanges])||findSpan(12,2,cx+32,cx+32,[[cx-10,cx+35],[sx-22,sx+22],...rectRanges,...carveRanges])||findSpan(12,2,Math.max(8,sx-80),Math.min(procgenWidth-12,sx+70),[[cx-10,cx+35],[sx-22,sx+22],...rectRanges,...carveRanges]);
 if(!reservoir)return null;
 // The tank stands only 6 above its span's high line: the route
 // crosses the clearing along the surface, and a taller block
 // would funnel the walker onto the feed/apex cluster overhead
 // (crossing the tank top, the walker's head would meet the
 // feed). Six is a step the walker climbs without jumping, and
 // from the tank top the head still clears the feed by rows.
 const rx=reservoir.x,resTop=reservoir.lo-6;
 const sourceCells=[[rx,resTop,12,reservoir.hi-resTop+1]];
 // The draw point stands just off the tank's cluster-side
 // edge (rx+13 or rx-2): the pump block must not land on it —
 // a 5-wide block on that column leaves the point
 // unstandable and the flood remedy check fails the layout.
 // The range is widened asymmetrically because the pump's
 // own interaction point sits at span.x-2 or span.x+7: the
 // span must keep BOTH possible point positions clear of
 // the draw point, or the two points shadow each other in
 // the interaction scan.
 const drawX0=rx+11<sx?rx+13:rx-2;
 const drawRange=[drawX0-12,drawX0+7];
 const pumpSpan=findSpan(5,3,sx+22,sx+22,[[rx-1,rx+12],[cx-11,cx+36],[sx-22,sx+22],drawRange,...rectRanges,...carveRanges])||findSpan(5,3,sx-22,sx-22,[[rx-1,rx+12],[cx-11,cx+36],[sx-22,sx+22],drawRange,...rectRanges,...carveRanges])||
  findSpan(5,3,Math.max(8,sx-70),Math.min(procgenWidth-5,sx+58),[[rx-1,rx+12],[cx-11,cx+36],[sx-22,sx+22],drawRange,...rectRanges,...carveRanges]);
 if(!pumpSpan)return null;
 const pumpCells=[[pumpSpan.x,pumpSpan.lo-6,5,pumpSpan.hi-(pumpSpan.lo-6)+1]];
 let pumpPointX=pumpSpan.x-2;
 if(pumpPointX>=rx-1&&pumpPointX<=rx+12)pumpPointX=pumpSpan.x+7;
 const pump={x:pumpPointX,y:pumpSpan.lo-8,foot:heights[pumpPointX]};
 // Drainage line over the service clearing, in the legacy
 // workshop's proportions relative to the clearing foot, but
 // shifted sideways (west end cx) so the cap clears the anchor.
 // The apex drop leg is a stub ending 20 rows over the clearing
 // floor: the legacy leg reached to 7 rows over the floor,
 // straight through the surface walker's body line.
 // No hanger stub under the feed: at its fixed rows it hangs
 // into the head space of anyone standing at the cluster's
 // columns whenever the local ground falls a few rows below
 // the anchor's foot (the cluster is laid out from fs, the
 // ground is not).
 const feed=[[cx,fs-26,20,3]];
 const rise=[[cx,fs-35,3,12]];
 const apex=[[cx,fs-38,26,3],[dir>0?cx+19:cx+5,fs-35,2,16]];
 const fallStartX=dir>0?cx+25:cx;
 // The fall leg stands on the open shoulder just outside the
 // tunnel mouth: a full-height leg inside the passage would seal
 // it (the passage is 17 rows, the actor 16), so the leg never
 // enters the carve span.
 // The leg stands three columns clear of the mouth, not on
 // its first solid column: the exit jump leaves the trench
 // through exactly that column's airspace (the passage ceiling
 // caps the rise inside, so the climb finishes just outside),
 // and a leg in the throat seals the exit.
 const legX=dir>0?tunnel.m0-6:tunnel.m1+4;
 // The fall leaves the apex across a short connector, then
 // descends in the run's own graded slope (at most 1 row per
 // column — the gradient the walker climbs) until it reaches
 // burial depth, and runs buried just under the surface the rest
 // of the way to the tunnel mouth. An overhead line paralleling
 // the natural route for hundreds of cells becomes a walkable
 // bridge (and any unsupported span a falling body), and a
 // vertical drop to burial depth would wall the route off; the
 // graded descent is the crossing the walker can climb, and the
 // buried stretch is physically inert — its cells coincide with
 // terrain, so the runtime never places them and the
 // exposed-cell accounting in the rupture scan skips them by
 // construction.
 // Over a ground structure the fall stays at pipe clearance
 // (18 rows over its top) instead of burying through it, and
 // resumes the descent on the far side.
 const fallTarget=x=>{
  let target=heights[x]+3;
  // The clearance is held for a walker-width margin around the
  // block too: stepping up onto the block, the walker's head
  // rises 6 rows while its body still overlaps the columns
  // beside the block, and a band at plain surface clearance
  // there caps both the step and the jump (the reservoir-top /
  // fall-band squeeze).
  for(const r of pumpCells)if(x>=r[0]-8&&x<r[0]+r[2]+8)target=Math.min(target,r[1]-18);
  // Over the reservoir the clearance clears the supply
  // riser's own jump: the riser stands 30 tall on the tank
  // top, jumping it puts the walker's head 46 above the top,
  // and a band inside that arc caps the jump below the
  // riser's top and seals the crossing (the riser ∩ trap).
  // At 60 rows the band is clear of the whole arc.
  for(const r of sourceCells)if(x>=r[0]-8&&x<r[0]+r[2]+8)target=Math.min(target,r[1]-60);
  return target;
 };
 const run=procgenPipeRun(fallStartX,legX,fs-34,fallTarget);
 const runStartBottom=run.bottoms.get(fallStartX);
 const connector=[fallStartX,Math.min(fs-36,runStartBottom),3,Math.abs(runStartBottom-(fs-36))+1];
 const fall=[connector,...run.rects];
 // The descent zone — where the fall band is not yet buried —
 // is a slope the surface walker has to climb, so it must be
 // open sky the whole way: under a balcony shelf the climb is
 // capped by the shelf underside, and across a ground block or
 // an anchor the band becomes a wall or a bridge over the
 // anchor. Layouts are cheap; reject this one and let the
 // builder retry when the descent is not clear.
 {
  const zone=[Math.min(fallStartX,legX),Math.max(fallStartX,legX)];
  for(let x=zone[0];x<=zone[1];x++){
   const b=run.bottoms.get(x);
   if(b>=heights[x]+3)continue;
   // At an anchor the band only blocks when it cuts the body
   // space (headroom under 17): a higher band is a ceiling
   // the walker passes under, which is what lets a flipped
   // cluster's fall cross its own anchor at cap height.
   if(nodes.some(n=>Math.abs(x-n.x)<=6&&b>heights[x]-17))return null;
   // At an enemy post the band must also clear the post's
   // head with room to spare (a boss stands 28 tall).
   if(enemies.some(e=>Math.abs(x-e.x)<=6&&b>e.foot-47))return null;
   // At a balcony the band must stay out of the leaf jump's
   // reach: within 38 rows of the shelf top it caps the arc
   // or funnels the walker along the shelf underside.
   if(rects.some(r=>x>=r[0]-2&&x<=r[0]+r[2]+1&&b>r[1]-38))return null;
  }
 }
 // A node under the fall's interactive ceiling is a trap:
 // the walker that jumps the drop lands on the band's top
 // and rides it over the anchor instead of reaching its
 // foot, and a ground walker on a slope collinear with the
 // descent is forced up onto the band the same way. Over a
 // node the band must be a high ceiling (headroom 44+) or
 // buried. (The service anchor is exempt: the band starts
 // over its own clearing by design.)
 {
  const svcNode=nodes.find(n=>n.role==='service');
  for(const n of nodes){
   if(svcNode&&n.id===svcNode.id)continue;
   const b=run.bottoms.get(n.x);
   if(b===undefined)continue;
   if(b<heights[n.x]+3&&heights[n.x]-b<44)return null;
  }
 }
 // The drain is a one-row floor channel (row 111) running from
 // the leg into the enclosed span: one row is a step, not a wall,
 // so the datum route stays walkable while the channel exists.
 // A drop rect joins it to the fall through the ground. It
 // starts at the shoulder's surface — or higher, at the fall
 // run's own level, when the tunnel is so close that the graded
 // descent has not reached the ground yet: the drop is the
 // fall's last leg, standing on the shoulder beside the mouth
 // where the route has the trench and the slope as alternatives.
 const legBottom=Math.min(heights[legX],heights[legX+1],heights[legX+2]);
 const dropTop=Math.min(legBottom,run.bottoms.get(legX)-2);
 // The drop is a leg standing on the mouth shoulder; if the fall
 // has not descended to near the shoulder by the time it gets
 // there (service hard against the tunnel mouth), the leg is a
 // tower across the exit trench and the route out is sealed.
 // Reject the layout instead — the builder retries.
 if(legBottom-dropTop>20)return null;
 // The channel runs at row 111 only inside the enclosed
 // span; through the mouth trench it sits flush in the
 // floor (row 112, inside the terrain, never placed). A
 // raised channel in the mouth puts the crossing walker at
 // foot 111 exactly where the roof ribbon's west edge
 // needs a full jump from the bare floor.
 const drain=dir>0
  ?[[legX,dropTop,3,111-dropTop+1],[legX,112,tunnel.first-legX,1],[tunnel.first,111,7,1]]
  :[[legX,dropTop,3,111-dropTop+1],[tunnel.last-6,111,7,1],[tunnel.last+1,112,legX+2-tunnel.last,1]];
 // Supply line: an outlet at the reservoir's cluster-side
 // edge, a ground-hugging band (two rows proud of the
 // surface — a ridge the walker steps over, never a wall),
 // and a staircase rising one row per column into the feed
 // end away from the anchor. There is no riser on the tank
 // and no line over its top: any post there, with any line
 // leaving it toward either side, seals the tank crossing
 // from that side — the jump beside the post is capped by
 // the line overhead inside exactly the arc the post
 // demands (the ∩ trap, in every tested variant). At ground
 // level the tank top stays a clean step-on / step-off
 // block and the band is a ridge, not a gate.
 const junctionX=dir>0?cx+20:cx;
 const bandStartX=junctionX>=rx+12?rx+11:rx;
 const drawX=rx+11<sx?rx+13:rx-2;
 // Where the band crosses a post the world must be able to
 // stand on — a node, an enemy post, a valve, the pump, the
 // draw point — it dives underground instead: a two-row
 // ridge at a post's feet makes that post unstandable in the
 // reachability model (its head cells read as blocked), and
 // the remedies must stay standable even in the flood model.
 const diveCols=x=>nodes.some(n=>Math.abs(x-n.x)<=6)||enemies.some(e=>Math.abs(x-e.x)<=6)||
  Math.abs(x-(sx-2))<=2||Math.abs(x-(sx+3))<=2||Math.abs(x-pump.x)<=2||Math.abs(x-drawX)<=2;
 const supplyTarget=x=>{
  if(x===junctionX)return fs-26;
  if(diveCols(x))return heights[x]+3;
  return Math.min(heights[x],(fs-26)+Math.abs(x-junctionX));
 };
 const supplyRun=procgenPipeRun(bandStartX,junctionX,heights[bandStartX],supplyTarget);
 const supply=supplyRun.rects;
 const supplyPointX=rx+11<sx?rx+13:rx-2;
 const supplyPoint={x:supplyPointX,y:heights[supplyPointX]-8,foot:heights[supplyPointX]};
 // Foundation posts mark each ground structure's lowest placed
 // cell (the row just above the ground surface at that column).
 const posts=[];
 for(let x=legX;x<legX+3;x++)posts.push([x,heights[x]-1]);
 for(let x=rx;x<rx+12;x++)posts.push([x,heights[x]-1]);
 for(let x=pumpSpan.x;x<pumpSpan.x+5;x++)posts.push([x,heights[x]-1]);
 const edges=[
  {id:'supply',cells:supply},{id:'feed',cells:feed},{id:'rise',cells:rise},
  {id:'apex',cells:apex},{id:'fall',cells:fall},{id:'drain',cells:drain}];
 const pipeCells=[...sourceCells,...pumpCells,...edges.flatMap(e=>e.cells)];
 // The entry route is never sealed at the outset: when the
 // drain target is the first tunnel out of the start, the line
 // starts free-flowing (the roll is still consumed, so the
 // layout stream is unchanged). A flooded first tunnel could
 // only be cleared from the far side, before the player has
 // seen a single pipe fitting.
 const firstTunnel=anchors.find(a=>a.tunnel)?.tunnel;
 const rolledAirLock=rng.pick(2)===0;
 const pipes={version:1,airLock:rolledAirLock&&tunnel!==firstTunnel,supplyCapacity:procgenSupplyCapacity,
  edges,sourceCells,pumpCells,
  // The two hand valves stand at the service anchor itself, not
  // under the cluster: the anchor's clearing is flat by the
  // layout's own rule and no pipe hangs over it in either
  // direction, so the points are always standable — under the
  // cluster their head space depends on how far the local
  // ground has fallen below the anchor's foot.
  supplyValve:{x:sx-2,y:fs-9,foot:heights[sx-2]},
  apexValve:{x:sx+3,y:fs-12,foot:heights[sx+3]},
  apexTop:{x:dir>0?cx+21:cx+6,y:fs-44},
  apexEdge:'apex',
  pump,supplyPoint,
  flood:{x0:tunnel.first,x1:tunnel.last,floor:procgenGround},
  service:{x:sx,foot:fs},
  posts};
 return {pipes,pipeCells};
}
function buildProcgenLayout(rng,seed,attempt){
 const {pick,range}=rng;
 // Segments west to east; the first is the start, the last is the
 // extract, the middle ones are plain or hill. Two or three hills
 // close the loops.
 const segCount=range(8,10);
 const hillCount=segCount>=9?range(2,3):2;
 const kinds=['start'];
 for(let i=0;i<segCount-2;i++)kinds.push('plain');
 // Hills are never adjacent: a hill's east mouth must open onto a
 // descending shoulder under open sky, or the tunnel walker cannot
 // jump out of the mouth trench (the next hill's roof would cap it).
 const hillOrder=[];
 for(let i=1;i<segCount-1;i++)hillOrder.push(i);
 for(let i=hillOrder.length-1;i>0;i--){const j=pick(i+1);[hillOrder[i],hillOrder[j]]=[hillOrder[j],hillOrder[i]]}
 let hillsPlaced=0;
 for(const i of hillOrder){
  if(hillsPlaced>=hillCount)break;
  if(kinds[i-1]==='hill'||kinds[i+1]==='hill')continue;
  kinds[i]='hill';hillsPlaced++;
 }
 if(hillsPlaced<2)return null;
 kinds.push('extract');
 // Widths sum to exactly procgenWidth.
 const widths=kinds.map(k=>k==='hill'?range(170,230):range(105,150));
 widths[0]=range(130,160);widths[segCount-1]=range(130,160);
 let total=widths.reduce((a,b)=>a+b,0),guard=0;
 while(total!==procgenWidth&&guard++<600){
  const i=pick(segCount),delta=procgenWidth-total;
  const step=Math.sign(delta)*Math.min(Math.abs(delta),8);
  const minW=kinds[i]==='hill'?150:90,maxW=kinds[i]==='hill'?250:200;
  const nv=Math.max(minW,Math.min(maxW,widths[i]+step));
  total+=nv-widths[i];widths[i]=nv;
 }
 if(total!==procgenWidth)return null;
 // Anchors sit near segment centres; start and extract are pulled
 // into their flat datum aprons.
 const anchors=[];let edge=0;
 for(let i=0;i<segCount;i++){
  const w=widths[i];
  let ax;
  if(i===0)ax=range(40,58);
  else if(i===segCount-1)ax=procgenWidth-1-range(24,44);
  else ax=edge+Math.floor(w/2)+range(-12,12);
  anchors.push({seg:i,segX:edge,segW:w,kind:kinds[i],x:ax,
   elev:kinds[i]==='hill'?range(80,90):kinds[i]==='start'||kinds[i]==='extract'?procgenGround:range(100,112)});
  edge+=w;
 }
 // The service node is a plain middle anchor well past the start
 // (its clearing is widened below); the pipe network arrives in a
 // later stage, here only the site is reserved.
 const plainMiddle=anchors.filter(a=>a.kind==='plain'&&a.seg>=3);
 const serviceAnchor=plainMiddle.length?plainMiddle[pick(plainMiddle.length)]
  :anchors.find(a=>a.kind==='plain');
 if(!serviceAnchor)return null;
 // Heights: interpolate the anchor profile, clamp the gradient to
 // walkable, then flatten the clearings (the datum aprons first and
 // widest, exactly as validation pins them).
 const heights=Array(procgenWidth).fill(procgenGround);
 for(let s=0;s<segCount-1;s++){
  const a=anchors[s],b=anchors[s+1];
  for(let x=a.x;x<=b.x;x++)heights[x]=Math.round(a.elev+(b.elev-a.elev)*(x-a.x)/Math.max(1,b.x-a.x));
 }
 const clampGradient=()=>{
  for(let x=1;x<procgenWidth;x++)heights[x]=Math.max(heights[x-1]-1,Math.min(heights[x-1]+1,heights[x]));
  for(let x=procgenWidth-2;x>=0;x--)heights[x]=Math.max(heights[x+1]-1,Math.min(heights[x+1]+1,heights[x]));
 };
 clampGradient();
 const flatten=(x0,x1,value)=>{for(let x=Math.max(0,x0);x<=Math.min(procgenWidth-1,x1);x++)heights[x]=value};
 flatten(0,anchors[0].x+58,procgenGround);
 flatten(anchors[segCount-1].x-40,procgenWidth-1,procgenGround);
 for(const a of anchors){
  if(a.kind==='start'||a.kind==='extract')continue;
  if(a===serviceAnchor)flatten(a.x-24,a.x+30,a.elev);
  else flatten(a.x-14,a.x+20,a.elev);
 }
 clampGradient();
 for(const a of anchors)a.foot=heights[a.x];
 if(anchors[0].foot!==procgenGround||anchors[segCount-1].foot!==procgenGround)return null;
 const carves=[],rects=[],supports=[];
 // Hill tunnels: carve the datum passage (rows 95..111, floor = the
 // datum row) through every hill whose enclosed stretch is long
 // enough. The mouths are the shoulder columns where the profile is
 // still low (see below): the surface route drops into the west
 // mouth and jumps out of the east one, while the tunnel walker
 // enters and leaves through the same mouths.
 for(const a of anchors){
  if(a.kind!=='hill')continue;
  const x0=a.segX+16,x1=a.segX+a.segW-17;
  let first=-1,last=-1;
  for(let x=x0;x<=x1;x++)if(heights[x]<=94){if(first<0)first=x;last=x}
  if(first<0||last-first+1<24)continue;
  // The mouths run from the enclosed span out to where the shoulder
  // has descended to row 106: there the trench is open to the sky
  // and the climb back out is a moderate jump. (Stopping the carve
  // while the shoulder is still at row ~94 would roof the mouth over
  // and leave a 20-row wall with one row of head clearance — a trap.)
  // The trench also has to be wide enough for a walker at full pace
  // to actually drop in: at row 100 the open slot is only the few
  // columns where the profile crosses rows 95..99, and the walker
  // skims across it onto the roof instead of falling to the datum.
  // The extension may cross segment bounds; it stops at the
  // neighbouring anchors' clearings instead.
  const prevA=anchors[a.seg-1],nextA=anchors[a.seg+1];
  // The bound used to stop 26 columns short of the neighbouring
  // anchors; that left the trench entry so close to the roof
  // ribbon's edge that a walker dropping off the shoulder at
  // full pace lands past the edge, under the roof, where no
  // jump can reach the top. Ten columns still keeps every
  // anchor's own footing solid.
  const loBound=prevA?prevA.x+10:8,hiBound=nextA?nextA.x-10:procgenWidth-9;
  let m0=first,m1=last;
  while(m0>loBound&&heights[m0-1]<106)m0--;
  while(m1<hiBound&&heights[m1+1]<106)m1++;
  for(let x=m0;x<=m1;x++)carves.push([x,95,1,17]);
  a.tunnel={m0,m1,first,last};
 }
 // Balconies: two floating steps and a shelf attached to plain
 // middle anchors (never the start, the extract or the service
 // site). The first step floats with its top 18 rows above the
 // parent's ground — one full jump — so ground traffic passes
 // underneath in both directions; from there a 6-row step-up and a
 // level step reach the shelf, whose far end is the dead-end leaf
 // node. The
 // steps and shelf are held by registered supports, the same mount
 // fiction as the tunnel roofs. A balcony is only placed when the
 // natural ground keeps headroom under every slab and the shelf
 // ends well before the next anchor's clearing.
 // Parents are tried in a fixed preference order, not by
 // roll: a full jump from the parent's ground flies over the
 // shelf and lands ~90 columns east of the parent, so parents
 // whose landing ground there is at or above their own level
 // (the jump back west onto the shelf end stays short) are
 // tried first. Deterministic order also stops the tries from
 // burning rolls on parents already used.
 const leafParents=anchors.filter(a=>a.kind==='plain'&&a!==serviceAnchor)
  .map(a=>{
   let landing=Infinity;
   for(let x=a.x+78;x<=Math.min(a.x+108,procgenWidth-1);x++)landing=Math.min(landing,heights[x]);
   return {a,landing};
  })
  .sort((p,q)=>(p.landing<p.a.foot?0:1)-(q.landing<q.a.foot?0:1))
  .map(p=>p.a);
 // Worlds aim for at least two shelves when parents allow:
 // a single-cache world is the exception, not the rule.
 const leafCount=Math.max(leafParents.length>=2?2:1,Math.min(range(1,3),leafParents.length));
 const leaves=[];
 const usedParents=new Set();
 const tryLeaves=(lenBonus,maxTries)=>{
  for(let tries=0;tries<maxTries&&leaves.length<leafCount;tries++){
   const parent=leafParents[tries%leafParents.length];
   if(usedParents.has(parent))continue;
   const nextAnchor=anchors[parent.seg+1];
   const base=parent.foot,shelfY=base-24,len0=range(28,40);
   const step0X=parent.x+22,step1X=step0X+6,shelfX0=step1X+6;
   // The extended length is tried first in the same try; if
   // it does not fit this parent, the plain rolled length is
   // tried before moving on, so a parent is only lost when
   // neither fits.
   let placed=false;
   for(const shelfLen of [len0+lenBonus,len0]){
    const shelfX1=shelfX0+shelfLen-1;
    if(shelfX1>nextAnchor.x-34||shelfX1>=procgenWidth-8)continue;
    let ok=true;
    for(let x=step0X;x<step1X&&ok;x++)
     if(heights[x]<base)ok=false; // headroom under the first step
    for(let x=step1X;x<=shelfX1&&ok;x++)
     if(heights[x]<shelfY+19)ok=false; // headroom under step and shelf
    if(!ok)continue;
    usedParents.add(parent);
    rects.push([step0X,base-18,6,2,2],[step1X,shelfY,6,2,2],[shelfX0,shelfY,shelfLen,3,2]);
    supports.push([step0X+2,base-17],[step1X+2,shelfY+1]);
    for(let x=shelfX0+6;x<shelfX1;x+=12)supports.push([x,shelfY]);
    leaves.push({parent,leafX:shelfX1-5,foot:shelfY});
    placed=true;
    break;
   }
   if(!placed)continue;
  }
 };
 // The shelf runs a little long: a full jump from just east
 // of the parent crosses the shelf's level ~74 columns past
 // the parent (takeoff ~12 east, the descending arc reaches
 // shelf height ~62 columns later), so a 28..40 shelf is
 // flown over entirely and the leaf is reachable only by
 // hopping the steps. The +17 extension is added to the
 // rolled length rather than rolled separately, so the
 // roll stream keeps its shape.
 tryLeaves(17,48);
 if(!leaves.length)return null;
 // Assemble the graph: the spine through the anchors, one tunnel
 // chord per carved hill, one spur per balcony.
 const nodes=[],edges=[];
 anchors.forEach((a,i)=>{
  a.id=i===0?'start':i===segCount-1?'extract':'n'+i;
  a.role=a.kind==='start'?'start':a.kind==='extract'?'extract':a===serviceAnchor?'service':'core';
  nodes.push({id:a.id,role:a.role,x:a.x,foot:a.foot});
 });
 for(let i=0;i<segCount-1;i++)edges.push([anchors[i].id,anchors[i+1].id,'surface']);
 for(const a of anchors){
  if(a.kind!=='hill'||!a.tunnel)continue;
  const west=anchors[a.seg-1],east=anchors[a.seg+1];
  if(west&&east)edges.push([west.id,east.id,'tunnel']);
 }
 leaves.forEach((leaf,i)=>{
  leaf.id='leaf'+(i+1);
  nodes.push({id:leaf.id,role:'leaf',x:leaf.leafX,foot:leaf.foot});
  edges.push([leaf.parent.id,leaf.id,'spur']);
 });
 const {distance}=procgenGraph({nodes,edges});
 if(!(distance.extract>=3)||!(distance[serviceAnchor.id]>=2))return null;
 // Enemies: the slice's absolute roster, one of each kind, on
 // eligible nodes (graph distance >= 2, never start / extract),
 // shuffled by the seed. A boss or an elite joins on some seeds at
 // the farthest ground node.
 const eligible=nodes.filter(n=>distance[n.id]>=2&&n.role!=='start'&&n.role!=='extract');
 if(eligible.length<5)return null;
 for(let i=eligible.length-1;i>0;i--){const j=pick(i+1);[eligible[i],eligible[j]]=[eligible[j],eligible[i]]}
 const enemies=eligible.slice(0,5).map((n,i)=>({kind:['guard','charger','shield','scout','gunner'][i],
  node:n.id,x:n.x,foot:n.foot,id:'procgen-'+i}));
 // An enemy rolled onto a leaf is swapped with the first unused
 // non-leaf node: the leaf shelf is a reward pocket whose anchor
 // holds the cache, and an enemy body parked on that anchor
 // seals the pocket — the shelf is one actor wide, so there is
 // no standing room beside the body at the cache point. The swap
 // consumes no rolls, so the layout stream is unchanged.
 for(const e of enemies){
  if(nodes.find(n=>n.id===e.node)?.role!=='leaf')continue;
  const spare=eligible.slice(5).find(n=>n.role!=='leaf'&&!enemies.some(o=>o.node===n.id));
  if(spare){e.node=spare.id;e.x=spare.x;e.foot=spare.foot;continue}
  // No spare node (the eligible pool was exactly the roster):
  // the post moves to the leaf's parent anchor instead — two
  // posts at the approach, none sealing the pocket itself.
  const spur=edges.find(en=>en[2]==='spur'&&en[1]===e.node);
  const parentNode=spur&&nodes.find(n=>n.id===spur[0]);
  if(parentNode){e.node=parentNode.id;e.x=parentNode.x;e.foot=parentNode.foot}
 }
 const heavyRoll=pick(10),heavy=heavyRoll<4?null:heavyRoll<7?'boss':'elite';
 if(heavy){
  const ground=nodes.filter(n=>(n.role==='core'||n.role==='service')&&distance[n.id]>=2);
  ground.sort((a,b)=>distance[b.id]-distance[a.id]||b.x-a.x);
  if(ground.length)enemies.push({kind:heavy,node:ground[0].id,x:ground[0].x,foot:ground[0].foot,id:'procgen-'+enemies.length});
 }
 const caches=leaves.map((leaf,i)=>({node:leaf.id,x:leaf.leafX,foot:leaf.foot,
  shards:pick(2)?8:6,name:'高い棚の保管箱'}));
 // The passage (rows 95..111) separates each hill's roof ribbon from
 // the floor block: in 2D a through-passage always severs the ribbon
 // at both mouths, so the roof is held by registered supports along
 // its span — the same off-slice mount fiction the slice used for
 // its severed surface slab. Datum-row anchors are kept as well.
 for(const a of anchors)if(a.tunnel)
  for(let x=a.tunnel.first;x<=a.tunnel.last;x+=12)supports.push([x,heights[x]]);
 if(supports.length<2)supports.push([24,procgenGround],[120,procgenGround]);
 // Stage B: every generated world carries the pipe network (see
 // buildProcgenPipes); a layout whose pipes fail validation is
 // retried like any other invalid layout.
 const pipeBuild=buildProcgenPipes(rng,{heights,anchors,nodes,enemies,rects,serviceAnchor});
 if(!pipeBuild)return null;
 return {version:2,seed,attempts:attempt+1,width:procgenWidth,ground:procgenGround,
  heights,carves,rects,nodes,edges,
  start:{x:anchors[0].x,foot:procgenGround},extract:{x:anchors[segCount-1].x,foot:procgenGround},
  enemies,caches,supports,pipes:pipeBuild.pipes,pipeCells:pipeBuild.pipeCells};
}
function buildProcgenWorld(seed,attempt){
 let v=(seed^Math.imul(attempt+1,0x85ebca6b))>>>0;
 const rng={
  pick:n=>{v=(Math.imul(v,1664525)+1013904223)>>>0;return (v>>>8)%n;},
  range:(lo,hi)=>lo+rng.pick(hi-lo+1)
 };
 // Layout candidates are cheap and terrain/graph agree by
 // construction, so retry them inside the builder and only hand
 // fully validated plans to the caller.
 // The candidate budget is generous: a seed whose first
 // candidates all fail is retried on the same stream rather
 // than re-seeded, so marginal seeds still land on attempt 1.
 // Seeds that succeed early return at the same candidate as
 // with any smaller budget — the stream is unchanged for them.
 for(let layout=0;layout<2000;layout++){
  const plan=buildProcgenLayout(rng,seed,attempt);
  if(plan&&validateProcgenWorld(plan))return plan;
 }
 return null;
}
function generateProcgenWorld(seed){
 if(!Number.isSafeInteger(seed)||seed<0||seed>0xffffffff)throw RangeError('procgen seed');
 for(let attempt=0;attempt<48;attempt++){
  const plan=buildProcgenWorld(seed,attempt);
  if(plan)return plan;
 }
 throw Error('Invalid procgen world');
}
// Region-local placements become per-room definitions for the runtime and
// for checkpoint validation; room identity comes from the x coordinate.
function procgenRoomEntries(plan){
 const enemiesByRoom={},cachesByRoom={};
 for(const e of plan.enemies){
  const room=frontierRooms[Math.floor(e.x/310)];
  (enemiesByRoom[room.id]??=[]).push([e.kind,e.x%310,e.id,e.foot]);
 }
 for(const c of plan.caches){
  const room=frontierRooms[Math.floor(c.x/310)];
  cachesByRoom[room.id]={x:c.x%310,y:c.foot,shards:c.shards,name:c.name};
 }
 return {enemiesByRoom,cachesByRoom};
}
// One optional encounter per expedition. Definitions, not saved data,
// control positions and rewards. The saved flag prevents re-claiming.
const runEvents=Object.freeze({
 supply:Object.freeze({id:'supply',room:'factory',x:183,name:'落とされた補給箱',action:'建材を回収',wood:4,metal:2,shards:0,cost:0}),
 signal:Object.freeze({id:'signal',room:'lab',x:242,name:'故障した通信端末',action:'金属1で復旧（破片+7）',wood:0,metal:0,shards:7,cost:1}),
 records:Object.freeze({id:'records',room:'ruin',x:232,name:'瓦礫の調査記録',action:'調査記録を回収（破片+5）',wood:0,metal:0,shards:5,cost:0}),
 salvage:Object.freeze({id:'salvage',room:'trial',x:253,name:'未回収の点検部材',action:'交換部材を回収',wood:2,metal:4,shards:0,cost:0})
});
function rollRunEvent(previous,rng=Math.random){
 const eligible=Object.keys(runEvents).filter(id=>id!==previous?.id);
 const sample=Number(rng());
 const slot=Math.max(0,Math.min(eligible.length-1,Math.floor((Number.isFinite(sample)?sample:0)*eligible.length)));
 return {id:eligible[slot],claimed:false};
}
function runEventInfo(world){
 const state=world.runEvent;
 return state&&!state.claimed&&Object.hasOwn(runEvents,state.id)?runEvents[state.id]:null;
}
function claimRunEvent(profile){
 const world=profile.world,event=runEventInfo(world),materials=world.materials;
 if(!event)return 'claimed';
 if(materials.metal<event.cost)return 'material';
 if(materials.wood+event.wood>999999||materials.metal-event.cost+event.metal>999999||
    profile.shards+event.shards>shardLimit)return 'capacity';
 materials.wood+=event.wood;materials.metal+=event.metal-event.cost;profile.shards+=event.shards;
 world.runEvent.claimed=true;
 return 'ok';
}
function readRunEvent(data){
 if(data===undefined||data===null)return null;
 if(!data||typeof data.id!=='string'||!Object.hasOwn(runEvents,data.id)||typeof data.claimed!=='boolean')return false;
 return {id:data.id,claimed:data.claimed};
}
// World extensions only append to this stable order; older saves may contain a prefix.
const firstRegionCount=3,mapSurveyColumns=10;
function validRegionRoster(ids){
 const known=new Set(ids);
 return ids.length>=firstRegionCount&&ids.length<=map.allRooms.length&&known.size===ids.length&&
  map.allRooms.slice(0,ids.length).every(r=>known.has(r.id));
}
// Fictional regional climate. The same coefficients apply to present and
// absent rooms. They are game-scale modifiers, not engineering values.
const climates=Object.freeze({
 hall:Object.freeze({name:'通風',temperature:18,humidity:.45,wind:.65,ventilation:.8}),
 workshop:Object.freeze({name:'乾燥・暖気',temperature:26,humidity:.30,wind:-.32,ventilation:.48}),
 archive:Object.freeze({name:'冷涼・多湿',temperature:12,humidity:.80,wind:.08,ventilation:.12}),
 factory:Object.freeze({name:'乾燥・強い排気',temperature:21,humidity:.24,wind:.82,ventilation:.88}),
 lab:Object.freeze({name:'冷房跡・弱い気流',temperature:15,humidity:.67,wind:-.14,ventilation:.31}),
 ruin:Object.freeze({name:'外気・吹き抜け',temperature:17,humidity:.51,wind:.95,ventilation:.98}),
 trial:Object.freeze({name:'静穏・弱い換気',temperature:20,humidity:.33,wind:.11,ventilation:.37}),
 ...Object.fromEntries(frontierRooms.map((r,i)=>[r.id,Object.freeze({name:r.name,temperature:[18,16,20,12,15,17,28,11,13][i],humidity:[.5,.75,.4,.3,.9,.4,.15,.45,.48][i],wind:.7,ventilation:1})]))
});
function regionalClimate(room,ticks=0){
 if(!Object.hasOwn(climates,room))return null;
 const c=climates[room];
 const day=worldTime(ticks).phase==='day',temperature=c.temperature+(day?1:-2);
 return {...c,temperature,cooling:Math.max(.65,Math.min(1.4,1+(20-temperature)*.025)),combustion:1-c.humidity*.22,dispersion:.7+c.ventilation*.6,steamLife: .8+c.humidity*.4};
}
// The alternate expedition changes the optional wing's traversal order,
// not its grid coordinates. Terrain deltas, home bases, and furniture IDs
// therefore remain associated with the same physical room across runs.
const alternateWing=Object.freeze({
 factory:[factory.doors[0],{x:273,to:'ruin',arrival:31,label:'崩落した旧庁舎',direction:'廃ビルへ'}],
 ruin:[{x:31,to:'factory',arrival:273,label:'旧組立工場',direction:'工場へ'},{x:267,to:'lab',arrival:29,label:'旧環境研究所',direction:'研究所へ'}],
 lab:[{x:29,to:'ruin',arrival:267,label:'崩落した旧庁舎',direction:'廃ビルへ'},{x:274,to:'trial',arrival:31,label:'増設試験線',direction:'試験線へ'}],
 trial:[{x:trialEntry,to:'lab',arrival:274,label:'研究所への入口',direction:'入口へ戻る'},
  {x:trialReturn,to:'lab',arrival:274,label:'試験線の戻り口',direction:'研究所へ帰る'}]
});
// These service tunnels bypass one or two stops, never the mandatory
// rooms. x=59 leaves both the western entrance and the lift usable.
// The fire controls are on the far side: take the ordinary route first.
function serviceTunnel(control,other,hazard,action,color){
 const ends={};
 for(const [from,to] of [[control,other],[other,control]]){
  const open={x:59,to:to.id,arrival:59,label:to.name+'への近道',direction:'近道'};
  ends[from.id]={open,closed:{...open,label:open.label+'（'+hazard+'）',hazard,action,color,control}};
 }
 return ends;
}
const serviceTunnels=[false,true].map(reverse=>{
 const mid=reverse?ruin:lab,far=reverse?lab:ruin;
 return {
  outage:serviceTunnel(factory,trial,'停電','予備電源を入れる','#ffda75'),
  flood:serviceTunnel(mid,trial,'浸水','排水ポンプを始動','#78ceff'),
  fire:serviceTunnel(far,factory,'火災','消火設備を作動','#ff906a')
 };
});
function nextServiceRoute(previous){
 const cycle=Object.keys(serviceTunnels[0]);
 return {id:cycle[(cycle.indexOf(previous?.id)+1)%cycle.length],restored:false};
}
function readServiceRoute(data){
 if(data===undefined)return nextServiceRoute();
 if(!data||typeof data.id!=='string'||!Object.hasOwn(serviceTunnels[0],data.id)||typeof data.restored!=='boolean')return null;
 return {id:data.id,restored:data.restored};
}
// World-side pipe infrastructure: one drainage line whose physical run
// crosses the workshop ceiling. The graph is metadata (nodes/edges with
// shape and state); the tube wall is ordinary metal terrain in the
// workshop, and the lumen is never filled with particles. The line keeps
// the flood service tunnel drained: air trapped at the inverted-U apex
// breaks the siphon and the low tunnel stays flooded until the air is
// bled at the apex valve, knocked loose, or pushed out by the pump.
// Cell rects are workshop-local [x,y,w,h]; valve points are room-local
// interaction spots below the tube, clear of the solid cells.
const pipeNetworks=[{
 id:'floodDrain',route:'flood',room:'workshop',
 supplyValve:{x:127,y:103},apexValve:{x:134,y:100},apexTop:{x:154,y:68},apexEdge:'apex',
 // The fall leg drops straight to a floor grate in the central
 // workshop; nothing is placed in the eastern workshop, whose floor
 // and airspace belong to the archive roof route.
 footX:[166,167,168],
 edges:[
  {id:'feed',shape:'run',cells:[[126,86,15,3],[126,89,3,5]]},
  {id:'rise',shape:'riser',cells:[[140,77,3,12]]},
  {id:'apex',shape:'cap',cells:[[140,74,29,3],[150,77,2,29]]},
  {id:'fall',shape:'riser',cells:[[166,77,3,35]]},
  {id:'drain',shape:'run',cells:[[169,109,9,3]]}
 ]
}];
function pipeNetworkFor(routeId){return pipeNetworks.find(n=>n.route===routeId)??null}
// Stage B: generated worlds add a supply line ('supply' edge) fed by a
// finite world-side source; the state then carries `source` (units left,
// 0..procgenSupplyCapacity). Legacy states have no 'supply' edge and no
// source field, and keep their exact old shape.
const procgenSupplyCapacity=240,procgenPumpCost=30;
const pipeEdgeIds=new Set([...pipeNetworks.flatMap(n=>n.edges.map(e=>e.id)),'supply']);
// Sparse world state for the pipe line. Only meaningful while the flood
// route is active; defaults re-form the air lock on a fresh flood run.
function freshPipeState(route){
 const flood=route?.id==='flood'&&!route.restored;
 return {version:1,air:flood?1:0,supplyOpen:true,ruptured:[],flood:flood?1:0,leak:0};
}
// Initial pipe state for a generated world, derived from its plan: a
// seed-decided air lock starts with the drain low point fully flooded.
function freshProcgenPipeState(plan){
 const locked=!!plan?.pipes?.airLock;
 return {version:1,air:locked?1:0,supplyOpen:true,ruptured:[],flood:locked?1:0,leak:0,source:procgenSupplyCapacity};
}
function readPipeState(data,route){
 if(data===undefined)return freshPipeState(route);
 const edgeIds=pipeEdgeIds;
 if(!data||data.version!==1||typeof data.supplyOpen!=='boolean'||
    ![data.air,data.flood,data.leak].every(n=>typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=1)||
    !Array.isArray(data.ruptured)||data.ruptured.length>edgeIds.size||
    new Set(data.ruptured).size!==data.ruptured.length||
    data.ruptured.some(id=>!edgeIds.has(id)))return null;
 const state={version:1,air:data.air,supplyOpen:data.supplyOpen,ruptured:data.ruptured.slice(),flood:data.flood,leak:data.leak};
 if(data.source!==undefined){
  if(!Number.isInteger(data.source)||data.source<0||data.source>procgenSupplyCapacity)return null;
  state.source=data.source;
 }
 return state;
}
// Coarse flow only, by design: no pressure simulation. The shutoff valve
// or an air lock stops the line; a rupture weakens it and leaks. An empty
// world-side source (generated worlds only) also stops the line.
function pipeFlow(state){
 if(!state||!state.supplyOpen)return 'none';
 if(state.source!==undefined&&state.source<=0)return 'none';
 if(state.air>=.5)return 'none';
 return state.ruptured.length?'weak':'full';
}
// Navigation and residents only see open routes. Renderers and interaction
// also need the closed door, with a stable identity for hover highlighting.
function doors(room,run,includeClosed=false){
 const variant=run?.routeVariant===1?1:0;
 const normal=variant?(alternateWing[room.id]??room.doors):room.doors;
 const service=run?.serviceRoute;
 const end=service&&serviceTunnels[variant][service.id]?.[room.id];
 if(end&&(service.restored||includeClosed))return [...normal,service.restored?end.open:end.closed];
 return room.passage&&run?.[room.passage.flag]?[...normal,room.passage]:normal;
}
// One set of rects creates both visible and collidable material.
const furniture={
 bench:{width:22,height:5,parts:[[0,0,22,2,6],[2,2,2,3,6],[18,2,2,3,6],[1,0,20,1,4]]},
 crate:{width:12,height:5,parts:[[0,0,12,1,4],[0,4,12,1,4],[0,1,1,3,4],[11,1,1,3,4],[1,1,1,3,6],[10,1,1,3,6]]},
 workbench:{width:22,height:6,parts:[[0,0,22,2,4],[2,2,2,4,6],[18,2,2,4,6]]},
 cabinet:{width:9,height:12,parts:[[0,0,9,1,6],[0,11,9,1,6],[0,1,1,10,6],[8,1,1,10,6],[1,5,7,1,6],[1,9,7,1,4]]}
};
// Compact floor-standing devices; their actual cells share construction physics.
const utilities={
 tank:{name:'給水タンク',width:6,height:8,parts:[[0,0,6,8,6]],network:'water',role:'source'},
 pipe:{name:'配管',width:6,height:3,parts:[[0,0,6,2,6],[1,2,1,1,6],[4,2,1,1,6]],network:'water',role:'relay'},
 outlet:{name:'散水口',width:4,height:6,parts:[[1,0,3,2,6],[1,2,1,4,6],[0,5,4,1,6]],network:'water',role:'load'},
 generator:{name:'発電機',width:6,height:6,parts:[[0,0,6,6,6]],network:'power',role:'source'},
 cable:{name:'配線端子',width:5,height:3,parts:[[0,0,5,1,6],[0,1,1,2,6],[4,1,1,2,6]],network:'power',role:'relay'},
 lamp:{name:'照明',width:4,height:8,parts:[[0,0,4,2,6],[1,2,2,6,6]],network:'power',role:'load'},
 turret:{name:'防衛タレット',width:5,height:8,parts:[[0,0,5,2,6],[1,2,3,6,6]],network:'power',role:'load'}
};
Object.assign(furniture,utilities);
const waterCapacity=60;
const legendaryRarity=3;
const rarities=[
 {name:'COMMON',color:'#c6d3d5',scale:1},{name:'RARE',color:'#65d6ee',scale:1.4},{name:'EPIC',color:'#d5a0ff',scale:1.9},
 {name:'LEGENDARY',color:'#ffc86a',scale:2.2}
];
const affixes={damage:{name:'猛攻',unit:'攻撃',step:2},armor:{name:'堅牢',unit:'防御',step:1},health:{name:'生命',unit:'HP',step:6},leech:{name:'吸収',unit:'命中回復',step:1},fire:{name:'火花',unit:'熱',step:1},crit:{name:'鋭利',unit:'会心%',step:4}};
const appearance={sex:0,skin:'#e7ba9c',hairColor:'#273847',eyeColor:'#57c8c6',clothColor:'#467f94',accent:'#e8b85d',hair:0,face:1,eyes:1,brows:1,body:1,clothing:0,accessory:1,accessoryX:0,accessoryY:0,accessoryRotation:0,accessoryScale:1};
const presets=[{...appearance},{...appearance,sex:1,hair:1,hairColor:'#ddd3bd',skin:'#a76f56',eyeColor:'#dc9d52',clothColor:'#713d52',accessory:2},{...appearance,hair:2,hairColor:'#a75349',eyeColor:'#729bd7',clothColor:'#3e6358',clothing:1,accessory:0}];
const number=(v,lo,hi,fallback)=>typeof v==='number'&&Number.isFinite(v)?Math.min(hi,Math.max(lo,v)):fallback;
let sequence=0;
const inventoryLimit=120;
const runLootLimit=inventoryLimit;
function freshRunLoot(partial=false){return {items:[],overflowShards:0,cacheShards:0,eventShards:0,partial}}
function readRunLoot(data){
 if(!data||!Array.isArray(data.items)||data.items.length>runLootLimit||typeof data.partial!=='boolean')return null;
 const loot=freshRunLoot(data.partial),items=new Set();
 for(const k of ['overflowShards','cacheShards','eventShards']){
  if(!Number.isSafeInteger(data[k])||data[k]<0||data[k]>999999)return null;
  loot[k]=data[k];
 }
 for(const item of data.items){
  if(!item||typeof item.id!=='string'||item.id.length>80||items.has(item.id)||typeof item.base!=='string'||!Object.hasOwn(defs,item.base)||
   !Number.isInteger(item.rarity)||!rarities[item.rarity]||!Number.isInteger(item.level)||item.level<1||item.level>99)return null;
  const {id,base,rarity,level}=item;items.add(id);loot.items.push({id,base,rarity,level});
 }
 return loot;
}
// Run checkpoints expire on extraction. Land and recovered materials do not.
const fixtureIds=new Set(map.allRooms.flatMap(r=>r.objects.map(o=>o.id)));
// Each side has a ten-cell bay. Y is relative to the player's feet.
const homeParts={
 floor:{name:'床',x:0,y:-1,w:10,h:1},
 wall:{name:'壁',x:8,y:-19,w:2,h:18},
 post:{name:'柱',x:0,y:-19,w:1,h:18},
 roof:{name:'天井',x:0,y:-20,w:10,h:1}
};
const homeFurniture={bench:'ベンチ',crate:'荷箱',workbench:'作業台',cabinet:'棚'};
const placedShapes={...homeFurniture,...utilities};
const furnitureCellCache=new Map();
function furnitureCells(kind){
 if(furnitureCellCache.has(kind))return furnitureCellCache.get(kind);
 const cells=new Set();
 for(const [x,y,w,h] of furniture[kind].parts)for(let dy=0;dy<h;dy++)for(let dx=0;dx<w;dx++)cells.add((x+dx)+','+(y+dy));
 const result=[...cells].map(v=>v.split(',').map(Number));furnitureCellCache.set(kind,result);return result;
}
function partRect(home,{side,kind,offset=0}){
 const f=Object.hasOwn(placedShapes,kind)&&furniture[kind];
 const {x,y,w,h}=f?{x:offset,y:-f.height,w:f.width,h:f.height}:homeParts[kind];
 return {x:side===1?home.x+9+x:home.x-2-x-w,y:home.y+16+y,w,h,cost:Math.ceil((f?furnitureCells(kind).length:w*h)/10)};
}
function readParts(home,parts=[],frameWidth=map.width){
 if(!Array.isArray(parts)||parts.length>30||(!home&&parts.length))return null;
 const result=[];
 for(const part of parts){
  if(!part||![-1,1].includes(part.side)||!['wood','metal'].includes(part.material)||
     typeof part.kind!=='string'||(!Object.hasOwn(homeParts,part.kind)&&!Object.hasOwn(placedShapes,part.kind)))return null;
  const {side,kind,material}=part;
  const f=Object.hasOwn(placedShapes,kind),u=Object.hasOwn(utilities,kind),offset=part.offset??0;
  if(u&&(material!=='metal'||(part.damaged!==undefined&&typeof part.damaged!=='boolean')||(kind==='tank'&&part.water!==undefined&&(!Number.isInteger(part.water)||part.water<0||part.water>waterCapacity))||(kind==='outlet'&&part.enabled!==undefined&&typeof part.enabled!=='boolean')))return null;
  if(f&&(!Number.isInteger(offset)||offset<0||offset>48))return null;
  const {x,y,w,h}=partRect(home,part);
  if(x<0||x+w>frameWidth||y<0||y+h>112||result.some(p=>p.side===side&&p.kind===kind))return null;
  const saved=f?{side,kind,material,offset}:{side,kind,material};
  if(u){saved.damaged=part.damaged===true;if(kind==='tank')saved.water=part.water??waterCapacity;if(kind==='outlet')saved.enabled=part.enabled===true;}
  result.push(saved);
 }
 return result;
}
const playerOwner='player',owners=new Set([playerOwner,'security']);
function allBases(world){return [world,...(world.outposts||[])].filter(b=>b.home);}
function ownedBase(base){return !!base?.home&&base.homeOwner===playerOwner;}
const legacyTerrainWidth=map.width*15,legacyTerrainHeight=132;
const terrainWidth=map.width*map.allRooms.length,terrainHeight=164,terrainSize=terrainWidth*terrainHeight,maxOutposts=2;
// Liquid drops are transient. Only ice (11) joins the original solid IDs.
function terrainMaterial(m){return m<=7||m===11}
function readTerrain(data,bases,removed){
 if(data==null)return null;
 if(!data||data.version!==1||!Number.isInteger(data.width))return false;
 const {width,height}=data;
 // The old formats used 132-row rasters whose widths grew in full region
 // steps. The vertical format is written only at its complete new size.
 const legacy=height===legacyTerrainHeight&&width>=firstRegionCount*map.width&&width<=legacyTerrainWidth&&width%map.width===0;
 if(!legacy&&(width!==terrainWidth||height!==terrainHeight))return false;
 const terrainSize=width*height;
 const savedRooms=new Set(map.allRooms.slice(0,width/map.width).map(r=>r.id));
 const occupied=new Uint8Array(terrainSize),fixed=new Uint8Array(terrainSize);
 // RLE: [linear cell index, count, material]. Each occupied cell belongs
 // to exactly one saved rigid body or the loose material layer.
 function runs(list,mask,min,flag=1){
  if(!Array.isArray(list)||list.length>terrainSize)return false;
  let last=-1;
  for(const r of list){
   if(!Array.isArray(r)||r.length!==3||!r.every(Number.isSafeInteger))return false;
   const [i,n,m]=r;
   if(i<=last||i<0||n<1||i+n>terrainSize||m<min||!terrainMaterial(m))return false;
   last=i+n-1;
   for(let j=i;j<=last;j++){if(mask[j])return false;mask[j]=flag===1?1:m+1;}
  }
  return true;
 }
 if(!runs(data.fixed,fixed,0,2)||!runs(data.loose,occupied,1))return false;
 if(!Array.isArray(data.bodies)||data.bodies.length>terrainSize)return false;
 const partKeys=new Set(bases.filter(b=>b.home).flatMap(b=>b.parts.filter(p=>p.damaged).map(p=>b.home.room+':'+p.side+':'+p.kind)));
 for(const b of data.bodies){
  if(!b||!Array.isArray(b.runs)||!b.runs.length||!runs(b.runs,occupied,1)||!Array.isArray(b.feet))return false;
  if(b.fixture!==undefined&&(!fixtureIds.has(b.fixture)||!savedRooms.has(b.fixture.split('.')[0])||removed.includes(b.fixture)||!Number.isInteger(b.size)||b.size<1||b.size>terrainSize))return false;
  if(b.part!==undefined&&(!partKeys.has(b.part)||!savedRooms.has(b.part.split(':')[0])))return false;
  const contains=i=>b.runs.some(([start,n])=>i>=start&&i<start+n);
  if(b.feet.length>terrainSize||new Set(b.feet).size!==b.feet.length||b.feet.some(i=>!Number.isInteger(i)||i<0||i>=terrainSize||!contains(i)))return false;
 }
 for(let i=0;i<terrainSize;i++)if(occupied[i]&&fixed[i]>1)return false;
 const exists=i=>i>=0&&i<terrainSize&&(occupied[i]||fixed[i]>1||(!fixed[i]&&i>=112*width));
 if(!Array.isArray(data.damage)||data.damage.length>terrainSize||!Array.isArray(data.bonds)||data.bonds.length>terrainSize*2)return false;
 const seen=new Set();
 for(const d of data.damage){
  if(!Array.isArray(d)||d.length!==2||!Number.isInteger(d[0])||!exists(d[0])||seen.has(d[0])||!Number.isFinite(d[1])||d[1]<=0||d[1]>10000)return false;
  seen.add(d[0]);
 }
 seen.clear();
 for(const b of data.bonds){
  if(!Array.isArray(b)||b.length!==3||!Number.isInteger(b[0])||!Number.isInteger(b[1])||!exists(b[0])||!exists(b[1])||
     !(b[1]-b[0]===width||b[1]-b[0]===1&&b[1]%width!==0)||!Number.isFinite(b[2])||b[2]<=0||b[2]>10000)return false;
  const k=b[0]*terrainSize+b[1];if(seen.has(k))return false;seen.add(k);
 }
 return data;
}
// Finite v2 terrace pilot. Cold records are in-memory only: the ordinary v1
// save remains authoritative, with no version bump or second persisted copy.
const frontierCaveChunk=Object.freeze({key:'frontier8:235:80',x0:map.width*15+235,x1:map.width*15+273,y0:80,y1:119});
const {x0:caveX0,x1:caveX1,y0:caveY0,y1:caveY1}=frontierCaveChunk;
const caveW=caveX1-caveX0,caveSize=caveW*(caveY1-caveY0),terrainDatumY=112;
const caveContains=i=>i>=caveY0*terrainWidth&&i<caveY1*terrainWidth&&i%terrainWidth>=caveX0&&i%terrainWidth<caveX1;
const caveLocal=i=>(Math.floor(i/terrainWidth)-caveY0)*caveW+i%terrainWidth-caveX0;
const caveWorld=i=>(Math.floor(i/caveW)+caveY0)*terrainWidth+i%caveW+caveX0;
function emptyFrontierCaveArchive(){
 return {version:1,key:frontierCaveChunk.key,fixed:[],loose:[],bodies:[],damage:[],bonds:[]};
}
function encodeFrontierCaveCells(materials){
 if(!(materials instanceof Uint8Array)||materials.length!==caveSize)return null;
 const archive=emptyFrontierCaveArchive();
 for(let i=0;i<caveSize;){
  const row=Math.floor(i/caveW),end=(row+1)*caveW,base=row+caveY0>=terrainDatumY?2:0,m=materials[i];
  if(!terrainMaterial(m))return null;
  let j=i+1;
  while(j<end&&materials[j]===m)j++;
  if(m!==base)archive.fixed.push([i,j-i,m]);
  i=j;
 }
 return archive;
}
// Call once per eviction or archive save, not per cell or per tick. Work
// in run lengths and copy only the cells crossing the pilot rectangle.
function archiveSingleton(body){
 return !!body&&Object.keys(body).every(k=>k==='runs'||k==='feet')&&
  Array.isArray(body.feet)&&!body.feet.length&&Array.isArray(body.runs)&&body.runs.length===1&&
  Array.isArray(body.runs[0])&&body.runs[0].length===3&&body.runs[0][1]===1;
}
function splitFrontierCaveTerrain(terrain){
 if(!terrain||terrain.version!==1||terrain.width!==terrainWidth||terrain.height!==terrainHeight||
    !['fixed','loose','bodies','damage','bonds'].every(k=>Array.isArray(terrain[k])))return null;
 const archive=emptyFrontierCaveArchive(),outside={...terrain,fixed:[],loose:[],bodies:[],damage:[],bonds:[]};
 // Keep anchored and crossing rigid bodies resident. Only one-cell
 // free debris can be represented without a topology transition.
 const overlap=(start,end,visit)=>{
  const y=Math.max(caveY0,Math.floor(start/terrainWidth)),last=Math.min(caveY1-1,Math.floor((end-1)/terrainWidth));
  for(let row=y;row<=last;row++){
   const a=Math.max(start,row*terrainWidth+caveX0),b=Math.min(end,row*terrainWidth+caveX1);
   if(a<b&&visit(a,b)===false)return false;
  }
  return true;
 };
 for(const body of terrain.bodies){
  if(!Array.isArray(body?.runs))return null;
  if(!body.runs.some(([i,n])=>!overlap(i,i+n,()=>false))){outside.bodies.push(body);continue;}
  if(!archiveSingleton(body))return null;
  const [[i,,m]]=body.runs;
  archive.bodies.push({runs:[[caveLocal(i),1,m]],feet:[]});
 }
 archive.bodies.sort((a,b)=>a.runs[0][0]-b.runs[0][0]);
 for(const k of ['fixed','loose']){
  for(const [i,n,m] of terrain[k]){
   let p=i;
   overlap(i,i+n,(a,b)=>{
    if(p<a)outside[k].push([p,a-p,m]);
    archive[k].push([caveLocal(a),b-a,m]);p=b;
   });
   if(p<i+n)outside[k].push([p,i+n-p,m]);
  }
 }
 for(const [i,d] of terrain.damage)
  if(caveContains(i))archive.damage.push([caveLocal(i),d]);else outside.damage.push([i,d]);
 for(const [i,j,d] of terrain.bonds){
  const a=caveContains(i),b=caveContains(j);
  if(a!==b)return null;
  if(a)archive.bonds.push([caveLocal(i),caveLocal(j),d]);else outside.bonds.push([i,j,d]);
 }
 // Historical readers accept a few noncanonical combinations, such as
 // loose material on an implicit datum. Keep those saves resident instead
 // of producing an archive that could not be written back.
 return validFrontierCaveArchive(archive)?{outside,archive}:null;
}
function validFrontierCaveArchive(archive){
 if(!archive||archive.version!==1||archive.key!==frontierCaveChunk.key)return false;
 const a=Uint8Array.from({length:caveSize},(_,i)=>Math.floor(i/caveW)+caveY0>=terrainDatumY?2:0);
 for(const kind of ['fixed','loose']){
  const runs=archive[kind],min=kind==='fixed'?0:1;
  if(!Array.isArray(runs)||runs.length>caveSize)return false;
  let end=0;
  for(const entry of runs){
   if(!Array.isArray(entry)||entry.length!==3||!entry.every(Number.isSafeInteger))return false;
   const [i,n,m]=entry;
   if(i<end||i<0||n<1||i+n>caveSize||i%caveW+n>caveW||m<min||!terrainMaterial(m))return false;
   // The implicit datum is a fallback, not an explicit fixed override.
   // Loose cells can be captured over it when the runtime supplies zero
   // fixed-RLE under them (as standard captureTerrain does).
   if(kind==='loose')for(let j=i;j<i+n;j++)if(a[j])return false;
   a.fill(m,i,i+n);end=i+n;
  }
 }
 if(!Array.isArray(archive.bodies)||archive.bodies.length>caveSize)return false;
 let lastBody=-1;
 for(const b of archive.bodies){
  if(!archiveSingleton(b))return false;
  const [[i,,m]]=b.runs;
  if(!Number.isSafeInteger(i)||i<0||i>=caveSize||i<=lastBody||a[i]||!Number.isSafeInteger(m)||m<1||!terrainMaterial(m))return false;
  a[i]=m;lastBody=i;
 }
 const exists=i=>Number.isInteger(i)&&i>=0&&i<caveSize&&!!a[i];
 const amount=v=>Number.isFinite(v)&&v>0&&v<=10000;
 if(!Array.isArray(archive.damage)||archive.damage.length>caveSize||
    !Array.isArray(archive.bonds)||archive.bonds.length>2*caveSize)return false;
 let previous=-1;
 for(const entry of archive.damage){
  if(!Array.isArray(entry)||entry.length!==2||!exists(entry[0])||entry[0]<=previous||!amount(entry[1]))return false;
  previous=entry[0];
 }
 previous=-1;
 for(const entry of archive.bonds){
  if(!Array.isArray(entry)||entry.length!==3)return false;
  const [i,j,d]=entry,k=i*caveSize+j;
  if(!exists(i)||!exists(j)||k<=previous||!(j-i===caveW||j-i===1&&j%caveW!==0)||!amount(d))return false;
  previous=k;
 }
 return true;
}
function mergeFrontierCaveTerrain(live,archive){
 if(!validFrontierCaveArchive(archive))return null;
 // Live cells may contain sealed-placeholder values while cold. Remove
 // only those runs. A new cross-boundary body or scar fails the merge.
 const split=splitFrontierCaveTerrain(live);
 if(!split||split.archive.bodies.length)return null;
 const {outside}=split;
 const sorted=(a,b)=>a[0]-b[0];
 for(const k of ['fixed','loose']){
  const runs=[...outside[k],...archive[k].map(([i,n,m])=>[caveWorld(i),n,m])].sort(sorted),joined=[];
  for(const [i,n,m] of runs){
   const last=joined.at(-1);
   if(last&&last[0]+last[1]===i&&last[2]===m)last[1]+=n;
   else joined.push([i,n,m]);
  }
  outside[k]=joined;
 }
 if(archive.bodies.length){
  outside.bodies.push(...archive.bodies.map(({runs:[[i,n,m]]})=>({runs:[[caveWorld(i),n,m]],feet:[]})));
  outside.bodies.sort((a,b)=>a.runs[0][0]-b.runs[0][0]);
 }
 outside.damage.push(...archive.damage.map(([i,d])=>[caveWorld(i),d]));outside.damage.sort(sorted);
 outside.bonds.push(...archive.bonds.map(([i,j,d])=>[caveWorld(i),caveWorld(j),d]));
 outside.bonds.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
 return outside;
}
// One simulation step is one world tick. Calendar conversion is independent
// of the frame rate and the combat tick, which resets on each expedition.
const worldTicksPerMinute=60,worldStartMinute=480,worldTickLimit=Number.MAX_SAFE_INTEGER-worldStartMinute*worldTicksPerMinute;
function freshClock(){
 return {version:1,ticks:0,regions:map.allRooms.map(r=>({id:r.id,local:0,lastLocal:0,lastObserved:0,waterAt:0,remoteWater:0}))};
}
function readClock(data){
 if(data===undefined)return freshClock();
 if(!data||data.version!==1||!Number.isSafeInteger(data.ticks)||data.ticks<0||data.ticks>worldTickLimit||!Array.isArray(data.regions)||!validRegionRoster(data.regions.map(r=>r?.id)))return null;
 const ticks=data.ticks,regions=[],seen=new Set();
 for(const r of data.regions){
  if(!r||!map.allRooms.some(m=>m.id===r.id)||seen.has(r.id)||![r.local,r.lastLocal,r.lastObserved].every(v=>Number.isSafeInteger(v)&&v>=0&&v<=ticks)||r.lastLocal<r.local||(!r.local&&r.lastLocal))return null;
  const waterAt=r.waterAt??ticks,remoteWater=r.remoteWater??0;
  if(!Number.isSafeInteger(waterAt)||waterAt<0||waterAt>ticks||!Number.isSafeInteger(remoteWater)||remoteWater<0)return null;
  regions.push({id:r.id,local:r.local,lastLocal:r.lastLocal,lastObserved:r.lastObserved,waterAt,remoteWater});seen.add(r.id);
 }
 let sum=0;
 for(const r of regions){if(r.local>ticks-sum)return null;sum+=r.local;}
 if(sum!==ticks)return null;
 return {version:1,ticks,regions:map.allRooms.map(m=>regions.find(r=>r.id===m.id)??{id:m.id,local:0,lastLocal:0,lastObserved:0,waterAt:ticks,remoteWater:0})};
}
function advanceClock(clock,room,steps=1){
 const r=clock.regions.find(r=>r.id===room);
 if(!r||!Number.isSafeInteger(steps)||steps<0||steps>worldTickLimit-clock.ticks)return false;
 if(steps){clock.ticks+=steps;r.local+=steps;r.lastLocal=clock.ticks;}
 return true;
}
// Observation is not a claim that an absent region ran full physics.
function markClockObserved(clock,room){
 const r=clock.regions.find(r=>r.id===room);if(!r)return false;
 r.lastObserved=clock.ticks;return true;
}
function worldTime(ticks){
 const minutes=worldStartMinute+Math.floor(ticks/worldTicksPerMinute);
 const day=1+Math.floor(minutes/1440),hour=Math.floor(minutes%1440/60),minute=minutes%60;
 return {day,hour,minute,phase:hour>=6&&hour<18?'day':'night',label:'Day '+day+' '+String(hour).padStart(2,'0')+':'+String(minute).padStart(2,'0')};
}
// Consume each elapsed water pulse once, independently of render frames.
function takeWaterPulses(clock,room){
 const r=clock.regions.find(r=>r.id===room);
 if(!r||r.waterAt>=clock.ticks)return 0;
 const n=Math.floor(clock.ticks/4)-Math.floor(r.waterAt/4);
 r.waterAt=clock.ticks;return n;
}
function clockReport(clock){
 return {ticks:clock.ticks,time:worldTime(clock.ticks),regions:clock.regions.map(r=>({...r,name:map.allRooms.find(m=>m.id===r.id).name,away:clock.ticks-r.local,sinceLocal:clock.ticks-r.lastLocal,sinceObserved:clock.ticks-r.lastObserved}))};
}
const facilityHistoryLimit=128,facilityObjectLimit=160;
const facilityKinds=new Set(['damage','repair','recovery','install','remove']);
const facilityCauses=new Set(['impact','explosion','fire','collapse_or_displacement','renovation','repair','salvage','construction','dismantle','unknown']);
const facilityActors=new Set(['player','environment','unknown']);
function freshFacility(){return {version:1,next:1,objects:[],events:[]};}
function readFacility(data,clockTicks){
 if(data===undefined)return freshFacility();
 if(!data||data.version!==1||!Number.isSafeInteger(data.next)||data.next<1||!Array.isArray(data.objects)||data.objects.length>facilityObjectLimit||!Array.isArray(data.events)||data.events.length>facilityHistoryLimit)return null;
 const roomIds=new Set(map.allRooms.map(r=>r.id)),seen=new Set();
 const identity=o=>o&&roomIds.has(o.room)&&typeof o.id==='string'&&o.id.length<=100&&o.id.startsWith(o.room+':')&&/^[a-zA-Z0-9_.:-]+$/.test(o.id)&&typeof o.name==='string'&&o.name.length>0&&o.name.length<=80;
 const amount=(n,max)=>Number.isSafeInteger(n)&&n>=0&&n<=max;
 const objects=[];
 for(const o of data.objects){
  if(!identity(o)||seen.has(o.id)||!amount(o.total,terrainSize)||!o.total||!amount(o.available,o.total))return null;
  seen.add(o.id);objects.push({id:o.id,room:o.room,name:o.name,total:o.total,available:o.available});
 }
 let previous=0,previousAt=0;const events=[];
 for(const e of data.events){
  if(!identity(e)||!Number.isSafeInteger(e.seq)||e.seq<=previous||e.seq>=data.next||!facilityKinds.has(e.kind)||!facilityCauses.has(e.cause)||!facilityActors.has(e.actor)||
     !amount(e.total,terrainSize)||!e.total||!amount(e.before,e.total)||!amount(e.after,e.total)||!amount(e.quantity,e.total)||!e.quantity||
     (e.kind==='damage'&&e.after>=e.before)||(e.kind==='recovery'&&e.after<=e.before)||(e.kind==='repair'&&e.after<e.before)||
     (e.kind==='install'&&e.before!==0)||(e.kind==='remove'&&e.after!==0))return null;
  const at=e.at??null;
  if(at!==null&&(!amount(at,clockTicks)||at<previousAt))return null;
  if(at!==null)previousAt=at;
  previous=e.seq;events.push({seq:e.seq,id:e.id,room:e.room,name:e.name,kind:e.kind,cause:e.cause,actor:e.actor,quantity:e.quantity,before:e.before,after:e.after,total:e.total,at});

 }
 return {version:1,next:data.next,objects,events};
}
function facilityRates(data){
 return map.allRooms.map(r=>{
  const assets=data.objects.filter(o=>o.room===r.id);
  const total=assets.reduce((n,o)=>n+o.total,0),available=assets.reduce((n,o)=>n+o.available,0);
  return {room:r.id,name:r.name,assets:assets.length,total,available,rate:total?available/total:1};
 });
}
// Regional renewable woody biomass. A persistent seed bank permits recovery
// from zero; mineral resources remain separate and are not renewable here.
// ration is the daily milli-food demand of one player-owned base (home or
// outpost) in that region. Residents are not modelled yet; LIFE-001 can make
// this demand depend on the actual population without changing the stock.
const habitats=Object.freeze({
 hall:Object.freeze({name:'根・低木',capacity:32,initial:18,x:195,farm:8,farmMax:16,prey:4,preyMax:8,predators:1,predatorMax:2,ration:4000}),
 workshop:Object.freeze({name:'耐乾性低木',capacity:12,initial:5,x:96,farm:4,farmMax:8,prey:2,preyMax:4,predators:0,predatorMax:1,ration:3000}),
 archive:Object.freeze({name:'湿地性木本・根',capacity:48,initial:24,x:190,farm:12,farmMax:24,prey:6,preyMax:12,predators:2,predatorMax:3,ration:5000}),
 factory:Object.freeze({name:'架台下の草',capacity:8,initial:3,x:100,farm:0,farmMax:4,prey:1,preyMax:3,predators:0,predatorMax:1,ration:2500}),
 lab:Object.freeze({name:'槽に残った苔',capacity:14,initial:4,x:131,farm:0,farmMax:4,prey:0,preyMax:2,predators:0,predatorMax:1,ration:2500}),
 ruin:Object.freeze({name:'床の割れ目の低木',capacity:28,initial:9,x:226,farm:0,farmMax:8,prey:2,preyMax:4,predators:0,predatorMax:1,ration:3000}),
 trial:Object.freeze({name:'縁の草',capacity:6,initial:1,x:259,farm:0,farmMax:4,prey:0,preyMax:2,predators:0,predatorMax:1,ration:2000}),
 ...Object.fromEntries(frontierRooms.map((r,i)=>[r.id,Object.freeze({name:r.name+'の植生',capacity:24,initial:12,x:126,farm:0,farmMax:12,prey:2,preyMax:6,predators:0,predatorMax:2,ration:3000})]))
});
const vegetationPeriod=60*worldTicksPerMinute;
function freshEcology(at=0){
 return {version:1,at,regions:map.allRooms.map(r=>({id:r.id,biomass:habitats[r.id].initial,ash:0,soilDamage:0,burnLoad:0,burned:0,farmArea:habitats[r.id].farm,irrigation:0,food:0,foodCarry:0,shortage:0,prey:habitats[r.id].prey,predators:habitats[r.id].predators}))};
}
function readEcology(data,ticks){
 if(data===undefined)return freshEcology(ticks);
 if(!data||data.version!==1||!Number.isSafeInteger(data.at)||data.at<0||data.at>ticks||!Array.isArray(data.regions)||!validRegionRoster(data.regions.map(r=>r?.id)))return null;
 const seen=new Set(),regions=[];
 for(const r of data.regions){
  if(!r||!Object.hasOwn(habitats,r.id)||seen.has(r.id)||!Number.isSafeInteger(r.biomass)||r.biomass<0||r.biomass>habitats[r.id].capacity)return null;
  const ash=r.ash??0,soilDamage=r.soilDamage??0,burnLoad=r.burnLoad??0,burned=r.burned??0;
  if(![[ash,20],[soilDamage,25],[burnLoad,habitats[r.id].capacity],[burned,Number.MAX_SAFE_INTEGER]].every(([v,max])=>Number.isSafeInteger(v)&&v>=0&&v<=max))return null;
  const farmArea=r.farmArea??habitats[r.id].farm,irrigation=r.irrigation??0,food=r.food??0,foodCarry=r.foodCarry??0,shortage=r.shortage??0;
  if(![[farmArea,habitats[r.id].farmMax],[irrigation,60],[food,foodLimit],[foodCarry,999],[shortage,shortageLimit]].every(([v,max])=>Number.isSafeInteger(v)&&v>=0&&v<=max)||food===foodLimit&&foodCarry)return null;
  const prey=r.prey??habitats[r.id].prey,predators=r.predators??habitats[r.id].predators;
  if(![[prey,habitats[r.id].preyMax],[predators,habitats[r.id].predatorMax]].every(([v,max])=>Number.isSafeInteger(v)&&v>=0&&v<=max))return null;
  seen.add(r.id);regions.push({id:r.id,biomass:r.biomass,ash,soilDamage,burnLoad,burned,farmArea,irrigation,food,foodCarry,shortage,prey,predators});
 }
 const defaults=freshEcology(data.at);
 return {version:1,at:data.at,regions:defaults.regions.map(r=>regions.find(v=>v.id===r.id)??r)};
}
// A single bounded stock mutation is used for growth and extraction.
// LAND-002 can use the same mutation for fire loss.
function changeVegetation(ecology,room,delta){
 const r=ecology.regions.find(v=>v.id===room);
 if(!r||!Number.isSafeInteger(delta))return 0;
 const next=r.biomass+Math.max(-r.biomass,Math.min(habitats[room].capacity-r.biomass,delta));
 const change=next-r.biomass;r.biomass=next;return change;
}
function vegetationRate(room){
 // A fixed reference climate gives exact batch/split equivalence.
 // Dynamic soil moisture and temperature growth belong to LAND-003.
 const c=regionalClimate(room,0);
 return Math.max(1,Math.round(c.humidity*3*Math.max(.3,1-Math.abs(c.temperature-20)/30)));
}
// Game-scale soil: moderate ash is a short-lived nutrient bonus. Repeated
// burning beyond the local tolerance incurs longer-lasting degradation.
function soilFertility(r){return Math.max(0,Math.min(140,100+2*r.ash-4*r.soilDamage));}
function soilGrowth(r){
 const base=vegetationRate(r.id),f=soilFertility(r);
 return f<60?0:f<90?Math.max(1,Math.floor(base/2)):f>=106?base+1:base;
}
function burnVegetation(world,room,amount){
 if(!Object.hasOwn(habitats,room)||!Number.isSafeInteger(amount)||amount<=0)return 0;
 settleEcology(world);
 const r=world.ecology.regions.find(v=>v.id===room);
 const loss=Math.abs(changeVegetation(world.ecology,room,-amount));
 if(!loss)return 0;
 const tolerance=Math.max(2,Math.floor(habitats[room].capacity/4));
 const excess=Math.min(loss,Math.max(0,r.burnLoad+loss-tolerance));
 r.ash=Math.min(20,r.ash+loss);
 r.soilDamage=Math.min(25,r.soilDamage+excess*3);
 r.burnLoad=Math.min(habitats[room].capacity,r.burnLoad+loss);
 r.burned=Math.min(Number.MAX_SAFE_INTEGER,r.burned+loss);
 return loss;
}
// Nonblocking root/leaf display and fire probes use the very same cells.
// The regional biomass is the authoritative stock; no duplicate solid grid.
function vegetationPoints(world,room,amount=null){
 const h=habitats[room],r=world.ecology.regions.find(v=>v.id===room);
 if(!r||!h)return [];
 const points=[];
 for(let n=0;n<Math.min(h.capacity,amount??r.biomass);n++){
  const col=n%16,row=Math.floor(n/16);
  points.push([h.x-8+col,110-row*3-(col%3)]);
 }
 return points;
}
// Food uses integer milli-units internally, so a small farm does not
// lose fractional production when time is split across multiple saves.
const foodLimit=999999;
function farmYield(r,climate,facility){
 const moisture=Math.min(100,Math.round(climate.humidity*100)+r.irrigation);
 const temperature=Math.max(0,100-5*Math.abs(climate.temperature-22));
 const fertility=soilFertility(r);
 return {moisture,temperature,fertility,facility,rate:Math.floor(r.farmArea*moisture*temperature*fertility*facility/100000)};
}
function addFood(r,hours,rate){
 if(!hours||!rate||r.food===foodLimit)return;
 const remaining=(foodLimit-r.food)*1000-r.foodCarry;
 const added=Math.min(remaining,Math.min(hours,Math.ceil(remaining/rate))*rate);
 const total=r.foodCarry+added;
 r.food+=Math.floor(total/1000);r.foodCarry=total%1000;
}
// Production and consumption share one bounded regional stock. Internally a
// region keeps whole food plus a 0..999 milli-unit remainder, so splitting an
// interval across saves never loses or re-creates fractions.
const shortageLimit=foodLimit*1000;
function foodMilli(r){return r.food*1000+r.foodCarry;}
function setFoodMilli(r,milli){
 const v=Math.max(0,Math.min(shortageLimit,Math.floor(milli)));
 r.food=Math.floor(v/1000);r.foodCarry=v%1000;return v;
}
function addFoodMilli(r,delta){
 if(!Number.isSafeInteger(delta)||delta<=0)return 0;
 const before=foodMilli(r),after=setFoodMilli(r,before+delta);
 return after-before;
}
function takeFoodMilli(r,delta){
 if(!Number.isSafeInteger(delta)||delta<=0)return 0;
 const before=foodMilli(r),after=setFoodMilli(r,before-delta);
 return before-after;
}
function baseCount(world,room){
 let bases=0;
 for(const b of allBases(world))if(b.home.room===room&&ownedBase(b))bases++;
 return bases;
}
// One owned base eats one regional ration per 24 elapsed hours. Residents are
// not modelled yet, so LIFE-001 can replace this fixed demand with population.
function regionalDemand(world,room){
 const h=habitats[room];
 return h?h.ration*baseCount(world,room):0;
}
function consumeDailyFood(world,r){
 const demand=regionalDemand(world,r.id);
 if(!demand)return 0;
 const eaten=takeFoodMilli(r,demand),deficit=demand-eaten;
 if(deficit)r.shortage=Math.min(shortageLimit,r.shortage+deficit);
 return eaten;
}
function dayHours(hour,hours){
 let day=12*Math.floor(hours/24);
 for(let k=0;k<hours%24;k++)if(worldTime((hour+k)*vegetationPeriod).phase==='day')day++;
 return day;
}
function addFoodHours(r,hour,hours,dayRate,nightRate){
 const day=dayHours(hour,hours);
 addFood(r,day,dayRate);addFood(r,hours-day,nightRate);
}
// With a fixed day/night production pair and a fixed daily demand, the bounded
// stock path is deterministic. Closed form keeps a billion-hour gap cheap while
// matching hourly settlement exactly, including the crossing day's shortage.
function settleFoodDays(r,days,dayRate,nightRate,demand){
 if(days<=0)return;
 const production=12*(dayRate+nightRate),stock=foodMilli(r);
 if(!demand){addFoodMilli(r,days*production);return;}
 let next=stock,short=0;
 if(production>=demand){
  const target=Math.max(0,shortageLimit-demand),step=production-demand;
  next=step>0?Math.min(target,stock+days*step):Math.min(stock,target);
 }else{
  const decline=demand-production,quiet=Math.floor(stock/decline);
  if(days<=quiet)next=stock-days*decline;
  else{const rest=stock-quiet*decline;short=(days-quiet)*decline-rest;next=0;}
 }
 setFoodMilli(r,next);
 if(short)r.shortage=Math.min(shortageLimit,r.shortage+short);
}
function irrigateFarm(world,room,units){
 if(!Object.hasOwn(habitats,room)||!Number.isSafeInteger(units)||units<=0)return 0;
 settleEcology(world);
 const r=world.ecology.regions.find(v=>v.id===room),before=r.irrigation;
 r.irrigation=Math.min(60,before+Math.min(30,units)*2);
 return r.irrigation-before;
}
function changeFarmArea(world,room,delta){
 if(!Object.hasOwn(habitats,room)||![-1,1].includes(delta))return false;
 settleEcology(world);
 const r=world.ecology.regions.find(v=>v.id===room),next=r.farmArea+delta;
 if(next<0||next>habitats[room].farmMax||delta>0&&world.materials.wood<1)return false;
 if(delta>0)world.materials.wood--;
 r.farmArea=next;return true;
}
function agricultureReport(world){
 settleEcology(world);
 const rates=facilityRates(world.facility);
 return world.ecology.regions.map(r=>({
  room:r.id,area:r.farmArea,maxArea:habitats[r.id].farmMax,food:r.food,irrigation:r.irrigation,
  ...farmYield(r,regionalClimate(r.id,world.clock.ticks),Math.round(rates.find(v=>v.room===r.id).rate*100))
 }));
}
// Read-only regional economy view for a later UI: the same stock fields that
// production writes, not a second inventory. Production is gross per day at
// the reference day/night climate; demand is the owned-base ration.
function economyReport(world){
 settleEcology(world);
 const rates=facilityRates(world.facility);
 return world.ecology.regions.map(r=>{
  const facility=Math.round(rates.find(v=>v.room===r.id).rate*100);
  const dayRate=farmYield(r,regionalClimate(r.id,0),facility).rate;
  const nightRate=farmYield(r,regionalClimate(r.id,600*worldTicksPerMinute),facility).rate;
  return {room:r.id,name:map.allRooms.find(m=>m.id===r.id).name,bases:baseCount(world,r.id),
   food:r.food,foodCarry:r.foodCarry,foodMilli:foodMilli(r),shortage:r.shortage,shortageLimit,
   dailyDemand:regionalDemand(world,r.id),dayRate,nightRate,dailyProduction:12*(dayRate+nightRate),facility};
 });
}
// Single bounded stock mutation for later trading or explicit transfers.
// Positive adds, negative removes; both clamp, so stock is never duplicated.
function changeRegionalFood(world,room,deltaMilli){
 if(!Object.hasOwn(habitats,room)||!Number.isSafeInteger(deltaMilli)||!deltaMilli)return 0;
 settleEcology(world);
 const r=world.ecology.regions.find(v=>v.id===room);
 return deltaMilli>0?addFoodMilli(r,deltaMilli):-takeFoodMilli(r,-deltaMilli);
}
// One daily food-chain transition. Only animals which found food
// survive. Grazing uses the same biomass stock as harvest and fire.
const wildlifeHours=24;
function wildlifeDay(ecology,r){
 const h=habitats[r.id],fed=Math.min(r.prey,r.biomass);
 changeVegetation(ecology,r.id,-fed);
 const kills=Math.min(r.predators,fed),survivors=fed-kills;
 const births=Math.min(Math.floor(survivors/2),Math.floor(r.biomass/2),h.preyMax-survivors);
 r.prey=survivors+births;
 r.predators=Math.min(h.predatorMax,kills+(kills>0&&survivors>=4*(kills+1)?1:0));
}
// For neutral soil, between daily wildlife events vegetation grows at a
// fixed rate. Detect cycles in the small integer state space instead of
// replaying arbitrary years. Return gross growth, not net of grazing.
function growWithWildlife(ecology,r,hour,hours){
 const rate=vegetationRate(r.id),cap=habitats[r.id].capacity;
 let grown=0;
 const grow=n=>{grown+=changeVegetation(ecology,r.id,Math.min(cap,n*rate));};
 if(!r.prey&&!r.predators){grow(hours);return grown;}
 const first=wildlifeHours-hour%wildlifeHours;
 if(hours<first){grow(hours);return grown;}
 grow(first);wildlifeDay(ecology,r);hours-=first;
 let days=Math.floor(hours/wildlifeHours),done=0;
 const seen=new Map();
 while(done<days){
  if(!r.prey&&!r.predators){grow((days-done)*wildlifeHours);break;}
  const key=r.biomass+':'+r.prey+':'+r.predators,prev=seen.get(key);
  if(prev){
   const span=done-prev.done,cycles=Math.floor((days-done)/span);
   if(cycles){grown+=(grown-prev.grown)*cycles;done+=span*cycles;continue;}
  }else seen.set(key,{done,grown});
  grow(wildlifeHours);wildlifeDay(ecology,r);done++;
 }
 grow(hours%wildlifeHours);return grown;
}
function wildlifeReport(world){
 settleEcology(world);
 return world.ecology.regions.map(r=>({room:r.id,prey:r.prey,preyMax:habitats[r.id].preyMax,predators:r.predators,predatorMax:habitats[r.id].predatorMax,biomass:r.biomass}));
}
function settleEcology(world){
 const ecology=world.ecology,ticks=world.clock.ticks;
 if(ticks<=ecology.at)return 0;
 const startHour=Math.floor(ecology.at/vegetationPeriod),pulses=Math.floor(ticks/vegetationPeriod)-startHour;
 ecology.at=ticks;
 if(!pulses)return 0;
 let grown=0;
 const rates=facilityRates(world.facility);
 for(const r of ecology.regions){
  let left=pulses,hour=startHour;
  const facility=Math.round(rates.find(v=>v.room===r.id).rate*100);
  // Soil and irrigation are bounded transients. After recovery, the
  // fixed 24-hour climate cycle allows exact batched production.
  while(left&&(r.ash||r.soilDamage||r.burnLoad||r.irrigation)){
   addFood(r,1,farmYield(r,regionalClimate(r.id,hour*vegetationPeriod),facility).rate);
   grown+=changeVegetation(ecology,r.id,soilGrowth(r));left--;hour++;
   if(hour%wildlifeHours===0){wildlifeDay(ecology,r);consumeDailyFood(world,r);}
   r.ash=Math.max(0,r.ash-1);r.soilDamage=Math.max(0,r.soilDamage-1);r.burnLoad=Math.max(0,r.burnLoad-1);
   r.irrigation=Math.max(0,r.irrigation-4);
  }
  if(left){
   const dayRate=farmYield(r,regionalClimate(r.id,0),facility).rate,nightRate=farmYield(r,regionalClimate(r.id,600*worldTicksPerMinute),facility).rate;
   const demand=regionalDemand(world,r.id);
   if(!demand){
    const day=dayHours(hour,left);
    addFood(r,day,dayRate);addFood(r,left-day,nightRate);
   }else{
    let rest=left,h=hour,lead=wildlifeHours-h%wildlifeHours;
    if(rest<lead)addFoodHours(r,h,rest,dayRate,nightRate);
    else{
     addFoodHours(r,h,lead,dayRate,nightRate);h+=lead;rest-=lead;consumeDailyFood(world,r);
     const days=Math.floor(rest/wildlifeHours);
     if(days){settleFoodDays(r,days,dayRate,nightRate,demand);rest-=days*wildlifeHours;h+=days*wildlifeHours;}
     if(rest)addFoodHours(r,h,rest,dayRate,nightRate);
    }
   }
   grown+=growWithWildlife(ecology,r,hour,left);
  }
 }
 return grown;
}
function harvestVegetation(world,room,amount=3){
 if(!Object.hasOwn(habitats,room)||!Number.isSafeInteger(amount)||amount<=0)return 0;
 settleEcology(world);
 const quantity=Math.min(amount,999999-world.materials.wood);
 const taken=Math.abs(changeVegetation(world.ecology,room,-quantity));
 world.materials.wood+=taken;return taken;
}
function vegetationReport(world){
 settleEcology(world);
 return world.ecology.regions.map(r=>({room:r.id,name:map.allRooms.find(m=>m.id===r.id).name,vegetation:habitats[r.id].name,biomass:r.biomass,capacity:habitats[r.id].capacity,regrowth:soilGrowth(r),ash:r.ash,soilDamage:r.soilDamage,burnLoad:r.burnLoad,burned:r.burned,fertility:soilFertility(r)}));
}
// One merchant in the cleared entrance hall. Items keep their identity as
// they move between the merchant and the player's inventory.
const marketRoom='hall',marketLimit=12,shardLimit=999999;
const regionalTech=Object.freeze({
 hall:Object.freeze({culture:'旅人への保護',technique:'繊維仕立て',specialty:'armor',discount:'wood',preferred:'armor'}),
 workshop:Object.freeze({culture:'修理と再利用',technique:'設備の精密加工',specialty:'weapon',discount:'metal',preferred:'weapon'}),
 archive:Object.freeze({culture:'遺物の保全',technique:'遺物の細工',specialty:'charm',discount:'metal',preferred:'charm'}),
 factory:Object.freeze({culture:'部品の規格化',technique:'架台と金物の加工',specialty:'weapon',discount:'metal',preferred:'weapon'}),
 lab:Object.freeze({culture:'記録の継承',technique:'計器の微細加工',specialty:'charm',discount:'metal',preferred:'charm'}),
 ruin:Object.freeze({culture:'居住跡の再利用',technique:'防護材の補修',specialty:'armor',discount:'wood',preferred:'armor'}),
 trial:Object.freeze({culture:'試験の積み重ね',technique:'交換用の部材加工',specialty:'weapon',discount:'metal',preferred:'weapon'}),
 ...Object.fromEntries(frontierRooms.map(r=>[r.id,Object.freeze({culture:'開拓地',technique:'現地資源加工',specialty:'weapon',discount:'metal',preferred:'weapon'})]))
});
function regionalCulture(room){return Object.hasOwn(regionalTech,room)?regionalTech[room]:null;}
function regionalRecipe(s,base){
 const normal=recipe(s,base),region=regionalCulture(s.world.home?.room);
 if(!ownedBase(s.world)||!normal||!region||defs[base].slot!==region.specialty)return null;
 return {...normal,[region.discount]:normal[region.discount]-1};
}
function freshMarket(){
 return {stock:['coat','charm','chainBlade'].map((base,n)=>({id:'market-hall-'+n,base,rarity:0,level:1,affixes:[]}))};
}
function readMarket(data){
 if(data===undefined)return freshMarket();
 if(!data||!Array.isArray(data.stock)||data.stock.length>marketLimit)return null;
 const market={inventory:[],shards:0};
 restoreItems(market,data.stock);
 if(market.inventory.length!==data.stock.length||market.inventory.some(i=>!i.id.trim()))return null;
 return {stock:market.inventory};
}
function marketQuote(s,item,side){
 const region=s.world.ecology.regions.find(r=>r.id===marketRoom);
 const supply=foodMilli(region),demand=4000+regionalDemand(s.world,marketRoom);
 const scarcity=Math.max(-2,Math.min(8,Math.floor((demand*2-supply)/Math.max(1000,Math.ceil(demand/4)))));
 const preference=defs[item.base].slot===regionalCulture(marketRoom).preferred?2:0;
 const base=6+2*item.rarity+Math.floor((item.level-1)/4)+preference;
 const ask=Math.max(3,base+scarcity+Math.max(0,4-s.world.market.stock.length)*2);
 return side==='buy'?ask:Math.floor(ask/2);
}
function marketReport(s){
 const stock=s.world.market.stock,equipped=new Set(Object.values(s.equipped));
 const offer=(item,side)=>{
  const price=marketQuote(s,item,side);
  const reason=side==='buy'?(s.inventory.length>=inventoryLimit?'full_inventory':s.shards<price?'shards':''):
   equipped.has(item.id)?'equipped':stock.length>=marketLimit?'full_market':s.shards>shardLimit-price?'full_shards':'';
  return {item,price,reason};
 };
 return {balance:s.shards,limit:marketLimit,preferred:regionalCulture(marketRoom).preferred,buy:stock.map(i=>offer(i,'buy')),sell:s.inventory.map(i=>offer(i,'sell'))};
}
function marketTrade(s,side,id,expectedPrice){
 if(!['buy','sell'].includes(side)||typeof id!=='string'||!Number.isSafeInteger(expectedPrice)||expectedPrice<1)return false;
 const stock=s.world.market.stock,buy=side==='buy',from=buy?stock:s.inventory,to=buy?s.inventory:stock;
 const at=from.findIndex(i=>i.id===id);
 if(at<0||to.some(i=>i.id===id))return false;
 const item=from[at],price=marketQuote(s,item,side);
 if(price!==expectedPrice||
    (buy?(to.length>=inventoryLimit||s.shards<price):
     (to.length>=marketLimit||s.shards>shardLimit-price||Object.values(s.equipped).includes(id))))return false;
 from.splice(at,1);to.push(item);s.shards+=buy?-price:price;
 if(buy)discoverGear(s,item.base);
 return true;
}
// The first freight route reuses the same hidden doorway as the player.
// One bounded transfer per simulated hour; missed departures are not queued.
const supplyFrom='hall',supplyTo='archive',supplyPerHour=2000;
function freshSupply(ticks=0){return {hour:Math.floor(ticks/vegetationPeriod),total:0,last:0}}
function readSupply(data,ticks){
 if(data===undefined)return freshSupply(ticks);
 const limit=Math.floor(ticks/vegetationPeriod);
 if(!data||![data.hour,data.total,data.last].every(v=>Number.isSafeInteger(v)&&v>=0)||
    data.hour>limit||data.last>supplyPerHour||data.last>data.total||data.total>data.hour*supplyPerHour)return null;
 return {hour:data.hour,total:data.total,last:data.last};
}
function supplyState(world,run,ended=false){
 const from=world.ecology.regions.find(r=>r.id===supplyFrom),to=world.ecology.regions.find(r=>r.id===supplyTo);
 const origin=map.allRooms.find(r=>r.id===supplyFrom),destination=map.allRooms.find(r=>r.id===supplyTo);
 const unlocked=!!run&&doors(origin,run).some(d=>d.to===supplyTo)&&doors(destination,run).some(d=>d.to===supplyFrom);
 const secure=origin.enemies.length===0||run?.states.get(supplyFrom)?.cleared===true;
 const safeArrival=destination.enemies.length===0||run?.states.get(supplyTo)?.cleared===true;
 const source=foodMilli(from),target=foodMilli(to),reserve=Math.max(4000,regionalDemand(world,supplyFrom))+(policyFor(world,territoryOwner(world,supplyFrom))==='ration'?2000:0);
 const desired=Math.max(4000,regionalDemand(world,supplyTo)),gap=Math.max(0,desired-target);
 const open=unlocked&&!ended&&secure&&safeArrival;
 const capacity=Math.min(supplyPerHour,gap,Math.max(0,source-reserve));
 const status=!unlocked?'locked':!open?'unsafe':!gap?'supplied':!capacity?'no_stock':capacity<Math.min(gap,supplyPerHour)?'partial':'running';
 return {from,to,unlocked,open,status,desired,gap,source,target,capacity,total:world.supply.total,last:world.supply.last};
}
function supplyReport(world,run,ended=false){
 const {from,to,...report}=supplyState(world,run,ended);
 return report;
}
function settleSupply(world,run,ended=false){
 // Production and local rations settle before a shipment can use surplus.
 settleEcology(world);
 const hour=Math.floor(world.clock.ticks/vegetationPeriod);
 if(hour<=world.supply.hour)return 0;
 // A closed or missed hour is consumed, never paid again after reopening.
 world.supply.hour=hour;
 const state=supplyState(world,run,ended),amount=state.open?state.capacity:0;
 world.supply.last=amount;
 let sent=0;
 if(amount){
  const taken=takeFoodMilli(state.from,amount);
  sent=addFoodMilli(state.to,taken);
  if(sent<taken)addFoodMilli(state.from,taken-sent);
  world.supply.total=Math.min(Number.MAX_SAFE_INTEGER-sent,world.supply.total)+sent;
 }
 const freight=world.regionalHistory.freight,prior=freight.at(-1);
 // A route not yet revealed in play leaves no named history entry.
 if(run&&!ended&&(state.unlocked||prior)&&(prior?.status!==state.status||prior?.amount!==sent))
  appendRegionalHistory(freight,{at:world.clock.ticks,status:state.status,amount:sent});
 return amount;
}
// Residents have stable identities and share the explorer appearance data.
const residentDefinitions=[
 {id:'hall.trader',name:'ナギ',faction:'駅の共同体',factionId:'station',job:'商人',dayAction:'trade',room:'hall',home:'旧改札横の居室',workplace:'取引所',portrait:{...presets[0]}},
 {id:'workshop.technician',name:'イオ',faction:'保守班',factionId:'maintenance',job:'整備士',dayAction:'work',room:'workshop',home:'設備棟の居室',workplace:'保守の作業台',portrait:{...presets[2]}}
];
const residentActions=['shelter','eat','seek_food','rest','trade','work','evacuate','return','barred'],residentMeal=500;
const refugeFood=2000,refugePressure=2,refugeStable=3;
const movedReasons=['danger','shortage','return'];
function initialResidence(d){return {room:d.room,pressure:0,stable:0,moves:0,lastMove:null};}
function freshResidents(ticks=0){
 return {hour:Math.floor(ticks/vegetationPeriod),people:residentDefinitions.map(d=>({id:d.id,hunger:16,fatigue:0,workHours:0,action:'shelter',...initialResidence(d)}))};
}
function readResidents(data,ticks){
 if(data===undefined)return freshResidents(ticks);
 const hour=Math.floor(ticks/vegetationPeriod);
 if(!data||!Number.isSafeInteger(data.hour)||data.hour<0||data.hour>hour||
    !Array.isArray(data.people)||data.people.length!==residentDefinitions.length)return null;
 const seen=new Set(),people=[];
 for(const d of residentDefinitions){
  const r=data.people.find(p=>p?.id===d.id);
  if(!r||seen.has(r.id)||!residentActions.includes(r.action)||
     ![r.hunger,r.fatigue].every(v=>Number.isSafeInteger(v)&&v>=0&&v<=100)||
     !Number.isSafeInteger(r.workHours)||r.workHours<0||r.workHours>data.hour)return null;
  const room=r.room===undefined?d.room:r.room,pressure=r.pressure??0,stable=r.stable??0,moves=r.moves??0,lastMove=r.lastMove??null;
  if(!map.allRooms.some(v=>v.id===room)||
     !Number.isSafeInteger(pressure)||pressure<0||pressure>refugePressure||
     !Number.isSafeInteger(stable)||stable<0||stable>refugeStable||
     !Number.isSafeInteger(moves)||moves<0||moves>data.hour||
     (moves===0?(lastMove!==null||room!==d.room):!movedReasons.includes(lastMove)))return null;
  seen.add(r.id);people.push({id:r.id,hunger:r.hunger,fatigue:r.fatigue,workHours:r.workHours,action:r.action,room,pressure,stable,moves,lastMove});
 }
 return {hour:data.hour,people};
}
function residentReport(world){
 return residentDefinitions.map((definition,i)=>{
  const resident=world.residents.people[i];
  return {...definition,...resident,homeRoom:definition.room,displaced:resident.room!==definition.room,settled:resident.stable>=refugeStable};
 }).filter(r=>residentAvailable(world,r.id));
}
function settlementReport(world,run){
 const residents=residentReport(world);
 return map.allRooms.filter(r=>r.id!=='archive'||run?.archiveOpen||residents.some(p=>p.room===r.id)).map(room=>{
  const present=residents.filter(r=>r.room===room.id);
  return {room:room.id,name:room.name,population:present.length,refugees:present.filter(r=>r.displaced).length,
   settled:present.filter(r=>r.settled).length,returned:present.filter(r=>!r.displaced&&r.settled&&r.lastMove==='return').length};
 });
}
function settleResidents(world,run,ended=false){
 const hour=Math.floor(world.clock.ticks/vegetationPeriod),state=world.residents,elapsed=hour-state.hour;
 if(elapsed<=0)return 0;
 // When synthetic time skips an interval, needs can accumulate, but only
 // the current decision consumes food or records a work hour.
 state.hour=hour;if(!run||ended)return 0;
 const light=worldTime(world.clock.ticks).hour,day=light>=6&&light<18;
 const rates=facilityRates(world.facility);
 const area=id=>world.ecology.regions.find(v=>v.id===id);
 const safe=id=>{
  const room=map.allRooms.find(v=>v.id===id);
  return (room.enemies.length===0||run.states.get(id)?.cleared===true)&&rates.find(v=>v.room===id).rate>=.25;
 };
 const candidates=(id,faction)=>[...new Set(doors(map.allRooms.find(v=>v.id===id),run).map(door=>door.to))]
  .filter(target=>lawDecision(world,target,faction,'enter').allowed);
 const viable=id=>safe(id)&&foodMilli(area(id))>=refugeFood;
 for(let i=0;i<residentDefinitions.length;i++){
  const d=residentDefinitions[i],r=state.people[i];if(!residentAvailable(world,r.id))continue;
  const local=area(r.room);
  r.hunger=Math.min(100,r.hunger+12*Math.min(9,elapsed));
  r.fatigue=Math.min(100,r.fatigue+8*Math.min(13,elapsed));
  const hazard=!safe(r.room),shortage=r.hunger>=36&&foodMilli(local)<residentMeal;
  const pressure=hazard||shortage;
  // Only observed hours count toward displacement or settlement. A large
  // time jump cannot teleport a person through a closed door.
  r.pressure=pressure?Math.min(refugePressure,r.pressure+1):0;
  r.stable=viable(r.room)?Math.min(refugeStable,r.stable+1):0;
  let destination=null,reason=null;
  if(r.pressure>=refugePressure){
   destination=candidates(r.room,d.factionId).find(viable)??null;
   if(destination)reason=hazard?'danger':'shortage';
  }else if(r.room!==d.room&&r.stable>=refugeStable&&viable(d.room)&&candidates(r.room,d.factionId).includes(d.room)){
   destination=d.room;reason='return';
  }
  if(destination){
   appendRegionalHistory(world.regionalHistory.residents,{at:world.clock.ticks,resident:r.id,from:r.room,to:destination,move:r.moves+1,reason});
   r.room=destination;r.moves++;r.lastMove=reason;r.pressure=0;r.stable=0;
   r.action=reason==='return'?'return':'evacuate';continue;
  }
  if(hazard){r.action='shelter';r.fatigue=Math.max(0,r.fatigue-8);continue;}
  if(r.hunger>=36){
   if(foodMilli(local)>=residentMeal){
    takeFoodMilli(local,residentMeal);r.hunger-=36;r.action='eat';
   }else r.action='seek_food';
   continue;
  }
  if(r.fatigue>=40||!day){r.action='rest';r.fatigue=Math.max(0,r.fatigue-32);continue;}
  const job=r.room===d.room?d.dayAction:'work';
  if(!lawDecision(world,r.room,d.factionId,job).allowed){r.action='barred';continue;}
  r.action=job;r.workHours++;
 }
 return state.people.length;
}
// Bounded, optional observations. These records are not inputs to any simulation.
const regionalHistoryLimit=8,freightStatuses=['locked','unsafe','supplied','no_stock','partial','running'];
const observedCoat='market-hall-0';
function freshRegionalHistory(){return {freight:[],market:[],residents:[]};}
function appendRegionalHistory(list,entry){
 if(list.length>=regionalHistoryLimit)list.shift();
 list.push(entry);
}
function recordHallOffer(s){
 const w=s.world,list=w.regionalHistory.market,prior=list.at(-1),at=w.clock.ticks;
 // Use the same quote as the store, for one unchanged representative item.
 const item=w.market.stock.find(i=>i.id===observedCoat&&i.base==='coat'&&i.rarity===0&&i.level===1&&!i.affixes.length);
 const price=item?marketQuote(s,item,'buy'):null;
 if(prior?.price===price||!prior&&price===null||prior&&Math.floor(prior.at/vegetationPeriod)>=Math.floor(at/vegetationPeriod))return;
 appendRegionalHistory(list,{at,price});
}
function readRegionalHistory(data,ticks,supply,residents){
 const bounded=(list,limit,entry)=>{
  // Bad/missing optional history never invalidates otherwise good progress.
  if(!Array.isArray(list)||list.length>regionalHistoryLimit)return [];
  const checked=[];
  for(const raw of list){
   if(!raw||!Number.isSafeInteger(raw.at)||raw.at<0||raw.at>ticks||
      Math.floor(raw.at/vegetationPeriod)>limit||raw.at<(checked.at(-1)?.at??0))return [];
   const value=entry(raw,checked);
   if(!value)return [];
   checked.push(value);
  }
  return checked;
 };
 const newHour=(at,prior)=>!prior||Math.floor(at/vegetationPeriod)>Math.floor(prior.at/vegetationPeriod);
 return {
  freight:bounded(data?.freight,supply.hour,({at,status,amount},rows)=>{
   const prior=rows.at(-1);
   if(!newHour(at,prior)||!freightStatuses.includes(status)||!Number.isSafeInteger(amount)||
      amount<0||amount>supplyPerHour||(amount>0)!==['partial','running'].includes(status)||
      prior?.status===status&&prior.amount===amount)return null;
   return {at,status,amount};
  }),
  market:bounded(data?.market,supply.hour,({at,price},rows)=>{
   const prior=rows.at(-1);
   if(!newHour(at,prior)||price!==null&&(!Number.isSafeInteger(price)||price<3||price>shardLimit)||prior?.price===price)return null;
   return {at,price};
  }),
  residents:bounded(data?.residents,residents.hour,({at,resident,from,to,move,reason},rows)=>{
   const person=residents.people.find(r=>r.id===resident);
   if(!person||!Object.hasOwn(habitats,from)||!Object.hasOwn(habitats,to)||from===to||
      !Number.isSafeInteger(move)||move<1||move>person.moves||!movedReasons.includes(reason)||
      rows.some(r=>r.resident===resident&&(r.move>=move||!newHour(at,r))))return null;
   return {at,resident,from,to,move,reason};
  })
 };
}
function regionalHistoryReport(world){
 const {freight,market,residents}=world.regionalHistory;
 return {
  freight:freight.map(e=>({...e,id:'freight:'+supplyFrom+':'+supplyTo+':'+Math.floor(e.at/vegetationPeriod),from:supplyFrom,to:supplyTo})),
  market:market.map(e=>({...e,id:'market:'+observedCoat+':'+Math.floor(e.at/vegetationPeriod),room:marketRoom,base:'coat'})),
  residents:residents.map(e=>({...e,id:'move:'+e.resident+':'+e.move,name:residentDefinitions.find(r=>r.id===e.resident).name}))
 };
}
// Stable faction and jurisdiction IDs. Rules for entry, changes of owner
// and leader succession are deliberately separate from this reporting layer.
const factionDefinitions=[
 {id:'station',name:'駅の共同体',government:'住民の話し合い',leader:'hall.trader',guardBase:24},
 {id:'maintenance',name:'保守班',government:'整備責任者の指揮',leader:'workshop.technician',guardBase:40}
];
const factionIds=new Set(factionDefinitions.map(f=>f.id)),residentIds=new Set(residentDefinitions.map(r=>r.id));
const successionHours=6,policyNames={standard:'通常',ration:'備蓄・配給優先',security:'警戒優先',recovery:'復興・協力優先'};
const successors={
 station:{ration:{id:'station.quartermaster',name:'備蓄係ユキ'},security:{id:'station.warden',name:'警備係レン'},recovery:{id:'station.delegate',name:'代表ミナ'}},
 maintenance:{ration:{id:'maintenance.quartermaster',name:'配給係シオ'},security:{id:'maintenance.warden',name:'警備係ソラ'},recovery:{id:'maintenance.delegate',name:'調整役ハル'}}
};
function freshLeadership(ticks=0){
 return {hour:Math.floor(ticks/vegetationPeriod),pressure:Object.fromEntries(factionDefinitions.map(f=>[f.id,0])),records:[]};
}
function policyFor(world,faction){
 return world.polity.leadership.records.find(r=>r.faction===faction)?.policy||'standard';
}
function residentAvailable(world,id){
 return !world.polity.leadership.records.some(r=>r.previous===id);
}
function leaderName(id){
 for(const group of Object.values(successors))for(const officer of Object.values(group))if(officer.id===id)return officer.name;
 return residentDefinitions.find(r=>r.id===id)?.name??'不明';
}
function readLeadership(data,ticks){
 if(data===undefined)return freshLeadership(ticks);
 const hour=Math.floor(ticks/vegetationPeriod);
 if(!data||!Number.isSafeInteger(data.hour)||data.hour<0||data.hour>hour||!data.pressure||
    ![...factionIds].every(k=>Number.isSafeInteger(data.pressure[k])&&data.pressure[k]>=0&&data.pressure[k]<=successionHours)||
    Object.keys(data.pressure).length!==factionIds.size||!Array.isArray(data.records)||data.records.length>factionIds.size)return null;
 const seen=new Set();
 for(const r of data.records){
  const f=factionDefinitions.find(v=>v.id===r?.faction);
  if(!f||seen.has(f.id)||r.previous!==f.leader||!Object.hasOwn(successors[f.id],r.policy)||successors[f.id][r.policy].id!==r.successor||
     !['shortage','danger'].includes(r.cause)||!Number.isSafeInteger(r.at)||r.at<0||r.at>ticks)return null;
  seen.add(f.id);
 }
 return {hour:data.hour,pressure:{...data.pressure},records:data.records.map(({faction,previous,successor,policy,cause,at})=>({faction,previous,successor,policy,cause,at}))};
}
function settleLeadership(world,run,ended=false){
 const state=world.polity.leadership,hour=Math.floor(world.clock.ticks/vegetationPeriod);
 if(hour<=state.hour)return 0;
 state.hour=hour;if(!run||ended)return 0;
 const rates=facilityRates(world.facility);let transitions=0;
 for(const f of factionDefinitions){
  if(world.polity.leaders[f.id]!==f.leader)continue;
  const resident=world.residents.people.find(p=>p.id===f.leader),region=world.ecology.regions.find(p=>p.id===resident.room);
  const food=foodMilli(region);
  const shortage=food<residentMeal&&resident.hunger>=80;
  const danger=rates.find(v=>v.room===resident.room).rate<.2&&run.states.get(resident.room)?.cleared!==true;
  state.pressure[f.id]=shortage||danger?Math.min(successionHours,state.pressure[f.id]+1):0;
  if(state.pressure[f.id]<successionHours)continue;
  const policy=shortage?'ration':world.polity.relation>=20?'recovery':'security';
  const successor=successors[f.id][policy].id;
  state.records.push({faction:f.id,previous:f.leader,successor,policy,cause:shortage?'shortage':'danger',at:world.clock.ticks});
  world.polity.leaders[f.id]=successor;transitions++;
 }
 return transitions;
}
const stanceNames=new Set(['friendly','neutral','wary']),factionHistoryLimit=32;
const reactionActors=new Set([...residentDefinitions.map(r=>'resident:'+r.id),...map.allRooms.map(r=>'guard:'+r.id)]);
function freshReputation(){
 return {affiliation:null,reputation:Object.fromEntries(factionDefinitions.map(f=>[f.id,0])),talks:{},reactions:{},events:[]};
}
function factionEvent(world,kind,actor,faction,stance){
 const list=world.polity.events;
 list.push({kind,actor,faction,stance,at:world.clock.ticks});
 if(list.length>factionHistoryLimit)list.splice(0,list.length-factionHistoryLimit);
}
function factionStance(world,faction){
 if(faction===playerGuild)return playerFaction(world)===playerGuild?'friendly':'neutral';
 if(!factionIds.has(faction))return 'neutral';
 const {affiliation,reputation,relation}=world.polity;
 const score=reputation[faction]+(affiliation===faction?30:affiliation&&relation<=-20?-35:0);
 return score>=20?'friendly':score<=-20?'wary':'neutral';
}
function observeFactionReaction(world,actor,faction){
 const stance=factionStance(world,faction);
 if(!reactionActors.has(actor))return stance;
 const current=world.polity.reactions[actor]||'neutral';
 if(current!==stance){
  world.polity.reactions[actor]=stance;
  if(factionIds.has(faction))factionEvent(world,'reaction',actor,faction,stance);
 }
 return stance;
}
function factionJoinOffer(world,residentId){
 if(playerFaction(world)===playerGuild)return null;
 const f=factionDefinitions.find(f=>world.polity.leaders[f.id]===residentId&&f.id!==world.polity.affiliation);
 return f?{id:f.id,name:f.name}:null;
}
function joinFaction(world,residentId){
 const offer=factionJoinOffer(world,residentId);
 if(!offer)return false;
 world.polity.affiliation=offer.id;
 factionEvent(world,'join','player',offer.id,factionStance(world,offer.id));
 return true;
}
function greetResident(world,residentId){
 const resident=residentDefinitions.find(r=>r.id===residentId);
 if(!resident)return null;
 const hour=Math.floor(world.clock.ticks/vegetationPeriod),polity=world.polity;
 if(polity.talks[residentId]!==hour){
  polity.talks[residentId]=hour;
  polity.reputation[resident.factionId]=Math.min(100,polity.reputation[resident.factionId]+2);
 }
 return observeFactionReaction(world,'resident:'+residentId,resident.factionId);
}
// Only the player-founded assembly uses this lightweight lifecycle. The
// original jurisdictions remain intact beneath a temporary independence claim.
const playerGuild='assembly',guildName='探索者の自治会',assemblyLimit=32;
const assemblyKinds=['found','independent','conflict','peace','dissolve'];
function freshAssembly(ticks=0){return {hour:Math.floor(ticks/vegetationPeriod),current:null,events:[]}}
function readAssembly(data,ticks){
 if(data===undefined)return freshAssembly(ticks);
 if(!data||!Number.isSafeInteger(data.hour)||data.hour<0||data.hour>Math.floor(ticks/vegetationPeriod)||
  !Array.isArray(data.events)||data.events.length>assemblyLimit)return null;
 const region=id=>map.allRooms.some(r=>r.id===id);
 const current=data.current;
 if(current!==null&&(!current||!region(current.room)||current.parent!==null&&!factionIds.has(current.parent)||
    !['founded','independent','disputed'].includes(current.status)||!Number.isSafeInteger(current.at)||current.at<0||current.at>ticks||
    !Number.isSafeInteger(current.hardship)||current.hardship<0||current.hardship>4))return null;
 if(!data.events.every((e,i)=>e&&region(e.room)&&assemblyKinds.includes(e.kind)&&
  Number.isSafeInteger(e.at)&&e.at>=0&&e.at<=ticks&&(!i||e.at>=data.events[i-1].at)))return null;
 return {hour:data.hour,current:current&&{room:current.room,parent:current.parent,status:current.status,at:current.at,hardship:current.hardship},
  events:data.events.map(({kind,room,at})=>({kind,room,at}))};
}
function assemblyEvent(world,kind,room){
 const events=world.polity.assembly.events;
 events.push({kind,room,at:world.clock.ticks});
 if(events.length>assemblyLimit)events.splice(0,events.length-assemblyLimit);
}
function organizationState(world,room){
 const current=world.polity.assembly.current,base=allBases(world).some(b=>ownedBase(b)&&b.home.room===room);
 const region=world.ecology.regions.find(v=>v.id===room),food=region?foodMilli(region):0;
 return {current,canFound:base&&!current,canDissolve:base&&current?.room===room,
  canIndepend:base&&current?.room===room&&current.status==='founded'&&world.clock.ticks-current.at>=vegetationPeriod&&food>=4000};
}
function assemblyAction(world,room,action){
 const state=organizationState(world,room),data=world.polity.assembly;
 if(action==='found'&&state.canFound){
  data.current={room,parent:world.polity.owners[room],status:'founded',at:world.clock.ticks,hardship:0};
 }else if(action==='independent'&&state.canIndepend){
  data.current.status='independent';
 }else if(action==='dissolve'&&state.canDissolve){
  data.current=null;
 }else return false;
 assemblyEvent(world,action,room);return true;
}
function settleAssembly(world,ended=false){
 const data=world.polity.assembly,hour=Math.floor(world.clock.ticks/vegetationPeriod);
 if(hour<=data.hour)return false;
 data.hour=hour;
 const org=data.current;if(!org||ended)return false;
 const base=allBases(world).some(b=>ownedBase(b)&&b.home.room===org.room);
 const stock=foodMilli(world.ecology.regions.find(r=>r.id===org.room));
 org.hardship=stock<500?Math.min(4,org.hardship+1):0;
 if(!base||org.hardship>=4){
  data.current=null;assemblyEvent(world,'dissolve',org.room);return true;
 }
 if(org.status==='founded')return false;
 const tension=stock<2000||org.parent!==null&&world.polity.relation<=-20;
 if(tension&&org.status==='independent'){org.status='disputed';assemblyEvent(world,'conflict',org.room);return true;}
 if(!tension&&org.status==='disputed'){org.status='independent';assemblyEvent(world,'peace',org.room);return true;}
 return false;
}
function territoryOwner(world,room){
 const current=world.polity.assembly.current;
 return current?.room===room&&current.status!=='founded'?playerGuild:world.polity.owners[room];
}
function playerFaction(world){
 const current=world.polity.assembly.current;
 return current&&current.status!=='founded'?playerGuild:world.polity.affiliation;
}
function freshPolity(){
 return {owners:Object.fromEntries(map.allRooms.map(r=>[r.id,r.id==='hall'?'station':r.id==='workshop'?'maintenance':null])),
  leaders:Object.fromEntries(factionDefinitions.map(f=>[f.id,f.leader])),relation:24,...freshReputation(),leadership:freshLeadership(),assembly:freshAssembly()};
}
function readPolity(data,ticks){
 if(data===undefined)return freshPolity();
 if(!data||!data.owners||!data.leaders||!Number.isSafeInteger(data.relation)||Math.abs(data.relation)>100||
    !validRegionRoster(Object.keys(data.owners))||Object.keys(data.leaders).length!==factionDefinitions.length)return null;
 const owners={},leaders={};
 for(const r of map.allRooms){
  const id=Object.hasOwn(data.owners,r.id)?data.owners[r.id]:null;
  if(id!==null&&!factionDefinitions.some(f=>f.id===id))return null;
  owners[r.id]=id;
 }
 const leadership=readLeadership(data.leadership,ticks),assembly=readAssembly(data.assembly,ticks);
 if(!leadership||!assembly)return null;
 for(const f of factionDefinitions){
  const id=data.leaders[f.id];
  if(id!==(leadership.records.find(r=>r.faction===f.id)?.successor??f.leader))return null;
  leaders[f.id]=id;
 }
 const defaults=freshReputation(),affiliation=data.affiliation===undefined?null:data.affiliation;
 const reputation=data.reputation??defaults.reputation,talks=data.talks??{},reactions=data.reactions??{},events=data.events??[];
 if(affiliation!==null&&!factionIds.has(affiliation)||
    !Object.keys(reputation).every(k=>factionIds.has(k))||
    ![...factionIds].every(k=>Number.isSafeInteger(reputation[k])&&Math.abs(reputation[k])<=100)||
    !Object.entries(talks).every(([k,v])=>residentIds.has(k)&&Number.isSafeInteger(v)&&v>=0&&v<=Math.floor(ticks/vegetationPeriod))||
    !Object.entries(reactions).every(([k,v])=>reactionActors.has(k)&&stanceNames.has(v))||
    !Array.isArray(events)||events.length>factionHistoryLimit||
    !events.every((e,i)=>e&&factionIds.has(e.faction)&&stanceNames.has(e.stance)&&Number.isSafeInteger(e.at)&&e.at>=0&&e.at<=ticks&&
      (!i||e.at>=events[i-1].at)&&(e.kind==='join'&&e.actor==='player'||e.kind==='reaction'&&reactionActors.has(e.actor))))return null;
 return {owners,leaders,leadership,assembly,relation:data.relation,affiliation,reputation:{...reputation},talks:{...talks},reactions:{...reactions},
  events:events.map(({kind,actor,faction,stance,at})=>({kind,actor,faction,stance,at}))};
}
// One jurisdiction decision for residents and players. An unaffiliated
// visitor can always retreat to the station hall or enter neutral areas.
const legalActions=new Set(['enter','trade','work']);
const lawNames={open:'開放',restricted:'制限',neutral:'中立'};
function lawDecision(world,room,actorFaction,action){
 const owners=world.polity.owners;
 if(!Object.hasOwn(owners,room)||!legalActions.has(action)||
    (actorFaction!==null&&actorFaction!==playerGuild&&!factionIds.has(actorFaction)))return {allowed:false,code:'invalid'};
 const owner=territoryOwner(world,room);
 const dispute=world.polity.assembly.current?.status==='disputed';
 const free=(owner===playerGuild||actorFaction===playerGuild)?!dispute:world.polity.relation>-20&&policyFor(world,owner)!=='security';
 if(owner===null||actorFaction===owner||free)return {allowed:true,code:'allowed'};
 if(action==='enter'&&actorFaction===null&&room==='hall')return {allowed:true,code:'retreat'};
 return {allowed:false,code:'restricted'};
}
function factionReport(world){
 const {owners,leaders,relation}=world.polity;
 const inhabitants=residentReport(world),rates=facilityRates(world.facility);
 const byRegion=map.allRooms.map(r=>{
  const facility=Math.round(100*rates.find(v=>v.room===r.id).rate);
  const food=foodMilli(world.ecology.regions.find(v=>v.id===r.id));
  const owner=territoryOwner(world,r.id),allies=inhabitants.filter(p=>p.room===r.id&&p.factionId===owner).length;
  const foodScore=Math.min(100,Math.floor(food/100));
  const governance=owner?Math.min(100,Math.round(facility*.65+foodScore*.20)+Math.min(15,allies*8)+(policyFor(world,owner)==='recovery'&&allies?6:0)):0;
  return {room:r.id,name:r.name,owner,facility,food,foodScore,governance,
   law:lawNames[owner===null?'neutral':lawDecision(world,r.id,null,'work').allowed?'open':'restricted'],
   visitorEntry:lawDecision(world,r.id,null,'enter').allowed,
   visitorWork:lawDecision(world,r.id,null,'work').allowed,
   visitorTrade:lawDecision(world,r.id,null,'trade').allowed};
 });
 const factions=factionDefinitions.map(({id,name,government,guardBase})=>{
  const territories=byRegion.filter(r=>r.owner===id);
  const mean=field=>territories.length?Math.round(territories.reduce((sum,r)=>sum+r[field],0)/territories.length):0;
  return {id,name,government,leader:leaderName(leaders[id]),policy:policyNames[policyFor(world,id)],
   territories:territories.map(r=>r.name),governance:mean('governance'),
   security:Math.round(guardBase*mean('facility')/100),economy:mean('foodScore')};
 });
 const guild=byRegion.find(r=>r.owner===playerGuild);
 if(guild)factions.push({id:playerGuild,name:guildName,government:'自治会',leader:'探索者',policy:'自治',
  territories:[guild.name],governance:guild.governance,security:0,economy:guild.foodScore});
 return {factions,territories:byRegion,organization:world.polity.assembly.current,organizationHistory:world.polity.assembly.events.slice(-8),
  succession:world.polity.leadership.records.map(r=>({...r,fromName:leaderName(r.previous),toName:leaderName(r.successor),policyName:policyNames[r.policy]})),affiliation:playerFaction(world),reputation:{...world.polity.reputation},history:world.polity.events.slice(-8),relation:{between:factionDefinitions.map(f=>f.id),value:relation,
  state:relation>=20?'cooperate':relation<=-20?'hostile':'neutral'}};
}
function freshWorld(){const serviceRoute=nextServiceRoute();return {version:1,frontierSeed,routeVariant:0,serviceRoute,pipeState:freshPipeState(serviceRoute),runEvent:null,home:null,homeOwner:playerOwner,outposts:[],removed:[],materials:{wood:0,metal:0},storage:[],parts:[],terrain:null,facility:freshFacility(),clock:freshClock(),ecology:freshEcology(),market:freshMarket(),supply:freshSupply(),residents:freshResidents(),regionalHistory:freshRegionalHistory(),polity:freshPolity()}}
function readBase(data,procgenFrame=false){
 const home=data.home??null,homeOwner=data.homeOwner??playerOwner;
 if(!owners.has(homeOwner)||(!home&&homeOwner!==playerOwner))return null;
 if(home!==null){
  if(procgenFrame){
   // Stage B: in a generated world the home flag stands on the
   // plan (width 1240) and home.room names the 310-wide storage
   // slot that contains it; home.x is a plan coordinate, so the
   // slot and the coordinate must agree.
   const slot=frontierRooms.slice(0,4).findIndex(r=>r.id===home.room);
   if(slot<0||!Number.isInteger(home.x)||home.x<0||home.x+7>procgenWidth||
      Math.floor(home.x/310)!==slot||
      !Number.isInteger(home.y)||home.y<0||home.y+16>=132)return null;
  }else if(!map.allRooms.some(r=>r.id===home.room)||
    !Number.isInteger(home.x)||home.x<0||home.x+7>map.width||
    !Number.isInteger(home.y)||home.y<0||home.y+16>=132)return null;
 }
 const parts=readParts(home,data.parts,procgenFrame?procgenWidth:map.width);
 if(!parts)return null;
 const storage=data.storage===undefined?[]:data.storage;
 if(!Array.isArray(storage)||storage.length>inventoryLimit||(!home&&storage.length))return null;
 const vault={inventory:[],shards:0};
 restoreItems(vault,storage);
 if(vault.inventory.length!==storage.length)return null;
 return {home:home&&{room:home.room,x:home.x,y:home.y},homeOwner,storage:vault.inventory,parts};
}
function readWorld(data){
 if(data===undefined)return freshWorld();
 if(!data||data.version!==1||!Array.isArray(data.removed)||data.removed.length>fixtureIds.size||
    new Set(data.removed).size!==data.removed.length||data.removed.some(id=>!fixtureIds.has(id)))return null;
 const {wood,metal}=data.materials||{};
 if(![wood,metal].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=999999))return null;
 // A world carrying a valid procgenSeed stores its bases in plan
 // coordinates (see readBase); anything else keeps legacy bounds.
 const procgenFrame=Number.isSafeInteger(data.procgenSeed)&&data.procgenSeed>=0&&data.procgenSeed<=0xffffffff;
 const base=readBase(data,procgenFrame),extra=data.outposts??[];
 if(!base||!Array.isArray(extra)||extra.length>maxOutposts||(!base.home&&extra.length))return null;
 const rooms=new Set(base.home?[base.home.room]:[]),outposts=[];
 for(const entry of extra){
  if(!entry||typeof entry!=='object')return null;
  const other=readBase(entry,procgenFrame);
  if(!other?.home||rooms.has(other.home.room))return null;
  rooms.add(other.home.room);outposts.push(other);
 }
 const terrain=readTerrain(data.terrain,[base,...outposts],data.removed);
 if(terrain===false)return null;
 const clock=readClock(data.clock);
 if(!clock)return null;
 const facility=readFacility(data.facility,clock.ticks);
 if(!facility)return null;
 const ecology=readEcology(data.ecology,clock.ticks);
 if(!ecology)return null;
 const market=readMarket(data.market);if(!market)return null;
 const supply=readSupply(data.supply,clock.ticks);if(!supply)return null;
 const residents=readResidents(data.residents,clock.ticks);if(!residents)return null;
 const polity=readPolity(data.polity,clock.ticks);if(!polity)return null;
 const regionalHistory=readRegionalHistory(data.regionalHistory,clock.ticks,supply,residents);
 const routeVariant=data.routeVariant===undefined?0:data.routeVariant;
 if(routeVariant!==0&&routeVariant!==1)return null;
 const runEvent=readRunEvent(data.runEvent);if(runEvent===false)return null;
 const serviceRoute=readServiceRoute(data.serviceRoute);if(!serviceRoute)return null;
 const pipeState=readPipeState(data.pipeState,serviceRoute);if(!pipeState)return null;
 const generation=data.frontierGeneration;
 if(generation!==undefined&&generation!==1&&generation!==2&&generation!==frontierGenerationCurrent)return null;
 // A v2/v3 world cannot be restored from an old raster, which had no v2/v3
 // features. Keep every historic combination valid when the field is absent.
 if(generation>=2&&(data.frontierSeed==null||
     terrain&&(terrain.width!==terrainWidth||terrain.height!==terrainHeight)))return null;
 const seed=data.frontierSeed??frontierSeed;
 if(!Number.isSafeInteger(seed)||seed<0||seed>0xffffffff)return null;
 const procgenSeed=data.procgenSeed;
 if(procgenSeed!==undefined&&(!Number.isSafeInteger(procgenSeed)||procgenSeed<0||procgenSeed>0xffffffff))return null;
 return {version:1,frontierSeed:seed,...(generation===undefined?{}:{frontierGeneration:generation}),...(procgenSeed===undefined?{}:{procgenSeed}),routeVariant,runEvent,serviceRoute,pipeState,...base,outposts,removed:data.removed.slice(),materials:{wood,metal},terrain,facility,clock,ecology,market,supply,residents,regionalHistory,polity};
}
const skillPointLevels=[3,5,7];
const skillBranches=[
 {name:'攻勢',nodes:[
  {id:'strike',name:'打撃訓練',requires:null,bonus:{damage:2}},
  {id:'precision',name:'急所狙い',requires:'strike',bonus:{crit:8}}
 ]},
 {name:'守勢',nodes:[
  {id:'guard',name:'防護訓練',requires:null,bonus:{armor:2}},
  {id:'endurance',name:'持久力',requires:'guard',bonus:{health:8}}
 ]}
];
const skillsById=new Map(skillBranches.flatMap(branch=>branch.nodes.map(skill=>[skill.id,skill])));
function earnedSkillPoints(level){return skillPointLevels.filter(required=>level>=required).length}
function readLearnedSkills(ids,level){
 if(ids===undefined)return [];
 if(!Array.isArray(ids)||ids.length>earnedSkillPoints(level))return null;
 const learned=new Set(ids);
 if(learned.size!==ids.length||ids.some(id=>{
  const skill=skillsById.get(id);
  return !skill||(skill.requires&&!learned.has(skill.requires));
 }))return null;
 return ids.slice();
}
function learnSkill(s,id){
 const skill=skillsById.get(id),learned=s.learnedSkills;
 if(!skill||learned.includes(id)||learned.length>=earnedSkillPoints(s.level)||
    (skill.requires&&!learned.includes(skill.requires)))return false;
 s.learnedSkills=[...learned,id];
 return true;
}
function skillTreeReport(s){
 const earned=earnedSkillPoints(s.level),learned=new Set(s.learnedSkills),available=earned-learned.size;
 return {earned,available,pointLevels:skillPointLevels.slice(),branches:skillBranches.map(branch=>({
  name:branch.name,nodes:branch.nodes.map(skill=>{
   const {id,name,requires,bonus}=skill;
   const condition=requires?skillsById.get(requires).name:'';
   const status=learned.has(id)?'learned':requires&&!learned.has(requires)?'prerequisite':available>0?'ready':'points';
   return {id,name,condition,status,bonus:{...bonus}};
  })
 }))};
}
function fresh(){return {version:1,world:freshWorld(),level:1,xp:0,shards:0,runs:0,inventory:[],gearCatalog:[],learnedSkills:[],equipped:{weapon:null,armor:null,charm:null},appearance:{...appearance}}}
function readGearCatalog(keys){
 return Array.isArray(keys)&&keys.length<=gearKeys.length&&new Set(keys).size===keys.length&&
  keys.every(key=>typeof key==='string'&&Object.hasOwn(defs,key))?keys.slice():null;
}
function discoverGear(s,base){
 if(typeof base!=='string'||!Object.hasOwn(defs,base)||s.gearCatalog.includes(base))return;
 // Replace rather than mutate, so a failed transaction can restore the old ledger.
 s.gearCatalog=[...s.gearCatalog,base];
}
function catalogReport(s){
 const known=new Set(s.gearCatalog);
 return {total:gearKeys.length,entries:gearKeys.filter(base=>known.has(base)).map(base=>{
  const rarity=defs[base].unique?legendaryRarity:0;
  return {base,slot:defs[base].slot,rarity,stats:itemStats({base,rarity,level:1,affixes:[]})};
 })};
}
function claimArchiveRelic(s){
 if(s.gearCatalog.includes(archiveRelic)||[...s.inventory,...allBases(s.world).flatMap(b=>b.storage),...s.world.market.stock].some(i=>i.base===archiveRelic))return 'already';
 if(s.inventory.length>=inventoryLimit)return 'full';
 s.inventory=[...s.inventory,{id:'archive-relic',base:archiveRelic,rarity:legendaryRarity,level:1,affixes:[],locked:true}];
 discoverGear(s,archiveRelic);
 return 'ok';
}
function roll(level=1,rng=Math.random,known=[],forceWeapon=false){
 level=Math.floor(number(level,1,99,1));const owned=new Set(known),unseen=weaponKeys.filter(k=>k!=='blade'&&!owned.has(k));
 const weapon=forceWeapon||rng()<.8,keys=weapon?(unseen.length?unseen:weaponKeys):otherKeys,base=keys[Math.min(keys.length-1,Math.floor(rng()*keys.length))],r=rng(),rarity=level>=5&&r>=.995?legendaryRarity:r>.92?2:r>.55?1:0;
 const names=Object.keys(affixes),options=names.slice(),mods=[];
 for(let i=0;i<Math.min(2,rarity);i++){let at=Math.min(options.length-1,Math.floor(rng()*options.length)),key=options.splice(at,1)[0];mods.push({key,value:affixes[key].step*(1+Math.floor(level/3))})}
 return {id:Date.now().toString(36)+'-'+(++sequence).toString(36),base,rarity,level,affixes:mods};
}
function itemStats(item){let result={};if(!item)return result;let def=defs[item.base];for(let key of ['damage','armor','health'])if(def[key])result[key]=Math.round(def[key]*rarities[item.rarity].scale+item.level-1);for(let a of item.affixes)result[a.key]=(result[a.key]||0)+a.value;return result}
function compareGear(s,item){
 if(!item||!Object.hasOwn(defs,item.base)||!rarities[item.rarity])return null;
 const slot=defs[item.base].slot,wornId=s.equipped[slot];
 const worn=wornId==null?null:s.inventory.find(i=>i.id===wornId&&defs[i.base]?.slot===slot);
 const before=itemStats(worn),after=itemStats(item);
 const rows=Object.keys({...after,...before}).map(key=>{
  const from=before[key]??0,to=after[key]??0;
  return {key,from,to,delta:to-from};
 });
 return {slot,current:worn?{base:worn.base,level:worn.level}:null,rows};
}
function wornGear(s){
 const items=[];
 for(const [slot,id] of Object.entries(s.equipped)){
  if(id==null)continue; // The virtual starter occupies no set slot.
  const item=s.inventory.find(i=>i.id===id);
  if(item&&defs[item.base]?.slot===slot)items.push(item);
 }
 return items;
}
function uniqueParryHeal(s){
 const id=s.equipped.charm;
 if(id==null)return 0;
 const item=s.inventory.find(i=>i.id===id);
 return item?.base===archiveRelic?defs[archiveRelic].unique.parryHeal:0;
}
function equippedBase(items,base){return items.some(item=>item.base===base)}
function gearSetReport(s){
 const worn=wornGear(s),carried=new Set(s.inventory.map(i=>i.base));
 return gearSets.map(set=>{
  const pieces=set.pieces.map(base=>({base,equipped:equippedBase(worn,base),carried:carried.has(base)}));
  const equipped=pieces.filter(piece=>piece.equipped).length;
  return {id:set.id,name:set.name,bonus:{...set.bonus},pieces,equipped,active:equipped===pieces.length};
 });
}
function stats(s){
 const result={damage:0,armor:0,health:0,leech:0,crit:0,fire:0},worn=wornGear(s);
 for(const item of worn)for(const [key,value] of Object.entries(itemStats(item)))result[key]+=value;
 for(const set of gearSets)
  if(set.pieces.every(base=>equippedBase(worn,base)))
   for(const [key,value] of Object.entries(set.bonus))result[key]+=value;
 for(const id of s.learnedSkills){
  for(const [key,value] of Object.entries(skillsById.get(id).bonus))result[key]+=value;
 }
 return result;
}
// Armor absorbs at most 65% of an ordinary hit. Guard applies afterwards.
function incomingDamage(power,armor,guarding=false){
 const afterArmor=Math.max(power-armor,power*0.35);
 return Math.max(1,Math.ceil(afterArmor*(guarding?0.35:1)));
}
function equip(s,id){let i=s.inventory.find(i=>i.id===id);if(!i)return false;s.equipped[defs[i.base].slot]=id;return true}
const salvageReward=item=>2+item.rarity*3;
function salvage(s,id){
 const at=s.inventory.findIndex(i=>i.id===id);
 if(at<0||s.inventory[at].locked||Object.values(s.equipped).includes(id))return false;
 s.shards+=salvageReward(s.inventory[at]);
 s.inventory.splice(at,1);
 return true;
}
function bulkSalvageQuote(s){
 const worn=new Set(Object.values(s.equipped));
 const items=s.inventory.filter(i=>!worn.has(i.id)&&!i.locked&&!i.favorite);
 const reward=items.reduce((sum,item)=>sum+salvageReward(item),0);
 return {items,reward,reason:items.length===0?'empty':s.shards>shardLimit-reward?'capacity':''};
}
function bulkSalvage(s,quote){
 const current=bulkSalvageQuote(s);
 if(!quote||quote.reason||current.reason||current.reward!==quote.reward||
    current.items.length!==quote.items.length||current.items.some((item,i)=>item!==quote.items[i]))return false;
 const targets=new Set(current.items);
 // Replacing the array lets the UI keep the original order and object identities on rollback.
 s.inventory=s.inventory.filter(item=>!targets.has(item));
 s.shards+=current.reward;
 return true;
}
function transfer(s,id,deposit){
 if(!ownedBase(s.world)||Object.values(s.equipped).includes(id))return false;
 const {inventory,world:{storage}}=s;
 const [from,to]=deposit?[inventory,storage]:[storage,inventory];
 const at=from.findIndex(i=>i.id===id);
 if(at<0||to.length>=inventoryLimit||to.some(i=>i.id===id))return false;
 to.push(from.splice(at,1)[0]);
 return true;
}
// Fixed recipes reuse the existing item schema and stats; material costs are atomic.
function recipe(s,base){
 if(!Object.hasOwn(defs,base)||defs[base].unique)return null;
 const slot=defs[base].slot;
 return slot==='weapon'?{wood:1,metal:3}:slot==='armor'?{wood:3,metal:1}:{wood:1,metal:2};
}
function canPay(s,cost){return !!cost&&Object.keys(cost).every(k=>s.world.materials[k]>=cost[k]);}
function pay(s,cost){for(const k of Object.keys(cost))s.world.materials[k]-=cost[k];}
function craft(s,base,regional=false){
 const cost=regional===true?regionalRecipe(s,base):recipe(s,base);
 if(!ownedBase(s.world)||s.inventory.length>=inventoryLimit||!canPay(s,cost))return false;
 let id;
 do{id='craft-'+Date.now().toString(36)+'-'+(++sequence).toString(36)}while([...s.inventory,...allBases(s.world).flatMap(b=>b.storage),...s.world.market.stock].some(i=>i.id===id));
 pay(s,cost);
 s.inventory.push({id,base,rarity:0,level:Math.max(1,s.level),affixes:[]});
 discoverGear(s,base);
 return true;
}
function upgradeCost(s,id){
 const item=s.inventory.find(i=>i.id===id);
 if(!item||item.level>=99)return null;
 return {wood:1,metal:1+Math.floor(item.level/5)};
}
function upgrade(s,id){
 const cost=upgradeCost(s,id);
 if(!ownedBase(s.world)||!canPay(s,cost))return false;
 pay(s,cost);s.inventory.find(i=>i.id===id).level++;return true;
}
function rerollQuote(s,id,index){
 const item=s.inventory.find(i=>i.id===id),cost={wood:1,metal:2};
 const affix=Number.isInteger(index)&&index>=0?item?.affixes?.[index]:null;
 const reason=!ownedBase(s.world)?'base':!item?'owned':defs[item.base]?.unique?'unique':
  item.locked||item.favorite?'protected':!(item.rarity>0&&rarities[item.rarity])||!affix||!Object.hasOwn(affixes,affix.key)?'affix':
  !canPay(s,cost)?'materials':'';
 return {id,index,item,level:item?.level,affixes:item?.affixes,before:affix?{...affix}:null,cost,reason};
}
function rerollAffix(s,quote,rng=Math.random){
 if(!quote||quote.reason)return null;
 const current=rerollQuote(s,quote.id,quote.index);
 if(current.reason||current.item!==quote.item||current.level!==quote.level||current.affixes!==quote.affixes||
    current.before.key!==quote.before?.key||current.before.value!==quote.before?.value)return null;
 const {item,before,cost}=current;
 const used=new Set(item.affixes.map(a=>a.key));
 const choices=Object.keys(affixes).filter(key=>!used.has(key));
 if(!choices.length)return null;
 const draw=rng();
 if(!Number.isFinite(draw)||draw<0||draw>=1)return null;
 const key=choices[Math.floor(draw*choices.length)];
 // Use the loot affix progression, bounded by what the existing save reader can restore.
 const after={key,value:Math.min(100,affixes[key].step*(1+Math.floor(item.level/3)))};
 const next=item.affixes.slice();next[quote.index]=after;
 pay(s,cost);item.affixes=next;
 return {before,after};
}
function restoreItems(s,items){
 const ids=new Set();
 for(const i of Array.isArray(items)?items.slice(0,inventoryLimit):[]){
  if(!i||typeof i.id!=='string'||i.id.length>80||ids.has(i.id))continue;
  ids.add(i.id);
  if(retiredWeapons.has(i.base)){s.shards=Math.min(999999,s.shards+2+Math.floor(number(i.rarity,0,2,0))*3);continue;}
  if(!Object.hasOwn(defs,i.base))continue;
  // Missing flags are valid v1 gear. Reject malformed flags instead of silently unlocking a saved item.
  if((i.favorite!==undefined&&typeof i.favorite!=='boolean')||(i.locked!==undefined&&typeof i.locked!=='boolean'))continue;
  const unique=!!defs[i.base].unique,rarity=unique||i.rarity===legendaryRarity?legendaryRarity:Math.floor(number(i.rarity,0,2,0));
  const item={id:i.id,base:i.base,rarity,level:Math.floor(number(i.level,1,99,1)),affixes:(Array.isArray(i.affixes)&&!unique?i.affixes:[]).filter(a=>a&&Object.hasOwn(affixes,a.key)).slice(0,2).map(a=>({key:a.key,value:number(a.value,0,100,0)}))};
  if(i.favorite!==undefined)item.favorite=i.favorite;
  if(i.locked!==undefined)item.locked=i.locked;
  s.inventory.push(item);
 }
}
function restore(raw){
 let s=fresh();try{const v=JSON.parse(raw);if(!v||v.version!==1)return s;
 s.world=readWorld(v.world)||s.world;
 for(let key of ['level','xp','shards','runs'])s[key]=Math.floor(number(v[key],key==='level'?1:0,key==='level'?99:999999,s[key]));
 s.learnedSkills=readLearnedSkills(v.learnedSkills,s.level)??[];
 for(let [key,value] of Object.entries(appearance)){let x=v.appearance?.[key];s.appearance[key]=typeof value==='string'?(/^#[0-9a-f]{6}$/i.test(x)?x:value):number(x,...(key==='sex'?[0,1]:key==='accessoryScale'?[.4,2]:key==='accessoryRotation'?[-180,180]:key.startsWith('accessory')&&key!=='accessory'?[-60,60]:[0,2]),value);if(!key.startsWith('accessory')&&typeof value==='number'||key==='accessory')s.appearance[key]=Math.round(s.appearance[key])}
 restoreItems(s,v.inventory);
 const catalog=readGearCatalog(v.gearCatalog);
 // Legacy profiles reveal only carried gear and player-owned storage.
 s.gearCatalog=catalog??[...new Set([...s.inventory,...allBases(s.world).filter(ownedBase).flatMap(b=>b.storage)].map(i=>i.base))];
 for(let slot of Object.keys(s.equipped))if(s.inventory.some(i=>i.id===v.equipped?.[slot]&&defs[i.base].slot===slot))s.equipped[slot]=v.equipped[slot];
 }catch{}return s;
}
function readWall(entries=[]){
 // The rear surface is 10 cells wide per tile, with rows 0..7.
 const cols=Math.ceil(map.width/10);
 if(!Array.isArray(entries)||entries.length>cols*8)return null;
 const keys=new Set();
 for(const entry of entries){
  if(!Array.isArray(entry)||entry.length!==2)return null;
  const [key,hp]=entry;
  if(typeof key!=='string'||!/^(0|[1-9]\d*):[0-7]$/.test(key)||
     Number(key.split(':')[0])>=cols||keys.has(key)||(hp!==0&&hp!==1))return null;
  keys.add(key);
 }
 return entries;
}
// Older v1 profiles have no checkpoint. Reject malformed backups before
// replacing a working profile. Keep legacy gear migration in restore().
function readSave(raw){
 try{
  const v=JSON.parse(raw);
  if(!v||v.version!==1||!Array.isArray(v.inventory)||v.inventory.length>inventoryLimit||
     !v.equipped||!v.appearance||!['level','xp','runs','shards'].every(k=>Number.isSafeInteger(v[k])&&v[k]>=0))return null;
  if(!readWorld(v.world)||v.gearCatalog!==undefined&&!readGearCatalog(v.gearCatalog))return null;
  if(!readLearnedSkills(v.learnedSkills,v.level))return null;
  const s=restore(raw);
  if(s.inventory.length!==v.inventory.filter(i=>!retiredWeapons.has(i?.base)).length)return null;
  const ids=new Set(s.inventory.map(i=>i.id));
  for(const item of [...allBases(s.world).flatMap(b=>b.storage),...s.world.market.stock]){
   if(ids.has(item.id)||Object.values(v.equipped).includes(item.id))return null;
   ids.add(item.id);
  }
  if(!v.checkpoint)return s;
  // A generated world's enemy posts and caches live in the plan derived
  // from its seed, not in the static room definitions (empty there).
  // Validate its checkpoint against the plan so generated saves round-trip.
  let procgenEntries=null;
  if(s.world.procgenSeed!=null)try{procgenEntries=procgenRoomEntries(generateProcgenWorld(s.world.procgenSeed))}catch{procgenEntries=null}
  const roomEnemyDefs=room=>procgenEntries?.enemiesByRoom[room.id]??room.enemies;
  const roomCacheDef=room=>room.cache??procgenEntries?.cachesByRoom[room.id];
  const cp=v.checkpoint;
  if(!Number.isInteger(cp.hp)||cp.hp<1||!Array.isArray(cp.rooms)||cp.rooms.length>map.allRooms.length)return null;
  const seen=new Set(),rooms=[];
  for(const data of cp.rooms){
   const room=map.allRooms.find(r=>r.id===data.id);
   if(!room||seen.has(room.id)||!Array.isArray(data.hp)||data.hp.length!==roomEnemyDefs(room).length||
      !data.hp.every(h=>Number.isFinite(h)&&h>=0)||!Array.isArray(data.drops)||
      data.drops.length>data.hp.filter(h=>!h).length)return null;
   const spawnIds=roomEnemyDefs(room).map(e=>e[2]);
   // Pre-ID saves use the original room order. New saves survive reordering.
   const savedIds=data.spawnIds===undefined?spawnIds:data.spawnIds;
   if(!Array.isArray(savedIds)||savedIds.length!==spawnIds.length||
      new Set(savedIds).size!==savedIds.length||savedIds.some(id=>!spawnIds.includes(id)))return null;
   const hp=spawnIds.map(id=>data.hp[savedIds.indexOf(id)]);
   seen.add(room.id);
   const drops=[];
   for(const d of data.drops){
    const item=restore(JSON.stringify({version:1,inventory:[d.item]})).inventory[0];
    if(!item||ids.has(item.id)||!Number.isFinite(d.x))return null;
    ids.add(item.id);
    drops.push({item,x:number(d.x,4,map.width-4,room.spawn),deferred:d.deferred===true});
   }
   const wall=readWall(data.wall);
   if(!wall)return null;
   // A destroyed passage tile must remain usable after loading.
   const gate=room.passage;
   if(gate&&cp[gate.flag]!==true&&wall.some(([key,hp])=>
    hp===0&&[6,7].some(row=>key===Math.floor(gate.x/10)+':'+row)))return null;
   const maxSurvey=(1<<(mapSurveyColumns*(room.floorStops?2:1)))-1;
   if(data.survey!==undefined&&(!Number.isInteger(data.survey)||data.survey<0||data.survey>maxSurvey))return null;
   const saved={id:room.id,hp,spawnIds,drops,wall};
   if(data.survey!==undefined)saved.survey=data.survey;
   if(room.defense){
    const defense=data.labDefense;
    if(defense&&Number.isInteger(defense.wear)&&defense.wear>=0&&defense.wear<=room.defense.integrity){
     const stopped=defense.stopped===true&&defense.wear<room.defense.integrity&&
      hp[spawnIds.indexOf(room.defense.invader)]===0&&!drops.length;
     if(stopped||defense.wear)saved.labDefense={wear:defense.wear,stopped};
    }
   }
   rooms.push(saved);
  }
  if(!seen.has(cp.room))return null;
  const current=map.allRooms.find(r=>r.id===cp.room);
  if(cp.floor!==undefined&&!current.floorStops?.some(stop=>stop.id===cp.floor&&stop.span))return null;
  s.checkpoint={room:cp.room,hp:cp.hp,rooms,
   archiveOpen:cp.archiveOpen===true||seen.has('archive'),cacheTaken:cp.cacheTaken===true,shortcutOpen:cp.shortcutOpen===true,
   spray:Number.isInteger(cp.spray)&&cp.spray>=-1&&cp.spray<=180?cp.spray:-1};
  if(cp.floor!==undefined)s.checkpoint.floor=cp.floor;
  // Optional per-run lid state. cacheTaken still means the archive's
  // original six shards were collected; archiveOpen is still the passage.
  const cacheStates={};
  for(const room of map.allRooms)if(roomCacheDef(room)&&seen.has(room.id)){
   const state=cp.cacheStates?.[room.id];
   if(state==='open'||state==='taken'&&room.id!=='archive')cacheStates[room.id]=state;
  }
  if(Object.keys(cacheStates).length)s.checkpoint.cacheStates=cacheStates;
  // A missing or invalid optional history must not discard a valid checkpoint.
  const loot=readRunLoot(cp.loot);
  if(loot)s.checkpoint.loot=loot;
  return s;
 }catch{return null}
}
const api={nextServiceRoute,pipeNetworks,pipeNetworkFor,freshPipeState,freshProcgenPipeState,procgenSupplyCapacity,procgenPumpCost,readPipeState,pipeFlow,rollRunEvent,runEventInfo,claimRunEvent,regionalCulture,regionalRecipe,organizationState,assemblyAction,settleAssembly,territoryOwner,playerFaction,settleLeadership,factionStance,observeFactionReaction,factionJoinOffer,joinFaction,greetResident,lawDecision,factionReport,settlementReport,residentReport,settleResidents,supplyReport,settleSupply,regionalHistoryReport,recordHallOffer,marketRoom,marketReport,marketTrade,economyReport,changeRegionalFood,regionalDemand,shortageLimit,wildlifeReport,foodLimit,agricultureReport,irrigateFarm,changeFarmArea,soilFertility,burnVegetation,vegetationPoints,vegetationPeriod,changeVegetation,settleEcology,harvestVegetation,vegetationReport,regionalClimate,worldTicksPerMinute,takeWaterPulses,advanceClock,markClockObserved,worldTime,clockReport,facilityHistoryLimit,facilityRates,terrainWidth,terrainHeight,frontierCaveChunk,encodeFrontierCaveCells,splitFrontierCaveTerrain,mergeFrontierCaveTerrain,maxOutposts,playerOwner,allBases,ownedBase,homeParts,homeFurniture,utilities,placedShapes,waterCapacity,furnitureCells,partRect,recipe,canPay,craft,upgradeCost,upgrade,rerollQuote,rerollAffix,inventoryLimit,runLootLimit,freshRunLoot,defs,weaponVariants,weaponKeys,map,mapSurveyColumns,frontierRooms,frontierSeed,frontierGenerationCurrent,generateFrontier,generateBranchingFrontier,generateTerraceAddon,generateProcgenWorld,buildProcgenWorld,validateProcgenWorld,procgenRoomEntries,trialSeed,generateTrialCourse,validateTrialCourse,doors,furniture,rarities,legendaryRarity,affixes,presets,fresh,discoverGear,catalogReport,claimArchiveRelic,uniqueParryHeal,roll,itemStats,compareGear,stats,gearSetReport,skillTreeReport,learnSkill,incomingDamage,equip,salvage,bulkSalvageQuote,bulkSalvage,transfer,restore,readSave};if(typeof module!=='undefined')module.exports=api;else root.Expedition=api;
})(typeof window==='undefined'?globalThis:window);
