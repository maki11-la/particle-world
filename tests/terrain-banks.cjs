'use strict';
const assert=require('node:assert/strict');
global.window={};
require('../particle-physics.js');
const {createDepthBanks}=window.ParticlePhysics;
const width=32,height=16,top=8,last=24,n=width*height,base=top*width;
const raster=createDepthBanks(width,height,top,last);
const a=new Uint8Array(n),owners=new Int32Array(n);
function write(i,m,id){
 a[i]=m;owners[i]=id;
 raster.write(i,m,'material');raster.write(i,id,'owner');
}
function check(){
 for(let i=base;i<n;i++){
  assert.equal(raster.read(i,'material'),a[i],`material at ${i}`);
  assert.equal(raster.read(i,'owner'),owners[i],`owner at ${i}`);
 }
}
const at=(x,y)=>x+y*width;
for(let y=8;y<height;y++)for(let x=0;x<width;x++)write(at(x,y),2,0);
// Below the original floor: a real hole, not implicit stone. Boundary
// cells sharing a rigid owner keep the same signed 32-bit ID when retired.
write(at(last-1,9),6,250004);
write(at(last,9),4,250004);
write(at(last+1,9),0,0);
write(at(last+2,10),3,-1);
write(at(last+3,11),7,-2147483600);
const hot=raster.backing();
assert.equal(hot.bytes,5*n);
raster.update(false);
const parked=raster.backing();
assert.deepEqual(parked.banks.slice(-2).map(b=>b.resident),[false,false]);
assert.ok(parked.bytes<hot.bytes&&parked.indexBytes>0);
assert.equal(raster.includesOwner(-1),true);
check();
// Reading and equal writes must not allocate a dense backing.
raster.write(at(last,9),4,'material');raster.write(at(last,9),250004,'owner');
assert.deepEqual(raster.backing(),parked);
const snapshot=raster.snapshotOwners(),prior=owners.slice();
write(at(last,9),7,2147483000);
assert.equal(raster.backing().banks.at(-2).resident,false);
assert.equal(raster.backing().banks.at(-1).resident,true);
check();
for(let i=base;i<n;i++)assert.equal(snapshot(i),prior[i],`owner snapshot at ${i}`);
// Walk back near both banks. Repeat without reinitializing either bank.
raster.update(true);
assert.deepEqual(raster.backing().banks.slice(-2).map(b=>b.resident),[false,true]);
check();
raster.update(false);
assert.deepEqual(raster.backing().banks.slice(-2).map(b=>b.resident),[false,false]);
check();
// Distinct owner on every cell is incompressible. Keep its original
// backing instead of increasing memory under a highly fragmented load.
for(let y=top;y<height;y++)for(let x=last;x<width;x++)write(at(x,y),y%2+1,at(x,y)+1);
raster.update(false);
assert.equal(raster.backing().banks.at(-1).resident,true);
check();
for(const idx of [-1,base-1,n,base+.1,NaN])assert.equal(raster.read(idx,'material'),undefined);
console.log('PASS physical raster banks: lossless seam, signed identity, cold writes, stable owner snapshot, incompressible guard');
