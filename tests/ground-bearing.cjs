// Pure ground-bearing rules on a small grid: capacity, load distribution,
// mass-conserving yield, confinement and cavities.
const assert=require('node:assert/strict'),G=require('../ground-bearing.js');
const mass={1:1.6,2:4.5,3:.9,12:2.6};
function grid(W=80,H=30){
 const m=new Uint8Array(W*H),o=new Int32Array(W*H),wet=new Set();
 const world={W,H,material:i=>m[i],owner:i=>o[i],density:k=>mass[k],solid:i=>!!m[i]&&o[i]<=0,
  occupied:()=>false,wet:i=>wet.has(i),key:i=>i,
  move(a,b){m[b]=m[a];o[b]=o[a];m[a]=0;o[a]=0},heave(a,b){m[b]=m[a];o[b]=-1;m[a]=0;o[a]=0},loosen(i){o[i]=-1}};
 const fill=(x,y,w,h,k,id=0)=>{for(let v=y;v<y+h;v++)for(let u=x;u<x+w;u++){m[u+v*W]=k;o[u+v*W]=id}};
 const count=k=>m.reduce((n,v)=>n+(v===k),0);
 return {world,fill,count,wet,m,W};
}
const contacts=(W,x,y,width,load)=>Array.from({length:width},(_,k)=>({i:x+k+y*W,load:load/width}));
function run(g,list,passes=40,options){
 const state=G.createState(),record={};let moved=0;
 for(let k=0;k<passes;k++)moved+=G.settle(g.world,state,list(),record,options);
 return {moved,state,record};
}

// Ground types differ, and water, compaction and burial change the capacity.
const q=(m,o)=>G.capacity(m,{density:mass[m],width:8,...o});
assert.ok(q(12)<q(3)&&q(3)<q(1)&&q(1)<q(13),'mud < sand < soil < gravel');
assert.equal(G.capacity(2),Infinity,'rock does not flow');
assert.ok(q(1,{wet:true})<q(1)&&q(13,{wet:true})/q(13)>q(1,{wet:true})/q(1),'water softens soil more than gravel');
assert.ok(q(12,{compaction:.6})>q(12),'compacted ground bears more');
assert.ok(q(12,{embed:6})>q(12,{embed:0}),'buried footings bear more');

// An off-center resultant loads the near edge harder and conserves the total.
const even=G.distribute([0,1,2,3],100,1.5),skew=G.distribute([0,1,2,3],100,2.5);
assert.ok(even.every(v=>Math.abs(v-25)<1e-9));
assert.ok(skew[3]>skew[0]&&Math.abs(skew.reduce((a,b)=>a+b)-100)<1e-9);

// Overload moves soil sideways without creating or destroying any of it.
function bed(material){const g=grid();g.fill(0,15,80,15,material);return g}
let g=bed(12),before=g.count(12),r=run(g,()=>contacts(g.W,16,15,8,800),1);
assert.equal(r.moved,8,'the whole footing yields together');
assert.equal(g.count(12),before,'soil is conserved');
for(let x=16;x<24;x++)assert.equal(g.m[x+15*g.W],0,'the footing row is freed');
// A wider footing under the same load does not yield.
g=bed(12);assert.equal(run(g,()=>contacts(g.W,22,15,36,800)).moved>0,true);
g=bed(1);assert.equal(run(g,()=>contacts(g.W,22,15,36,800)).moved,0,'wide footing on soil holds');
g=bed(1);assert.ok(run(g,()=>contacts(g.W,18,15,4,800),1).moved+run(g,()=>contacts(g.W,18,15,4,800),3).moved>0,'narrow footing yields');
g=bed(2);assert.equal(run(g,()=>contacts(g.W,18,15,4,800)).moved,0,'rock holds');
// Confined soil has nowhere to go.
g=grid();g.fill(0,0,80,30,2);g.fill(16,15,8,5,12);g.fill(16,14,8,1,2,7);
assert.equal(run(g,()=>contacts(g.W,16,15,8,800)).moved,0,'walls retain the soil');
// A thin roof over a cavity falls in; a thick one holds.
function roofed(thickness){const g=grid();g.fill(0,15,80,15,1);g.fill(14,15+thickness,12,4,0);return g}
g=roofed(1);assert.ok(run(g,()=>contacts(g.W,16,15,8,800)).moved>0,'thin roof collapses');
g=roofed(1);before=g.count(1);run(g,()=>contacts(g.W,16,15,8,800),1);assert.equal(g.count(1),before);
g=roofed(8);assert.equal(run(g,()=>contacts(g.W,16,15,8,320)).moved,0,'thick roof bridges');
console.log('PASS ground bearing rules: materials, water, burial, eccentricity, width, confinement, cavity');
