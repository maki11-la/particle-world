'use strict';
const assert=require('node:assert/strict'),{harness}=require('./harness.cjs');
(async()=>{const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));try{
 await page.setViewportSize({width:390,height:844});await page.addInitScript(()=>{requestAnimationFrame=()=>0;Math.random=()=>.4});await page.goto(h.url+'/?scene=adventure');await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'),null,{polling:20});
 const result=await page.evaluate(()=>window.__test.run(`(()=>{
  const out=[],st=adventure.stream;
  function setup({size=12,m=2,dir='down',speed=4.5,pinned=false,terrain=false}){
   streamRecord(st);streamLoad(st,-202,98);enemies=[];adventure.drops=[];groups=[];adventure.waterDrops=[];heat.clear();burning.clear();kicks.clear();bondScars.clear();
   const x=p.x,y=65;for(let u=x-50;u<x+55;u++)for(let v=12;v<132;v++)put(u,v,0);
   p.x=terrain?x+35:x;p.y=y;vy=0;xrem=yrem=recoil=0;battle.hp=100;battle.result=null;playerInv=playerStun=0;dirty=false;
   if(pinned||terrain)for(let u=x-20;u<x+25;u++)for(let v=terrain?y:y+p.h;v<(terrain?y:y+p.h)+3;v++)put(u,v,2,0);
   const cells=[],id=77,baseX=dir==='right'?x-size-2:x-2,baseY=dir==='right'?y+2:y-size-2;
   for(let j=0;j<size;j++)for(let i=0;i<size;i++){let xx=baseX+i,yy=baseY+j;cells.push({x:xx,y:yy,m,slot:cells.length});put(xx,yy,m,id);}
   const r=rigidState(cells,dir==='right'?speed:0,dir==='down'?speed:0,0);
   groups=[{id,cells:Int32Array.from(cells,c=>c.x+c.y*W),materials:Uint8Array.from(cells,c=>c.m),debris:true,foundation:[],vx:r.vx,vy:r.vy,omega:0,rigid:r}];dirty=false;
   return {x:p.x,y:p.y,stock:cells.length,r};
  }
  function snapshot(b){
   let owners=0;for(const g of groups)for(let i of g.cells)if(cellOwner(i)!==g.id||!cellMaterial(i))owners++;
   return {count:groups.reduce((n,k)=>n+k.cells.length,0),sizes:groups.map(k=>k.cells.length).sort((a,b)=>b-a),hp:battle.hp,p:[p.x,p.y],playerVy:vy,recoil,bodyVy:groups[0]?.rigid?.vy,bodyVx:groups[0]?.rigid?.vx,contact:b.r.contact&&{...b.r.contact},actor:b.r.actorContact&&{...b.r.actorContact},overlap:rectOccupied(p.x,p.y),owners};
  }
  for(const a of [{size:12,m:2,dir:'down'},{size:12,m:4,dir:'down'},{size:12,m:2,dir:'right'},{size:12,m:2,dir:'down',pinned:true},{size:5,m:2,dir:'down',speed:1},{size:12,m:2,dir:'down',terrain:true}]){
   const b=setup(a),frames=[];
   for(let i=0;i<4;i++){tick+=2;cascadeBudget=6;groupStep(new Map());frames.push(snapshot(b));}
   out.push({test:a,stock:b.stock,before:[b.x,b.y],frames});
  }
  // The usual frame loop, with the player initially jumping upwards
  // towards the descending slab. Track the first actual actor collision.
  const b=setup({size:12,m:2,dir:'down'});vy=-2.5;let first=null,frames=[],rebases=0;let oldY=st.y;
  for(let i=0;i<12;i++){sim();if(st.y!==oldY){rebases++;oldY=st.y;}const q=snapshot(b);if(q.actor&&!first)first=q;frames.push({hp:q.hp,overlap:q.overlap,owners:q.owners,count:q.count,largest:q.sizes[0]});}
  // Rebase a rotated/scarred body in the overlap, without simulating.
  const c=setup({size:12,m:2,dir:'down'}),r=c.r,old=groups[0];
  r.angle=.012;r.omega=.033;r.vx=1.25;r.vy=2.75;
  const graph=rigidBondGraph(r),edge=graph.edges(r.current[0].bid)[0];graph.set(edge,.42);
  heat.set(old.cells[0],.3);
  const worldCells=()=>Array.from(groups[0].cells,i=>[st.x+i%W,st.y+Math.floor(i/W)]);
  const before=worldCells(),pose=[r.x+st.x,r.y+st.y,r.angle,r.vx,r.vy,r.omega],oldTop=st.y;
  streamRecord(st);streamLoad(st,st.x+p.x,st.y+p.y+32);
  const after=worldCells(),rb=groups[0]?.rigid;
  const rebase={changed:st.y!==oldTop,sameInstance:rb===r,sameWorld:JSON.stringify(before)===JSON.stringify(after),samePose:JSON.stringify(pose)===JSON.stringify([rb.x+st.x,rb.y+st.y,rb.angle,rb.vx,rb.vy,rb.omega]),scar:rb.links.get(edge.key),heat:heat.get(groups[0].cells[0]),count:groups[0].cells.length};
  return {generation:st.generation,lab:playLab,out,actual:{first,frames,stock:b.stock,rebases},rebase};
 })()`));
 assert.equal(result.generation,15);assert.equal(result.lab,false);
 const [stone,wood,side,pinned,light,terrain]=result.out;
 for(const r of [stone,wood,side,pinned,light])for(const f of r.frames){
  assert.equal(f.count,r.stock,'no physical particles lost');
  assert.equal(f.sizes[0],r.stock,'pure actor impact does not shatter the whole chunk');
  assert.equal(f.overlap,false,'no player/solid penetration');assert.equal(f.owners,0);
  assert.ok(!f.contact,'pure contact does not enter terrain fracture');
 }
 assert.ok(stone.frames[0].actor?.pushed&&stone.frames[0].p[1]>stone.before[1]&&stone.frames[0].playerVy>0&&stone.frames[0].hp<100);
 assert.ok(wood.frames[0].actor?.pushed&&stone.frames[0].bodyVy>wood.frames[0].bodyVy,'heavy stone preserves more momentum');
 assert.ok(side.frames[0].actor?.pushed&&side.frames[0].p[0]>side.before[0]&&side.frames[0].recoil>0);
 assert.ok(pinned.frames[0].actor&&!pinned.frames[0].actor.pushed&&pinned.frames[0].hp<100&&pinned.frames[0].p[1]===pinned.before[1]);
 assert.equal(stone.frames.at(-1).hp,stone.frames[0].hp,'single damage during continuous contact');
 assert.ok(light.frames[0].hp===100,'slow approach not a hit');
 assert.ok(terrain.frames[0].contact?.terrain&&terrain.frames[0].sizes.length>1,'real rock impact still fractures');
 assert.ok(result.actual.first?.actor&&result.actual.first.hp<100,'actual normal simulation jumping into falling debris takes impact');
 console.log("actual",JSON.stringify(result.actual),"rebase",result.rebase);
 assert.ok(result.actual.rebases>0,'test exercises real streaming rebase');
 assert.ok(result.rebase.changed&&result.rebase.sameInstance&&result.rebase.sameWorld&&result.rebase.samePose&&result.rebase.scar===.42&&result.rebase.heat===.3&&result.rebase.count===144,'rebase preserves live rigid pose, bonds and thermal state');
 assert.ok(result.actual.frames.every(f=>!f.overlap&&!f.owners&&f.count===result.actual.stock),'actual actor integration preserves occupancy and mass');
 console.log('PASS falling and side debris transfer momentum to player, pinned actor stays clear, real terrain fracture preserved',JSON.stringify(result));
 assert.deepEqual(errors,[]);
 }finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
