/*
 * Reference-led freshwater margins, generation 9 baseline + opt-in diversity.
 * NPS Yosemite Wetland Vegetation: wetland soils and rooted emergent plants
 * occupy a gradual hydrologic transition between water and terrestrial land.
 * https://www.nps.gov/yose/learn/nature/wetlands.htm
 * NPS Dune and Swale: adjacent low swales sustain wet plants; higher places
 * are drier and gain organic soil through litter accumulation.
 * https://www.nps.gov/places/dune-and-swale-exhibit.htm
 *
 * Expanded shore vegetation follows the shape and habitat of real rushes,
 * irises and marsh marigolds:
 * https://fortress.wa.gov/ecy/gisresources/lakes/AquaticPlantGuide/descriptions/jun.html
 * https://mdc.mo.gov/discover-nature/field-guide/irises
 * https://www.nps.gov/miss/learn/nature/marsh_marigold.htm
 * https://www.nrcs.usda.gov/plantmaterials/idpmctn11230.pdf
 *
 * Use real material cells, located against existing dry bank / ground
 * columns. No liquid cells are overwritten, no water level changes and no
 * backdrop or collision bypass apart from the existing native plant flag.
 */
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.NaturalWetlands=api;
})(globalThis,function(){
 'use strict';
 const MUD=12,GRAVEL=13,HUMUS=14,WOOD=4,LEAF=5;
 const clamp=(n,l=0,h=1)=>Math.min(h,Math.max(l,n));
 function random(seed,x,salt){
  let n=(seed|0)^Math.imul(x|0,0x9e3779b1)^Math.imul(salt|0,0x85ebca6b);
  n=Math.imul(n^(n>>>16),0x7feb352d);
  n=Math.imul(n^(n>>>15),0x846ca68b);
  return ((n^(n>>>16))>>>0)/4294967296;
 }
 function noise(seed,x,scale,salt){
  const a=Math.floor(x/scale),u=x/scale-a,t=u*u*(3-2*u);
  return random(seed,a,salt)*(1-t)+random(seed,a+1,salt)*t;
 }
 const valid=s=>s&&s.pool&&s.kind==='water'&&!s.buried&&Number.isInteger(s.leftBank)&&
  Number.isInteger(s.rightBank)&&Number.isFinite(s.f)&&Array.isArray(s.bed)&&s.bed.length===s.rightBank-s.leftBank+1;
 const bankExtent=s=>s.large?42:30;
 function shoreBounds(s){
  return {left:s.leftBank-bankExtent(s),right:s.rightBank+bankExtent(s)+1,buried:false};
 }
 // The real liquid lattice begins 1.5 cells below the nominal water line.
 // A shelf with bed <= f+1 is dry and can support vegetation. All other
 // columns inside the original basin are conservatively off-limits.
 function wetLimits(s){
  let l=0,r=s.bed.length-1;
  while(l<s.bed.length&&s.bed[l]<=s.f+1)l++;
  while(r>=0&&s.bed[r]<=s.f+1)r--;
  return [s.leftBank+l,s.leftBank+r];
 }
 function shoreAt(seed,s,x,surface,zone){
  if(!valid(s)||x<shoreBounds(s).left||x>=shoreBounds(s).right)return null;
  const inner=x>=s.leftBank&&x<=s.rightBank,bed=inner?s.bed[x-s.leftBank]:null;
  if(inner&&bed>s.f+1)return null;
  const g=inner?bed:surface(x);
  if(!Number.isInteger(g))return null;
  const [l,r]=wetLimits(s);
  const side=x<l?-1:1,d=side<0?Math.max(0,l-x):Math.max(0,x-r);
  const edge=side<0?s.leftBank:s.rightBank,extent=bankExtent(s);
  const outward=side<0?Math.max(0,edge-x):Math.max(0,x-edge);
  const cl=zone?.(x)||{},temp=cl.temperature??.55;
  const name=typeof cl==='string'?cl:cl.name;
  const relief=s.f-g;  // positive: ground lies above lake waterline
  const damp=clamp(1-outward/(extent+2)-Math.max(0,relief-2)/17);
  const wetness=clamp(.58*damp+.42*(1-clamp((d-3)/(extent+13)))+
    (noise(seed,x,12,3001)-.5)*.12);
  const frost=name==='tundra'||temp<.27,arid=name==='desert';
  const band=noise(seed,x,10,3003),wash=4+Math.floor(band*4);
  const gentle=Math.abs(surface(x-2)-surface(x+2))<=5;
  let type,material,thickness;
  if(d<=wash||relief>12||!gentle){type='gravel';material=GRAVEL;thickness=2+(band>.75?1:0);}
  else if((relief<=5&&wetness>.40)||(inner&&d<=12)){
   type='marsh';material=MUD;thickness=3+Math.floor(band*3);
  }else if(wetness>(arid?.47:.24)&&relief<14){
   type='meadow';material=HUMUS;thickness=2+Math.floor(band*2);
  }else{
   // Broken edge of the shore transition, fading into its macro habitat.
   const taper=clamp((extent-outward)/10);
   if(noise(seed,x,5,3005)>taper)return null;
   type='fringe';material=arid?GRAVEL:HUMUS;thickness=1;
  }
  if(frost&&type==='meadow') {material=GRAVEL;thickness=1;}
  return {x,y:g,side,d,outward,wetness,relief,type,material,thickness,frost,arid,inner};
 }
 function apply({seed,left,top,w,h,sites,surface,zone,allow=()=>true,paint,get,expanded=false}){
  if(!Array.isArray(sites)||typeof surface!=='function'||typeof paint!=='function')return {columns:0,plants:0};
  const right=left+w,bottom=top+h;
  const pools=sites.filter(valid).sort((a,b)=>a.x-b.x||a.f-b.f);
  // Sort and deduplicate descriptor identities; callers may supply both the
  // normal window and a halo query. Ownership is absolute world coordinates.
  const unique=new Map();
  for(const b of pools)unique.set(b.id??b.leftBank+','+b.f,b);
  const lakes=[...unique.values()],other=sites.filter(s=>s&&s.crater);
  if(!lakes.length)return {columns:0,plants:0};
  const owner=new Map(),cache=new Map();
  const insideVolcano=x=>other.some(s=>x>=s.regionLeft&&x<=s.regionRight);
  const flooded=x=>lakes.some(s=>x>=s.leftBank&&x<=s.rightBank&&s.bed[x-s.leftBank]>s.f+1);
  function at(x){
   if(cache.has(x))return cache.get(x);
   let best=null,site=null;
   if(!insideVolcano(x)&&!flooded(x))for(const s of lakes){
    const z=shoreAt(seed,s,x,surface,zone);
    if(!z||!allow({left:x,right:x+1,buried:false}))continue;
    if(!best||z.d<best.d){best=z;site=s;}
   }
   if(best)owner.set(x,site);
   cache.set(x,best);return best;
  }
  const pending=new Map();
  function clip(x,y,m,t=0){if(x>=left&&x<right&&y>=top&&y<bottom)pending.set((x-left)+(y-top)*w,{x,y,m,t});}
  function raw(x,y,z){
   // The basin descriptor records the actual carved floor, so its dry
   // shelf must be used rather than the old generator's pre-excavation
   // ground. Below it, check existing solid material when provided.
   if(z?.inner&&y<z.y)return 0;
   if(typeof get==='function'){
    const m=get(x,y);
    if(Number.isFinite(m)&&m>=0)return m;
    // A known ground top is sufficient for that one cell only, never
    // invent full buried columns outside a supplied raster.
    return y===z?.y?1:0;
   }
   return y===z?.y?1:0;
  }
  const soil=m=>m===1||m===2||m===3||m===MUD||m===GRAVEL||m===HUMUS||m===15;
  let columns=0,plants=0;
  for(let x=left;x<right;x++){
   const z=at(x);
   if(!z||!soil(raw(x,z.y,z)))continue;
   let painted=false;
   for(let d=0;d<z.thickness;d++){
    if(!soil(raw(x,z.y+d,z)))break;
    // Organic accumulation is a shallow horizon; deep wet sediment
    // remains actual mud. Beach gravel settles over native substrate.
    const material=z.type==='meadow'&&d>=2?MUD:z.material;
    if(z.y+d>=top&&z.y+d<bottom)painted=true;
    clip(x,z.y+d,material);
   }
   if(painted)columns++;
  }
  // Generate each whole plant before clipping. Every aerial component
  // stays above a real ground top and in its own permitted bank.
  function plant(x,z,shape,r,id){
   const s=owner.get(x);
   if(!s||!allow({left:x-r,right:x+r+1,buried:false}))return false;
   if(!soil(raw(x,z.y,z))||raw(x,z.y-1,z))return false;
   const cells=new Map();
   function put(px,py,m,t=0){
    const q=at(px);
    if(!q||owner.get(px)!==s||Math.abs(px-x)>r)return;
    if(py>=q.y||raw(px,py,q)>0)return;
    cells.set(px+','+py,{x:px,y:py,m,t:128|t});
   }
   function branch(ax,ay,bx,by,m,t=0,thick=0){
    const n=Math.max(1,Math.abs(ax-bx),Math.abs(ay-by));
    let ox=ax,oy=ay;
    for(let i=0;i<=n;i++){
     const px=Math.round(ax+(bx-ax)*i/n),py=Math.round(ay+(by-ay)*i/n);
     if(px!==ox&&py!==oy)put(px,oy,m,t);
     for(let dx=-thick;dx<=thick;dx++)put(px+dx,py,m,t);
     ox=px;oy=py;
    }
   }
   const rand=salt=>random(seed,id,salt);
   if(shape==='cattail'){
    // Seed heads rise above reed blades. Multiple stalk heights form a
    // dense emerging colony rather than spaced solitary decorations.
    for(const d of [-3,0,3]){
     const q=at(x+d);
     if(!q||owner.get(x+d)!==s||!soil(raw(x+d,q.y,q)))continue;
     const len=11+Math.floor(rand(3111+d)*6),root=q.y;
     for(let j=1;j<=len;j++)put(x+d,root-j,LEAF,2);
     for(let j=0;j<3;j++){
      put(x+d,root-len-j,LEAF,10);
      if(j===1)put(x+d+1,root-len-j,LEAF,10);
     }
     branch(x+d,root-1,x+d+Math.sign(d||1)*3,root-Math.floor(len*.66),LEAF,6);
     branch(x+d,root-2,x+d-Math.sign(d||1)*2,root-Math.floor(len*.51),LEAF,2);
    }
   }else if(shape==='sedge'){
    for(const d of [-3,-1,1,3]){
     const q=at(x+d);
     if(!q||owner.get(x+d)!==s||!soil(raw(x+d,q.y,q)))continue;
     const len=4+Math.floor(rand(3123+d)*6);
     branch(x+d,q.y-1,x+d+Math.sign(d)*2,q.y-len,LEAF,z.frost?7:2);
     branch(x+d,q.y-1,x+d-Math.sign(d),q.y-len-1,LEAF,6);
    }
   }else if(shape==='rush'){
    // Round leafless culms in a tight clump; brown lateral flower clusters.
    // Lower, flexible stems and upper dark seed structures differ from sedges.
    for(const d of [-2,-1,0,1,2]){
     const q=at(x+d);if(!q||owner.get(x+d)!==s||!soil(raw(x+d,q.y,q)))continue;
     const len=5+Math.floor(rand(3161+d)*6),
      tip=x+d+Math.sign(d),root=q.y;
     branch(x+d,root-1,tip,root-len,LEAF,6);
     const side=rand(3169+d)<.5?-1:1;
     put(tip,root-len+2,LEAF,10);put(tip+side,root-len+2,LEAF,10);
    }
   }else if(shape==='iris'){
    // Flared sword leaves and a flower stalk, not a recolored grass tuft.
    const f=z.y,h=8+Math.floor(rand(3171)*4);
    for(const d of [-1,1]){
     branch(x,f-1,x+d*3,f-h+3,LEAF,6);
     branch(x+d,f-2,x+d*2,f-h+2,LEAF,2);
    }
    branch(x,f-1,x,f-h,LEAF,6);
    const c=f-h;
    // Three erect/falling petals suggested by connected, lobed blossoms.
    put(x,c-2,LEAF,8);put(x,c-1,LEAF,8);
    for(const d of [-1,1]){
     put(x+d,c,LEAF,8);put(x+d*2,c,LEAF,8);
     put(x+d*2,c+1,LEAF,8);
    }
    put(x,c,LEAF,9);
   }else if(shape==='marigold'){
    // Rhizome colony: low rounded leaves beneath small golden flowers.
    for(const d of [-2,2]){
     const q=at(x+d);if(!q||owner.get(x+d)!==s||!soil(raw(x+d,q.y,q)))continue;
     const f=q.y,h=4+Math.floor(rand(3181+d)*2);
     branch(x+d,f-1,x+d,f-h,LEAF,1);
     for(const dx of [-1,1])for(let dy=1;dy<=2;dy++)put(x+d+dx,f-dy,LEAF,1);
     put(x+d,f-h,LEAF,9);put(x+d,f-h-1,LEAF,9);
     put(x+d-1,f-h,LEAF,9);put(x+d+1,f-h,LEAF,9);
    }
   }else if(shape==='alder'){
    // Mesic upper bank shrub form, rounded branching crown & dark cones.
    // Riparian alders are excluded from flooded bottoms and gravel bars.
    const f=z.y,h=22+Math.floor(rand(3191)*8);
    branch(x,f-1,x,f-h,WOOD,0,1);
    for(const d of [-1,0,1]){
     const tx=x+d*6,ty=f-h+(d?4:0);
     branch(x,f-12,tx,ty,WOOD,0);
     for(let dx=-4;dx<=4;dx++)for(let dy=-4;dy<=4;dy++)
      if(dx*dx+dy*dy<19+Math.floor(rand(3193+dx+dy*7+d*60)*5))
       put(tx+dx,ty+dy,LEAF,d?1:2);
     if(d){put(tx,ty+4,LEAF,10);put(tx,ty+5,LEAF,10);}
    }
    if(z.y>=top&&z.y<bottom&&soil(raw(x,z.y,z)))clip(x,z.y,WOOD,0);
   }else if(shape==='willow'){
    const f=z.y,h=18+Math.floor(rand(3131)*11),lean=Math.round((rand(3133)-.5)*5);
    branch(x,f-1,x+lean,f-h,WOOD,0,1);
    for(const d of [-1,1]){
     const tx=x+d*(5+Math.floor(rand(3135+d)*3)),ty=f-h+2+Math.floor(rand(3137+d)*4);
     branch(x,f-9,tx,ty,WOOD);
     for(let dx=-4;dx<=4;dx++){
      const hh=3+Math.floor(rand(3141+dx+d*5)*4);
      for(let dy=-2;dy<hh;dy++)if(Math.abs(dx)+Math.max(0,Math.abs(dy)-2)<6)
       put(tx+dx,ty+dy,LEAF,6);
     }
    }
    for(let dy=-4;dy<=3;dy++)for(let dx=-4;dx<=4;dx++)
     if(Math.abs(dx)+Math.abs(dy)<=6)put(x+lean+dx,f-h+dy,LEAF,1);
    // The stem is rooted in true humic or muddy soil. Root cells below
    // the surface keep solid collision; no above-ground pass flag.
    if(z.y>=top&&z.y<bottom&&soil(raw(x,z.y,z)))clip(x,z.y,WOOD,0);
   }else{
    // Low mats of moss with a humic base cling to accessible soil.
    for(let dx=-3;dx<=3;dx++){
     const q=at(x+dx);
     if(q&&owner.get(x+dx)===s&&soil(raw(x+dx,q.y,q))){
      put(x+dx,q.y-1,LEAF,1);
      if(rand(3151+dx)>.5)put(x+dx,q.y-2,LEAF,2);
     }
    }
   }
   // Most blades are connected by branch rasterization. Drop any cells
   // cut off by bank boundaries/cavity rules rather than rendering floaters.
   const reached=new Set(),queue=[];
   function mark(k){if(cells.has(k)&&!reached.has(k)){reached.add(k);queue.push(cells.get(k));}}
   for(const [k,p] of cells){
    const q=at(p.x);
    if(p.y===q?.y-1&&soil(raw(p.x,q.y,q)))mark(k);
   }
   for(let j=0;j<queue.length;j++){
    const {x:px,y:py}=queue[j];
    mark(px+1+','+py);mark(px-1+','+py);mark(px+','+(py+1));mark(px+','+(py-1));
   }
   let visible=false;
   for(const k of reached){
    const p=cells.get(k);
    if(p.x>=left&&p.x<right&&p.y>=top&&p.y<bottom)visible=true;
    clip(p.x,p.y,p.m,p.t);
   }
   return visible;
  }
  // Canonical candidate lattice with separate plant spacing. Wider wetland
  // patches rise from a common saturated margin, not independent x noise.
  const spacing=expanded?5:7;
  for(let k=Math.floor((left-14)/spacing);k<=Math.floor((right+14)/spacing);k++){
   const x=k*spacing+Math.floor(spacing/2)+Math.floor((random(seed,k,3201)-.5)*3),z=at(x);
   if(!z)continue;
   // Occasionally colonize stable, saturated dry shelves. Keep mobile
   // washed gravel, steeper banks and the actual flooded columns free.
   if(z.type==='gravel'){
    if(expanded&&!z.arid&&!z.frost&&z.inner&&z.d>2&&z.relief>=-1&&z.relief<=3&&
       Math.abs(surface(x-2)-surface(x+2))<=3&&random(seed,k,3221)<.44&&plant(x,z,'rush',4,k))plants++;
    continue;
   }
   const patch=noise(seed,x,24,3203),r=random(seed,k,3205);
   let form=null;
   const low=!z.frost&&z.type==='marsh';
   if(low&&z.wetness>.45&&r<.72+.22*patch)form=patch>.38?'cattail':'sedge';
   else if(z.type==='meadow'&&r<.65)form=patch>.42?'sedge':'moss';
   else if(z.type==='fringe'&&!z.arid&&r<.30)form='moss';
   else if(z.frost&&r<.42)form='sedge';
   if(expanded&&!z.arid&&!z.frost){
    const community=noise(seed,x,19,3223);
    if(z.type==='marsh'&&z.wetness>.45)
     form=patch>.72?'cattail':community<.37?'rush':community>.69?'iris':'sedge';
    else if(z.type==='meadow'&&r<.90)
     form=community<.32?'moss':community>.68?'iris':community>.43?'marigold':'sedge';
    else if(z.type==='fringe'&&r<.50&&z.wetness>.21)
     form=community>.51?'marigold':'moss';
   }
   if(form&&plant(x,z,form,form==='cattail'?7:5,k))plants++;
  }
  // Sparse riparian willows belong farther from the open-water edge; the
  // foreground stems and leaves use the same real plant physics as forests.
  for(let k=Math.floor((left-16)/31);k<=Math.floor((right+16)/31);k++){
   const x=k*31+15+Math.floor((random(seed,k,3211)-.5)*8),z=at(x);
   if(!z||z.frost||z.arid||z.type!=='meadow'||z.relief>8||random(seed,k,3213)>.58)continue;
   if(plant(x,z,expanded&&noise(seed,x,57,3225)>.52?'alder':'willow',13,k))plants++;
  }
  for(const {x,y,m,t} of pending.values())paint(x,y,m,t);
  return {columns,plants};
 }
 return Object.freeze({apply,shoreAt,shoreBounds});
});
