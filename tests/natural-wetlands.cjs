'use strict';
const assert=require('node:assert/strict'),Wet=require('../natural-wetlands');
const site={x:-120,y:119,f:120,id:'test',kind:'water',pool:true,large:true,buried:false,leftBank:-195,rightBank:-45,depth:30};
site.bed=Array.from({length:151},(_,i)=>site.f+Math.max(0,Math.round(30*(1-Math.abs(i-75)/75)**2.1)));
site.capacity=site.bed.reduce((n,v)=>n+v-site.f,0);
const terrainX=x=>x<site.leftBank?115+Math.round(2*Math.sin(x*.045)):118-Math.round(Math.sin(x*.04)*2);
const surface=x=>terrainX(x),zone=()=>({name:'forest',temperature:.66,moisture:.74});
const ground=x=>x>=site.leftBank&&x<=site.rightBank?site.bed[x-site.leftBank]:surface(x);
const raw=(x,y)=>y>=ground(x)?1:0;
const sites=[site];
function raster(left,top,w,h,allow=()=>true,which=sites){
 const a=new Uint8Array(w*h),t=new Uint8Array(w*h);
 for(let x=left;x<left+w;x++)for(let y=top;y<top+h;y++)a[(x-left)+(y-top)*w]=raw(x,y);
 const result=Wet.apply({seed:12,left,top,w,h,sites:which,surface,zone,allow,get:raw,paint:(x,y,m,tint)=>{const i=x-left+(y-top)*w;a[i]=m;t[i]=tint}});
 return {a,t,left,top,w,h,result};
}
const r=raster(-260,64,280,114);
const i=(x,y)=>(x-r.left)+(y-r.top)*r.w;
const counts={};
for(const m of r.a)counts[m]=(counts[m]||0)+1;
assert(counts[12]>25,'saturated mud present');
assert(counts[13]>15,'washed gravel shoreline present');
assert(counts[14]>15,'organic meadow horizon present');
assert(counts[5]>50,'banks contain rooted native plants');
assert(r.t.some(n=>(n&127)===10),'distinct cattail seed head');
assert(r.result.columns>55);
assert(r.result.plants>5);
// Existing pre-filled fluid domain and its physical floor are protected.
for(let x=site.leftBank;x<=site.rightBank;x++){
 const bed=site.bed[x-site.leftBank];
 if(bed<=site.f+1)continue;
 for(let y=r.top;y<bed;y++)assert.equal(r.a[i(x,y)],0,'no water volume occlusion');
 assert.equal(r.a[i(x,bed)],1,'unchanged wet floor');
}
// Wetland flora is connected four-neighbour-wise to a real solid root;
// buried root/soil cannot acquire the pass-through bit.
const reached=new Set(),q=[];
for(let y=64;y<178;y++)for(let x=r.left;x<r.left+r.w;x++){
 const n=i(x,y);
 if(!(r.t[n]&128))continue;
 assert(x<site.leftBank||x>site.rightBank||site.bed[x-site.leftBank]<=site.f+1);
 assert(y<ground(x));
 if(y===ground(x)-1){reached.add(n);q.push(n);}
}
while(q.length){
 const n=q.pop(),j=n%r.w;
 for(const k of [j>0?n-1:-1,j<r.w-1?n+1:-1,n-r.w,n+r.w])
  if(k>=0&&k<r.a.length&&(r.t[k]&128)&&!reached.has(k)){reached.add(k);q.push(k);}
}
for(let n=0;n<r.t.length;n++)if(r.t[n]&128)assert(reached.has(n),'no floating plant fragments');
let seam=0;
for(const dims of [[-225,83,88,82],[-133,85,110,81],[-88,72,108,102],[-241,111,103,59]]){
 const c=raster(...dims);
 for(let y=c.top;y<c.top+c.h;y++)for(let x=c.left;x<c.left+c.w;x++){
  if(x<r.left||x>=r.left+r.w||y<r.top||y>=r.top+r.h)continue;
  const n=(x-c.left)+(y-c.top)*c.w;
  assert.equal(c.a[n],r.a[i(x,y)],'world-space shore seam');
  assert.equal(c.t[n],r.t[i(x,y)],'root tint seam');seam++;
 }
}
// Whole-plant exclusion protects manmade land; an intersecting volcanic
// region is never recolored as a wetland.
const block={left:-243,right:-210},mask=raster(-260,64,280,114,p=>p.right<=block.left||p.left>=block.right);
for(let x=block.left;x<block.right;x++)for(let y=64;y<178;y++)assert.equal(mask.a[i(x,y)],raw(x,y));
const lava={kind:'lava',crater:true,regionLeft:-40,regionRight:-5};
const shield=raster(-260,64,280,114,()=>true,[site,lava]);
for(let x=lava.regionLeft;x<=lava.regionRight;x++)for(let y=64;y<178;y++)assert.equal(shield.a[i(x,y)],raw(x,y));
console.log('PASS shore soil gradient, cattails, connected roots, water volume untouched, protected terrain and clipped seams',{...r.result,mud:counts[12],gravel:counts[13],humus:counts[14],plantCells:counts[5],seam});

// Actual existing gen8 basin and neighboring volcanic region: run against
// its material raster without changing the old basin descriptor or volume.
const W=require('../world-stream'),C=require('../world-city'),E=require('../world-ecology');
const l=-1450,u=0,width=800,height=250,grid=new Uint8Array(width*height),tints=new Uint8Array(grid.length);
C.fillTerrain(42,l,u,width,height,E,grid,width,0,8);
const actual=C.lakes.landscape(42,l,u,width,height,E,(x,y,m,t=0)=>{
 const k=x-l+(y-u)*width;grid[k]=m;tints[k]=t;
});
const original=grid.slice();
const realLake=actual.find(s=>s.kind==='water'&&s.x===-1107);
assert(realLake&&realLake.stock>1000,'real large lake fixture');
const baseGet=(x,y)=>x>=l&&x<l+width&&y>=u&&y<u+height?original[x-l+(y-u)*width]:-1;
const land=x=>W.naturalSurface(42,x);
const out=Wet.apply({seed:42,left:l,top:u,w:width,h:height,sites:actual,surface:land,
 zone:x=>({...E.climate(42,x,land(x)),name:'forest'}),get:baseGet,
 paint:(x,y,m,t)=>{let k=x-l+(y-u)*width;grid[k]=m;tints[k]=t;}});
let drops=0;
W.waterPoolPoints(realLake,(x,y)=>{
 assert.equal(grid[Math.floor(x)-l+(Math.floor(y)-u)*width],0,'all prefill particle positions remain free');
 drops++;
});
assert.equal(drops,realLake.stock);
assert(out.columns>55&&out.plants>=5);
let mud=0,gravel=0,humus=0,plant=0;
for(let i=0;i<grid.length;i++)if(grid[i]!==original[i]){
 if(grid[i]===12)mud++;if(grid[i]===13)gravel++;if(grid[i]===14)humus++;if(grid[i]===5)plant++;
}
assert(mud>100&&gravel>20&&humus>10&&plant>250);
console.log('PASS actual seed42 natural lake retains every particle, coastal habitats and neighboring volcano',{...out,drops,mud,gravel,humus,plant});
