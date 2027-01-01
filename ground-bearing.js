/* Particle World · ground-bearing
 *
 * Bearing capacity of granular ground under the loads that the existing stack
 * solver already passes downward. No foundation flag or shape bonus exists:
 * a wider, deeper or better supported contact only changes the pressure and
 * the capacity below it. Overloaded ground is moved, cell for cell, to free
 * space (heave or a cavity); bodies then sink, tip or break through the
 * ordinary rigid-body and bond code.
 *
 * Units (2D, unit thickness): length = one grid cell, weight = the engine's
 * per-cell material mass, pressure = weight per cell of contact width.
 * Values are game-scale, not engineering data.
 */
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.GroundBearing=api;
})(globalThis,function(){
 'use strict';
 // cohesion: shear strength without confinement. angle: internal friction
 // (degrees). compressibility: how fast yielding ground hardens. moisture:
 // the water already in the material. softening: capacity lost when free
 // water touches it. Density and compressive strength stay where they are
 // (mass[] and loadStrength); materials not listed here never flow.
 const soils=Object.freeze({
  1:{name:'土',cohesion:9,angle:26,compressibility:.35,moisture:.25,softening:.4},
  3:{name:'砂',cohesion:1,angle:32,compressibility:.15,moisture:.05,softening:.2},
  12:{name:'泥',cohesion:1,angle:8,compressibility:.8,moisture:.9,softening:.3},
  13:{name:'礫',cohesion:12,angle:40,compressibility:.1,moisture:.05,softening:.05},
  14:{name:'腐葉土',cohesion:2.5,angle:18,compressibility:.6,moisture:.4,softening:.45},
  16:{name:'雪',cohesion:1,angle:15,compressibility:.9,moisture:.3,softening:.5},
  17:{name:'灰',cohesion:.3,angle:20,compressibility:.75,moisture:.1,softening:.5}
 });
 const maxDepth=12,maxEmbed=24,maxHardening=.6,searchLimit=1600;

 // Terzaghi's three terms with a deliberately small width term.
 function capacity(material,{density=1,embed=0,width=1,compaction=.15,wet=false}={}){
  const s=soils[material];if(!s)return Infinity;
  const phi=s.angle*Math.PI/180,tan=Math.tan(phi);
  const nq=Math.exp(Math.PI*tan)*Math.tan(Math.PI/4+phi/2)**2;
  const q=s.cohesion*5.7+density*nq*Math.min(maxEmbed,Math.max(0,embed))+density*Math.min(32,width)*tan;
  return q*(.85+Math.min(.15+maxHardening,compaction))*(wet?1-s.softening:1);
 }

 // Linear bearing distribution: the resultant acts at the center of mass of
 // the body and everything resting on it, so the near edge carries more.
 function distribute(xs,weight,center){
  const n=xs.length;if(!n)return [];
  let mean=0;for(const x of xs)mean+=x;mean/=n;
  let inertia=0;for(const x of xs)inertia+=(x-mean)**2;
  const e=center-mean,shares=xs.map(x=>Math.max(0,1/n+(inertia?e*(x-mean)/inertia:0)));
  let total=0;for(const v of shares)total+=v;
  return shares.map(v=>total?v*weight/total:weight/n);
 }

 // world: {W,H,material(i),owner(i),density(m),solid(i),occupied(x,y),
 //         covered(i),wet(i),key(i),move(from,to),heave(from,to),loosen(i)}
 // move keeps intact/loose state, heave lays the cell down as loose spoil.
 // contacts: [{i,load}] ground cells under one body.
 function createState(){return {hardening:new Map(),stats:{evaluations:0,skipped:0,moved:0}}}

 function ground(world,i){const m=world.material(i);return !!m&&world.owner(i)<=0&&!!soils[m]}

 // Footing width and side cover for each loaded column. The cover is the soil
 // standing just outside the body (`span`), not under it: a tipped body keeps
 // the surcharge of its pit even when only a corner still bears.
 function footings(world,contacts,span){
  const W=world.W,byX=new Map();
  for(const c of contacts){
   const x=c.i%W,y=(c.i/W)|0,old=byX.get(x);
   if(!old)byX.set(x,{x,y,i:c.i,load:c.load});
   else{old.load+=c.load;if(y>old.y){old.y=y;old.i=c.i}}
  }
  const columns=[...byX.values()].sort((a,b)=>a.x-b.x);
  for(let start=0;start<columns.length;){
   let end=start;
   while(end+1<columns.length&&columns[end+1].x===columns[end].x+1)end++;
   const first=columns[start].x,last=columns[end].x,width=end-start+1;
   const left=Math.min(first,span?.left??first)-1,right=Math.max(last,span?.right??last)+1;
   for(let k=start;k<=end;k++){
    const c=columns[k];c.width=width;c.left=left+1;c.right=right-1;
    c.embed=Math.min(side(world,left,-1,c.y),side(world,right,1,c.y));
   }
   start=end+1;
  }
  return columns;
 }
 // A pit is often a cell or two wider than what sits in it.
 function side(world,x,step,y){
  let n=0;for(let k=0;k<4;k++)n=Math.max(n,cover(world,x+step*k,y));
  return n;
 }
 function cover(world,x,y){
  if(x<0||x>=world.W)return maxEmbed;
  let n=0;while(n<maxEmbed&&y-n-1>=0&&world.solid(x+(y-n-1)*world.W))n++;
  return n;
 }

 // The worst layer below one loaded column. Stress spreads with depth (2:1),
 // so a narrow footing reaches its deep layers less strongly per unit area
 // while a thin roof over a cavity has to bridge the whole load.
 function column(world,state,c){
  const {W,H}=world;let worst={ratio:0,depth:0,void:false,capacity:Infinity};
  if(!ground(world,c.i))return worst;
  const top=world.material(c.i);
  for(let z=0;z<=maxDepth;z++){
   const i=c.i+z*W;if(c.y+z>=H)break;
   const m=world.material(i),stress=c.load*c.width/(c.width+z);
   if(!m){
    // Cavity: the roof of thickness z is all that holds this column.
    const roof=capacity(top,{density:world.density(top),width:c.width})*z;
    if(stress/roof>worst.ratio)worst={ratio:stress/roof,depth:z,void:true,capacity:roof};
    break;
   }
   if(!ground(world,i))break; // rock, timber, concrete: it bears or bridges
   const loose=world.owner(i)<0;
   const q=capacity(m,{density:world.density(m),embed:c.embed+z,width:c.width,
    compaction:(loose?0:.15)+(state.hardening.get(world.key(i))||0),wet:world.wet(i)});
   if(stress/q>worst.ratio)worst={ratio:stress/q,depth:z,void:false,capacity:q};
  }
  return worst;
 }

 // Nearest free cells reachable through flowing ground, outside the loaded
 // span. Rock, walls and other bodies are never traversed, so they retain.
 function outlets(world,sources,left,right,floor,count){
  const {W,H}=world,seen=new Set(sources),queue=[...sources],found=[],taken=new Set();
  for(let h=0;h<queue.length&&h<searchLimit&&found.length<count;h++){
   const i=queue[h],x=i%W,y=(i/W)|0;
   for(const [dx,dy] of [[0,-1],[-1,0],[1,0],[0,1]]){
    const xx=x+dx,yy=y+dy,j=xx+yy*W;
    if(xx<1||xx>=W-1||yy<1||yy>=H-1||seen.has(j))continue;
    if(ground(world,j)){seen.add(j);queue.push(j);continue}
    // Two cells clear of the footing, so heave cannot slide back beneath it.
    if(world.material(j)||world.occupied(xx,yy)||taken.has(j))continue;
    // Spoil is laid on something; it is never left in mid air.
    if(!world.material(j+W)&&!taken.has(j+W))continue;
    if(xx>=left-1&&xx<=right+1&&yy<=floor)continue;
    // Nor under another body, which would only squeeze it straight back.
    if(world.covered?.(j))continue;
    taken.add(j);found.push(j);
    if(found.length>=count)break;
   }
  }
  return found;
 }

 // Evaluate one body and move at most one layer. `record` keeps progress
 // between ticks and may be any object owned by the caller.
 function settle(world,state,contacts,record={},{impact=1,span=null}={}){
  state.stats.evaluations++;
  const {W}=world,columns=footings(world,contacts,span),progress=record.progress??=new Map();
  const ready=[],report=[];let overloaded=0;
  const found=columns.map(c=>{
   c.load*=impact;
   const w=column(world,state,c);
   report.push({i:c.i,load:c.load,ratio:w.ratio,capacity:w.capacity,depth:w.depth,void:w.void,width:c.width});
   return {c,w};
  });
  // A contiguous footing is stiff at this scale: when it is overloaded as a
  // whole, its soil columns go down together instead of one by one.
  for(let start=0;start<found.length;){
   let end=start;
   while(end+1<found.length&&found[end+1].c.x===found[end].c.x+1)end++;
   const run=found.slice(start,end+1),soil=run.filter(f=>f.w.ratio>0);
   const whole=soil.length&&soil.reduce((n,f)=>n+Math.min(4,f.w.ratio),0)/soil.length>1;
   for(const f of run){
    const {c,w}=f,key=world.key(c.i)%65536;
    const ratio=whole&&w.ratio>.6?Math.max(1.01,soil.reduce((n,q)=>n+Math.min(4,q.w.ratio),0)/soil.length):w.ratio;
    if(ratio<=1){progress.delete(key);continue}
    overloaded++;
    const next=(progress.get(key)||0)+Math.min(1,(ratio-1)*.5+.2);
    if(next<1){progress.set(key,next);continue}
    progress.delete(key);
    // The whole column down to the failing layer must be able to move.
    const end=w.void?w.depth-1:w.depth;let movable=end>=0;
    for(let z=0;z<=end&&movable;z++)movable=ground(world,c.i+z*W);
    if(movable)ready.push({c,end,void:w.void});
   }
   start=end+1;
  }
  record.report=report;record.overloaded=overloaded;record.active=progress.size>0;
  let moved=0;
  const flow=ready.filter(r=>!r.void);
  if(flow.length){
   const left=Math.min(...flow.map(r=>r.c.left)),right=Math.max(...flow.map(r=>r.c.right));
   const floor=Math.max(...flow.map(r=>r.c.y));
   const free=outlets(world,flow.map(r=>r.c.i+r.end*W),left,right,floor,flow.length);
   // Confined ground has nowhere to go and therefore holds. With too few
   // outlets the movers are spread over the whole footing, not one side.
   const count=Math.min(flow.length,free.length);
   free.sort((a,b)=>a%W-b%W);
   for(let k=0;k<count;k++){
    const {c,end}=flow[Math.floor((k+.5)*flow.length/count)];
    harden(world,state,c.i+(end+1)*W);
    world.heave(c.i+end*W,free[k]);
    for(let z=end-1;z>=0;z--)world.move(c.i+z*W,c.i+(z+1)*W);
    moved++;
   }
  }
  for(const {c,end} of ready.filter(r=>r.void)){
   if(world.material(c.i+(end+1)*W))continue;
   for(let z=end;z>=0;z--)world.move(c.i+z*W,c.i+(z+1)*W);
   world.loosen(c.i+(end+1)*W);
   moved++;
  }
  state.stats.moved+=moved;
  // Overloaded but confined ground stays as it is until something changes.
  if(moved)record.active=true;
  return moved;
 }
 function harden(world,state,i){
  const m=world.material(i),s=soils[m];if(!s)return;
  const key=world.key(i),map=state.hardening;
  map.set(key,Math.min(maxHardening,(map.get(key)||0)+s.compressibility*.08));
  if(map.size>20000)map.delete(map.keys().next().value);
 }

 return Object.freeze({soils,capacity,distribute,createState,footings,settle,outlets});
});
