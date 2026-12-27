'use strict';
const assert=require('node:assert/strict'),Wet=require('../natural-wetlands'),W=require('../world-stream'),C=require('../world-city'),E=require('../world-ecology');
const site={x:-120,y:119,f:120,id:'test',kind:'water',pool:true,large:true,buried:false,leftBank:-195,rightBank:-45,depth:30};
site.bed=Array.from({length:151},(_,i)=>site.f+Math.max(0,Math.round(30*(1-Math.abs(i-75)/75)**2.1)));
const surface=x=>x<site.leftBank?115+Math.round(2*Math.sin(x*.045)):118-Math.round(Math.sin(x*.04)*2);
const ground=x=>x>=site.leftBank&&x<=site.rightBank?site.bed[x-site.leftBank]:surface(x);
const raw=(x,y)=>y>=ground(x)?1:0;
const zone=()=>({name:'forest',temperature:.66,moisture:.74});
function raster(seed,expanded,left=-260,top=64,w=280,h=114,allow=()=>true,sites=[site],z=zone){
 const a=new Uint8Array(w*h),t=new Uint8Array(w*h);
 for(let x=left;x<left+w;x++)for(let y=top;y<top+h;y++)a[x-left+(y-top)*w]=raw(x,y);
 const result=Wet.apply({seed,expanded,left,top,w,h,sites,surface,zone:z,allow,get:raw,paint:(x,y,m,tint)=>{const i=x-left+(y-top)*w;a[i]=m;t[i]=tint}});
 return {a,t,left,top,w,h,result,idx:(x,y)=>x-left+(y-top)*w};
}
function pass(r){
 const reached=new Set(),q=[];
 for(let y=r.top;y<r.top+r.h;y++)for(let x=r.left;x<r.left+r.w;x++){
  const n=r.idx(x,y);
  if(!(r.t[n]&128))continue;
  assert(r.a[n]===4||r.a[n]===5,'pass-through uses only native wood and leaf');
  assert(x<site.leftBank||x>site.rightBank||site.bed[x-site.leftBank]<=site.f+1,'no wet cell occlusion');
  assert(y<ground(x));
  if(y===ground(x)-1){reached.add(n);q.push(n);}
 }
 while(q.length){const n=q.pop(),j=n%r.w;for(const k of [j>0?n-1:-1,j<r.w-1?n+1:-1,n-r.w,n+r.w])
  if(k>=0&&k<r.a.length&&(r.t[k]&128)&&!reached.has(k)){reached.add(k);q.push(k);}}
 for(let i=0;i<r.a.length;i++)if(r.t[i]&128)assert(reached.has(i),'attached to real ground');
 return reached.size;
}
let old=0,newCount=0,seams=0,purple=0,gold=0,brown=0,oldPlantCount=0,newPlantCount=0;
for(const seed of [1,2,3,5,8,12,42,123,765,777,987,4294967295]){
 const a=raster(seed,false),none=raster(seed,undefined),b=raster(seed,true);
 assert.deepEqual(none.a,a.a);assert.deepEqual(none.t,a.t);
 old+=pass(a);newCount+=pass(b);
 oldPlantCount+=a.result.plants;newPlantCount+=b.result.plants;
 for(const t of b.t){if(t===136)purple++;if(t===137)gold++;if(t===138)brown++;}
 for(let x=site.leftBank;x<=site.rightBank;x++){
  if(ground(x)<=site.f+1)continue;
  for(let y=b.top;y<b.top+b.h;y++)assert.equal(b.a[b.idx(x,y)],raw(x,y),'retain actual liquid path and solid floor');
 }
 for(const dims of [[-225,83,88,82],[-133,85,110,81],[-88,72,108,102],[-241,111,103,59]]){
  const c=raster(seed,true,...dims);
  for(let y=c.top;y<c.top+c.h;y++)for(let x=c.left;x<c.left+c.w;x++){
   if(x<b.left||x>=b.left+b.w||y<b.top||y>=b.top+b.h)continue;
   assert.equal(c.a[c.idx(x,y)],b.a[b.idx(x,y)],'expanded shore geometry seam');
   assert.equal(c.t[c.idx(x,y)],b.t[b.idx(x,y)],'expanded shore tint seam');seams++;
  }
 }
}
assert(newPlantCount>oldPlantCount*1.08,'more distinct rooted colonies');
assert(purple>30&&gold>30&&brown>30,'physically painted flower and seedhead variety');
const blocked={left:-243,right:-207},mask=raster(12,true,-260,64,280,114,p=>p.right<=blocked.left||p.left>=blocked.right);
for(let x=blocked.left;x<blocked.right;x++)for(let y=64;y<178;y++)assert.equal(mask.a[mask.idx(x,y)],raw(x,y));
for(const z of [()=>({name:'desert',temperature:.85,moisture:.2}),()=>({name:'tundra',temperature:.15,moisture:.60})]){
 const r=raster(12,true,-260,64,280,114,()=>true,[site],z);
 assert(!r.t.includes(136)&&!r.t.includes(137),'temperate wet flowers not randomly placed in desert or tundra');
}
console.log('PASS opt-in: roots, old defaults, expanded plant morphology, climate, city boundaries, seams, zero water changes',{oldPlantCount,newPlantCount,old,newCount,purple,gold,brown,seams});

const l=-1450,u=0,width=800,height=250,grid=new Uint8Array(width*height),tints=new Uint8Array(grid.length);
C.fillTerrain(42,l,u,width,height,E,grid,width,0,8);
const actual=C.lakes.landscape(42,l,u,width,height,E,(x,y,m,t=0)=>{
 const k=x-l+(y-u)*width;grid[k]=m;tints[k]=t;
});
const before=grid.slice(),lake=actual.find(s=>s.kind==='water'&&s.x===-1107);
assert(lake&&lake.stock>1000);
const get=(x,y)=>x>=l&&x<l+width&&y>=u&&y<u+height?before[x-l+(y-u)*width]:-1;
const land=x=>W.naturalSurface(42,x);
const out=Wet.apply({seed:42,expanded:true,left:l,top:u,w:width,h:height,sites:actual,surface:land,
 zone:x=>({...E.climate(42,x,land(x)),name:'forest'}),get,paint:(x,y,m,t)=>{let k=x-l+(y-u)*width;grid[k]=m;tints[k]=t;}});
let drops=0;W.waterPoolPoints(lake,(x,y)=>{
 assert.equal(grid[Math.floor(x)-l+(Math.floor(y)-u)*width],0,'all liquid particles remain in basin');drops++;
});
assert.equal(drops,lake.stock);
for(const v of actual.filter(s=>s.crater))for(let x=Math.max(l,v.regionLeft);x<=Math.min(l+width-1,v.regionRight);x++)for(let y=u;y<u+height;y++)
 assert.equal(grid[x-l+(y-u)*width],before[x-l+(y-u)*width],'volcano untouched');
console.log('PASS actual seed42 lake retains all water and adjacent volcanic morphology',{...out,drops});
