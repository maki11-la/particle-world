'use strict';
const assert=require('node:assert/strict'),crypto=require('node:crypto');
const C=require('../world-city'),E=require('../world-ecology');
// Frozen from merged v2.0.13 (2a281174), before cache changes. Covers
// cold/repeated/shifted windows, negative coordinates, previous gen12, and
// shallow/deep lake/vegetation generation (including full site records).
const fixtures=[
 [2654435769,-810,80,13,"8e3dffa34e73c0746b20e3d97258e439f4b28cb3ec76cf88ca4cdbdd2f57e157"],
 [2654435769,-500,80,13,"1b90a31e175c95c760db66c3d51d3bc3c59d3868e9b40837407a0d5403f1bd52"],
 [2654435769,-810,320,13,"a7bb372bd2f94b0ea746265832de52e1df22f45a640e9cff9ae5c02713856f41"],
 [2654435769,-810,336,13,"c3331a2f404f1b0b981f2e149115344fd8fab2d42e9e8332fc2feafe11489bbb"],
 [42,2350,560,13,"6589ce338b49b98ae7ce159f9276fd8107e295cfaa4048fb4a0e9ca9c2cf6e5d"],
 [42,2660,560,13,"a3a44c94c0546dbe146391ca1234dcd865b0f725e8be73f41c951067d21d1ceb"],
 [999,-1200,130,13,"6df66a372eef49126a3e8c9e2033108a5663352a85504f34f418f1f3b5474154"],
 [999,-890,130,13,"d026f567a655b5af5f7fd76c170a3d941421266108f58d3866f7a99f91dd228a"],
 [2654435769,-810,80,12,"be1aa5939160b28cd83e1ffa2d59f19eefb7678d86886296717a8d68b21402ba"],
 [42,2350,560,12,"7d35b6a6746cd38f0bbfaf0168b1b8757d55340097ca3823cfcd6799af0a29ad"]
];
function load(seed,L,T,g){
 const w=1240,h=164,a=new Uint8Array(w*h),t=new Uint8Array(w*h);
 C.fillTerrain(seed,L,T,w,h,E,a,w,0,g);
 const sites=(g===13?C.deep:C.living).landscape(seed,L,T,w,h,E,(x,y,m,q=0)=>{a[(y-T)*w+x-L]=m;t[(y-T)*w+x-L]=q});
 const digest=crypto.createHash('sha256').update(a).update(t).update(JSON.stringify(sites)).digest('hex');
 // The returned raster can be reused/overwritten by the simulation; it
 // must never alias the cache backing storage.
 a.fill(255);t.fill(255);
 return digest;
}
for(const [seed,L,T,g,expected] of fixtures)for(let n=0;n<2;n++)assert.equal(load(seed,L,T,g),expected,[seed,L,T,g,n].join(','));
// Return after seed changes to verify stale seed entries cannot leak.
const [seed,L,T,g,expected]=fixtures[0];
assert.equal(load(seed,L,T,g),expected);
// Stream rebases fill only exposed rectangles using a larger stride.
const W=require('../world-stream');
for(const [seed,left,top] of [[2654435769,-810,320],[42,2350,560]]){
 const w=320,h=100,ref=new Uint8Array(w*h),actual=new Uint8Array((w+7)*(h+1)).fill(255);
 W.fillNaturalTerrain(seed,left,top,w,h,E,ref,w,0,13);
 const stride=w+7;
 W.fillNaturalTerrain(seed,left,top,w,32,E,actual,stride,3,13);
 W.fillNaturalTerrain(seed,left,top+32,155,h-32,E,actual,stride,32*stride+3,13);
 W.fillNaturalTerrain(seed,left+155,top+32,w-155,h-32,E,actual,stride,32*stride+158,13);
 for(let y=0;y<h;y++){
  assert.deepEqual(actual.subarray(y*stride+3,y*stride+3+w),ref.subarray(y*w,(y+1)*w));
  for(let x of [0,1,2,w+3,w+4,w+5,w+6])assert.equal(actual[y*stride+x],255);
 }
}
console.log('PASS gen13 cached/revisited/shifted terrain, tint and full site records (21 windows, frozen v2.0.13), gen12 compatibility');
