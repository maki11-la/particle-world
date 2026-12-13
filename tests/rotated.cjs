const assert = require('node:assert/strict');
const {harness} = require('./harness.cjs');
(async () => {
 const h = await harness();
 try {
  await h.page.goto(h.url+'/?scene=building');
  const result = await h.page.evaluate(() => window.__test.run(`(()=>{
   init(2,true); gamePaused=true; scene='building';
   const width=120, height=80, n=width*height, angle=Math.PI/6;
   const s=rigidState(Array.from({length:n},(_,i)=>({
    x:200+i%width,y:80+Math.floor(i/width),m:i%width<60?4:2,slot:i
   })));
   s.scale=1.5; s.angle=angle; s.current=rasterPose(s,s.x,s.y,angle,()=>false);
   if(!s.current)throw Error('invalid fixture');
   const cells=new Int32Array(n),materials=new Uint8Array(n);
   for(const c of s.current){cells[c.bid]=c.x+c.y*W;materials[c.bid]=c.m}
   // Break the full vertical seam in local coordinates. An unrelated
   // partially damaged bond should survive in the left child.
   for(let i=59;i<n;i+=width)s.links.set(i*n+i+1,1);
   s.links.set(1,.42);
   const samples=[];
   for(let k=0;k<24;k++){
    bondScars.clear();
    for(let i=0;i<n;i++){a[cells[i]]=materials[i];owner[cells[i]]=1}
    groups=[{id:1,cells,materials,rigid:s}];
    const start=performance.now();
    rebuild(k%2?new Set([1]):null);
    if(k>=4)samples.push(performance.now()-start);
    if(groups.length!==2||groups.some(b=>b.cells.length!==n/2||
     b.rigid?.angle!==angle||b.cells.some(i=>owner[i]!==b.id||a[i]!==b.materials[0])))
     throw Error('lost seam, orientation, material or owner');
    const left=groups.find(b=>b.materials[0]===4);
    if(!left||![...left.rigid.links.values()].includes(.42))throw Error('lost partial bond');
   }
   samples.sort((a,b)=>a-b);
   return {cells:n,median:samples[10],p95:samples[18],max:samples[19],parts:groups.length};
  })()`));
  assert.equal(result.parts,2);
  console.log('PASS rotated rebuild (ms)',result);
 } finally {await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
