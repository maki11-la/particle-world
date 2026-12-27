'use strict';
const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
const capture=process.env.CAPTURE_PREFIX;
(async()=>{
 const h=await harness(),p=h.page,run=code=>p.evaluate(code=>window.__test.run(code),code),errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 try{
  await p.setViewportSize({width:390,height:844});
  await p.addInitScript(()=>{Math.random=()=>.4;window.requestAnimationFrame=()=>0});
  await p.goto(h.url+'/?scene=adventure&terrain=classic');
  await run('for(let x=0;x<100;x++){for(let y=35;y<112;y++)put(x,y,0);for(let y=112;y<H;y++)put(x,y,2,0);}for(let x=30;x<47;x++)for(let y=75;y<100;y++)put(x,y,4,701);for(let x=30;x<34;x++)for(let y=100;y<112;y++)put(x,y,4,701);rebuild();p.x=8;p.y=96;p.dir=1;cam=0;draw()');
  if(capture)await p.screenshot({path:capture+'-intact.png'});
  await run(`window.fractureFrame=()=>{
   const state=()=>JSON.stringify([p.x,p.y,tick,rngState,stackStamp,profile,groups.map(b=>[b.id,b.cells.length,b.rigid?.angle])]);
   const hash=()=>{const pix=g.getImageData(0,35,100,77).data;return pix.reduce((n,v)=>Math.imul(n^v,16777619),2166136261)};
   const before=state();draw();const withFaces=hash(),fn=drawFractureFaces;
   drawFractureFaces=()=>{};let without;
   try{draw();without=hash()}finally{drawFractureFaces=fn;draw()}
   const actual=groups.filter(b=>b.rigid&&fractureFaces.has(b.rigid));
   return {changed:withFaces!==without,faces:actual.map(b=>[...fractureFaces.get(b.rigid).keys()].map(i=>b.rigid.ref[i].m)).flat(),
    airborne:actual.some(b=>Math.abs(b.rigid.vy)>.1),stable:before===state()};
  }`);
  const untouched=await run('fractureFrame()');
  assert.deepEqual(untouched,{changed:false,faces:[],airborne:false,stable:true});
  for(let i=0;i<12;i++)await p.keyboard.press('KeyZ');
  let natural=null;
  for(let i=0;i<12;i++){
   await run('p.x=8;p.dir=1;vy=recoil=xrem=yrem=0');
   await p.keyboard.press('KeyG');
   for(let j=0;j<3;j++){
    await run('(()=>{const now=performance.now;let clock=0;performance.now=()=>++clock*.05;try{for(let k=0;k<8;k++)sim()}finally{performance.now=now}})()');
    if(!natural){
     const result=await run('fractureFrame()');
     if(result.changed&&result.faces.includes(4)&&result.airborne){
      natural=result;
      if(capture){
       await p.screenshot({path:capture+'-flying.png'});
       await run('window.realFaceDraw=drawFractureFaces;drawFractureFaces=()=>{};draw()');
       await p.screenshot({path:capture+'-flying-no-faces.png'});
       await run('drawFractureFaces=window.realFaceDraw;draw()');
      }
     }
    }
   }
  }
  assert.ok(natural?.stable,'ordinary gunblade attack produces visible, physically connected wooden cut material: '+JSON.stringify(natural));
  if(capture)await p.screenshot({path:capture+'-settled.png'});
  const finish=await run(`(()=>{
   const results=[];
   for(const m of [2,4,6]){
    const source=rigidState(Array.from({length:9},(_,i)=>({x:23+i%3,y:35+Math.floor(i/3),m})));
    const piece=fragmentState(source,source.current.filter(c=>c.x!==25),0,0,0);
    const read=(s)=>{g.clearRect(0,0,V,H);drawContinuousBodies([{rigid:s}],1);
      const at=s.ref[1],cos=Math.cos(s.angle),sin=Math.sin(s.angle);
      const x=Math.round(s.x+at.rx*cos-at.ry*sin-cam),y=Math.round(s.y+at.rx*sin+at.ry*cos);
      return [...g.getImageData(x,y,1,1).data];
    };
    const fresh=read(piece),cache=fractureFacePaths.get(piece),fn=drawFractureFaces;
    let flat;
    drawFractureFaces=()=>{};try{flat=read(piece)}finally{drawFractureFaces=fn}
    piece.x+=12;piece.y+=9;piece.angle=Math.PI;
    const rotated=read(piece);
    const masks=[...fractureFaces.get(piece)];
    results.push({m,fresh,flat,rotated,masks,reused:cache===fractureFacePaths.get(piece),sourceUncut:!fractureFaces.has(source)});
   }
   return results;
  })()`);
  for(const r of finish){
   assert.ok(r.sourceUncut&&r.reused);
   assert.deepEqual(r.masks,[[1,2],[3,2],[5,2]],'only the genuinely detached face is highlighted');
   assert.notDeepEqual(r.fresh,r.flat);
   for(let i=0;i<4;i++)assert.ok(Math.abs(r.fresh[i]-r.rotated[i])<=2,'cross section follows the physical body');
  }
  assert.equal(new Set(finish.map(r=>r.fresh.join(':'))).size,3);
  const fixed=await run(`(()=>{
   const x=49,y=26,i=x+y*W;put(x,y,2,0);put(x-1,y,2,0);put(x+1,y,2,0);put(x,y+1,2,0);put(x,y-1,2,0);
   const paint=()=>{draw();const k=(x-cam+y*V)*4;return [...buf.slice(k,k+3)];};
   const intact=paint();setCellDamage(i,.8);const buried=paint();
   put(x,y-1,0);const exposed=paint();setCellDamage(i,0);const exposedIntact=paint();
   return {intact,buried,exposed,exposedIntact};
  })()`);
  assert.deepEqual(fixed.intact,fixed.buried,'a buried scar does not paint a cross section');
  assert.notDeepEqual(fixed.exposed,fixed.exposedIntact,'exposed fixed damage reads differently from a naturally exposed surface');
  assert.deepEqual(errors,[]);
  console.log('PASS real break, contrasting material faces and rotating debris',JSON.stringify({natural,finish}));
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
