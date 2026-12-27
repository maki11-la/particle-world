const assert=require('node:assert/strict'),C=require('../world-city'),E=require('../world-ecology'),W=require('../world-stream');
function raster(seed,left,top,w,h,g=8){
 const m=new Uint8Array(w*h),t=new Uint8Array(w*h);
 C.fillTerrain(seed,left,top,w,h,E,m,w,0,g);
 const sites=(g===8?C.lakes:C.biomes).landscape(seed,left,top,w,h,E,(x,y,k,q=0)=>{const i=x-left+(y-top)*w;m[i]=k;t[i]=q});
 return {m,t,sites,left,top,w,h};
}
const at=(r,x,y)=>x>=r.left&&x<r.left+r.w&&y>=r.top&&y<r.top+r.h?x-r.left+(y-r.top)*r.w:-1;
let large=0,small=0,lava=0,matched=0,basalt=0,oldLarge=0;
let minWidth=Infinity,maxWidth=0,minStock=Infinity,maxStock=0;
for(const seed of [1,42,456,777,999]){
 const full=raster(seed,-4000,40,9000,730);
 const old=C.biomes.landscape(seed,-4000,40,9000,730,E,()=>{});oldLarge+=old.filter(p=>p.large).length;
 const pools=full.sites.filter(p=>p.pool&&p.bed&&p.leftBank>=full.left+40&&p.rightBank<full.left+full.w-40&&p.f>=full.top+40&&p.f+p.depth<full.top+full.h-12);
 for(const p of pools){
  assert.equal(p.stock,W.waterPoolPoints(p),'stock exactly equals direct placement lattice');
  assert.equal(p.capacity,p.bed.reduce((sum,y)=>sum+Math.max(0,y-p.f),0));
  if(p.kind==='water'&&!p.buried){
   if(p.large){
    large++;
    assert.ok(p.bed.length>=145&&p.bed.length<=165&&p.depth>=27&&p.depth<=34);
    assert.ok(p.stock>=1300&&p.stock<=1800,'large lake has large real volume');
    const width=p.bed.filter(y=>y>p.f+1).length;
    assert.ok(width>=115,'continuous waterline occupies more than 7 player heights');
    minWidth=Math.min(minWidth,width);maxWidth=Math.max(maxWidth,width);minStock=Math.min(minStock,p.stock);maxStock=Math.max(maxStock,p.stock);
   }else small++;
  }
  if(p.kind==='lava'){
   lava++;
   assert.ok(p.crater?E.climate(seed,p.x,W.naturalSurface(seed,p.x)+20).geothermal>=.54:E.climate(seed,p.x,p.f).geothermal>=.60,'actual geothermal basin');
   let rock=0,solid=0;
   for(let y=p.f-20;y<=p.f+p.depth+6;y++)for(let x=p.leftBank-10;x<=p.rightBank+10;x++){
    const i=at(full,x,y);if(i<0)continue;
    assert.ok(!(full.t[i]&128),'no rooted vegetation in immediate hot zone');
    if(full.m[i]){solid++;if([2,6].includes(full.m[i]))rock++;if(full.m[i]===2&&[16,17,18,19].includes(full.t[i]))basalt++;}
   }
   assert.ok(solid&&rock/solid>=.95,'volcanic host is physical hard rock, not green/cold strata');
  }
  for(let i=0;i<p.bed.length;i++){
   const x=p.leftBank+i;
   for(let y=p.f;y<p.bed[i];y++)assert.equal(full.m[at(full,x,y)],0,'true liquid cavity, no overlapping solid');
   assert.ok(full.m[at(full,x,p.bed[i])]>0,'liquid rests on a solid native floor');
  }
  if(p.large){
   for(const [left,top,w,h] of [[p.leftBank-47,p.f-24,100,75],[p.x+5,p.f-10,108,75],[p.x-40,p.f+p.depth-1,80,52]]){
    const local=raster(seed,left,top,w,h);
    const desc=local.sites.find(x=>x.id===p.id&&x.kind===p.kind);
    if(p.rightBank>=left&&p.leftBank<left+w&&p.f+p.depth>=top&&p.f<top+h)assert.deepEqual(desc,p,'clipped basin descriptor is canonical');
    for(let y=top;y<top+h;y++)for(let x=left;x<left+w;x++){
     const j=at(full,x,y);if(j<0)continue;
     const i=at(local,x,y);assert.equal(local.m[i],full.m[j],`solid seam ${seed} ${x},${y}`);assert.equal(local.t[i],full.t[j],`tint seam ${seed} ${x},${y}`);matched++;
    }
   }
  }
 }
}
assert.equal(oldLarge,0,'generation 7 has no large lake geometry');
assert.ok(large>=12&&small>=5&&lava>=10&&basalt>1000);
console.log('PASS gen8 large lakes / volcanic terrain',{large,small,lava,matched,basalt,minWidth,maxWidth,minStock,maxStock});
