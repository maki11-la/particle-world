'use strict';
const assert=require('node:assert/strict'),F=require('../natural-forest');
const seed=42;
const surface=x=>112+Math.round(Math.sin(x/28)*3+Math.sin(x/67)*3);
const eco={climate:(_s,x)=>({temperature:.52+Math.sin(x/100)*.15,moisture:.62+Math.sin(x/73)*.17})};
const read=(x,y)=>y<surface(x)?0:y<surface(x)+15?1:2;
function raster(left,top,w,h,zone,allow=()=>true){
  const m=new Uint8Array(w*h),t=new Uint8Array(w*h);
  const d=F.apply({seed,left,top,w,h,eco,surface,zone,allow,read,paint(x,y,k,q){
    assert.ok(x>=left&&x<left+w&&y>=top&&y<top+h,'clip native cells');
    const i=x-left+(y-top)*w;m[i]=k;t[i]=q;
  }});return {d,m,t,left,top,w,h};
}
const forest=()=>({name:'forest'});
const full=raster(-1800,-10,3600,160,forest);
const trees=full.d.filter(d=>d.type==='broadleaf'||d.type==='conifer');
assert(trees.length>=45,'a continuous forest stand, not rare lone trees');
assert(trees.every(t=>t.height>=32&&t.height<=100&&t.wood>30&&t.leaf>30),'reasonable mature rooted tree heights and branch cells');
assert(new Set(trees.map(t=>t.height)).size>=10,'tree size variation');
assert(full.d.some(d=>d.type==='fern')&&full.d.some(d=>d.type==='fallen-log')&&full.d.some(d=>d.type==='moss-mat'));
const {m,t}=full;
let wood=0,leaf=0,humus=0,pass=0,roots=0;
for(let i=0;i<m.length;i++){
  const x=full.left+i%full.w,y=full.top+Math.floor(i/full.w);
  if(m[i]===4)wood++;if(m[i]===5)leaf++;if(m[i]===14)humus++;
  if(m[i]===4||m[i]===5){
    if(y<surface(x)){assert(t[i]&128);pass++;}
    else{assert.equal(m[i],4);assert.equal(t[i]&128,0);assert(read(x,y));roots++;}
  }
}
assert(humus>=1300&&wood>1500&&leaf>7000&&roots>100&&pass>10000);
let matched=0;
for(const [left,w] of [[-1777,310],[-1299,520],[-311,412],[47,260],[903,193],[1450,310]]){
  const r=raster(left,-6,w,154,forest);
  for(let y=r.top;y<r.top+r.h;y++)for(let x=left;x<left+w;x++){
    const i=x-left+(y-r.top)*w,j=x-full.left+(y-full.top)*full.w;
    assert.equal(r.m[i],m[j],`forest material seam ${x},${y}`);
    assert.equal(r.t[i],t[j],`forest tint seam ${x},${y}`);
    matched++;
  }
}
const names=['forest','boreal','grassland','desert','tundra','wetland'];
const zones=Object.fromEntries(names.map(z=>{
  const r=raster(-1800,-10,3600,160,()=>({name:z}));
  const n=r.d.filter(d=>d.type==='broadleaf'||d.type==='conifer').length;
  if(z==='boreal')assert(r.d.filter(d=>d.type==='conifer').length>=35);
  if(z==='desert'||z==='tundra')assert.equal(n,0);
  if(z==='tundra')assert(r.d.every(d=>d.height<=3));
  if(z==='desert')assert(r.d.length<100);
  return [z,{trees:n,forms:r.d.length,leaf:r.m.filter(v=>v===5).length}];
}));
assert(zones.forest.leaf>zones.grassland.leaf*2&&zones.grassland.forms>zones.desert.forms*2);
const protectedZone=d=>d.right<=-100||d.left>=100;
const blocked=raster(-300,-10,600,160,forest,protectedZone);
for(let i=0;i<blocked.m.length;i++){const x=blocked.left+i%blocked.w;if(x>=-100&&x<100)assert.equal(blocked.m[i],0,'protected wetland/volcano/home remains empty of forest writes');}
// Actual carved ground is authoritative: no mature tree or root spanning a hole.
const holes=(x,y)=>y>=surface(x)&&y<surface(x)+12?0:read(x,y);
const writes=[];
const carved=F.apply({seed,left:-500,top:0,w:1000,h:140,eco,surface,zone:forest,read:holes,paint:(...q)=>writes.push(q)});
assert.equal(carved.length,0);assert.equal(writes.length,0);
console.log('PASS reference-grounded forest stands/soil, native connected materials, climate forms, protection & seams',{mature:trees.length,minHeight:Math.min(...trees.map(p=>p.height)),maxHeight:Math.max(...trees.map(p=>p.height)),wood,leaf,roots,humus,pass,matched,zones});
