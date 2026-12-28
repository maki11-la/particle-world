'use strict';
const assert=require('node:assert/strict'),C=require('../world-city'),E=require('../world-ecology'),W=require('../world-stream');
function raster(seed,left,top,w,h,g=16){
 const a=new Uint8Array(w*h),t=new Uint8Array(w*h);
 C.fillTerrain(seed,left,top,w,h,E,a,w,0,g);
 const native=a.slice();
 const sites=(g===16?C.bedrock:C.reservoirs).landscape(seed,left,top,w,h,E,(x,y,m,q=0)=>{const i=x-left+(y-top)*w;a[i]=m;t[i]=q});
 const at=(x,y)=>x-left+(y-top)*w;
 return {a,t,native,sites,at,contains:(x,y)=>x>=left&&x<left+w&&y>=top&&y<top+h};
}
let count=0,columns=0,thin15=0,seams=0,stock=0,oldStock=0,oldCount=0;
const kinds={water:0,lava:0,acid:0,oil:0};
function check(seed,left,top,w,h,deep){
 const r=raster(seed,left,top,w,h),old=raster(seed,left,top,w,h,15);
 const wholly=p=>p.pool&&p.bed&&p.leftBank>=left+32&&p.rightBank<left+w-32&&p.f>=top&&p.f+p.depth+16<top+h;
 const pools=r.sites.filter(wholly);
 const prior=old.sites.filter(wholly);
 for(const p of prior){
  oldCount++;oldStock+=p.stock;
  for(let i=0;i<p.bed.length;i++){
   if(p.bed[i]<=p.f+1)continue;
   const x=p.leftBank+i,y=p.bed[i];
   let n=0;while(n<16&&old.a[old.at(x,y+n)]&&!(old.t[old.at(x,y+n)]&128))n++;
   if(n<12)thin15++;
  }
 }
 for(const p of pools){
  count++;kinds[p.kind]++;stock+=p.stock;
  assert.equal(W.waterPoolPoints(p),p.stock,'real liquid stock');
  W.waterPoolPoints(p,(x,y)=>{const i=r.at(Math.floor(x),Math.floor(y));assert.equal(r.a[i],0,`real liquid cavity: ${seed}/${p.id}`)});
  for(let i=0;i<p.bed.length;i++){
   if(p.bed[i]<=p.f+1)continue;
   const x=p.leftBank+i,y=p.bed[i];columns++;
   for(let d=0;d<16;d++){
    const k=r.at(x,y+d);
    assert.ok(r.a[k]&&!(r.t[k]&128),`solid floor at ${seed}/${p.id} (${x},${y+d}), ${d} below bed`);
    assert.ok(r.native[k],`native rock retained, not an artificial closure in cave air: ${seed}/${p.id}/${x},${y+d}`);
   }
  }
 }
 if(deep){
  for(const kind of ['water','lava','acid']){
   const p=pools.filter(p=>p.deepLake&&p.kind===kind).sort((a,b)=>b.depth-a.depth)[0];
   assert.ok(p&&p.depth>=30&&p.stock>=1300,`substantial ${kind} reservoir within 800 cells of ordinary spawn`);
   // Independently clipped windows agree at the waterline, bed and below it.
   for(const [dx,dy] of [[-45,-12],[7,p.depth-8]]){
    const l=p.x+dx,t=p.f+dy,q=raster(seed,l,t,140,80);
    if(q.sites.some(s=>s.id===p.id&&s.kind===p.kind))assert.deepEqual(q.sites.find(s=>s.id===p.id&&s.kind===p.kind),p);
    for(let y=t;y<t+80;y++)for(let x=l;x<l+140;x++)if(r.contains(x,y)){
     const i=q.at(x,y),j=r.at(x,y);
     assert.equal(q.a[i],r.a[j],`material seam ${seed}/${kind}/${x},${y}`);
     assert.equal(q.t[i],r.t[j],`tint seam ${seed}/${kind}/${x},${y}`);seams++;
    }
   }
  }
 }
 // Ensure this stronger acceptance rule did not erase the majority of pools.
 assert.ok(pools.length>=Math.ceil(prior.length*.50),'at least half of the previously accepted descriptors remain');
 console.log('thick native floors',seed,{deep,old:prior.length,new:pools.length});
}
for(const seed of [2654435769,42,123,456,999]){
 const [x]=C.bedrock.start(seed);check(seed,x-800,0,1600,1100,true);
}
for(const seed of [42,456,777,2654435769])check(seed,-5500,0,10000,250,false);
// Retain a reachable seed-42 huge magma lake and exact full fluid.
const volcano=C.bedrock.landscape(42,3000,0,2000,236,E,()=>{}).find(p=>p.crater&&p.mega);
assert.ok(volcano&&volcano.bed.length>=400&&volcano.stock>=8000&&volcano.depth>=30);
// Normal player collision-box route through the natural world (not a lab).
for(const seed of [42,2654435769]){
 const [sx,sy]=C.bedrock.start(seed),left=sx-900,w=1800,h=950,r=raster(seed,left,0,w,h),stride=w+1;
 const sum=new Uint32Array((w+1)*(h+1));
 for(let y=0;y<h;y++){let row=0;for(let x=0;x<w;x++){const i=x+y*w;row+=r.a[i]&&!(r.t[i]&128)?1:0;sum[x+1+(y+1)*stride]=row+sum[x+1+y*stride]}}
 const clear=(x,y)=>x>=0&&x+7<w&&y>=0&&y+16<h&&sum[x+7+(y+16)*stride]-sum[x+(y+16)*stride]-sum[x+7+y*stride]+sum[x+y*stride]===0;
 assert.ok(clear(sx-left,sy));
 const q=new Int32Array(w*h),seen=new Uint8Array(w*h);let read=0,end=1;q[0]=sx-left+sy*w;seen[q[0]]=1;
 while(read<end){const k=q[read++],x=k%w,y=Math.floor(k/w);for(const [dx,dy] of [[0,1],[1,0],[-1,0],[0,-1]]){const nx=x+dx,ny=y+dy,i=nx+ny*w;if(clear(nx,ny)&&!seen[i]){seen[i]=1;q[end++]=i;}}}
 for(const kind of ['water','lava','acid']){
  const p=r.sites.filter(p=>p.deepLake&&p.kind===kind&&Math.abs(p.x-sx)<800&&p.f<800).find(p=>{
   for(let x=p.leftBank-16;x<p.rightBank+16;x++)for(let y=p.f-45;y<p.f-16;y++)if(seen[x-left+y*w])return true;return false;
  });assert.ok(p,'ordinary spawn retains player-sized route to '+kind);console.log('PASS connected to',seed,kind,p.x,p.f);
 }
}
assert.ok(thin15>0&&columns>10000&&Object.values(kinds).every(n=>n>0));
console.log('PASS gen16 minimum 16 native solid cells, no fake support, liquid cavities, historic comparison, canonical seams and connected exploration',{count,columns,thin15,oldCount,stock,oldStock,seams,kinds,volcano:{width:volcano.bed.length,stock:volcano.stock,depth:volcano.depth}});
