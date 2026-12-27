const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
const M=require('../expedition.js');
const s=M.fresh();s.world.home={room:'frontier0',x:92,y:96};
s.world.parts=[{side:1,kind:'tank',material:'metal',offset:3,water:41,damaged:false},{side:-1,kind:'cable',material:'metal',offset:18,damaged:true}];
assert.deepEqual(M.readSave(JSON.stringify(s)),s);
s.world.parts[0].water=61;assert.equal(M.readSave(JSON.stringify(s)),null);
s.world.parts[0].water=41;s.world.parts[0].material='wood';assert.equal(M.readSave(JSON.stringify(s)),null);
(async()=>{const h=await harness(),page=h.page,errors=[];page.on('pageerror',e=>errors.push(e.message));const run=code=>page.evaluate(code=>window.__test.run(code),code);
try{
 await page.setViewportSize({width:390,height:844});await page.goto(h.url+'/?scene=adventure&terrain=classic');
 await run("gamePaused=true;for(const e of enemies)defeatEnemy(e);expeditionStep();for(let x=20;x<180;x++){for(let y=65;y<112;y++)put(x,y,0);for(let y=112;y<H;y++)put(x,y,2,0);}rebuild();p.x=92;p.y=96;if(!placeHome())throw Error('home');profile.world.materials={wood:40,metal:80};profile.shards=5;");
 await page.locator('#packOpen').click();
 await page.getByLabel('設備の距離',{exact:true}).selectOption('3');
 await page.getByRole('button',{name:'設備を設置（金属 5）',exact:true}).click();
 assert.equal(await run("utilityStatus(1,'tank').water"),60);
 const parts=[[1,'pipe',23],[1,'outlet',41],[-1,'generator',0],[-1,'cable',18],[-1,'lamp',24]];
 for(const [side,kind,offset] of parts){
   const opts=await run("buildOptions("+side+","+JSON.stringify(kind)+",'metal',"+offset+")");
   assert.ok(!opts.reason,kind+': '+opts.reason);
   assert.equal(await run("changePart("+side+","+JSON.stringify(kind)+",'metal',false,"+offset+")"),true,kind);
 }
 assert.equal(await run("utilityStatus(1,'outlet').connected"),true);
 assert.equal(await run("utilityStatus(-1,'lamp').connected"),true);
 assert.equal(await run("operateUtility(1,'outlet')"),true);
 const liveLampCount=()=>run(`(()=>{
  const impl=ExpeditionView.drawOccludedLights;let count=0;
  ExpeditionView.drawOccludedLights=(...args)=>{count=args[2].filter(l=>l.kind==='utility').length;return impl(...args)};
  try{draw();return count}finally{ExpeditionView.drawOccludedLights=impl}
 })()`);
 assert.equal(await liveLampCount(),1,'connected equipment is an actual dynamic light');
 const water=await run("(()=>{let start=utilityStatus(1,'tank').water;for(let i=0;i<32;i++){tick++;Expedition.advanceClock(profile.world.clock,adventure.room);stepHomeUtilities()}return {start,end:utilityStatus(1,'tank').water,drops:adventure.waterDrops.length,positions:adventure.waterDrops.map(p=>[p.x,p.y])}})()");
 assert.ok(water.drops>0&&water.end<water.start);
 assert.ok(water.positions.every(p=>p.every(Number.isFinite)));
 const flowPaint=await run(`(()=>{
  const target=document.createElement('canvas');target.width=V;target.height=H;const ctx=target.getContext('2d');
  const snapshot=()=>JSON.stringify(adventure.waterDrops),state=snapshot();
  renderGameWater(ctx,adventure);
  const actual=ctx.getImageData(0,0,V,H).data;
  ctx.clearRect(0,0,V,H);
  renderGameWater(ctx,{...adventure,waterDrops:adventure.waterDrops.map(d=>({...d,vx:0,vy:0}))});
  const still=ctx.getImageData(0,0,V,H).data;
  let wet=0,wakes=0,solidWakes=0;
  for(let i=0;i<V*H;i++){
   if(!actual[i*4+3])continue;
   wet++;
   if(actual[i*4]!==still[i*4]||actual[i*4+3]!==still[i*4+3]){wakes++;if(solidAt(i%V+cam,Math.floor(i/V)))solidWakes++;}
  }
  return {wet,wakes,solidWakes,unchanged:snapshot()===state};
 })()`);
 assert.ok(flowPaint.wet>4&&flowPaint.wakes>0&&flowPaint.unchanged,JSON.stringify(flowPaint));
 assert.equal(flowPaint.solidWakes,0,JSON.stringify(flowPaint));

 assert.equal(await run("(()=>{let x=160,y=112,i=x+y*W;if(!solidAt(x,y))throw Error('cooling fixture');heat.set(i,1);let probe={x:x+.5,y:y-.15,vx:0,vy:1};waterMove(probe,0,1);return heat.get(i)<=.08})()"),true,'water cools solid terrain on contact');

 await run("toggleUtilitySection();draw();");
 assert.equal(await run("adventure.utilitySection"),true);
 await run("window.breakDevice=(side,kind)=>{let q=utilityPart(side,kind),b=intactBody(q),i=b.cells[0];put(i%W,Math.floor(i/W),0);rebuild();checkConstruction();};breakDevice(-1,'cable');breakDevice(1,'pipe');");
 assert.equal(await run("utilityStatus(-1,'lamp').connected"),false);
 assert.equal(await liveLampCount(),0,'broken cable turns the projected light off');
 assert.equal(await run("utilityStatus(1,'outlet').connected"),false);
 const leak=await run("(()=>{let before=utilityStatus(1,'tank').water;for(let i=0;i<12;i++){tick++;Expedition.advanceClock(profile.world.clock,adventure.room);stepHomeUtilities()}return before-utilityStatus(1,'tank').water})()");
 assert.ok(leak>0,'damaged pipe releases water');
 await run("persistProfile()");
 await page.reload();
 assert.deepEqual(await run("gamePaused=true;travelHome();[utilityStatus(-1,'cable').damaged,utilityStatus(1,'pipe').damaged,utilityStatus(-1,'lamp').connected]"),[true,true,false]);
 let before=await run("profile.world.materials.metal");
 assert.equal(await run("repairUtility(-1,'cable')"),true);
 assert.equal(await run("utilityStatus(-1,'lamp').connected"),true);
 assert.equal(await run("repairUtility(1,'pipe')"),true);
 assert.equal(await run("utilityStatus(1,'outlet').connected"),true);
 assert.equal(await run("profile.world.materials.metal"),before-M.partRect(s.world.home,{side:-1,kind:'cable',offset:18}).cost-M.partRect(s.world.home,{side:1,kind:'pipe',offset:23}).cost);
 assert.equal(await run("repairUtility(1,'pipe')"),false);
 await run("operateUtility(1,'outlet');profile.shards=5;operateUtility(1,'tank');persistProfile()");
 assert.deepEqual(await run("[profile.shards,utilityStatus(1,'tank').water,utilityStatus(1,'outlet').enabled]"),[4,60,false]);
 assert.deepEqual(errors,[]);console.log('PASS HOME-004: physical utilities, fluid particles, leak, power loss, saved damage, repair, refill, section rendering',JSON.stringify({water:water.drops,leak}));
}finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
