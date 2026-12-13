const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness(),errors=[];
 h.page.on('pageerror',e=>errors.push(e.message));
 const run=code=>h.page.evaluate(code=>window.__test.run(code),code);
 try{
  await h.page.goto(h.url+'/?scene=adventure');
  const spray=await run(`(()=>{
   expeditionInit();gamePaused=true;expEnter('workshop');
   const x=expRoomBase()+156;
   igniteAt(x,106);
   for(let k=0;k<14;k++){tick++;expeditionStep();if(k<12&&steamFX.length)throw Error("steam before water contact")}
   draw();
   const vapor=steamFX.length,y=steamFX[0]?.y;
   stepSteam();const rose=steamFX[0]?.y<y;
   for(let k=0;k<40;k++)stepSteam();
   extinguishAt(x,106);
   return [vapor>0,rose,steamFX.length];
  })()`);
  assert.deepEqual(spray,[true,true,0]);
  const water=await run(`(()=>{
   buildingInit();gamePaused=true;
   let i=a.findIndex((m,k)=>m===4&&k>W&&gameWaterFree(k%W,Math.floor(k/W)-1));
   if(i<0)throw Error('missing water contact fixture');
   const x=i%W,y=Math.floor(i/W);
   const drop=()=>waterMove({x:x+.5,y:y-.2,vx:0,vy:1},0,.6,new Map());
   drop();const cold=steamFX.length;
   heat.set(i,.85);burning.set(i,{m:4,age:0});
   drop();const hot=steamFX.length;
   drop();const repeat=steamFX.length;
   for(let k=0;k<100;k++){heat.set(i,1);coolCell(i)}
   drawSteam();
   return [cold,hot,repeat,steamFX.length,burning.has(i),heat.get(i),a[i]];
  })()`);
  assert.deepEqual(water,[0,3,3,64,false,.08,4]);
  assert.deepEqual(errors,[]);
  console.log('PASS rising steam, cold water, heat, repeat, cap, lifetime and material');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
