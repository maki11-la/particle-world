const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness(),page=h.page,errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>1});
  await page.setViewportSize({width:390,height:844});
  await page.goto(h.url+'/?scene=adventure&terrain=classic');
  const result=await page.evaluate(()=>window.__test.run(`(()=>{
   gamePaused=true;
   const baseline=typeof materialSurfaceShade==='undefined';
   const before=JSON.stringify({tick,p,groups:groups.map(b=>[b.id,b.cells.length]),materials:a.slice(),owners:owner.slice()});
   for(let i=0;i<10;i++)drawWithCamera(1,0);
   const samples=[];
   for(let k=0;k<7;k++){let t=performance.now();for(let j=0;j<20;j++)drawWithCamera(1,0);samples.push((performance.now()-t)/20);}
   samples.sort((a,b)=>a-b);
   const unchanged=before===JSON.stringify({tick,p,groups:groups.map(b=>[b.id,b.cells.length]),materials:a.slice(),owners:owner.slice()});
   if(baseline)return {baseline,median:samples[3],unchanged};
   // Exercise the fixed-grid pixel buffer as well as the continuous rigid draw.
   const fixed=[];
   for(const m of [1,2,4,6]){
    const x=cam+25+m*3,y=30,i=x+y*W;
    setCellMaterial(i,m);setCellOwner(i,0);
    draw(1);
    const k=(x-cam+y*V)*4,withTexture=[...buf.slice(k,k+3)],shade=materialSurfaceShade(m,x,y);
    const fn=materialSurfaceShade;materialSurfaceShade=()=>0;
    try{draw(1)}finally{materialSurfaceShade=fn;}
    const flat=[...buf.slice(k,k+3)];
    fixed.push({m,shade,withTexture,flat});
   }
   let results=[];
   for(const m of [1,2,4,6]){
    const shades=new Set(Array.from({length:768},(_,i)=>materialSurfaceShade(m,i%32,Math.floor(i/32))));
    const s=rigidState(Array.from({length:48},(_,i)=>({x:cam+30+i%8,y:30+Math.floor(i/8),m})));
    const render=()=>{
     g.clearRect(0,0,V,H);
     drawContinuousBodies([{rigid:s}],1);
     return [...g.getImageData(Math.round(s.x+s.ref[0].rx-cam),Math.round(s.y+s.ref[0].ry),1,1).data];
    };
    const first=render(),cache=s.renderRuns;
    const expected=colors[m].map(v=>v+materialSurfaceShade(m,s.ref[0].artX,s.ref[0].artY)).concat(255);
    s.x+=17;s.y+=9;const translated=render();
    s.angle=Math.PI;g.clearRect(0,0,V,H);drawContinuousBodies([{rigid:s}],1);
    const rotated=[...g.getImageData(Math.round(s.x-s.ref[0].rx-cam),Math.round(s.y-s.ref[0].ry),1,1).data];
    results.push({m,shades:shades.size,first,expected,translated,rotated,cache:cache===s.renderRuns});
   }
   return {baseline,median:samples[3],unchanged,results,fixed};
  })()`));
  assert.ok(result.unchanged,'drawing must not alter physics state');
  for(const r of result.fixed||[])assert.deepEqual(r.withTexture,r.flat.map(v=>Math.max(0,Math.min(255,v+r.shade))));
  assert.ok(result.baseline||result.fixed.some(r=>r.shade!==0));
  for(const r of result.results||[]){
   assert.ok(r.shades>=5);assert.deepEqual(r.first,r.expected);
   assert.deepEqual(r.translated,r.first);assert.deepEqual(r.rotated,r.first);assert.ok(r.cache);
  }
  assert.deepEqual(errors,[]);
  console.log('PASS material rendering',JSON.stringify(result));
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
