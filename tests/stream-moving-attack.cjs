const assert=require('node:assert/strict'),{harness}=require('./harness.cjs');
(async()=>{const h=await harness(),errors=[];try{
 const open=async page=>{
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{requestAnimationFrame=()=>0;Math.random=()=>.4});
  await page.goto(h.url+'/?scene=adventure&terrain=wild-v2&seed=42');
  await page.waitForFunction(()=>window.__test?.run('!!adventure'));
  return s=>page.evaluate(s=>window.__test.run(s),s);
 };
 const setup=async(run,dir,edge)=>run(`(()=>{expeditionInit(true);const s=adventure.stream;
   enemies=[];s.ecoSites=[];p.x=${edge?(dir===1?'W-246':'246'):'W/2|0'};p.y=65;p.dir=${dir};vy=xrem=yrem=recoil=0;
   for(let x=p.x-120;x<p.x+120;x++){for(let y=28;y<81;y++)put(x,y,0);for(let y=81;y<100;y++)put(x,y,2)}
   rebuild();snapExpeditionView();
   window.testSweepAngles=[];if(!window.testCombatSweep){window.testCombatSweep=combatSweep;combatSweep=(s,...args)=>{testSweepAngles.push(s.pose.angle);return testCombatSweep(s,...args)}}
   return {x:p.x+s.x,left:s.x,ground:grounded()};
 })()`);
 const steps=async(run,n)=>run(`(()=>{const out=[];for(let i=0;i<${n};i++){sim();draw();const s=adventure.stream,q=characterJoints();
 out.push({x:p.x+s.x,left:s.x,age:activeSwing?.age??null,angle:q.pose.angle,clear:!rectOccupied(p.x,p.y)})}
 return {out,sweep:[...testSweepAngles]};
 })()`);
 function verify(label,start,result,dir,edge){
  const a=result.out,active=a.filter(x=>x.age!==null);
  const finish=a.findIndex(x=>x.age===null),angles=new Set(active.map(x=>x.angle.toFixed(3))),sweep=new Set(result.sweep.map(x=>x.toFixed(3)));
  const delta=(a[finish]?.x??a.at(-1).x)-start.x;
  console.log(label,{start,active:active.length,angles:angles.size,sweep:sweep.size,finish,delta,recenter:a.findIndex(x=>x.left!==start.left)});
  assert.ok(start.ground);
  assert.ok(active.length>=10&&angles.size>=6,'actual rendered swing stays active across movement');
  assert.ok(sweep.size>=4,'actual combat sweep follows the attack');
  assert.ok(a.every(x=>x.clear),'no actor embedding');
  assert.ok(finish>=10&&a.slice(finish).every(x=>x.age===null),'regular attack completes');
  if(dir)assert.ok(dir*delta>=8,'the player moves during attack');
  if(edge){
   assert.ok(active.every(x=>x.left===start.left),'no premature rebase clears an active swing');
   assert.ok(a.some(x=>x.left!==start.left),'rebase resumes after swing');
  }
  return active.map(x=>x.angle);
 }
 const run=await open(h.page);
 let stationary,walking;
 for(const [label,dir,key,edge] of [['stationary',0,null,false],['right',1,'KeyD',false],['left',-1,'KeyA',false],['right threshold',1,'KeyD',true],['left threshold',-1,'KeyA',true]]){
  const start=await setup(run,dir||1,edge);
  if(key)await h.page.keyboard.down(key);
  await h.page.keyboard.press('KeyF');
  const result=await steps(run,33);
  if(key)await h.page.keyboard.up(key);
  const angles=verify(label,start,result,dir,edge);
  if(label==='stationary')stationary=angles;
  if(label==='right')walking=angles;
  if(edge)assert.deepEqual(angles,walking,'the authored pose timeline matches normal moving attack');
 }
 assert.ok(stationary.length>=10);
 const context=await h.browser.newContext({viewport:{width:390,height:844},screen:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1});
 try{
  const page=await context.newPage(),mr=await open(page);
  await mr('touchMovement.set(false)');
  const start=await setup(mr,1,true);
  const cdp=await context.newCDPSession(page),point=async(loc,id)=>{const b=await loc.boundingBox();return {id,x:b.x+b.width/2,y:b.y+b.height/2}};
  const right=await point(page.locator('[data-key="right"]'),1),attack=await point(page.locator('#hitButton'),2);
  const touch=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
  await touch('touchStart',attack);await touch('touchStart',attack,right);
  assert.deepEqual(await mr('({hit:keys.hit,right:keys.right,active:!!activeSwing})'),{hit:true,right:true,active:true});
  const result=await steps(mr,33);await touch('touchEnd',right);await touch('touchEnd');
  assert.deepEqual(await mr('({hit:keys.hit,right:keys.right})'),{hit:false,right:false});
  verify('real simultaneous mobile touch threshold',start,result,1,true);
 }finally{await context.close()}
 assert.deepEqual(errors,[]);
}finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
