const assert=require('node:assert/strict');
const C=require('../world-city'),W=require('../world-stream'),E=require('../world-ecology');
const {performance}=require('node:perf_hooks');
let compared=0,legacyIce=0,sandColumns=0,thickLenses=0,seedSand=0;
for(const seed of [0,1,42,123,456,777,991,0xffffffff,0x9e3779b9]){
 let localSand=0;
 for(const left of [-480,1150,2350]){
  const w=550,h=230,top=84,a=new Uint8Array(w*h),b=new Uint8Array(w*h),r=new Uint8Array(w*h);
  W.fillNaturalTerrain(seed,left,top,w,h,E,a,w,0,3);
  C.fillTerrain(seed,left,top,w,h,E,b,w,0);
  C.fillTerrain(seed,left+25,top+17,w-25,h-17,E,r,w-25,0);
  let prev;
  for(let i=0;i<w;i++){
   const x=left+i,f=W.naturalSurface(seed,x),col=E.urbanStrataColumn(seed,x,f);
   let rock=-1,sand=0,firstSand=-1,lastSand=-1;
   for(let d=0;d<140;d++){
    const m=col(f+d);
    assert.ok([1,2,3,6].includes(m),'ordinary urban strata is temperate soil, sediment or rock');
    if(d<20)assert.equal(m,1,'continuous cohesive cover beneath pavement');
    if(m===3){if(firstSand<0)firstSand=d;lastSand=d;sand++;}
    if(m===2||m===6){if(rock<0)rock=d;}
    if(rock>=0)assert.ok(m===2||m===6,'bedrock is continuous, not randomly interleaved');
   }
   assert.ok(rock>=30&&rock<80,'weathered cover over shallow rock');
   if(sand){assert.equal(lastSand-firstSand+1,sand,'single connected sediment layer');assert.ok(firstSand>=20&&lastSand<rock&&sand<=14);localSand++;sandColumns++;if(sand>=5)thickLenses++;}
   if(prev){assert.ok(Math.abs(prev.sand-sand)<=2,'sediment lens tapers rather than jumping');assert.ok(Math.abs(prev.rock-rock)<=3,'smooth rock boundary');if(sand&&prev.sand)assert.ok(Math.abs(prev.firstSand-firstSand)<=2,'continuous lens top');}prev={sand,rock,firstSand};
  }
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const i=y*w+x;assert.equal(!!b[i],!!a[i],'same carved cave/entrance geometry');
   if(a[i]===11)legacyIce++;
   assert.notEqual(b[i],11);
   if(x>=25&&y>=17)assert.equal(r[(y-17)*(w-25)+x-25],b[i],'exact overlapping rebase including geology');
   compared++;
  }
 }
 if(localSand)seedSand++;
}
assert.ok(legacyIce>100&&sandColumns>100&&thickLenses>30&&seedSand>=4);
console.log('PASS urban geology preserves cave cells and deterministic overlapping windows',{compared,legacyIce,sandColumns,thickLenses,seedSand});
// Interleave same windows with both material rules. This is generator cost
// only, not whole simulation FPS or mobile performance.
const times={3:[],4:[]},buf=new Uint8Array(760*268);
for(let i=0;i<42;i++)for(const gen of (i%2?[4,3]:[3,4])){const t=performance.now();W.fillNaturalTerrain(i,1240+i*31,0,760,268,E,buf,760,0,gen);if(i>=6)times[gen].push(performance.now()-t);}
const summary=v=>{v.sort((a,b)=>a-b);return {median:+v[Math.floor(v.length/2)].toFixed(2),p95:+v[Math.ceil(v.length*.95)-1].toFixed(2)}};
console.log('PC raster time milliseconds (no FPS claim)',{natural:summary(times[3]),urban:summary(times[4])});
