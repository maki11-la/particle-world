const assert=require('node:assert/strict');
const Stream=require('../world-stream'),Eco=require('../world-ecology');
let checked=0;
for(const seed of [0,456,42,0xffffffff,-13579])for(const [left,top,width,h] of [[-1700,-192,320,300],[-300,64,500,180],[900,42,620,350],[1240,96,600,164],[1700,600,200,220],[620,-1000,155,400]]){
 const stride=width+3,offset=2,out=new Uint8Array(stride*(h+1)).fill(255);
 Stream.fillTerrain(seed,left,top,width,h,Eco,out,stride,offset);
 for(let y=0;y<h;y++)for(let x=0;x<width;x++){
  const wx=left+x,wy=top+y,m=Stream.material(seed,wx,wy);
  const expected=m&&wy>=105?Eco.strata(seed,wx,wy,Stream.surface(seed,wx)):m;
  assert.equal(out[offset+y*stride+x],expected,`${seed}/${wx},${wy}`);checked++;
 }
 for(let y=0;y<h;y++)for(const x of [0,1,width+2])assert.equal(out[y*stride+x],255);
}
console.log('PASS exact raw terrain cells',checked);
