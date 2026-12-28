const assert=require('node:assert/strict'),M=require('../elen-motion.js');
const {harness}=require('./harness.cjs');
const g=M.createGait();
for(let i=0;i<60;i++){
 M.stepGait(g,2,1,true,false,false);
 assert.ok(M.frame(null,g)>=19&&M.frame(null,g)<=26);
}
assert.equal(M.runCycle,72);
assert.deepEqual(M.runSample(0),M.runSample(72));
const hold=g.distance;
M.stepGait(g,0,1,true,false,false);assert.equal(g.distance,hold);assert.equal(g.moving,true);
M.stepGait(g,0,1,true,false,true);assert.equal(M.frame(null,g),0);
M.stepGait(g,2,1,true,false,false);assert.equal(M.frame(null,g),20);
M.stepGait(g,-2,-1,true,false,false);assert.equal(M.frame(null,g),20);
M.stepGait(g,0,0,true,false,false);assert.equal(g.moving,false);
M.stepGait(g,2,1,false,false,false);assert.equal(g.moving,false);
assert.equal(M.frame(null,{...g,air:true,rising:true}),28);
assert.equal(M.frame(null,{...g,air:true,rising:false}),29);
// Contact frame samples advance relative to the floor at approximately
// the rate their support boot recedes. Flight phases absorb the longer
// stride instead of holding planted boots through that extra displacement.
for(let d=0;d<72;d+=.25){
 const r=M.runSample(d);assert.ok(Math.abs(r.x)<=1.31&&Math.abs(r.y)<=.41);
}
(async()=>{
 const h=await harness(),errors=[];
 try{
  const open=async(page,mobile=false)=>{
   page.on('pageerror',e=>errors.push(e.message));
   await page.addInitScript(()=>{requestAnimationFrame=()=>0;Math.random=()=>.4});
   await page.setViewportSize(mobile?{width:390,height:844}:{width:844,height:390});
   await page.goto(h.url+'/?scene=adventure&seed=42');
   await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'),null,{polling:20});
   await page.locator('#packOpen').click();await page.locator('#starterWeaponChoice').selectOption('ramStaff');await page.locator('#panelClose').click();
   await page.evaluate(()=>ElenMotion.load());await page.waitForFunction(()=>ElenMotion.load().naturalWidth>0,null,{polling:20});
   const run=s=>page.evaluate(s=>window.__test.run(s),s);
   await run(`(()=>{enemies=[];adventure.stream.ecoSites=[];p.x=W/2|0;p.y=65;p.dir=1;vy=xrem=yrem=recoil=0;
    for(let x=p.x-150;x<p.x+150;x++){for(let y=25;y<81;y++)put(x,y,0);for(let y=81;y<100;y++)put(x,y,2)}
    rebuild();snapExpeditionView();
    window.poseRows=[];const orig=ElenMotion.draw;
    ElenMotion.draw=function(g,pos,cam,s,m){poseRows.push({i:ElenMotion.frame(s,m),d:m.distance,moving:m.moving,dir:pos.dir,x:pos.x,y:pos.y});return orig.call(this,g,pos,cam,s,m)};
    draw();return 0})()`);
   return run;
  };
  const run=await open(h.page,false);
  const shadow=()=>run(`(()=>{const orig=g.ellipse;let n=0;g.ellipse=function(x,y,rx,ry,...args){
   if(x===p.x+p.w*.5-cam&&y===p.y+p.h&&rx===p.w*.75&&ry===1.4*R)n++;
   return orig.call(this,x,y,rx,ry,...args)};
   try{drawFighter();return n}finally{g.ellipse=orig}
  })()`);
  assert.equal(await shadow(),0,'ram actor does not draw legacy black feet ellipse');
  await h.page.locator('#packOpen').click();await h.page.locator('#starterWeaponChoice').selectOption('blade');await h.page.locator('#panelClose').click();
  assert.equal(await shadow(),1,'other actor keeps its existing shadow');
  await h.page.locator('#packOpen').click();await h.page.locator('#starterWeaponChoice').selectOption('ramStaff');await h.page.locator('#panelClose').click();
  const physical=async(page,fn)=>{
   await page.keyboard.down('KeyD');
   const a=await fn(`(()=>{poseRows=[];const out=[];for(let i=0;i<44;i++){sim();draw();out.push({x:p.x+adventure.stream.x,y:p.y+adventure.stream.y,vy,hp:battle.hp,ground:grounded()})}
   return {out,poses:poseRows.slice()}})()`);
   await page.keyboard.up('KeyD');await fn('sim();draw()');return a;
  };
  const after=await physical(h.page,run);
  assert.equal(after.out.at(-1).x-after.out[0].x,86);
  assert.ok(after.out.every((p,i)=>p.hp===100&&p.vy===0&&p.ground&&p.y===after.out[0].y&&(!i||p.x===after.out[i-1].x+2)),'unchanged 2-cell/tick movement, grounding and health');
  assert.equal(new Set(after.poses.map(p=>p.i)).size,8);
  const transitions=r=>r.filter((p,i)=>i&&p.i!==r[i-1].i).length;
  // The former distance/2 schedule advanced on every 2-cell run tick.
  assert.ok(transitions(after.poses)<=12&&transitions(after.poses)<(after.poses.length-1)/2);
  let dwell=1,maxDwell=1;for(let i=1;i<after.poses.length;i++){dwell=after.poses[i].i===after.poses[i-1].i?dwell+1:1;maxDwell=Math.max(maxDwell,dwell)}
  assert.ok(maxDwell<=8,'no long frozen flight pose during normal running');
  assert.equal(await run('ElenMotion.frame(null,elenGait)'),0,'release returns idle');
  console.log('normal movement', {ticks:44,oldTransitions:after.poses.length-1,newTransitions:transitions(after.poses),delta:after.out.at(-1).x-after.out[0].x});
  // Turning resets the gait to the passing pose, and then continues the
  // same distance-driven sequence in the opposite direction.
  await h.page.keyboard.down('KeyA');
  const turn=await run('sim();draw();poseRows.at(-1)');
  assert.deepEqual([turn.i,turn.dir],[20,-1]);
  await h.page.keyboard.up('KeyA');
  await run(`(()=>{sim();const wall=p.x+p.w+6;for(let x=wall;x<wall+4;x++)for(let y=40;y<81;y++)put(x,y,2);rebuild();return 0})()`);
  await h.page.keyboard.down('KeyD');
  const blocked=await run(`(()=>{poseRows=[];const out=[];for(let i=0;i<12;i++){sim();draw();out.push(p.x)}return{out,poses:poseRows.slice()}})()`);
  assert.ok(blocked.out.slice(-4).every(x=>x===blocked.out.at(-1)));
  assert.ok(blocked.poses.slice(-4).every(p=>p.i===0&&!p.moving),'wall does not animate a fake run');
  await h.page.keyboard.up('KeyD');
  // A fractional low-speed input does not advance on zero-displacement
  // ticks, but does not repeatedly return to idle either.
  await run(`(()=>{for(let x=p.x+p.w;x<p.x+30;x++)for(let y=40;y<81;y++)put(x,y,0);rebuild();keys.dash=true;return 0})()`);
  await h.page.keyboard.down('KeyD');
  const low=await run(`(()=>{poseRows=[];const out=[];for(let i=0;i<12;i++){sim();draw();out.push({x:p.x,d:elenGait.distance,m:elenGait.moving})}return out})()`);
  assert.ok(low.some((p,i)=>i&&p.x===low[i-1].x));
  assert.ok(low.slice(3).every(p=>p.m));
  for(let i=1;i<low.length;i++)if(low[i].x===low[i-1].x&&low[i-1].m)assert.equal(low[i].d,low[i-1].d);
  await h.page.keyboard.up('KeyD');await run('keys.dash=false;sim();draw()');
  assert.equal(await run('ElenMotion.frame(null,elenGait)'),0);
  // A true double tap produces the existing eight-tick dash. Its extra
  // displacement advances the visual phase, without changing dash physics.
  await run('adventure.moveTap=null;dodgeCooldown=0');
  await h.page.keyboard.press('KeyA');await run('sim()');await h.page.keyboard.press('KeyA');
  const accelerated=await run(`(()=>{const initial=dash,start=p.x;poseRows=[];for(let i=0;i<8;i++){sim();draw()}
   return{initial,start,end:p.x,dash,poses:poseRows.slice()}})()`);
  assert.equal(accelerated.initial,8);assert.equal(accelerated.dash,0);
  assert.ok(accelerated.start-accelerated.end>=24&&accelerated.poses.slice(0,-1).every(p=>p.i>=19&&p.i<=26));
  // Real jump input must take precedence over gait frames; no change
  // to jump physics. During attack the established motion retains priority.
  await h.page.keyboard.press('Space');await run('sim();draw()');
  const jump=await run('({grounded:grounded(),frame:poseRows.at(-1).i})');
  assert.equal(jump.grounded,false);assert.equal(jump.frame,28);
  await run('for(let i=0;i<90&&!grounded();i++)sim()');
  await h.page.keyboard.press('KeyF');await run('sim();draw()');
  assert.equal(await run('activeSwing!=null'),true);
  assert.ok(await run('poseRows.at(-1).i<19'));
  const context=await h.browser.newContext({viewport:{width:390,height:844},screen:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1});
  try{
   const page=await context.newPage(),mr=await open(page,true);await mr('touchMovement.set(false)');
   const loc=page.locator('[data-key="right"]');await loc.scrollIntoViewIfNeeded();
   const b=await loc.boundingBox(),pt={x:b.x+b.width/2,y:b.y+b.height/2,id:1};
   const cdp=await context.newCDPSession(page);
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[pt]});
   const m=await mr(`(()=>{poseRows=[];const start=p.x;for(let i=0;i<36;i++){sim();draw()}return{delta:p.x-start,poses:poseRows.slice()}})()`);
   assert.equal(m.delta,72);assert.equal(new Set(m.poses.map(p=>p.i)).size,8);
   await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await mr('sim();draw()');
   assert.equal(await mr('ElenMotion.frame(null,elenGait)'),0);
  }finally{await context.close()}
  assert.deepEqual(errors,[]);
  console.log('PASS ram staff gait: same real run physics, slower contact-aware cadence, wall, release, turning, fractional movement, real dash, real touch, jump/attack priority');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
