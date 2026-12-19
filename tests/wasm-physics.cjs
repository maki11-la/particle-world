const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),{performance}=require('node:perf_hooks');
global.window={};
vm.runInThisContext(fs.readFileSync(__dirname+'/../particle-physics.js','utf8'));
const {make,bytes}=require('../physics-wasm.js');
const mod=new WebAssembly.Module(bytes());
const rust=make(new WebAssembly.Instance(mod).exports);
const js=window.ParticlePhysics;
const mass=[0,1,2,3,4,5], W=2048;
function fixture(w,h,mode){
 const n=w*h, ref=Array.from({length:n},(_,bid)=>({bid,x:bid%w,y:Math.floor(bid/w),rx:bid%w-w/2,ry:Math.floor(bid/w)-h/2,m:1+bid%5}));
 const current=ref.map(c=>({...c,x:c.x+200,y:c.y+100}));
 if(mode==='reverse')current.reverse();
 const links=new Map();
 if(mode!=='intact')for(let i=(w>>1)-1;i<n;i+=w)links.set(i*n+i+1,1);
 if(mode==='dense')for(let i=0;i<n;i+=2)if(i%w<w-1)links.set(i*n+i+1,1);
 links.set(1,.42);
 if(mode==='alias')ref[0]={...ref[0],x:ref[1].x+W+2,y:ref[1].y-1};
 return {ref,current,links,angle:0.5235987755982988,vx:1.5,vy:-2,omega:.13};
}
function norm(parts){return parts===null?null:parts.map(p=>({cells:p.cells.map(c=>c.bid),vx:p.vx,vy:p.vy,omega:p.omega}));}
function median(a){return a.sort((a,b)=>a-b)[a.length>>1];}
for(const [w,h,mode] of [[120,80,'intact'],[120,80,'seam'],[120,80,'reverse'],[120,80,'dense'],[120,80,'alias'],[300,160,'seam']]){
 const s=fixture(w,h,mode), g=js.rigidBondGraph(s,W), size=s.links.size, version=s._bondVersion;
 const baseline=()=>js.connectedFragments(s,g,mass), candidate=()=>rust.tryComponents(s,g,mass);
 const expect=norm(baseline());
 assert.deepEqual(norm(candidate()),expect,mode);
 if(!process.argv.includes('--bench'))continue;
 for(let k=0;k<5;k++){baseline();candidate();}
 const a=[],b=[];
 for(let k=0;k<30;k++)for(const [fn,out] of k%2?[[candidate,b],[baseline,a]]:[[baseline,a],[candidate,b]]){let t=performance.now();const result=fn();out.push(performance.now()-t);assert.equal(result?.length,expect?.length);}
 assert.equal(s.links.size,size);assert.equal(s._bondVersion,version);
 console.log(JSON.stringify({cells:w*h,mode,parts:expect?.length??1,jsMs:median(a),wasmMs:median(b)}));
}
const small=fixture(8,8,'seam');assert.equal(rust.tryComponents(small,js.rigidBondGraph(small,W),mass),undefined);
const changing=fixture(120,80,'intact'),cg=js.rigidBondGraph(changing,W);
assert.deepEqual(norm(rust.tryComponents(changing,cg,mass)),norm(js.connectedFragments(changing,cg,mass)));
for(let i=59;i<9600;i+=120)changing.links.set(i*9600+i+1,1);
assert.deepEqual(norm(rust.tryComponents(changing,cg,mass)),norm(js.connectedFragments(changing,cg,mass)));
changing.current.pop();assert.equal(rust.tryComponents(changing,js.rigidBondGraph(changing,W),mass),undefined);
console.log('PASS exact ordered components, velocities, scar state, dynamic damage and JS fallback');

function jsScan(cells,w,x,y,r2){
 let near=null,source=[];
 for(const i of cells){const dx=i%w-x,dy=(i/w|0)-y,d2=dx*dx+dy*dy;if(d2<r2){source.push(i);if(!near||d2<near.d2)near={i,dx,dy,d2};}}
 return {source,near};
}
for(const n of [128,512,9600,48000]){
 const cells=Int32Array.from({length:n},(_,i)=>(i*7919)%200000);
 for(const [x,y,r2] of [[0,0,2304],[300,60,2304],[1200,500,100],[0,0,1],[400,200,100000]]){
  assert.deepEqual(rust.scanRadius(cells,1250,x,y,r2),jsScan(cells,1250,x,y,r2));
 }
 if(process.argv.includes('--bench')){
  const a=[],b=[];
  for(let k=0;k<60;k++)for(const [fn,out] of k%2?[[rust.scanRadius,b],[jsScan,a]]:[[jsScan,a],[rust.scanRadius,b]]){let t=performance.now();fn(cells,1250,300,60,2304);if(k>=10)out.push(performance.now()-t);}
  console.log(JSON.stringify({radiusCells:n,jsMs:median(a),wasmMs:median(b)}));
 }
}
assert.equal(rust.scanRadius(Int32Array.of(1),1250,0,0,25),undefined);
assert.equal(rust.scanRadius(new Int32Array(128),1250,.5,0,25),undefined);
console.log('PASS radius scans: exact source order, ties, empty circles and nearest point');
