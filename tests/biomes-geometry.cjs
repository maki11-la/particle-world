const assert=require('node:assert/strict'),C=require('../world-city'),E=require('../world-ecology'),W=require('../world-stream');
function raster(seed,left,top,w,h,g=7){
 const a=new Uint8Array(w*h);C.fillTerrain(seed,left,top,w,h,E,a,w,0,g);
 const sites=(g===7?C.biomes:C.breach).landscape(seed,left,top,w,h,E,(x,y,m)=>a[(y-top)*w+x-left]=m);
 return {a,sites};
}
let compared=0,water=0,lava=0,moss=0,vines=0;
for(const seed of [1,42,456,777,999]){
 const left=-4000,top=40,w=9000,h=730,{a,sites}=raster(seed,left,top,w,h);
 const pools=sites.filter(p=>p.pool);
 // Underground leaf clusters actually sit on the native terrain; stems
 // form orthogonally anchored hanging chains, rather than floating sprites.
 for(let y=155;y<h-2;y++)for(let x=2;x<w-2;x++){
  const i=y*w+x,m=a[i];if(m===5&&[1,2,3,6,11].includes(a[i+w]))moss++;
  if(m===4&&[1,2,3,6,11].includes(a[i-w])&&a[i+w]===4&&a[i+2*w]===4)vines++;
 }
 water+=pools.filter(p=>p.kind==='water').length;lava+=pools.filter(p=>p.kind==='lava').length;
 for(const p of pools){
  assert.ok(p.stock>0&&p.stock<=384);
  const c=E.climate(seed,p.x,p.f);
  if(p.kind==='lava'){
   assert.ok(p.f>260&&c.geothermal>=.60);
   for(let y=Math.max(top,p.f-50);y<Math.min(top+h,p.f+50);y++)for(let x=Math.max(left,p.x-64);x<Math.min(left+w,p.x+64);x++)assert.notEqual(a[(y-top)*w+x-left],11,'no generated ice by volcanic basin');
  }
  if(p.kind==='water')assert.ok(c.moisture>.34&&c.temperature>.26&&p.depth>=25);
 }
 for(const [x,y] of [[-1000,70],[-1000,380],[1900,35],[2500,160],[3500,500],...pools.slice(0,3).map(p=>[p.x-120,p.y-55])]){
  const sw=310,sh=144,{a:b}=raster(seed,x,y,sw,sh);
  for(let v=0;v<sh;v++)for(let u=0;u<sw;u++){
   if(y+v<top||y+v>=top+h)continue;
   const actual=b[v*sw+u],want=a[(y+v-top)*w+x+u-left];
   assert.equal(actual,want,`seam seed=${seed} at ${x+u},${y+v}`);compared++;
  }
 }
 console.log(seed,'pools',pools.map(p=>[p.kind,p.x,p.y,p.stock]));
}
assert.ok(water>5&&lava>2&&moss>30&&vines>10);
console.log('PASS overlap cells',compared,'water',water,'lava',lava,'moss cells',moss,'anchored vines',vines);
