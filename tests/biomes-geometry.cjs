const assert=require('node:assert/strict'),C=require('../world-city'),E=require('../world-ecology'),W=require('../world-stream');
function raster(seed,left,top,w,h,g=7){
 const a=new Uint8Array(w*h),tints=new Uint8Array(w*h);C.fillTerrain(seed,left,top,w,h,E,a,w,0,g);
 const sites=(g===7?C.biomes:C.breach).landscape(seed,left,top,w,h,E,(x,y,m,tint=0)=>{const i=(y-top)*w+x-left;a[i]=m;tints[i]=(m===4||m===5)?tint:0});
 return {a,sites,tints};
}
let compared=0,water=0,lava=0,moss=0,vines=0,longVines=0,wallMoss=0,capFungi=0,thickRoots=0;const surfaceForms={},tintCounts={};
for(const seed of [1,42,456,777,999]){
 const left=-4000,top=40,w=9000,h=730,{a,sites,tints}=raster(seed,left,top,w,h);
 for(let i=0;i<tints.length;i++)if(tints[i]){assert.ok([4,5].includes(a[i])&&(tints[i]&128));const style=tints[i]&127;if(style){assert.equal(a[i],5);tintCounts[style]=(tintCounts[style]||0)+1;}}
 const pools=sites.filter(p=>p.pool&&p.x>=left&&p.x<left+w&&p.f>=top&&p.f<top+h);
 // Observe the actual accepted plant footprints (after substrate,
 // shape and connectivity checks), not merely random type candidates.
 W.landscapeNatural(seed,-6500,-40,13000,220,E,()=>{},false,7,p=>{
   if(p.type)surfaceForms[p.type]=(surfaceForms[p.type]||0)+1;return true;
 });
 // Underground leaf clusters actually sit on the native terrain; stems
 // form orthogonally anchored hanging chains, rather than floating sprites.
 for(let y=155;y<h-2;y++)for(let x=2;x<w-2;x++){
  const i=y*w+x,m=a[i];if(m===5&&[1,2,3,6,11].includes(a[i+w]))moss++;
  if(m===4&&[1,2,6].includes(a[i-w])&&a[i+w]===4&&a[i+2*w]===4){
   vines++;
   let px=x,depth=0;
   for(let dy=1;dy<=32&&y+dy<h;dy++){
    const j=(y+dy)*w+px;
    if(a[j]!==4){if(a[j-1]===4)px--;else if(a[j+1]===4)px++;else break;}
    depth++;
   }
   if(depth>=16)longVines++;
  }
  if(m===5&&[1,2,6].some(v=>a[i-1]===v||a[i+1]===v)&&a[i+w]===0)wallMoss++;
  if(m===4&&y>10&&x>4&&x<w-4&&[1,2,6].includes(a[i+w])){
   let k=1;while(k<=7&&a[i-k*w]===4)k++;const j=i-k*w;
   if(k>=3&&k<=6&&a[j]===5&&a[j-2]===5&&a[j-1]===5&&a[j+1]===5&&a[j+2]===5)capFungi++;
  }
  if(m===4&&a[i+1]===4&&a[i+w]===4&&a[i+w+1]===4&&[1,2,6].includes(a[i-w]))thickRoots++;
 }
 water+=pools.filter(p=>p.kind==='water').length;lava+=pools.filter(p=>p.kind==='lava').length;
 for(const p of pools){
  assert.ok(p.stock>0&&p.stock<=(p.kind==='water'?1200:384));
  const c=E.climate(seed,p.x,p.f);
  if(p.kind==='lava'){
   assert.ok(p.f>260&&c.geothermal>=.60);
   for(let y=Math.max(top,p.f-50);y<Math.min(top+h,p.f+50);y++)for(let x=Math.max(left,p.x-64);x<Math.min(left+w,p.x+64);x++)assert.notEqual(a[(y-top)*w+x-left],11,'no generated ice by volcanic basin');
  }
  if(p.kind==='water'&&p.buried){
   for(let yy=p.f;yy<=p.f+p.depth;yy++)for(let xx=p.leftBank;xx<=p.rightBank;xx++)
    if(yy>=top&&yy<top+h&&xx>=left&&xx<left+w)assert.ok(![4,5].includes(a[(yy-top)*w+xx-left]),'vegetation leaves underground liquid volume clear');
  }
  if(p.kind==='water')assert.ok(c.moisture>.34&&c.temperature>.26&&p.depth>=(p.buried?5:25));
 }
 for(const [x,y] of [[-1000,70],[-1000,380],[1900,35],[2500,160],[3500,500],[1990,530],[-2840,610],[-980,620],...pools.slice(0,3).map(p=>[p.x-120,p.y-55])]){
  const sw=310,sh=144,{a:b,tints:miniTints}=raster(seed,x,y,sw,sh);
  for(let v=0;v<sh;v++)for(let u=0;u<sw;u++){
   if(y+v<top||y+v>=top+h||x+u<left||x+u>=left+w)continue;
   const actual=b[v*sw+u],want=a[(y+v-top)*w+x+u-left];
   assert.equal(miniTints[v*sw+u],tints[(y+v-top)*w+x+u-left],'organic tint seam');assert.equal(actual,want,`seam seed=${seed} at ${x+u},${y+v}`);compared++;
  }
 }
 console.log(seed,'pools',pools.map(p=>[p.kind,p.x,p.y,p.stock]));
}
assert.ok(water>5&&lava>2);
assert.ok(moss>=50000&&vines>=2000,'lush colonies measurably exceed previous 6304 moss / 338 vines');
assert.ok(longVines>=1000&&wallMoss>=2500,'long rooted vines and sidewall moss');
assert.ok(capFungi>=80&&thickRoots>=120,'rooted fungi caps and exposed thick roots');
for(const t of ['tree','sapling','fern','sedge','grass','shrub','reed','berry','meadow','cactus'])assert.ok(surfaceForms[t]>10,'actual accepted '+t);
for(const t of [1,2,3,4,5,6,7,8,9])assert.ok(tintCounts[t]>0,'real organic material tinted '+t);
console.log('PASS plant forms',surfaceForms,'cap fungi',capFungi,'thick roots',thickRoots,'tints',tintCounts);
console.log('PASS overlap cells',compared,'water',water,'lava',lava,'moss cells',moss,'anchored vines',vines,'long vines',longVines,'wall moss',wallMoss);
