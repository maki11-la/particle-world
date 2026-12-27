const assert=require('node:assert/strict');
const W=require('../world-stream'),E=require('../world-ecology'),C=require('../world-city');
// Same samples as the pre-facies generation 7 baseline in 22b89af.
// Every bounded window must retain all original solid/air occupancy;
const oldStone=[38,79,92,92,92,92,92],ys=[110,180,300,440,600,800,1000];
let total=0,wetDominant=0,rockDominant=0,sandy=0;
for(let n=0;n<ys.length;n++){
 const y=ys[n],counts={};let solid=0;
 for(const seed of [1,42,456,777,999])for(const x of [-3500,-1300,1500,3200]){
  const w=620,h=90,a=new Uint8Array(w*h),b=new Uint8Array(w*h),windowCounts={};
  W.fillNaturalTerrain(seed,x,y,w,h,E,a,w,0,7);
  W.fillNaturalTerrain(seed,x,y,w,h,E,b,w,0,3);
  for(let i=0;i<a.length;i++){
   assert.equal(!!a[i],!!b[i],'geology must not alter cave network');
   if(a[i]){counts[a[i]]=(counts[a[i]]||0)+1;windowCounts[a[i]]=(windowCounts[a[i]]||0)+1;solid++}
  }
  const k=Object.values(windowCounts).reduce((a,b)=>a+b,0);
  if((windowCounts[1]||0)/k>.65)wetDominant++;
  if((windowCounts[2]||0)/k>.65)rockDominant++;
  if((windowCounts[3]||0)/k>.16)sandy++;
  total+=a.length;
 }
 const p=Object.fromEntries(Object.entries(counts).map(([m,v])=>[m,Math.round(100*v/solid)]));
 console.log('depth y',y,'old stone%',oldStone[n],'new materials%',p);
 if(y>=180)assert.ok(p[2]<55&&p[2]<oldStone[n]-20,'actual stone ratio reduced');
 assert.ok(p[2]>=20&&p[1]>=30,'neither uniform soil nor uniform rock');
}
assert.ok(wetDominant>10&&rockDominant>5&&sandy>4,'regional variation, not blanket substitution');
for(const seed of [1,42,456,777,999]){
 const x=1240,w=1550,f=C.biomes.textureFloors(seed,x,w);
 for(const b of C.breach.descriptors(seed,x,x+w))for(let i=Math.max(x,b.x);i<Math.min(x+w,b.x+b.w);i++)assert.ok(f[i-x]>=b.floor+2,'actual wall retains masonry');
}
console.log('PASS facies occupancy cells',total,'clay-rich windows',wetDominant,'rock-rich',rockDominant,'sand-rich',sandy);
