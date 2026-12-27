const assert=require('node:assert/strict'),C=require('../world-city'),E=require('../world-ecology'),W=require('../world-stream');
function raster(seed,left,top,w,h,g=11){const m=new Uint8Array(w*h),t=new Uint8Array(w*h);C.fillTerrain(seed,left,top,w,h,E,m,w,0,g);const sites=(g===11?C.mega:C.nature).landscape(seed,left,top,w,h,E,(x,y,k,q=0)=>{const i=x-left+(y-top)*w;m[i]=k;t[i]=q});return {m,t,sites,left,top,w,h};}
const at=(r,x,y)=>Math.floor(x)-r.left+(Math.floor(y)-r.top)*r.w;
let counts={acid:0,oil:0,lava:0},stock=0,matched=0,minLava=Infinity,maxLava=0;
for(const seed of [42,999,456]){
 const r=raster(seed,-10000,0,20000,236),legacy=raster(seed,-10000,0,20000,236,9);
 assert.ok(!r.sites.some(p=>p.ruin||['acid','oil'].includes(p.kind)&&!p.pool),'wild excludes old resource tanks');
 for(const p of legacy.sites.filter(p=>p.kind==='water'&&p.pool&&!p.buried&&!p.marsh&&p.leftBank>=r.left+200&&p.rightBank<r.left+r.w-200))assert.deepEqual(r.sites.find(q=>q.id===p.id),p,'original fresh lake retained');
 const pools=r.sites.filter(p=>(p.crater||p.naturalSeep)&&p.leftBank>=r.left+200&&p.rightBank<r.left+r.w-200);
 for(const p of pools){
  counts[p.kind]++;stock+=p.stock;
  assert.equal(W.waterPoolPoints(p),p.stock);
  W.waterPoolPoints(p,(x,y)=>assert.equal(r.m[at(r,x,y)],0,'initial fluid occupies genuine open terrain'));
  for(let x=p.leftBank;x<=p.rightBank;x++)assert.ok(r.m[at(r,x,p.bed[x-p.leftBank])]>0,'supported bed');
  if(p.kind==='lava'){minLava=Math.min(minLava,p.rightBank-p.leftBank);maxLava=Math.max(maxLava,p.rightBank-p.leftBank);assert.ok(p.rightBank-p.leftBank>=105&&p.stock>=600);}
  if(p.kind==='acid'){assert.ok(p.stock>400);let mineral=0;for(let x=p.regionLeft;x<=p.regionRight;x++){for(let y=0;y<r.h;y++){const i=at(r,x,y);if(r.t[i]>=20&&r.t[i]<=22){assert.equal(r.m[i],13);mineral++;}if(y<=p.f+p.depth+6)assert.ok(!(r.t[i]&128),'no native foliage inside altered shore');}}assert.ok(mineral>p.rightBank-p.leftBank);for(let x=p.leftBank;x<=p.rightBank;x++)assert.equal(r.m[at(r,x,p.bed[x-p.leftBank])],13,'inert natural basin bed');}
  if(p.kind==='oil')assert.ok(p.stock>60);
  const local=raster(seed,p.x-67,30,145,195);
  assert.deepEqual(local.sites.find(q=>q.id===p.id),p,'pool descriptor seam');
  for(let y=30;y<225;y++)for(let x=p.x-67;x<p.x+78;x++){
    assert.equal(local.m[at(local,x,y)],r.m[at(r,x,y)],`material parity ${seed}/${p.kind}/${x},${y}`);
    assert.equal(local.t[at(local,x,y)],r.t[at(r,x,y)],'tint parity');matched++;
  }
 }
}
assert.ok(counts.acid>5&&counts.oil>5&&counts.lava>5&&maxLava>=450);
console.log('PASS wild actual natural pools, canonical freshwater, exact seam raster',{counts,stock,matched,minLava,maxLava});
