'use strict';
const A=require('node:assert/strict');require('../../chain-sword-motion.js');
const {sample,shape,grip}=globalThis.ChainSwordMotion;
const phases=['wind','uncoil','sweep','reseat'];
for(const [n,phase] of phases.entries()){
 for(let i=0;i<=100;i++){
  const p=sample(phase,i/100),s=shape(phase,i/100);
  A.equal(Object.keys(p).length,17);
  A.ok(Object.values(p).every(v=>v.length===2&&v.every(Number.isFinite)));
  A.ok(Object.values(s).every(Number.isFinite));
  A.equal(p.front[1],15.1);A.equal(p.back[1],15.1);
  A.deepEqual(grip(phase,i/100),p.grip);
 }
 const next=phases[(n+1)%phases.length];
 A.deepEqual(sample(phase,1),sample(next,0));
 A.deepEqual(shape(phase,1),shape(next,0));
}
A.equal(shape('wind',0).reach,0);A.equal(shape('wind',0).bend,0);
A.equal(shape('reseat',1).reach,0);A.equal(shape('reseat',1).bend,0);
A.ok(shape('sweep',0).bend<-.15&&shape('sweep',1).bend>.3);
A.ok(shape('sweep',0).reach>.99&&shape('sweep',1).reach>.99);
A.ok(grip('wind',1)[0]<0&&grip('sweep',1)[0]>6);
console.log('404 finite grounded pose samples; matching transitions and rigid/open/rigid geometry.');
