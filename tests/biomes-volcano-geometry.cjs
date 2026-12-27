const assert=require('node:assert/strict'),C=require('../world-city'),E=require('../world-ecology'),W=require('../world-stream');
function raster(seed,left,top,w,h){
 const m=new Uint8Array(w*h),t=new Uint8Array(w*h);
 C.fillTerrain(seed,left,top,w,h,E,m,w,0,8);
 const sites=C.lakes.landscape(seed,left,top,w,h,E,(x,y,k,q=0)=>{const i=x-left+(y-top)*w;m[i]=k;t[i]=q});
 return {m,t,sites,left,top,w,h};
}
const at=(r,x,y)=>x>=r.left&&x<r.left+r.w&&y>=r.top&&y<r.top+r.h?x-r.left+(y-r.top)*r.w:-1;
const rock=(r,x,y)=>{const i=at(r,x,y);return r.m[i]===2&&r.t[i]>=16&&r.t[i]<=19};
let count=0,matched=0,basalt=0,minDepth=Infinity,maxDepth=0,minLavaWidth=Infinity,maxLavaWidth=0,minRegion=Infinity,maxRegion=0;
for(const seed of [1,42,456,777,999]){
 const left=-7000,top=0,w=15000,h=220;
 const full=raster(seed,left,top,w,h),pools=full.sites.filter(p=>p.crater&&p.regionLeft>=left+20&&p.regionRight<left+w-20);
 if(seed===42){assert.ok(pools.some(p=>p.x===-867),'reference volcano fixture preserved');assert.ok(full.sites.some(p=>p.x===-1107&&p.kind==='water'&&p.large),'adjacent large freshwater fixture preserved');}
 assert.ok(pools.length>=1,'every seed sample contains volcanic surface landscape');
 for(const p of pools){
  count++;assert.equal(p.kind,'lava');assert.equal(p.buried,false);
  assert.ok(p.craterRight-p.craterLeft>=135&&p.craterRight-p.craterLeft<=160);
  assert.ok(p.rightBank-p.leftBank>=75&&p.rightBank-p.leftBank<=100);
  assert.ok(p.stock>=500&&p.stock<=850);assert.equal(W.waterPoolPoints(p),p.stock);
  assert.ok(p.f-Math.max(p.rimLeftY,p.rimRightY)>=30,'actual deep pit, not a flat pond');
  assert.ok(p.regionRight-p.regionLeft>=260&&p.regionRight-p.regionLeft<=340);
  minDepth=Math.min(minDepth,p.f-Math.max(p.rimLeftY,p.rimRightY));maxDepth=Math.max(maxDepth,p.f-Math.min(p.rimLeftY,p.rimRightY));minLavaWidth=Math.min(minLavaWidth,p.rightBank-p.leftBank);maxLavaWidth=Math.max(maxLavaWidth,p.rightBank-p.leftBank);minRegion=Math.min(minRegion,p.regionRight-p.regionLeft);maxRegion=Math.max(maxRegion,p.regionRight-p.regionLeft);
  // Only real air occupies the pit and real basalt floor encloses every column.
  for(let x=p.leftBank;x<=p.rightBank;x++){
   const y=p.bed[x-p.leftBank];
   for(let yy=Math.min(p.rimLeftY,p.rimRightY)-3;yy<y;yy++)assert.equal(full.m[at(full,x,yy)],0,`real open crater ${seed} ${x},${yy}`);
   assert.ok(rock(full,x,y),'solid dark basalt supports the real lava');
  }
  let surfaceRock=0,surfaceCount=0,shelfCols=0,cliffCols=0;
  for(let x=p.regionLeft+5;x<=p.regionRight-5;x++){
   let y=0;while(y<h&&!full.m[at(full,x,y)])y++;
   if(y>=h)continue;
   assert.ok(!(full.t[at(full,x,y)]&128),'no green surface plant in volcanic district');
   surfaceCount++;if(rock(full,x,y))surfaceRock++;
   if(x>p.craterLeft&&x<p.leftBank||x>p.rightBank&&x<p.craterRight){
    let yy=0;while(yy<h&&!full.m[at(full,x+1,yy)])yy++;
    if(Math.abs(yy-y)<=1)shelfCols++;if(Math.abs(yy-y)>=5)cliffCols++;
   }
  }
  assert.ok(surfaceRock/surfaceCount>=.94,`continual dark host rock across entire district ${seed} ${p.x} ${surfaceRock}/${surfaceCount}`);assert.ok(shelfCols>=12&&cliffCols>=4,`former lava stand terraces AND real steep cliff segments ${seed} ${p.x} shelf=${shelfCols} cliff=${cliffCols}`);basalt+=surfaceRock;
  assert.ok(!full.sites.some(q=>q.kind==='water'&&!q.buried&&q.pool&&q.leftBank<=p.regionRight&&q.rightBank>=p.regionLeft),'no freshwater overlaps volcanic region');
  for(const [x,y,ww,hh] of [[p.craterLeft-30,40,100,155],[p.x-38,75,90,100],[p.regionRight-72,50,120,145]]){
   const local=raster(seed,x,y,ww,hh),desc=local.sites.find(q=>q.id===p.id&&q.crater);
   assert.deepEqual(desc,p,'crater descriptor is identical near clipped boundaries');
   for(let yy=y;yy<y+hh;yy++)for(let xx=x;xx<x+ww;xx++){
    const i=at(local,xx,yy),j=at(full,xx,yy);if(j<0)continue;
    assert.equal(local.m[i],full.m[j],`crater seam ${seed} ${xx},${yy}`);assert.equal(local.t[i],full.t[j],`lava flow tint seam ${seed} ${xx},${yy}`);matched++;
   }
  }
 }
 assert.ok(!C.biomes.landscape(seed,-7000,0,15000,220,E,()=>{}).some(p=>p.crater),'gen7 not changed');
}
assert.ok(count>=9&&matched>350000&&basalt>2600);
console.log('PASS real volcanic surface pit and flow beds',{count,matched,basalt,minDepth,maxDepth,minLavaWidth,maxLavaWidth,minRegion,maxRegion});
