/* Game-scale karst morphology, generated in native material coordinates.
 * NPS: soluble carbonate rock, groundwater and cave formation:
 * https://www.nps.gov/subjects/caves/solution-caves.htm
 * https://www.nps.gov/subjects/caves/karst-landscapes.htm
 * NPS: calcite dripstone shapes from dripping/seeping groundwater:
 * https://home.nps.gov/ozar/learn/education/speleothems.htm
 *
 * This is a terrain-generation approximation, not a geological time
 * simulation. The native connected cave is preserved. Pale limestone
 * is real material 15, detrital gravel 13; no painted collision proxies.
 */
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.NaturalKarst=api;
})(globalThis,function(){
  'use strict';
  const LIMESTONE=15,GRAVEL=13,MIN_CLEAR=24,MAX_READ_HALO=110;
  const mineral=m=>m===1||m===2||m===3||m===13||m===15;
  const finite=(n,f=0)=>Number.isFinite(n)?n:f;
  const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
  const free=()=>true;
  function hash(seed,x,y,salt){
    let h=seed^Math.imul(x,0x9e3779b1)^Math.imul(y,0x85ebca6b)^salt;
    h=Math.imul(h^(h>>>16),0x7feb352d);
    h=Math.imul(h^(h>>>15),0x846ca68b);
    return ((h^(h>>>16))>>>0)/4294967296;
  }
  function field(seed,x,y,sx,sy,salt){
    const ix=Math.floor(x/sx),iy=Math.floor(y/sy);
    let u=x/sx-ix,v=y/sy-iy;u=u*u*(3-2*u);v=v*v*(3-2*v);
    const row=j=>hash(seed,ix,j,salt)*(1-u)+hash(seed,ix+1,j,salt)*u;
    return row(iy)*(1-v)+row(iy+1)*v;
  }
  // Kilometer-like carbonate host-rock provinces at game scale;
  // individual mineral lenses are not chosen by each screen.
  function carbonate(seed,x,y){
    return .79*field(seed,x,y,730,440,2753)+.21*field(seed,x,y,270,210,2757);
  }
  function hazard(b,x,y,pad=0,rich=false) {
    if(rich&&b.pool&&x>=finite(b.leftBank,b.x)-pad&&x<=finite(b.rightBank,b.x)+pad&&
      y>=b.f-pad&&y<=b.f+finite(b.depth,0)+pad)return true;
    if(b.kind==='lava'||b.volcanic||b.crater){
      if(b.crater&&x>=b.regionLeft-pad&&x<=b.regionRight+pad&&y<=b.f+b.depth+72+pad)return true;
      const r=finite(b.heatRadius,65);
      return Math.abs(x-b.x)<=r+pad&&Math.abs(y-finite(b.f,b.y))<=r+pad;
    }
    if(b.pool&&b.kind==='water'){
      return x>=finite(b.leftBank,b.x)-pad&&x<=finite(b.rightBank,b.x)+pad&&
        y>=b.f-pad&&y<=b.f+finite(b.depth,0)+pad;
    }
    // Leave authored service/ruin footprints intact.
    return !b.pool&&Math.abs(x-b.x)<=30+pad&&Math.abs(y-finite(b.f,b.y))<=23+pad;
  }
  function wetNear(sites,x,y){
    return sites.some(b=>b.kind==='water'&&b.pool&&b.buried&&Math.abs(b.x-x)<80&&Math.abs(b.f-y)<54);
  }
  function acceptance(seed,n,eco,sites,zone,allow,rich=false){
    if(!Number.isFinite(n.x)||!Number.isFinite(n.y)||n.y<175||n.rx<(rich?24:29)||n.ry<(rich?22:24))return false;
    const radX=Math.min(64,Math.ceil(n.rx+13)),radY=Math.min(56,Math.ceil(n.ry+13));
    if(n.x+radX>=0&&n.x-radX<1240)return false;
    const cl=eco.climate(seed,n.x,n.y),wet=wetNear(sites,n.x,n.y);
    const z=zone?zone(n.x):null,zoneName=typeof z==='string'?z:z?.name;
    // Deep sheltered cave moisture is measured locally for the rich
    // generation, not rejected solely by the surface climate region.
    if(!rich&&(zoneName==='desert'||zoneName==='tundra')&&!wet)return false;
    if(finite(cl.geothermal)>.65||finite(cl.temperature,.5)<.24||finite(cl.moisture,.5)<(rich?(wet?.25:.32):(wet?.27:.43)))return false;
    // New generation checks the actual carbonate roof/floor at every
    // emitted column; a second unrelated province-noise threshold would
    // hide real limestone caves. Older worlds keep their historical gate.
    if(!rich&&carbonate(seed,n.x,n.y)<(wet?.36:.40))return false;
    if(sites.some(b=>(b.kind==='lava'||b.volcanic||b.crater)&&hazard(b,n.x,n.y,radX*.6)))return false;
    return allow({left:n.x-radX,right:n.x+radX+1,top:n.y-radY,bottom:n.y+radY+1,buried:true,type:'karst',x:n.x,f:n.y});
  }
  // Locate a real continuous air span through this chamber's center.
  // 1..3 solid cells beyond both ends ensure actual rooted deposits.
  function airSpan(read,x,y){
    if(read(x,y)!==0)return null;
    let t=y,b=y;
    while(y-t<47&&read(x,t-1)===0)t--;
    while(b-y<47&&read(x,b+1)===0)b++;
    if(!mineral(read(x,t-1))||!mineral(read(x,b+1))||read(x,t-2)<=0||read(x,b+2)<=0)return null;
    return {t,b,gap:b-t+1};
  }
  function aroundNode(seed,n,read,blocked,emit,window,depthAware,rich=false){
    const r=Math.min(64,Math.ceil(n.rx+13)),ry=Math.min(56,Math.ceil(n.ry+13));
    const y0=Math.max(n.y-ry,window.top),y1=Math.min(n.y+ry+1,window.bottom);
    const x0=Math.max(n.x-r,window.left),x1=Math.min(n.x+r+1,window.right);
    const counts={rock:0,gravel:0};
    // Native sedimentary horizons around the chamber: broad carbonate
    // bedding with rough lower boundaries, occasional thinner foreign
    // beds preserved. Never fill voids, cover ores, or erase a site.
    for(let x=x0;x<x1;x++){
      const qx=((x-n.x)/r)**2;
      if(qx>=1)continue;
      const dip=Math.round(4*(field(seed,x,n.y,180,240,2761)-.5));
      for(let y=y0;y<y1;y++){
        if(qx+((y-n.y)/ry)**2>1||blocked(x,y)||!mineral(read(x,y)))continue;
        if(depthAware&&read(x,y)!==LIMESTONE)continue;
        const seam=((y+dip)%23+23)%23;
        if(seam<2&&read(x,y)!==LIMESTONE)continue;
        emit(x,y,LIMESTONE);counts.rock++;
      }
      const span=airSpan(read,x,n.y);
      if(span&&span.b+1>=y0&&span.b+1<y1&&span.gap>=26&&
         Math.abs(x-n.x)>5&&field(seed,x,span.b,22,65,2767)>.46){
        // Gravel at the actual exposed cave floor. It remains solid
        // substrate until disturbed; no fictitious floating grains.
        const depth=1+Math.floor(field(seed,x,span.b,10,75,2773)*3);
        for(let y=span.b+1;y<=span.b+depth;y++)if(!blocked(x,y)&&mineral(read(x,y))&&(!rich||read(x,y)!==LIMESTONE)){
          emit(x,y,GRAVEL);counts.gravel++;
        }
      }
    }
    return counts;
  }
  function formations(seed,n,read,blocked,emit,others,window,depthAware,rich=false){
    const details=[];
    // Fixed canonical candidate spacing. Real local spans, not template
    // ellipses, set the attachment and length of each rock formation.
    const radius=Math.min(47,n.rx-7),spacing=rich?7:11;
    for(let k=Math.floor((n.x-radius)/spacing);k<=Math.floor((n.x+radius)/spacing);k++){
      const x=k*spacing+2+Math.floor(hash(seed,k,n.y,2783)*(rich?3:7));
      if(Math.abs(x-n.x)>radius||Math.abs(x-n.x)<5||x+5<window.left||x-5>=window.right)continue;
      const center=airSpan(read,x,n.y);if(!center||center.gap<MIN_CLEAR+5)continue;
      const roll=hash(seed,k,n.y,2791);
      if(roll<(rich?.07:.19))continue;
      for(const ceiling of [true,false]){
        if(ceiling?roll<(rich?.09:.25):hash(seed,k,n.y,2795)<(rich?.17:.36))continue;
        const maxLen=Math.min(ceiling?(rich?22:15):(rich?16:10),Math.floor((center.gap-MIN_CLEAR)/2),
          ceiling?n.y-11-center.t:center.b-(n.y+12));
        if(maxLen<3)continue;
        // Prefer long thin ceiling dripstone and rounded, wider floor mounds.
        // Occasional soda straws are narrow calcite tubes in silhouette.
        const slender=rich&&ceiling&&hash(seed,k,n.y,2813)<.29;
        const len=Math.min(maxLen,(rich?3:4)+Math.floor(hash(seed,k,n.y,ceiling?2797:2799)*(rich?(ceiling?21:15):(ceiling?12:8))));
        const half=rich?(ceiling?(slender?0:1+Math.floor(hash(seed,k,n.y,2801)*3)):1+Math.floor(hash(seed,k,n.y,2803)*4)):
          ceiling?1+Math.floor(hash(seed,k,n.y,2801)*2):2+Math.floor(hash(seed,k,n.y,2803)*2);
        const root=ceiling?center.t:center.b, cells=[];
        if(depthAware&&read(x,root+(ceiling?-1:1))!==LIMESTONE)continue;
        for(let d=-half;d<=half;d++){
          const xx=x+d,span=airSpan(read,xx,n.y);if(!span)continue;
          const at=ceiling?span.t:span.b;
          if(Math.abs(at-root)>2||rich&&(read(xx,at+(ceiling?-1:1))!==LIMESTONE||blocked(xx,at+(ceiling?-1:1))))continue;
          const shape=Math.max(1,Math.round(len*Math.pow(Math.max(0,1-Math.abs(d)/(half+1)),ceiling?1.5:.7)));
          const safeLen=Math.min(shape,Math.floor((span.gap-MIN_CLEAR)/2),
            ceiling?n.y-11-span.t:span.b-(n.y+12));
          if(safeLen<1)continue;
          for(let i=0;i<safeLen;i++){
            const y=at+(ceiling?i:-i);
            if(read(xx,y)!==0||blocked(xx,y)||others.some(q=>q!==n&&
              Math.abs(q.x-xx)<=q.rx+5&&Math.abs(q.y-y)<=13))break;
            cells.push([xx,y]);
          }
        }
        if(!cells.some(([xx,y])=>xx===x&&y===root))continue;
        // All emitted air cells are vertical prefixes attached to real
        // mineral roofs/floors. Central 24+ clearance survives even
        // when both upper and lower forms occupy the same column.
        for(const [xx,y] of cells)emit(xx,y,LIMESTONE);
        details.push({type:ceiling?'stalactite':'stalagmite',x,y:root,cells:cells.length,len,half,node:n.id||n.x+','+n.y});
      }
    }
    return details;
  }
  function apply({seed,left,top,w,h,eco,nodes,read,paint,sites=[],allow=free,zone=null,depthAware=false,richDripstone=false}){
    const right=left+w,bottom=top+h,window={left,top,right,bottom};
    if(!w||!h||bottom<170||typeof read!=='function'||typeof paint!=='function')return {chambers:[],formations:[],rock:0,gravel:0,rimstone:0};
    const emit=(x,y,m)=>{if(x>=left&&x<right&&y>=top&&y<bottom)paint(x,y,m,0)};
    const candidates=(nodes||[]).filter(n=>n.x+75>=left-70&&n.x-75<right+70&&n.y+65>=top-65&&n.y-65<bottom+65);
    // Deduplicate and order canonically. Competing nearby chamber
    // protrusions are assigned to one side only: no clipped-window
    // ordering or overlapping stalactite/stalagmite corridor closure.
    const uniq=new Map();
    for(const n of candidates)uniq.set(n.id??n.x+','+n.y,n);
    const all=[...uniq.values()].sort((a,b)=>a.x-b.x||a.y-b.y);
    const chosen=all.filter(n=>acceptance(seed,n,eco,sites,zone,allow,richDripstone));
    const priority=n=>hash(seed,n.x,n.y,2807);
    const out={chambers:[],formations:[],rock:0,gravel:0,rimstone:0};
    for(const n of chosen){
      if(n.x+65<left||n.x-65>=right||n.y+57<top||n.y-57>=bottom)continue;
      const blockers=sites.filter(b=>Math.abs(b.x-n.x)<245&&Math.abs(finite(b.f,b.y)-n.y)<245||
        richDripstone&&b.pool&&finite(b.leftBank,b.x)<n.x+70&&finite(b.rightBank,b.x)>=n.x-70&&finite(b.f,b.y)<n.y+65&&finite(b.f,b.y)+finite(b.depth)>=n.y-65);
      const blocked=(x,y)=>blockers.some(b=>hazard(b,x,y,b.pool?1:2,richDripstone));
      const c=aroundNode(seed,n,read,blocked,emit,window,depthAware,richDripstone);
      out.rock+=c.rock;out.gravel+=c.gravel;
      if(c.rock)out.chambers.push({id:n.id,x:n.x,y:n.y});
      const neighbor=chosen.some(q=>n!==q&&priority(q)<priority(n)&&
        Math.abs(q.x-n.x)<Math.min(47,n.rx-7)+Math.min(47,q.rx-7)+9&&Math.abs(q.y-n.y)<Math.min(47,n.ry)+Math.min(47,q.ry)+5);
      if(!neighbor||richDripstone)out.formations.push(...formations(seed,n,read,blocked,emit,all,window,depthAware,richDripstone));
    }
    // Rimstone is carbonate deposition on the actual flooded floor and
    // side rock. Never add solids to the fluid volume; no water is deleted
    // or dammed. Pale layered edges are attached to the existing basin.
    for(const s of sites){
      if(s.kind!=='water'||!s.pool||!s.buried||!Array.isArray(s.bed)||s.rightBank<s.leftBank||
        s.rightBank<left-3||s.leftBank>=right+3||s.f<top-42||s.f>=bottom+4)continue;
      if(sites.some(b=>(b.kind==='lava'||b.volcanic)&&hazard(b,s.x,s.f,12)))continue;
      if(carbonate(seed,s.x,s.f)<.34||finite(eco.climate(seed,s.x,s.f).moisture,.5)<.36)continue;
      if(!allow({left:s.leftBank-3,right:s.rightBank+4,top:s.f-3,bottom:s.f+s.depth+4,buried:true,type:'rimstone',x:s.x,f:s.f}))continue;
      for(let x=Math.max(left,s.leftBank);x<=Math.min(right-1,s.rightBank);x++){
        const bed=s.bed[x-s.leftBank];if(!Number.isFinite(bed))continue;
        const edge=x<s.leftBank+5||x>s.rightBank-5;
        for(let dy=0;dy<(edge?3:2);dy++){
          const y=bed+dy;
          if((depthAware?read(x,y)===LIMESTONE:mineral(read(x,y)))&&y>=top&&y<bottom){emit(x,y,LIMESTONE);out.rimstone++}
        }
      }
      for(const [x,sign] of [[s.leftBank,-1],[s.rightBank,1]])for(let d=1;d<=3;d++)
        for(let y=s.f-1;y<=s.f+Math.min(5,s.depth);y++)
          if((depthAware?read(x+sign*d,y)===LIMESTONE:mineral(read(x+sign*d,y)))&&x+sign*d>=left&&x+sign*d<right&&y>=top&&y<bottom){emit(x+sign*d,y,LIMESTONE);out.rimstone++}
    }
    return out;
  }
  return Object.freeze({apply,carbonate,MIN_CLEAR,MAX_READ_HALO,LIMESTONE,GRAVEL});
});
