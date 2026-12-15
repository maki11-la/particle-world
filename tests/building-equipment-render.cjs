const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {harness}=require('./harness.cjs');
const base=process.env.COMPARE_REV, capture=process.env.CAPTURE_PREFIX;
(async()=>{
 const h=await harness(),page=h.page,errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 try {
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>1});
  await page.setViewportSize(process.env.DESKTOP ? {width:1280,height:800} : {width:390,height:844});
  if(base){
   for(const file of ['expedition-view.js','expedition-environment.js']){
    const body=execFileSync('git',['show',base+':'+file],{encoding:'utf8'});
    await page.route('**/'+file+'?*',r=>r.fulfill({contentType:'text/javascript',body}));
   }
  }
  await page.goto(h.url+'/?scene=adventure');
  await run('gamePaused=true;drawWithCamera(1,0)');
  if(capture)await page.screenshot({path:capture+'-hall.png'});
  const result=await run(`(()=>{
   gamePaused=true;expEnter('workshop');cam=expRoomBase()+35;
   const room=expRoom(),u=room.sprinkler.x,wall=adventure.states.get('workshop').wall;
   const hash=(values)=>values.reduce((n,v)=>Math.imul(n^v,16777619),2166136261);
   const state=()=>JSON.stringify([tick,p,battle.hp,rngState,hash(a),hash(owner),profile]);
   const snap=state();
   const bg=document.createElement('canvas');bg.width=V;bg.height=112;
   const ctx=bg.getContext('2d');
   const rgba=(x,y)=>Array.from(ctx.getImageData(x,y,1,1).data);
   function frame(offset,mode){
    adventure.spray=mode;
    ExpeditionView.drawExpeditionBackdrop(ctx,room,offset,V,wall,adventure);
    return {lamp:rgba(u-offset+3,40),strut:rgba(u-offset-35,15),
     water:rgba(u-offset-5,42),scar:rgba(121-offset,24)};
   }
   const ready=frame(35,-1),shifted=frame(15,-1);
   for(const id of ['12:0','15:1','15:2'])wall.set(id,0);
   const damaged=frame(35,-1);
   for(const id of ['12:0','15:1','15:2'])wall.delete(id);
   const running=frame(35,140),spent=frame(35,0);
   adventure.spray=-1;draw();
   return {ready,shifted,running,spent,damaged,unchanged:snap===state()};
  })()`);
  if(capture){
   await page.screenshot({path:capture+'-workshop.png'});
   if(!base){
    await run("adventure.spray=140;for(const id of ['12:0','15:1','15:2'])adventure.states.get('workshop').wall.set(id,0);draw()");
    await page.screenshot({path:capture+'-active.png'});
   }
  }
  assert.ok(result.unchanged,'rendering changes neither play state nor save');
  assert.deepEqual(errors,[]);
  if(!base){
   assert.deepEqual(result.ready.lamp,[146,198,174,255]);
   assert.deepEqual(result.running.lamp,[255,225,129,255]);
   assert.deepEqual(result.spent.lamp,[108,86,83,255]);
   assert.deepEqual(result.ready.water,[128,196,199,255]);
   assert.notDeepEqual(result.ready.water,result.spent.water);
   assert.deepEqual(result.ready,result.shifted,'equipment is anchored to the existing room');
   assert.deepEqual(result.damaged.scar,[88,99,108,255]);
   assert.deepEqual(result.damaged.lamp,result.ready.lamp,'damaged rear wall does not erase live equipment');
   assert.deepEqual(result.damaged.water,result.ready.water);
  }
  console.log('PASS building/equipment: world-anchored service hardware, three existing spray states, wall damage and unchanged play state',JSON.stringify(result));
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
