const assert=require('node:assert/strict');
const {make,bytes}=require('../physics-wasm.js');
const {harness}=require('./harness.cjs');
const wasm=make(new WebAssembly.Instance(new WebAssembly.Module(bytes())).exports);
function rawFixture(reverse=false,alias=false){
 const w=32,n=w*20,materials=new Uint8Array(n),owners=new Int32Array(n),broken=new Uint8Array(n),scars=new Map();
 const put=(x,y,id,m=2)=>{let i=x+y*w;materials[i]=m;owners[i]=id;return i;};
 for(let y=2;y<7;y++)for(let x=1;x<12;x++)put(x,y,1);
 for(let x=0;x<w;x++)put(x,19,0);
 put(15,18,0);put(31,10,3);put(0,11,3);put(1,1,-1);
 const refs=Array.from({length:12},(_,bid)=>({bid,x:bid%4,y:10+Math.floor(bid/4)}));
 if(alias)refs[1]={...refs[1],x:refs[0].x+w+2,y:refs[0].y-1};
 const current=refs.map((_,bid)=>{const x=19+bid%3*4,y=2+(bid/3|0)*3;put(x,y,2);return {bid,x,y};});
 const rotated=[{id:2,rigid:{ref:refs,current}}];
 const add=(u,v,d)=>{const key=Math.min(u,v)*n+Math.max(u,v);scars.set(key,d);};
 for(let y=2;y<7;y++){let u=6+y*w,v=u+1;add(u,v,1);broken[u]|=2;broken[v]|=1;}
 add(current[1].x+current[1].y*w,current[2].x+current[2].y*w,1);
 add(current[4].x+current[4].y*w,current[5].x+current[5].y*w,.42);
 // Include a reversed raster scan, sparse material and border cells.
 const seeds=Array.from({length:n},(_,i)=>i);if(reverse)seeds.reverse();
 const refToWorld=new Map(),worldToRef=new Map();
 for(const c of current){const r=refs[c.bid],k=r.x+r.y*(w+2),i=c.x+c.y*w;refToWorld.set(k,i);worldToRef.set(i,k);}
 const plan=wasm.prepareRebuild(materials,owners,broken,w,rotated,scars);
 assert.ok(plan);
 const qm=new Int32Array(n),mark=new Int32Array(n),seen=new Uint8Array(n),expected=[],actual=[];
 for(const i of seeds){
  if(seen[i]||!materials[i]||owners[i]<0)continue;
  const old=owners[i],q=[i];let anchored=false;seen[i]=1;
  for(let h=0;h<q.length;h++){
   const j=q[h],x=j%w;if(old===0&&j>=n-w)anchored=true;
   const ref=old===2?worldToRef.get(j):undefined;
   if(ref!==undefined){
    for(const step of [1,-1,w+2,-w-2]){
     const k=refToWorld.get(ref+step);
     if(k===undefined||seen[k]||!materials[k]||owners[k]!==old||(scars.get(Math.min(j,k)*n+Math.max(j,k))||0)>=1)continue;
     seen[k]=1;q.push(k);
    }
   }else{
    const steps=[x>0?j-1:-1,x<w-1?j+1:-1,j-w,j+w];
    for(let d=0;d<4;d++){let k=steps[d];if(k<0||k>=n||seen[k]||!materials[k]||owners[k]!==old||(broken[j]&(1<<d)))continue;seen[k]=1;q.push(k);}
   }
  }
  expected.push({anchored,cells:q});
 }
 for(const i of seeds){
  if(mark[i]===123||!materials[i]||owners[i]<0)continue;
  const result=plan.flood(i,qm,mark,123);assert.ok(result);
  actual.push({anchored:result.anchored,cells:Array.from(qm.subarray(0,result.tail))});
 }
 assert.deepEqual(actual,expected);
 assert.deepEqual(Array.from(mark,x=>x===123?1:0),Array.from(seen));
}
for(const reverse of [false,true])for(const alias of [false,true])rawFixture(reverse,alias);
console.log('PASS native topology: ordered cells, anchored ground, masks, rotation/alias, partial scars and reverse seeds');
(async()=>{
 const h=await harness();
 try{
  const errors=[];h.page.on('pageerror',e=>errors.push(e.message));
  await h.page.goto(h.url+'/?scene=building&physics=rebuild');
  await h.page.waitForFunction(()=>window.RustPhysics?.status==='ready');
  const bench=process.argv.includes('--bench');
  const result=await h.page.evaluate(bench=>window.__test.run(`(()=>{
   const bench=${bench};const accel=window.RustPhysics,result=[];
   for(const rotated of [false,true])for(const scoped of [false,true]){
    init(2,true);gamePaused=true;scene='building';
    const width=120,height=80,n=width*height,angle=rotated?Math.PI/6:0;
    const make=()=>{
     const state=rigidState(Array.from({length:n},(_,i)=>({x:200+i%width,y:80+Math.floor(i/width),m:i%width<60?4:2,slot:i})));
     if(rotated){state.scale=1.5;state.angle=angle;state.current=rasterPose(state,state.x,state.y,angle,()=>false);}
     if(!state.current)throw Error('invalid fixture');
     for(let i=59;i<n;i+=width)state.links.set(i*n+i+1,1);
     state.links.set(1,.42);
     const cells=new Int32Array(n),materials=new Uint8Array(n);
     for(const c of state.current){const slot=scoped?n-1-c.bid:c.bid;cells[slot]=c.x+c.y*W;materials[slot]=c.m;}
     return {state,cells,materials};
    };
    const js=make(),native=make(),aTimes=[],bTimes=[];
    function one(f,on){
     accel.rebuildEnabled=on;
     bondScars.clear();
     for(let i=0;i<n;i++){a[f.cells[i]]=f.materials[i];owner[f.cells[i]]=1;}
     groups=[{id:1,cells:f.cells,materials:f.materials,rigid:f.state}];
     const before=accel.rebuildCalls||0;
     const start=performance.now();
     rebuild(scoped?new Set([1]):null);
     const ms=performance.now()-start;
     if(on&&(accel.rebuildCalls||0)!==before+1)throw Error('native real rebuild not called');
     if(accel.status!=='ready')throw Error('native trapped');
     if(groups.length!==2||groups.some(b=>b.cells.length!==n/2||b.rigid?.angle!==angle||b.cells.some(i=>owner[i]!==b.id||a[i]!==b.materials[0])))throw Error('lost seam/material/owner/orientation');
     const left=groups.find(b=>b.materials[0]===4);
     if(!left||![...left.rigid.links.values()].includes(.42))throw Error('lost partial bond');
     const snap=JSON.stringify(groups.map(b=>({id:b.id,cells:[...b.cells],materials:[...b.materials],foundation:b.foundation,
      vx:b.vx,vy:b.vy,omega:b.omega,rigid:{angle:b.rigid.angle,x:b.rigid.x,y:b.rigid.y,scale:b.rigid.scale,links:[...b.rigid.links],current:b.rigid.current.map(c=>[c.bid,c.x,c.y,c.m,c.slot,c.fatigue]),ref:b.rigid.ref.map(c=>[c.bid,c.x,c.y,c.rx,c.ry,c.m,c.slot,c.fatigue])}})));
     return {ms,snap};
    }
    for(let k=0;k<(bench?24:2);k++){
     let a,b;if(k%2){b=one(native,true);a=one(js,false);}else{a=one(js,false);b=one(native,true);}
     if(a.snap!==b.snap)throw Error('exact rebuild snapshot mismatch: rotated='+rotated+' scoped='+scoped);
     if(!bench||k>=4){aTimes.push(a.ms);bTimes.push(b.ms);}
    }
    const median=times=>times.sort((a,b)=>a-b)[times.length>>1];
    result.push({rotated,scoped,jsMedian:median(aTimes),wasmMedian:median(bTimes),n:n,N:N,parts:groups.length});
   }
   accel.rebuildEnabled=true;
   return {cases:result,nativeCalls:accel.rebuildCalls};
  })()`),bench);
  assert.ok(result.nativeCalls>=8);assert.deepEqual(errors,[]);
  console.log('PASS real rebuild exact snapshots',JSON.stringify(result));
 }finally{await h.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
