'use strict';
const assert=require('node:assert/strict'),{harness}=require('./harness.cjs');
(async()=>{const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));try{
 await page.addInitScript(()=>{requestAnimationFrame=()=>0});await page.goto(h.url+'/?scene=adventure');
 await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'));
 // A lump dug free of the ground must fall, whatever it is made of.
 const result=await page.evaluate(()=>window.__test.run(`(()=>{
  const calm=n=>{for(let i=0;i<n;i++){enemies=[];battle.hp=battle.max=1e6;sim()}};calm(30);
  const x0=p.x+30,out={};
  for(const [name,m,size] of [['soil',1,6],['stone',2,9],['sand',3,3]]){
   for(let y=20;y<130;y++)for(let x=x0-14;x<x0+24;x++)put(x,y,y>=110?2:0,0);
   // a pillar holding a block, then the pillar is destroyed
   for(let y=60;y<60+size;y++)for(let x=x0;x<x0+size;x++)put(x,y,m,0);
   for(let y=60+size;y<110;y++)put(x0+1,y,m,0);
   dirty=true;rebuild();calm(30);
   const held=cellMaterial(x0+1+60*W)===m;
   for(let y=60+size;y<110;y++)setCellMaterial(x0+1+y*W,0);
   dirty=true;rebuild();calm(240);
   let high=0,low=0;for(let y=20;y<110;y++)for(let x=x0-14;x<x0+24;x++)if(cellMaterial(x+y*W))y<85?high++:low++;
   out[name]={held,high,low};
  }
  return out})()`));
 for(const [name,r] of Object.entries(result))assert.ok(r.held&&r.high===0,name+' falls once nothing connects it '+JSON.stringify(result));
 // A lump an older save left hanging falls after the area is loaded again.
 const saved=await page.evaluate(()=>window.__test.run(`(()=>{
  const calm=n=>{for(let i=0;i<n;i++){enemies=[];battle.hp=battle.max=1e6;sim()}};
  let s=adventure.stream;streamRecord(s);streamLoad(s,-1442,98);s=adventure.stream;calm(30);
  const x0=p.x+30,wx=s.x+x0;for(let y=20;y<130;y++)for(let x=x0-14;x<x0+24;x++)put(x,y,y>=110?2:0,0);
  for(let y=60;y<69;y++)for(let x=x0;x<x0+9;x++)put(x,y,2,0);
  dirty=false;loosened.clear();const wy=s.y+60,count=()=>{const t=adventure.stream;let n=0;for(let y=wy-20;y<wy+20;y++)for(let x=wx-6;x<wx+15;x++)n+=cellMaterial(x-t.x+(y-t.y)*W)===2;return n};
  const before=count();streamRecord(s);streamLoad(s,-202,98);streamRecord(adventure.stream);streamLoad(adventure.stream,-1442,98);
  const loaded=count();calm(240);return {before,loaded,after:count()}})()`));
 assert.ok(saved.before===81&&saved.loaded===81&&saved.after===0,'a saved floating lump falls after loading '+JSON.stringify(saved));
 // Nothing generated hangs in the air either: a tree whose foot the swamp
 // cleared, and one whose ground a pool carved away.
 const plants=await page.evaluate(()=>window.__test.run(`(()=>{const out=[];for(const [left,wx,wy] of [[-202,-130,64],[-1442,-1912,118]]){
   const s=adventure.stream;streamRecord(s);streamLoad(s,left,98);const st=adventure.stream;let cells=0;
   for(let y=wy-3;y<=wy+3;y++)for(let x=wx-6;x<=wx+6;x++)cells+=cellMaterial(x-st.x+(y-st.y)*W)!==0;
   out.push({cells,removed:removedFlora})}return out})()`));
 assert.ok(plants.every(r=>r.cells===0&&r.removed>40),'no generated tree hangs in the air '+JSON.stringify(plants));
 assert.deepEqual(errors,[]);console.log('PASS floating debris',JSON.stringify(result));
}finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
