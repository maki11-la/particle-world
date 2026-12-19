const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness();
 try{
  const errors=[];h.page.on('pageerror',e=>errors.push(e.message));
  await h.page.goto(h.url+'/?scene=building&physics=wasm');
  await h.page.waitForFunction(()=>window.RustPhysics?.status==='ready');
  const bench=process.argv.includes('--bench');
  const result=await h.page.evaluate(bench=>{
    const P=window.ParticlePhysics,mass=[0,1,2,3,4,5],w=120,n=9600,W=2048;
    const make=()=>{
      const ref=Array.from({length:n},(_,bid)=>({bid,x:bid%w,y:Math.floor(bid/w),rx:bid%w-60,ry:Math.floor(bid/w)-40,m:1+bid%5}));
      const current=ref.map(c=>({...c,x:c.x+200,y:c.y+100})).reverse(),links=new Map();
      for(let i=59;i<n;i+=w)links.set(i*n+i+1,1);links.set(1,.42);
      return {ref,current,links,angle:Math.PI/6,vx:1.5,vy:-2,omega:.13};
    };
    const norm=parts=>JSON.stringify(parts?.map(p=>[p.cells.map(c=>c.bid),p.vx,p.vy,p.omega])??null);
    const accel=window.RustPhysics;
    const measure=(s,g,on)=>{accel.status=on?'ready':'disabled';let t=performance.now();const p=P.connectedFragments(s,g,mass);return [performance.now()-t,p];};
    let s=make(),g=P.rigidBondGraph(s,W);
    const expect=norm(measure(s,g,false)[1]);const actual=norm(measure(s,g,true)[1]);
    if(actual!==expect)throw Error('ordered components or velocity mismatch');
    const a=[],b=[],coldA=[],coldB=[];
    for(let k=0;k<(bench?35:2);k++){
      for(const on of k%2?[true,false]:[false,true]){
        const [t,p]=measure(s,g,on);if(norm(p)!==expect)throw Error('warm mismatch');if(!bench||k>=5)(on?b:a).push(t);
        const cold=make(),cg=P.rigidBondGraph(cold,W);
        const [ct,cp]=measure(cold,cg,on);if(norm(cp)!==expect)throw Error('cold mismatch');if(!bench||k>=5)(on?coldB:coldA).push(ct);
      }
    }
    accel.status='ready';
    const median=x=>x.sort((a,b)=>a-b)[x.length>>1];
    return {cells:n,jsMs:median(a),wasmMs:median(b),coldJsMs:median(coldA),coldWasmMs:median(coldB),calls:accel.calls||0};
  },bench);
  assert.ok(result.calls>=(bench?30:2),result);
  assert.deepEqual(errors,[]);
  await h.page.goto(h.url+'/?scene=building&physics=js');
  assert.equal(await h.page.evaluate(()=>window.RustPhysics.status),'disabled');
  console.log('PASS Chromium ordered connectivity and JS fallback',JSON.stringify(result));
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
