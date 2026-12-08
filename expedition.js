/* Original Particle World progression data and reusable portrait layers. No remote assets. */
(function(root){
'use strict';
const defs={
 blade:{name:'残光の大剣',slot:'weapon',tool:4,damage:5},
 maul:{name:'岩砕き',slot:'weapon',tool:1,damage:8},
 lance:{name:'風渡りの槍',slot:'weapon',tool:3,damage:3},
 axe:{name:'薪割りの斧',slot:'weapon',tool:2,damage:6},
 coat:{name:'探索者のコート',slot:'armor',armor:3,health:10},
 charm:{name:'炉心の護符',slot:'charm',health:8}
};
// Shared data definitions: fictional weapon variants use the existing four animation families.
const weaponVariants=[
 {key:'dagger',name:'影縫いの短剣',tool:8,family:'sword',scaleX:.48,scaleY:.55,power:3.8,cooldown:12,duration:7,weight:15,damage:2,actorPower:13,tint:'#83d0c7'},
 {key:'sabre',name:'月影の曲刀',tool:9,family:'sword',scaleX:.82,scaleY:.65,power:6,cooldown:19,duration:9,weight:37,damage:4,actorPower:19,tint:'#b9d7ef'},
 {key:'claymore',name:'白銀の巨剣',tool:10,family:'sword',scaleX:1.2,scaleY:1.25,power:10,cooldown:34,duration:15,weight:112,damage:9,actorPower:30,tint:'#eee3ad'},
 {key:'rapier',name:'星穿ちの細剣',tool:11,family:'spear',scaleX:.82,scaleY:.48,power:4,cooldown:14,duration:7,weight:18,damage:3,actorPower:14,tint:'#e9d7a5'},
 {key:'halberd',name:'蒼鉄の斧槍',tool:12,family:'axe',scaleX:1.25,scaleY:.85,power:7.6,cooldown:28,duration:12,weight:74,damage:7,actorPower:24,tint:'#79a5c7'},
 {key:'mace',name:'鐘鳴りの棍',tool:13,family:'hammer',scaleX:.7,scaleY:.68,power:5.5,cooldown:20,duration:9,weight:40,damage:5,actorPower:20,tint:'#d8b278'},
 {key:'scythe',name:'薄明の鎌',tool:14,family:'axe',scaleX:1.1,scaleY:1.3,power:7,cooldown:24,duration:11,weight:56,damage:6,actorPower:22,tint:'#c7a8e4'},
 {key:'pike',name:'長夜の長槍',tool:15,family:'spear',scaleX:1.22,scaleY:.8,power:5.7,cooldown:25,duration:10,weight:53,damage:5,actorPower:19,tint:'#9cb4da'}
];
for(const w of weaponVariants)defs[w.key]={name:w.name,slot:'weapon',tool:w.tool,damage:w.damage};
const map={
 name:'旧環状線・第七中継所',story:'閉鎖された地下交通施設。表側は旅客ホール、奥側は保守工房。無人の警備装置が残る。',
 width:310,
 rooms:[
  {id:'hall',name:'旅客ホール',depth:0,description:'旧改札・待合区画。奥へ続く保守扉が二つある。',theme:'station',palette:['#15232c','#314552','#59717b','#c6a66d'],spawn:28,doors:[{x:76,to:'workshop',arrival:76,label:'保守通路・西',direction:'奥へ'},{x:245,to:'workshop',arrival:245,label:'保守通路・東',direction:'奥へ'}],extract:289,
   objects:[{type:'bench',x:40,name:'待合ベンチ'},{type:'crate',x:167,name:'手荷物箱'}],
   enemies:[['scout',117],['guard',211]]},
  {id:'workshop',name:'保守工房',depth:1,description:'電力設備・部品庫・作業台。旅客ホールの奥に広がる。',theme:'industrial',palette:['#211f29','#433a45','#736069','#d2a66c'],spawn:76,doors:[{x:76,to:'hall',arrival:76,label:'保守通路・西',direction:'手前へ'},{x:245,to:'hall',arrival:245,label:'保守通路・東',direction:'手前へ'}],
   objects:[{type:'crate',x:45,name:'部品箱'},{type:'workbench',x:146,name:'作業台'},{type:'cabinet',x:211,name:'工具棚'}],
   enemies:[['scout',119],['guard',189],['scout',270]]}
 ]
};
// One set of rects creates both visible and collidable material.
const furniture={
 bench:{width:22,height:5,parts:[[0,0,22,2,6],[2,2,2,3,6],[18,2,2,3,6],[1,0,20,1,4]]},
 crate:{width:12,height:5,parts:[[0,0,12,1,4],[0,4,12,1,4],[0,1,1,3,4],[11,1,1,3,4],[1,1,1,3,6],[10,1,1,3,6]]},
 workbench:{width:22,height:6,parts:[[0,0,22,2,4],[2,2,2,4,6],[18,2,2,4,6]]},
 cabinet:{width:9,height:12,parts:[[0,0,9,1,6],[0,11,9,1,6],[0,1,1,10,6],[8,1,1,10,6],[1,5,7,1,6],[1,9,7,1,4]]}
};
const rarities=[{name:'COMMON',color:'#c6d3d5',scale:1},{name:'RARE',color:'#65d6ee',scale:1.4},{name:'EPIC',color:'#d5a0ff',scale:1.9}];
const affixes={damage:{name:'猛攻',unit:'攻撃',step:2},armor:{name:'堅牢',unit:'防御',step:1},health:{name:'生命',unit:'HP',step:6},leech:{name:'吸収',unit:'命中回復',step:1},fire:{name:'火花',unit:'熱',step:1},crit:{name:'鋭利',unit:'会心%',step:4}};
const appearance={skin:'#e7ba9c',hairColor:'#273847',eyeColor:'#57c8c6',clothColor:'#467f94',accent:'#e8b85d',hair:0,face:1,eyes:1,brows:1,body:1,clothing:0,accessory:1,accessoryX:0,accessoryY:0,accessoryRotation:0,accessoryScale:1};
const presets=[{...appearance},{...appearance,hair:1,hairColor:'#ddd3bd',skin:'#a76f56',eyeColor:'#dc9d52',clothColor:'#713d52',accessory:2},{...appearance,hair:2,hairColor:'#a75349',eyeColor:'#729bd7',clothColor:'#3e6358',clothing:1,accessory:0}];
const number=(v,lo,hi,fallback)=>typeof v==='number'&&Number.isFinite(v)?Math.min(hi,Math.max(lo,v)):fallback;
let sequence=0;
function fresh(){return {version:1,level:1,xp:0,shards:0,runs:0,inventory:[],equipped:{weapon:null,armor:null,charm:null},appearance:{...appearance}}}
function roll(level=1,rng=Math.random){
 level=Math.floor(number(level,1,99,1));const keys=Object.keys(defs),base=keys[Math.min(keys.length-1,Math.floor(rng()*keys.length))],r=rng(),rarity=r>.92?2:r>.55?1:0;
 const names=Object.keys(affixes),options=names.slice(),mods=[];
 for(let i=0;i<rarity;i++){let at=Math.min(options.length-1,Math.floor(rng()*options.length)),key=options.splice(at,1)[0];mods.push({key,value:affixes[key].step*(1+Math.floor(level/3))})}
 return {id:Date.now().toString(36)+'-'+(++sequence).toString(36),base,rarity,level,affixes:mods};
}
function itemStats(item){let result={};if(!item)return result;let def=defs[item.base];for(let key of ['damage','armor','health'])if(def[key])result[key]=Math.round(def[key]*rarities[item.rarity].scale+item.level-1);for(let a of item.affixes)result[a.key]=(result[a.key]||0)+a.value;return result}
function stats(s){let result={damage:0,armor:0,health:0,leech:0,crit:0,fire:0};for(let id of Object.values(s.equipped)){let i=s.inventory.find(i=>i.id===id);for(let [k,v] of Object.entries(itemStats(i)))result[k]+=v}return result}
function equip(s,id){let i=s.inventory.find(i=>i.id===id);if(!i)return false;s.equipped[defs[i.base].slot]=id;return true}
function salvage(s,id){if(Object.values(s.equipped).includes(id))return false;let at=s.inventory.findIndex(i=>i.id===id);if(at<0)return false;s.shards+=2+s.inventory[at].rarity*3;s.inventory.splice(at,1);return true}
function restore(raw){
 let s=fresh();try{const v=JSON.parse(raw);if(!v||v.version!==1)return s;
 for(let key of ['level','xp','shards','runs'])s[key]=Math.floor(number(v[key],key==='level'?1:0,key==='level'?99:999999,s[key]));
 for(let [key,value] of Object.entries(appearance)){let x=v.appearance?.[key];s.appearance[key]=typeof value==='string'?(/^#[0-9a-f]{6}$/i.test(x)?x:value):number(x,...(key==='accessoryScale'?[.4,2]:key==='accessoryRotation'?[-180,180]:key.startsWith('accessory')&&key!=='accessory'?[-60,60]:[0,2]),value);if(!key.startsWith('accessory')&&typeof value==='number'||key==='accessory')s.appearance[key]=Math.round(s.appearance[key])}
 const ids=new Set();for(let i of Array.isArray(v.inventory)?v.inventory.slice(0,36):[]){if(!i||!Object.hasOwn(defs,i.base)||typeof i.id!=='string'||i.id.length>80||ids.has(i.id))continue;ids.add(i.id);s.inventory.push({id:i.id,base:i.base,rarity:Math.floor(number(i.rarity,0,2,0)),level:Math.floor(number(i.level,1,99,1)),affixes:(Array.isArray(i.affixes)?i.affixes:[]).filter(a=>a&&Object.hasOwn(affixes,a.key)).slice(0,2).map(a=>({key:a.key,value:number(a.value,0,100,0)}))})}
 for(let slot of Object.keys(s.equipped))if(s.inventory.some(i=>i.id===v.equipped?.[slot]&&defs[i.base].slot===slot))s.equipped[slot]=v.equipped[slot];
 }catch{}return s;
}
function portrait(a){
 const hair=[`M40 98 Q22 20 84 24 Q141 17 136 100 L121 85 118 53 Q92 72 52 57 L48 99Z`,`M33 139 Q18 26 81 22 Q147 19 142 139 L120 123 120 54 Q91 84 48 61 L50 141Z`,`M36 105 L25 55 48 59 41 25 72 37 94 13 106 34 137 29 130 57 146 76 129 99 117 56 53 64 49 107Z`][a.hair];
 const face=[30,34,38][a.face],eye=[2.5,4,6][a.eyes],brow=[-5,0,5][a.brows],width=[45,54,63][a.body];
 return `<svg viewBox="0 0 168 222" role="img" aria-label="探索者のレイヤー肖像"><defs><linearGradient id="portrait-shade" x2="0" y2="1"><stop stop-color="#fff" stop-opacity=".13"/><stop offset="1" stop-color="#000" stop-opacity=".22"/></linearGradient></defs><path fill="${a.hairColor}" d="${hair}"/><path fill="${a.clothColor}" stroke="#152b33" stroke-width="3" d="M${84-width} 220 L${88-width} 160 Q60 145 69 138 L99 138 Q115 146 ${80+width} 163 L${84+width} 220Z"/><path fill="${a.skin}" stroke="#573e3c" stroke-width="1.5" d="M71 121 L70 148 Q84 163 100 148 L97 120Z"/><ellipse fill="${a.skin}" stroke="#573e3c" stroke-width="1.5" cx="84" cy="92" rx="${face}" ry="46"/><path fill="#fff7ec" d="M55 88 Q65 ${80-eye} 76 88 Q65 ${89+eye} 55 88M92 88 Q103 ${80-eye} 114 88 Q104 ${89+eye} 92 88"/><g fill="${a.eyeColor}" stroke="#293340" stroke-width="1"><ellipse cx="66" cy="87" rx="4" ry="${eye+1}"/><ellipse cx="103" cy="87" rx="4" ry="${eye+1}"/></g><g fill="#fff"><circle cx="67" cy="85" r="1.5"/><circle cx="104" cy="85" r="1.5"/></g><g fill="none" stroke="${a.hairColor}" stroke-width="2.5" stroke-linecap="round"><path d="M54 ${77+brow} Q65 72 76 77M93 77 Q103 72 115 ${77+brow}"/></g><path fill="none" stroke="#9e625b" stroke-linecap="round" d="M84 92 L81 104 87 104M75 116 Q84 121 94 115"/><path fill="${a.hairColor}" d="M40 71 Q39 24 86 25 Q134 22 131 74 L119 54 Q90 76 54 59 L49 89Z"/><path fill="${a.accent}" d="${a.clothing===1?'M48 156 L78 172 84 205 91 172 121 155 111 184 57 184Z':a.clothing===2?'M47 159 L69 163 63 215 48 214ZM100 163 L121 158 121 215 106 215Z':'M67 149 L84 163 101 149 109 158 84 177 59 158Z'}"/><path fill="url(#portrait-shade)" d="M37 162 Q82 143 132 164 L137 222 30 222Z"/>${a.accessory?`<g transform="translate(${a.accessoryX} ${a.accessoryY}) translate(119 70) rotate(${a.accessoryRotation}) scale(${a.accessoryScale})"><path fill="${a.accent}" stroke="#273944" stroke-width="1.5" d="${a.accessory===1?'M-10 -5 L0 -12 10 -5 5 6 -5 6Z':'M-15 -4 L-3 -8 12 -4 9 7 -9 7Z'}"/><circle fill="${a.eyeColor}" r="3"/></g>`:''}</svg>`;
}
const api={defs,weaponVariants,map,furniture,rarities,affixes,presets,fresh,roll,itemStats,stats,equip,salvage,restore,portrait};if(typeof module!=='undefined')module.exports=api;else root.Expedition=api;
})(typeof window==='undefined'?globalThis:window);
