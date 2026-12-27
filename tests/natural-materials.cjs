const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const E = require('../world-ecology');
const W = require('../world-stream');

// At the caller's generation-2 default, the exact same cave mask, surface and
// ecology/vegetation must remain unchanged; generation 3 changes only the
// underlying solid-material distribution.
function raster(seed, x, y, w, h, generation) {
  const out = new Uint8Array(w*h);
  W.fillNaturalTerrain(seed, x, y, w, h, E, out, w, 0, generation);
  return out;
}
const seeds = [0, 1, 42, 123, 456, 777, 0xffffffff];
const windows = [[-1800,80],[1240,80],[1800,260],[2200,500],[-3000,160],[-10000,3000]];
const old = new Uint32Array(12), current = new Uint32Array(12);
let coincident = 0, edges = 0, same = 0, total = 0;
for (const seed of seeds) for (const [x,y] of windows) {
  const w=620,h=180;
  const a=raster(seed,x,y,w,h,2),b=raster(seed,x,y,w,h,3);
  const c=raster(seed,x-155,y+32,w,h,3);
  for(let i=0;i<a.length;i++){
    const row=Math.floor(i/w),col=i%w;
    old[a[i]]++;current[b[i]]++;
    assert.equal(!a[i],!b[i],'carved passage/solid geometry must not change');
    if(row>=32&&col<w-155){
      assert.equal(b[i],c[(row-32)*w+col+155],'material overlap');
      coincident++;
    }
    if(b[i]&&col&&b[i-1]){edges++;same+=+(b[i]===b[i-1]);}
    if(b[i])total++;
  }
}
const fraction=(n,m)=>n[m]/(n.reduce((a,b)=>a+b,0)-n[0]);
assert.ok(fraction(old,2)>.85,'baseline predominantly stone');
assert.ok(fraction(current,2)>.3&&fraction(current,2)<.82,'preserve supporting stone while providing variety');
assert.ok(fraction(current,1)>.06&&fraction(current,3)>.07,'meaningful earth and sand');
assert.ok(fraction(current,6)>.02&&fraction(current,6)<.2,'iron is a minority resource');
assert.ok(fraction(current,11)>.001,'cold regions contain ice');
assert.ok(same/edges>.94,'cohesive material bed, not independent per-cell noise');
assert.equal(total,current.reduce((a,b)=>a+b,0)-current[0]);

// Weathered surface, unconsolidated deposits and competent bedrock are
// depth-dependent. Sample every fourth cell over many independent regions.
const depthBounds=[0,32,90,180,300,600,1000,3500];
const depthCounts=Array.from({length:depthBounds.length-1},()=>new Uint32Array(12));
for(const seed of seeds)for(let x=-6000;x<6000;x+=4){
 const f=W.naturalSurface(seed,x),col=E.naturalStrataColumn(seed,x,f);
 for(let k=0;k<depthCounts.length;k++)for(let d=depthBounds[k];d<depthBounds[k+1];d+=4){
   const m=col(f+d);depthCounts[k][m]++;
   if(m===11)assert.ok(d<100&&E.climate(seed,x,f).temperature<.29,'ice in cold shallow layers');
 }
}
const loose=n=>fraction(n,1)+fraction(n,3);
assert.ok(loose(depthCounts[0])>.70,'surface soil/sand cover');
assert.ok(loose(depthCounts[1])>.23,'weathering and sediment layers below surface');
assert.ok(loose(depthCounts[2])>.07&&loose(depthCounts[2])<.30,'local sediment basins');
assert.ok(loose(depthCounts[3])<loose(depthCounts[2])&&loose(depthCounts[4])<.02,'compaction with depth');
for(const n of depthCounts.slice(5)){
 assert.equal(n[1]+n[3]+n[11],0,'deep competent rock, not endless soft bands or ice');
 assert.ok(fraction(n,6)>.02&&fraction(n,6)<.15,'deep ore-bearing rock');
}
console.log('depth profile',depthCounts.map((n,k)=>({depth:depthBounds[k]+'–'+depthBounds[k+1],earth:fraction(n,1),sand:fraction(n,3),stone:fraction(n,2),iron:fraction(n,6),ice:fraction(n,11)})));

// Same column queried sequentially or in arbitrary row order must match.
for(const seed of seeds)for(let x=-1900;x<2300;x+=137){
 const f=W.naturalSurface(seed,x),col=E.naturalStrataColumn(seed,x,f);
 const expected=Array.from({length:251},(_,i)=>col(f+i));
 for(let i=250;i>=0;i--)assert.equal(col(f+i),expected[i]);
}
const legacyHash = crypto.createHash('sha256').update(raster(456,1240,100,620,180,2)).digest('hex');
assert.equal(legacyHash,'11fbddd06b5b2793651b5dba487ebf68bd1b567841d9f5d3ebdf4cf2a81f7ec5','generation 2 raster compatibility');
console.log('PASS natural-materials', {oldStone:fraction(old,2),stone:fraction(current,2),earth:fraction(current,1),sand:fraction(current,3),iron:fraction(current,6),ice:fraction(current,11),coincident,adjacentSame:same/edges,solidCells:total});
