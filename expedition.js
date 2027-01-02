/* Original Particle World progression data and reusable portrait layers. No remote assets. */
(function(root){
'use strict';
const archiveRelic='archiveEcho';
const defs={
 blade:{name:'残光のガンブレード',slot:'weapon',tool:4,damage:5},
 coat:{name:'探索者のコート',slot:'armor',armor:3,health:10},
 charm:{name:'炉心の護符',slot:'charm',health:8},
 helm:{name:'探索者の兜',slot:'head',armor:1,health:6},
 gloves:{name:'探索者の手甲',slot:'arms',damage:2,armor:1},
 boots:{name:'探索者の脚甲',slot:'feet',armor:2,health:4},
 pendant:{name:'探索者の首飾り',slot:'neck',damage:1,health:4},
 cloak:{name:'探索者の外套',slot:'back',armor:1,health:4},
 belt:{name:'探索者の帯',slot:'waist',armor:1,health:6},
 ring:{name:'探索者の指輪',slot:'ring',damage:1},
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
// Saved positions. A trailing 2 is a second position for the same kind of gear.
const equipSlots=Object.freeze(['weapon','head','neck','armor','back','arms','waist','feet','ring','ring2','charm','charm2']);
const slotKind=position=>position.replace(/2$/,'');
const wornAt=(s,id)=>Object.keys(s.equipped).find(position=>s.equipped[position]===id);
// The first unused position for this kind of gear, if any.
function freeSlot(s,base){return equipSlots.find(p=>slotKind(p)===defs[base].slot&&!s.equipped[p])||null}
const weaponKeys=gearKeys.filter(k=>defs[k].slot==='weapon');
// A starter-only motion set: keep the eight loot rolls and catalog unchanged.
defs.ramStaff={name:'羊角の鉄棍',slot:'weapon',tool:23,damage:0,starterOnly:true};
const starterKeys=Object.freeze([...weaponKeys,'ramStaff']);
const otherKeys=gearKeys.filter(k=>defs[k].slot!=='weapon'&&!defs[k].unique);
// Set membership lives on base keys, never on rolled instances or save data.
const gearSets=[
 {id:'expedition',name:'遠征隊シリーズ',pieces:['blade','coat'],bonus:{armor:2,health:4}},
 {id:'furnace',name:'炉心整備シリーズ',pieces:['boostHammer','charm'],bonus:{damage:2}}
];
const retiredWeapons=new Set(['maul','lance','axe','dagger','sabre','claymore','rapier','halberd','mace','scythe','pike']);
// Stage C: the generated world is the only world. The four frame
// entries below are the 310-wide storage slots of the generated plan
// (width 1240); their terrain, enemies and caches always come from
// generateProcgenWorld(seed), never from authored definitions.
const map={
 name:'生成ワールド',story:'シードから生成される地上の連続地形。拠点・配管・抽出地点は生成ルールで配置される。',
 width:310,
 rooms:[]
};
const frontierTypes=[
 ['荒野の入口','grassland',['#293e4a','#769496','#536d52','#d7d2a1']],
 ['根の森','forest',['#192f34','#5c8067','#354e3d','#b3c78e']],
 ['錆の集落','settlement',['#493e41','#ad8970','#715953','#eac291']],
 ['断層地帯','cliffs',['#3b4658','#99a8a9','#637078','#e0d4ad']]
];
const frontierRooms=frontierTypes.map(([name,biome,palette],i)=>({
 id:'frontier'+i,name,depth:i,theme:'frontier',biome,frontier:i,palette,spawn:28,
 description:'生成ワールドの地形区間。地形・敵・宝箱はワールドシードから生成される。',
 doors:[],objects:[],enemies:[]
}));
map.allRooms=[...frontierRooms];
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
// Longitudinal cutaway: rock outside the playable depth slice continues
// to the bedrock. Model the grounded rear sidewall analytically, without
// putting background cells into the player collision grid. A bearing
// requires real rock throughout the roof, minimum cover, and a solid passage floor.
// This geometric model is not a full three-dimensional stress solver.
function procgenTunnelStructure(plan,solid=procgenSolidGrid(plan)){
 const walls=[],bearings=[];
 for(const [x,roof,w,h] of plan.carves){
  const floor=roof+h;
  if(floor!==procgenGround)continue;
  for(let col=x;col<x+w;col++){
   const cover=roof-plan.heights[col];
   if(cover<3||!solid[col+(roof-1)*procgenWidth])continue;
   let grounded=true;
   for(let y=floor;y<132;y++)if(!solid[col+y*procgenWidth]){grounded=false;break;}
   if(!grounded)continue;
   const last=walls.at(-1);
   if(last&&last.x+last.w===col&&last.roof===roof)last.w++;
   else walls.push({x:col,w:1,roof,floor,bed:131});
   // Rear rock supports the entire roof depth, not just its original skin.
   for(let y=plan.heights[col];y<roof;y++)if(solid[col+y*procgenWidth])bearings.push([col,y]);
  }
 }
 return {walls,bearings};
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
 // Elevated platform supports must be solid. Tunnel roof bearings
 // are derived from grounded rear rock instead of surface pins.
 const structure=procgenTunnelStructure(plan,solid);
 if(!structure.bearings.length)return false;
 for(const [a,b,kind] of plan.edges){
  if(kind!=='tunnel')continue;
  const west=byId.get(a).x,east=byId.get(b).x;
  if(!structure.bearings.some(([x])=>x>west&&x<east))return false;
 }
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
 // Hill tunnels: carve the crowned passage (roof rows 92..95, floor = the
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
  for(let x=m0;x<=m1;x++){
   const surface=heights[x],top=95-Math.min(3,Math.max(0,92-surface));
   carves.push([x,top,1,procgenGround-top]);
  }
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
 // fiction used for elevated platforms. A balcony is only placed when the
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
 // The tunnel roof bears against the grounded rear sidewall. Only
 // elevated platforms use registered fixed supports.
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
// Checkpoints only need the immutable placement definitions, not a new
// generated terrain plan. Keep a small per-seed cache of independently
// derived entries; callers still receive a fresh plan from the generator.
const checkpointEntriesCache=new Map();
function rememberCheckpointEntries(plan){
 checkpointEntriesCache.delete(plan.seed);
 checkpointEntriesCache.set(plan.seed,procgenRoomEntries(plan));
 if(checkpointEntriesCache.size>4)checkpointEntriesCache.delete(checkpointEntriesCache.keys().next().value);
}
function checkpointEntries(seed){
 const existing=checkpointEntriesCache.get(seed);
 if(existing){checkpointEntriesCache.delete(seed);checkpointEntriesCache.set(seed,existing);return existing}
 generateProcgenWorld(seed);
 return checkpointEntriesCache.get(seed);
}
function generateProcgenWorld(seed){
 if(!Number.isSafeInteger(seed)||seed<0||seed>0xffffffff)throw RangeError('procgen seed');
 for(let attempt=0;attempt<48;attempt++){
  const plan=buildProcgenWorld(seed,attempt);
  if(plan){rememberCheckpointEntries(plan);return plan}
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
const mapSurveyColumns=10;
// World-side pipe infrastructure: one drainage line whose physical run
// crosses the workshop ceiling. The graph is metadata (nodes/edges with
// shape and state); the tube wall is ordinary metal terrain in the
// workshop, and the lumen is never filled with particles. The line keeps
// the flood service tunnel drained: air trapped at the inverted-U apex
// breaks the siphon and the low tunnel stays flooded until the air is
// bled at the apex valve, knocked loose, or pushed out by the pump.
// Cell rects are workshop-local [x,y,w,h]; valve points are room-local
// interaction spots below the tube, clear of the solid cells.
const procgenSupplyCapacity=240,procgenPumpCost=30;
const pipeEdgeIds=new Set(['supply','feed','rise','apex','fall','drain']);
// Sparse world state for the pipe line. Only meaningful while the flood
// route is active; defaults re-form the air lock on a fresh flood run.
// Initial pipe state for a generated world, derived from its plan: a
// seed-decided air lock starts with the drain low point fully flooded.
function freshProcgenPipeState(plan){
 const locked=!!plan?.pipes?.airLock;
 return {version:1,air:locked?1:0,supplyOpen:true,ruptured:[],flood:locked?1:0,leak:0,source:procgenSupplyCapacity};
}
function readPipeState(data){
 if(data===undefined||data===null)return null;
 const edgeIds=pipeEdgeIds;
 if(!data||data.version!==1||typeof data.supplyOpen!=='boolean'||
    ![data.air,data.flood,data.leak].every(n=>typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=1)||
    !Array.isArray(data.ruptured)||data.ruptured.length>edgeIds.size||
    new Set(data.ruptured).size!==data.ruptured.length||
    data.ruptured.some(id=>!edgeIds.has(id)))return null;
 if(!Number.isInteger(data.source)||data.source<0||data.source>procgenSupplyCapacity)return null;
 return {version:1,air:data.air,supplyOpen:data.supplyOpen,ruptured:data.ruptured.slice(),flood:data.flood,leak:data.leak,source:data.source};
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
const shardLimit=999999;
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

const terrainWidth=map.width*map.allRooms.length,terrainHeight=164,terrainSize=terrainWidth*terrainHeight,maxOutposts=2;
// Liquid drops are transient. Only ice (11) joins the original solid IDs.
function terrainMaterial(m,natural=false,ores=false){return m>=0&&(m<=7||m===11||natural&&m>=12&&m<=18||ores&&m>=19&&m<=24)}
function readTerrain(data,bases,removed,natural=false,ores=false){
 if(data==null)return null;
 if(!data||data.version!==1||!Number.isInteger(data.width))return false;
 const {width,height}=data;
 // The old formats used 132-row rasters whose widths grew in full region
 // steps. The vertical format is written only at its complete new size.
 if(width!==terrainWidth||height!==terrainHeight)return false;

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
   if(i<=last||i<0||n<1||i+n>terrainSize||m<min||!terrainMaterial(m,natural,ores))return false;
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
// One simulation step is one world tick. Calendar conversion is independent
// of the frame rate and the combat tick, which resets on each expedition.
const worldTicksPerMinute=60,worldStartMinute=480,worldTickLimit=Number.MAX_SAFE_INTEGER-worldStartMinute*worldTicksPerMinute;
// Stage C: the world clock is a plain tick counter. The per-region
// simulation ledger (observation/water pulses per room) belonged to
// the deleted room-roster systems; the generated world's water runs
// on the pipe step, not on clock regions.
function freshClock(){return {version:2,ticks:0,water:{}}}
function readClock(data){
 if(data===undefined)return freshClock();
 if(!data||data.version!==2||!Number.isSafeInteger(data.ticks)||data.ticks<0||data.ticks>worldTickLimit)return null;
 const water={};
 if(data.water!==undefined){
  if(!data.water||typeof data.water!=='object'||Array.isArray(data.water))return null;
  for(const [room,at] of Object.entries(data.water)){
   if(!frontierRooms.some(r=>r.id===room)||!Number.isSafeInteger(at)||at<0||at>data.ticks)return null;
   water[room]=at;
  }
 }
 return {version:2,ticks:data.ticks,water};
}
function advanceClock(clock,room,steps=1){
 if(!Number.isSafeInteger(steps)||steps<0||steps>worldTickLimit-clock.ticks)return false;
 clock.ticks+=steps;return true;
}
function worldTime(ticks){
 const minutes=worldStartMinute+Math.floor(ticks/worldTicksPerMinute);
 const day=1+Math.floor(minutes/1440),hour=Math.floor(minutes%1440/60),minute=minutes%60;
 return {day,hour,minute,phase:hour>=6&&hour<18?'day':'night',label:'Day '+day+' '+String(hour).padStart(2,'0')+':'+String(minute).padStart(2,'0')};
}
function clockReport(clock){return {ticks:clock.ticks,time:worldTime(clock.ticks)}}
// Stage C world format (version 2): a generated world only. The seed
// derives the plan; bases stand in plan coordinates; the pipe state is
// the generated network's. Version 1 worlds (room-roster saves) are
// not read: readWorld returns null and the caller starts fresh.
function freshWorld(seed=0x9e3779b9){return {version:2,seed,pipeState:null,home:null,homeOwner:playerOwner,outposts:[],removed:[],materials:{wood:0,metal:0},storage:[],parts:[],terrain:null,clock:freshClock()}}
function readBase(data){
 const home=data.home??null,homeOwner=data.homeOwner??playerOwner;
 if(!owners.has(homeOwner)||(!home&&homeOwner!==playerOwner))return null;
 if(home!==null){
  // The home flag stands on the plan (width 1240) and home.room names
  // the 310-wide storage slot that contains it; home.x is a plan
  // coordinate, so the slot and the coordinate must agree.
  const slot=frontierRooms.findIndex(r=>r.id===home.room);
  if(slot<0||!Number.isInteger(home.x)||home.x<0||home.x+7>procgenWidth||
     Math.floor(home.x/310)!==slot||
     !Number.isInteger(home.y)||home.y<0||home.y+16>=132)return null;
 }
 const parts=readParts(home,data.parts,procgenWidth);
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
 if(!data||data.version!==2||!Array.isArray(data.removed)||data.removed.length>fixtureIds.size||
    new Set(data.removed).size!==data.removed.length||data.removed.some(id=>!fixtureIds.has(id)))return null;
 const {wood,metal}=data.materials||{};
 if(![wood,metal].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=999999))return null;
 const seed=data.seed;
 if(!Number.isSafeInteger(seed)||seed<0||seed>0xffffffff)return null;
 const base=readBase(data),extra=data.outposts??[];
 if(!base||!Array.isArray(extra)||extra.length>maxOutposts||(!base.home&&extra.length))return null;
 const rooms=new Set(base.home?[base.home.room]:[]),outposts=[];
 for(const entry of extra){
  if(!entry||typeof entry!=='object')return null;
  const other=readBase(entry);
  if(!other?.home||rooms.has(other.home.room))return null;
  rooms.add(other.home.room);outposts.push(other);
 }
 const terrain=readTerrain(data.terrain,[base,...outposts],data.removed,data.streamGeneration>=9,data.streamGeneration>=15);
 if(terrain===false)return null;
 const clock=readClock(data.clock);
 if(!clock)return null;
 let pipeState=null;
 if(data.pipeState!==undefined&&data.pipeState!==null){
  pipeState=readPipeState(data.pipeState);
  if(!pipeState)return null;
 }
 const ecology=data.ecology;
 if(ecology!==undefined){
  if(!ecology||!ecology.sites||typeof ecology.sites!=='object'||Array.isArray(ecology.sites)||!Array.isArray(ecology.fluid))return false;
  for(const [id,r] of Object.entries(ecology.sites)){
   if(!/^-?\d+,-?\d+$/.test(id)||!r||!Number.isInteger(r.left)||r.left<0||r.left>(data.streamGeneration>=7?384:32))return false;
   if(r.hp!==undefined&&(!Number.isFinite(r.hp)||r.hp<0||r.hp>10000))return false;
   if(r.x!==undefined&&(!Number.isFinite(r.x)||!Number.isFinite(r.y)))return false;
   if(r.enemyKind!==undefined&&!['scout','guard','gunner','charger','shield','leaper','drone','bomber'].includes(r.enemyKind))return false;
   for(const field of ['vx','vy','remX','remY','dropX','dropY','dropVY'])if(r[field]!==undefined&&!Number.isFinite(r[field]))return false;
   if(r.dir!==undefined&&r.dir!==1&&r.dir!==-1)return false;
   if(r.item){
    const holder={inventory:[],shards:0};
    restoreItems(holder,[r.item]);
    if(holder.inventory.length!==1)return false;
    r.item=holder.inventory[0];
   }
  }
  if(ecology.cityServices!==undefined){
   const services=ecology.cityServices;
   if(!services||typeof services!=='object'||Array.isArray(services))return false;
   const stock={power:3,purifier:0,water:24,gas:3};
   for(const [id,r] of Object.entries(services)){
    const key=id.split(',');
    if(key.length!==3||!key.slice(0,2).every(v=>/^-?\d+$/.test(v)&&Number.isSafeInteger(Number(v)))||
     !Object.prototype.hasOwnProperty.call(stock,key[2])||!r||!Number.isInteger(r.left)||r.left<0||r.left>stock[key[2]])return false;
   }
  }
  if(ecology.thermal!==undefined&&(!Array.isArray(ecology.thermal)||!ecology.thermal.every(r=>r&&Number.isSafeInteger(r.x)&&Number.isSafeInteger(r.y)&&Number.isFinite(r.t)&&Number.isFinite(r.age)&&(r.oxidation===undefined||data.streamGeneration>=9&&Number.isInteger(r.oxidation)&&r.oxidation>=0&&r.oxidation<=36))))return false;
  if(!ecology.fluid.every(d=>d&&['water',8,9,10].includes(d.m)&&[d.x,d.y,d.vx,d.vy,d.t,d.burn].every(Number.isFinite)&&(d.restPool===undefined||data.streamGeneration>=8&&d.m==='water'&&typeof d.restPool==='string'&&/^-?\d+,-?\d+$/.test(d.restPool))&&(d.skin===undefined||d.m===9&&data.streamGeneration>=8&&Number.isFinite(d.skin)&&d.skin>=0&&d.skin<=1)))return false;
  // Early streamed saves could accidentally capture the whole resident
  // object in `active`. It is a transient truth value, never world data.
  for(const list of [ecology.fluid,ecology.thermal||[]])for(const r of list)if(r.active!==undefined)r.active=!!r.active;
 }
 const streamGeneration=data.streamGeneration;
 if(streamGeneration!==undefined&&![1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16].includes(streamGeneration))return null;
 const stream=data.stream;
 if(stream!==undefined){
  const coord=n=>Number.isSafeInteger(n)&&Math.abs(n)<Number.MAX_SAFE_INTEGER-4096;
  const key=(k,n)=>typeof k==='string'&&k.split(',').length===n&&k.split(',').every(x=>/^-?\d+$/.test(x)&&coord(Number(x)));
  if(!stream||!Array.isArray(stream.chunks)||!Array.isArray(stream.bonds)||
    (stream.at!==undefined&&(!Array.isArray(stream.at)||stream.at.length!==2||!stream.at.every(coord)))||
    !stream.chunks.every(c=>Array.isArray(c)&&key(c[0],2)&&Array.isArray(c[1])&&c[1].every(r=>Array.isArray(r)&&Number.isInteger(r[0])&&r[0]>=0&&r[0]<4960&&Array.isArray(r[1])&&Number.isInteger(r[1][0])&&r[1][0]>=0&&(r[1][0]<=11||data.streamGeneration>=9&&terrainMaterial(r[1][0],true,data.streamGeneration>=15))&&([0,1].includes(r[1][1])||streamGeneration>=16&&Number.isInteger(r[1][1])&&r[1][1]>1&&r[1][1]<256)&&Number.isFinite(r[1][2])&&r[1][2]>=0&&r[1][2]<=1&&(r[1][3]===undefined||streamGeneration>=7&&Number.isInteger(r[1][3])&&(r[1][3]===0||[4,5].includes(r[1][0])&&r[1][3]>=128&&r[1][3]<=255))))||
    !stream.bonds.every(b=>Array.isArray(b)&&key(b[0],3)&&/,[01]$/.test(b[0])&&Number.isFinite(b[1])))return null;
  if(stream.furniture!==undefined){
   const list=stream.furniture,ids=new Set(),occupied=new Set(),finite=n=>typeof n==='number'&&Number.isFinite(n);
   if(streamGeneration!==4||!Array.isArray(list)||list.length>8192)return null;
   for(const item of list){
    if(!Array.isArray(item)||item.length!==2||typeof item[0]!=='string'||!/^\d+,-?\d+,[0-3],(?:desk|crate|barrel|chair)$/.test(item[0])||ids.has(item[0])||!Array.isArray(item[1])||item[1].length>128)return null;
    ids.add(item[0]);let count=0;
    for(const body of item[1]){
     if(!body||!Array.isArray(body.cells)||!body.cells.length||(count+=body.cells.length)>128||!Array.isArray(body.pose)||body.pose.length!==10||!body.pose.every(finite)||!Array.isArray(body.links)||body.links.length>512||typeof body.debris!=='boolean')return null;
     const [x,y,angle,vx,vy,omega,rest,scale,gx,gy]=body.pose;
     if(![x,y,gx,gy].every(n=>Math.abs(n)<Number.MAX_SAFE_INTEGER-4096)||Math.abs(angle)>1e9||Math.abs(vx)>32||Math.abs(vy)>32||Math.abs(omega)>2||!Number.isSafeInteger(rest)||rest<0||scale<.5||scale>2||Math.abs(gx-x)>128||Math.abs(gy-y)>128)return null;
     const references=new Set(),first=body.cells[0];
     for(const c of body.cells){
      if(!Array.isArray(c)||c.length!==8||![c[0],c[1],c[3],c[4]].every(coord)||![4,6].includes(c[2])||!finite(c[5])||c[5]<0||c[5]>1||!finite(c[6])||c[6]<0||!finite(c[7])||c[7]<-1||Math.abs(c[0]-x)>128||Math.abs(c[1]-y)>128||Math.abs(c[3]-first[3])>128||Math.abs(c[4]-first[4])>128)return null;
      const pos=c[0]+','+c[1],ref=c[3]+','+c[4];if(occupied.has(pos)||references.has(ref))return null;occupied.add(pos);references.add(ref);
     }
     const edgeIds=new Set();
     if(!body.links.every(l=>{
      if(!Array.isArray(l)||l.length!==3||![l[0],l[1]].every(n=>Number.isInteger(n)&&n>=0&&n<body.cells.length)||l[0]===l[1]||!finite(l[2])||l[2]<0||l[2]>1)return false;
      const a=body.cells[l[0]],b=body.cells[l[1]],id=Math.min(l[0],l[1])+','+Math.max(l[0],l[1]);
      if(edgeIds.has(id)||Math.abs(a[3]-b[3])+Math.abs(a[4]-b[4])!==1)return false;edgeIds.add(id);return true;
     }))return null;
    }
   }
  }
 }
 return {version:2,seed,pipeState,...base,outposts,removed:data.removed.slice(),materials:{wood,metal},terrain,clock,...(stream?{stream}:{}),...(ecology?{ecology}:{}),...(streamGeneration!==undefined?{streamGeneration}:{})};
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
function fresh(){return {version:2,world:freshWorld(),level:1,xp:0,shards:0,runs:0,inventory:[],gearCatalog:[],learnedSkills:[],equipped:Object.fromEntries(equipSlots.map(slot=>[slot,null])),appearance:{...appearance}}}
function readGearCatalog(keys){
 return Array.isArray(keys)&&keys.length<=gearKeys.length&&new Set(keys).size===keys.length&&
  keys.every(key=>gearKeys.includes(key))?keys.slice():null;
}
function discoverGear(s,base){
 if(!gearKeys.includes(base)||s.gearCatalog.includes(base))return;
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
 if(s.gearCatalog.includes(archiveRelic)||[...s.inventory,...allBases(s.world).flatMap(b=>b.storage)].some(i=>i.base===archiveRelic))return 'already';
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
// Compares against an unused position when there is one, as equipping would fill it.
function compareGear(s,item,position){
 if(!item||!Object.hasOwn(defs,item.base)||!rarities[item.rarity])return null;
 const kind=defs[item.base].slot;
 const slot=position&&slotKind(position)===kind?position:freeSlot(s,item.base)||kind,wornId=s.equipped[slot];
 const worn=wornId==null?null:s.inventory.find(i=>i.id===wornId&&defs[i.base]?.slot===kind);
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
  if(item&&defs[item.base]?.slot===slotKind(slot))items.push(item);
 }
 return items;
}
function uniqueParryHeal(s){
 return wornGear(s).some(item=>item.base===archiveRelic)?defs[archiveRelic].unique.parryHeal:0;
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
// All unrolled base weapons are available as starters without inventory,
// set bonuses, or salvage rewards. A found weapon remains a real gear item.
function starterWeapon(s){return starterKeys.includes(s.starterWeapon)?s.starterWeapon:'blade'}
function selectStarterWeapon(s,base){
 if(!starterKeys.includes(base))return false;
 if(base==='blade')delete s.starterWeapon;else s.starterWeapon=base;
 s.equipped.weapon=null;return true;
}
// Without a position the item keeps its place, else takes a free one, else replaces the first.
function equip(s,id,position){
 const item=s.inventory.find(i=>i.id===id);
 if(!item)return false;
 const kind=defs[item.base].slot,current=wornAt(s,id);
 const target=position??current??freeSlot(s,item.base)??kind;
 if(!equipSlots.includes(target)||slotKind(target)!==kind)return false;
 if(current)s.equipped[current]=null;
 s.equipped[target]=id;return true;
}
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
const recipeCosts={weapon:{wood:1,metal:3},head:{wood:1,metal:2},armor:{wood:3,metal:1},arms:{wood:2,metal:2},feet:{wood:2,metal:1},charm:{wood:1,metal:2},neck:{wood:1,metal:2},back:{wood:2,metal:1},waist:{wood:2,metal:1},ring:{wood:1,metal:2}};
function recipe(s,base){
 if(!Object.hasOwn(defs,base)||defs[base].starterOnly||defs[base].unique)return null;
 return {...recipeCosts[defs[base].slot]};
}
function canPay(s,cost){return !!cost&&Object.keys(cost).every(k=>s.world.materials[k]>=cost[k]);}
function pay(s,cost){for(const k of Object.keys(cost))s.world.materials[k]-=cost[k];}
function craft(s,base,regional=false){
 const cost=recipe(s,base);
 if(!ownedBase(s.world)||s.inventory.length>=inventoryLimit||!canPay(s,cost))return false;
 let id;
 do{id='craft-'+Date.now().toString(36)+'-'+(++sequence).toString(36)}while([...s.inventory,...allBases(s.world).flatMap(b=>b.storage)].some(i=>i.id===id));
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
  if(!gearKeys.includes(i.base))continue;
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
 try{return restoreParsed(JSON.parse(raw))}catch{return fresh()}
}
// readSave has already parsed the JSON and validated the (potentially
// large) streamed world. Reuse that exact normalized world rather than
// reparsing and revalidating every changed cell and furniture record.
function restoreParsed(v,verifiedWorld=null){
 let s=fresh();try{if(!v||v.version!==2)return s;
 s.world=verifiedWorld||readWorld(v.world)||s.world;
 for(let key of ['level','xp','shards','runs'])s[key]=Math.floor(number(v[key],key==='level'?1:0,key==='level'?99:999999,s[key]));
 s.learnedSkills=readLearnedSkills(v.learnedSkills,s.level)??[];
 for(let [key,value] of Object.entries(appearance)){let x=v.appearance?.[key];s.appearance[key]=typeof value==='string'?(/^#[0-9a-f]{6}$/i.test(x)?x:value):number(x,...(key==='sex'?[0,1]:key==='accessoryScale'?[.4,2]:key==='accessoryRotation'?[-180,180]:key.startsWith('accessory')&&key!=='accessory'?[-60,60]:[0,2]),value);if(!key.startsWith('accessory')&&typeof value==='number'||key==='accessory')s.appearance[key]=Math.round(s.appearance[key])}
 restoreItems(s,v.inventory);
 const catalog=readGearCatalog(v.gearCatalog);
 // Legacy profiles reveal only carried gear and player-owned storage.
 s.gearCatalog=catalog??[...new Set([...s.inventory,...allBases(s.world).filter(ownedBase).flatMap(b=>b.storage)].map(i=>i.base))];
 for(let slot of equipSlots){const id=v.equipped?.[slot];if(!wornAt(s,id)&&s.inventory.some(i=>i.id===id&&defs[i.base].slot===slotKind(slot)))s.equipped[slot]=id}
 if(starterKeys.includes(v.starterWeapon)&&v.starterWeapon!=='blade')s.starterWeapon=v.starterWeapon;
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
// Version 2 profiles only. A version 1 profile (room-roster world)
// is not a malformed v2 save: readSave returns null and the entry
// point starts a fresh generated world instead of erroring.
function readSave(raw){
 try{
  const v=JSON.parse(raw);
  if(!v||v.version!==2||!Array.isArray(v.inventory)||v.inventory.length>inventoryLimit||
     (v.starterWeapon!==undefined&&!starterKeys.includes(v.starterWeapon))||
     !v.equipped||!v.appearance||!['level','xp','runs','shards'].every(k=>Number.isSafeInteger(v[k])&&v[k]>=0))return null;
  const world=readWorld(v.world);
  if(!world||v.gearCatalog!==undefined&&!readGearCatalog(v.gearCatalog))return null;
  if(!readLearnedSkills(v.learnedSkills,v.level))return null;
  const s=restoreParsed(v,world);
  if(s.inventory.length!==v.inventory.filter(i=>!retiredWeapons.has(i?.base)).length)return null;
  const ids=new Set(s.inventory.map(i=>i.id));
  for(const item of [...allBases(s.world).flatMap(b=>b.storage)]){
   if(ids.has(item.id)||Object.values(v.equipped).includes(item.id))return null;
   ids.add(item.id);
  }
  if(!v.checkpoint)return s;
  // The world's enemy posts and caches live in the plan derived from
  // its seed, not in static room definitions (empty there). Validate
  // the checkpoint against the plan so generated saves round-trip.
  let procgenEntries=null;
  try{procgenEntries=checkpointEntries(s.world.seed)}catch{procgenEntries=null}
  if(!procgenEntries)return null;
  const roomEnemyDefs=room=>procgenEntries.enemiesByRoom[room.id]??[];
  const roomCacheDef=room=>procgenEntries.cachesByRoom[room.id];
  const cp=v.checkpoint;
  if(!Number.isInteger(cp.hp)||cp.hp<1||!Array.isArray(cp.rooms)||cp.rooms.length>map.allRooms.length)return null;
  const seen=new Set(),rooms=[];
  for(const data of cp.rooms){
   const room=map.allRooms.find(r=>r.id===data.id);
   if(!room||seen.has(room.id)||!Array.isArray(data.hp)||data.hp.length!==roomEnemyDefs(room).length||
      !data.hp.every(h=>Number.isFinite(h)&&h>=0)||!Array.isArray(data.drops)||
      data.drops.length>data.hp.filter(h=>!h).length)return null;
   const spawnIds=roomEnemyDefs(room).map(e=>e[2]);
   const savedIds=data.spawnIds===undefined?spawnIds:data.spawnIds;
   if(!Array.isArray(savedIds)||savedIds.length!==spawnIds.length||
      new Set(savedIds).size!==savedIds.length||savedIds.some(id=>!spawnIds.includes(id)))return null;
   const hp=spawnIds.map(id=>data.hp[savedIds.indexOf(id)]);
   seen.add(room.id);
   const drops=[];
   for(const d of data.drops){
    const item=restore(JSON.stringify({version:2,inventory:[d.item]})).inventory[0];
    if(!item||ids.has(item.id)||!Number.isFinite(d.x))return null;
    ids.add(item.id);
    drops.push({item,x:number(d.x,4,map.width-4,room.spawn),deferred:d.deferred===true});
   }
   const wall=readWall(data.wall);
   if(!wall)return null;
   const maxSurvey=(1<<mapSurveyColumns)-1;
   if(data.survey!==undefined&&(!Number.isInteger(data.survey)||data.survey<0||data.survey>maxSurvey))return null;
   const saved={id:room.id,hp,spawnIds,drops,wall};
   if(data.survey!==undefined)saved.survey=data.survey;
   rooms.push(saved);
  }
  if(!seen.has(cp.room))return null;
  s.checkpoint={room:cp.room,hp:cp.hp,rooms};
  const cacheStates={};
  for(const room of map.allRooms)if(roomCacheDef(room)&&seen.has(room.id)){
   const state=cp.cacheStates?.[room.id];
   if(state==='open'||state==='taken')cacheStates[room.id]=state;
  }
  if(Object.keys(cacheStates).length)s.checkpoint.cacheStates=cacheStates;
  // A missing or invalid optional history must not discard a valid checkpoint.
  const loot=readRunLoot(cp.loot);
  if(loot)s.checkpoint.loot=loot;
  return s;
 }catch{return null}
}

const api={freshProcgenPipeState,procgenSupplyCapacity,procgenPumpCost,readPipeState,pipeFlow,worldTicksPerMinute,advanceClock,worldTime,clockReport,terrainWidth,terrainHeight,maxOutposts,playerOwner,allBases,ownedBase,homeParts,homeFurniture,utilities,placedShapes,waterCapacity,furnitureCells,partRect,recipe,canPay,craft,upgradeCost,upgrade,rerollQuote,rerollAffix,inventoryLimit,runLootLimit,freshRunLoot,defs,weaponVariants,weaponKeys,starterKeys,map,mapSurveyColumns,frontierRooms,generateProcgenWorld,buildProcgenWorld,validateProcgenWorld,procgenTunnelStructure,procgenRoomEntries,furniture,rarities,legendaryRarity,affixes,presets,fresh,discoverGear,catalogReport,claimArchiveRelic,uniqueParryHeal,roll,itemStats,compareGear,stats,gearSetReport,skillTreeReport,learnSkill,incomingDamage,starterWeapon,selectStarterWeapon,equipSlots,slotKind,freeSlot,equip,salvage,bulkSalvageQuote,bulkSalvage,transfer,restore,readSave};if(typeof module!=='undefined')module.exports=api;else root.Expedition=api;
})(typeof window==='undefined'?globalThis:window);
