const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

const context={window:{}};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../particle-physics.js'),'utf8'),context);
const {createDamageTiles}=context.window.ParticlePhysics;
const W=67,H=71,N=W*H,dense=new Float32Array(N),s=createDamageTiles(W,H);
function set(i,v){dense[i]=v;s.set(i,v);assert.ok(Object.is(s.get(i),dense[i]),`cell ${i}`);}
function check(){for(let i=0;i<N;i++)assert.ok(Object.is(s.get(i),dense[i]),`cell ${i}`);}
function clear(a=0,b=N){dense.fill(0,a,b);s.clear(a,b);check();}

assert.equal(s.backing().tileBytes,0);
assert.equal(s.backing().indexBytes,18);
assert.equal(s.backing().denseEquivalentBytes,4*N);
for(const i of [-1,N,Infinity,NaN,2.3]){set(i,42);assert.equal(s.get(i),undefined);}

const points=[[31,31],[32,31],[31,32],[32,32],[66,70]];
for(const [x,y] of points)set(x+y*W,1/3);
assert.equal(s.backing().activeTiles,5);
assert.equal(s.backing().tileBytes,5*32*32*4);
assert.equal(s.backing().activeCells,5);
set(31+31*W,NaN);set(32+31*W,-0);set(31+32*W,Infinity);set(32+32*W,1e-50);
assert.equal(s.backing().activeTiles,4,'Float32 zero drops the last cell of its tile');
assert.equal(s.backing().activeCells,4);
clear(31+31*W,33+31*W);
assert.equal(s.backing().activeTiles,2,'clearing a row boundary releases exactly its two now-empty tiles');
assert.equal(s.backing().activeCells,2);

let rng=0x7eeb24ed;
for(let n=0;n<6000;n++){
 rng=(Math.imul(rng,1664525)+1013904223)>>>0;
 const i=rng%N;
 set(i,n%4===0?0:(rng%10000)/313);
}
let cells=0,tiles=new Set();
for(let i=0;i<N;i++)if(!Object.is(dense[i],0)){
 cells++;const x=i%W,y=Math.floor(i/W);tiles.add((x>>5)+3*(y>>5));
}
assert.equal(s.backing().activeCells,cells);
assert.equal(s.backing().activeTiles,tiles.size);
check();
clear();
assert.equal(s.backing().activeTiles,0);
assert.equal(s.backing().activeCells,0);
assert.equal(s.backing().tileBytes,0);
assert.equal(s.backing().bytes,s.backing().indexBytes);
console.log('PASS sparse Float32 tile bytes, residue, signed zero, short writes, seam indexing and reclamation');
