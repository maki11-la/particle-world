'use strict';
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {harness}=require('./harness.cjs');
const E=require('../expedition.js');
const compare=process.env.COMPARE_REV, capture=process.env.CAPTURE_PREFIX;
(async()=>{
 const h=await harness(),page=h.page,errors=[];
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 page.on('pageerror',e=>errors.push(e.message));
 const fixture=E.fresh();
 fixture.world.frontierGeneration=3;fixture.world.frontierSeed=123456789;
 fixture.checkpoint={room:'frontier0',hp:100,archiveOpen:true,rooms:[{id:'frontier0',hp:[],wall:[],drops:[]}]};
 try{
  await page.setViewportSize({width:390,height:844});
  await page.addInitScript(f=>{
   window.requestAnimationFrame=()=>1;
   if(!localStorage.getItem('particle-world-expedition-v1'))localStorage.setItem('particle-world-expedition-v1',JSON.stringify(f));
  },fixture);
  if(compare){
   const body=execFileSync('git',['show',compare+':expedition-view.js'],{encoding:'utf8'});
   await page.route('**/expedition-view.js?*',r=>r.fulfill({contentType:'text/javascript',body}));
  }
  await page.goto(h.url+'/?scene=adventure');
  await run(`
   window.depthAssets=new Map();
   window.frontierFrame=(relative,top=0)=>{
    cam=expRoomBase(Expedition.frontierRooms[0])+relative;
    expViewYPixel=top;
    const calls=[],blit=g.drawImage;
    g.drawImage=function(img,...args){
     if(img.width===1240&&img.height===112&&args.length===2){
      if(!depthAssets.has(img))depthAssets.set(img,depthAssets.size);
      calls.push({layer:depthAssets.get(img),x:args[0],y:args[1]});
     }
     return blit.call(this,img,...args);
    };
    try{draw()}finally{g.drawImage=blit}
    return {calls,sky:[...g.getImageData(110,3,1,1).data],deep:[...g.getImageData(100,118,1,1).data]};
   };
   window.frontierRenderState=()=>{
    const hash=(values)=>values.reduce((n,v)=>Math.imul(n^v,16777619),2166136261);
    return [hash(a),hash(owner),tick,rngState,p.x,p.y,JSON.stringify(profile)];
   };
  `);
  const frame=(x,y=0)=>run('frontierFrame('+x+','+y+')');
  const state=await run('frontierRenderState()');
  const west=await frame(0),mid=await frame(100),east=await frame(200);
  const nearSeam=await frame(309),farSeam=await frame(310);
  assert.deepEqual(await run('frontierRenderState()'),state);
  if(!compare){
   assert.deepEqual(west.calls.map(c=>c.layer),[0,1,2]);
   assert.deepEqual(mid.calls.slice(0,3).map(c=>c.x),[-16,-38,-67]);
   assert.deepEqual(east.calls.slice(0,3).map(c=>c.x),[-32,-76,-134]);
   assert.equal(await run('depthAssets.size'),3);
   assert.deepEqual(await frame(0),west,'returning to initial camera recreates the same raster');
   assert.ok(nearSeam.sky.every((v,i)=>Math.abs(v-farSeam.sky[i])<=2),'palette does not pop at the region boundary');
   assert.deepEqual((await frame(100,30)).calls.slice(0,3).map(c=>c.y),[24,16,8]);
   assert.equal(nearSeam.calls.length,3,'frontier seam does not draw the atlas twice');
   const clipped=await run(`(()=>{
    const c=document.createElement('canvas');c.width=264;c.height=132;
    const ctx=c.getContext('2d');ctx.fillStyle='#3a3732';ctx.fillRect(0,0,264,132);
    ExpeditionView.drawExpeditionBackdrop(ctx,Expedition.frontierRooms[8],38,264,new Map(),adventure,false,null,32);
    return Array.from(ctx.getImageData(85,114,1,1).data);
   })()`);
   assert.deepEqual(clipped,[58,55,50,255],'parallax never paints in underground rows');
   await page.emulateMedia({reducedMotion:'reduce'});
   assert.deepEqual((await frame(100,30)).calls.slice(0,3).map(c=>[c.x,c.y]),[[-100,0],[-100,0],[-100,0]]);
   await page.emulateMedia({reducedMotion:'no-preference'});
  }
  const timing=await run(`(()=>{
   for(let i=0;i<16;i++)frontierFrame(i*8);
   const med=[];
   for(let k=0;k<5;k++){const start=performance.now();for(let i=0;i<32;i++){cam=expRoomBase(Expedition.frontierRooms[0])+i*9;draw();}med.push((performance.now()-start)/32);}
   med.sort((a,b)=>a-b);return med[2];
  })()`);
  if(capture)for(const [name,x] of [['start',0],['middle',140],['after',280]]){
   await frame(x);
   await page.locator('canvas').first().screenshot({path:capture+'-'+name+'.png'});
  }
  assert.deepEqual(errors,[]);
  console.log('PASS frontier depth:',JSON.stringify({compare:!!compare,rendererMs:timing,west:west.calls,mid:mid.calls,near:nearSeam.sky,far:farSeam.sky}));
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
