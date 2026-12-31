const assert=require('node:assert/strict'),{harness}=require('./harness.cjs');
(async()=>{const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));try{
 await page.setViewportSize(process.env.CAPTURE_PREFIX?{width:1280,height:800}:{width:844,height:390});
 await page.addInitScript(()=>{requestAnimationFrame=()=>0;localStorage.clear();Math.random=()=>.4;let clock=0;performance.now=()=>clock+=.10});
 await page.goto(h.url+'/?scene=adventure&seed=42&detail=2');await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'),null,{polling:20});
 const run=s=>page.evaluate(s=>window.__test.run(s),s);
 const initial=await run(`(()=>{
  const st=adventure.stream;streamRecord(st);streamLoad(st,-202,98);enemies=[];adventure.drops=[];adventure.waterDrops=[];groups=[];heat.clear();burning.clear();kicks.clear();bondScars.clear();
  const x=p.x+22,y=112;p.y=y-p.h;p.dir=1;vy=xrem=yrem=recoil=0;
  for(let u=0;u<W;u++)for(let v=0;v<y;v++)put(u,v,0,0);
 for(let u=x-38;u<x+55;u++)for(let v=0;v<132;v++)put(u,v,v>=y?7:0,0);
  for(let u=x;u<x+8;u++)for(let v=65;v<y;v++)put(u,v,4,0);
  // Wiping the stage cuts off scraps of the surrounding terrain; they are not
  // part of this test, so leave them where they are.
  // The wiped stage is itself an island: a window reload would drop it whole.
  dropFloating=()=>loosened.clear();
  rebuild();loosened.clear();rngState=0x12345678;cam=Math.max(0,p.x-100);
  const count=()=>{let total=0,loose=0;for(let u=x-38;u<x+55;u++)for(let v=0;v<132;v++){let i=u+v*W;if(cellMaterial(i)===4){total++;if(cellOwner(i)===-1)loose++;}}
   let sizes=groups.map(b=>b.cells.filter(i=>cellMaterial(i)===4&&i%W>=x-38&&i%W<x+55).length).filter(n=>n>0).sort((a,b)=>b-a);
   const faceCount=groups.reduce((n,b)=>n+(b.rigid?fractureFaces.get(b.rigid)?.size||0:0),0);
   return {total,loose,sizes,faceCount,woodFX:adventure.fx.filter(f=>f.material==='wood').length,ownership:groups.every(b=>b.cells.every(i=>cellOwner(i)===b.id))};};
  window.woodCount=count;window.woodX=x;draw();return count();
 })()`);
 if(process.env.CAPTURE_PREFIX)await page.screenshot({path:process.env.CAPTURE_PREFIX+'-intact.png'});
 const strikes=[];
 for(let n=0;n<4;n++){
   await page.keyboard.press('KeyF');
   const first=await run(`(()=>{let peak=0,contact=false,started=false,t=0,face=0;for(;t<50;){sim();t++;started||=!!activeSwing;contact||=!!activeSwing?.terrainTouched||!!activeSwing?.wallRebound;const q=woodCount();face=Math.max(face,q.faceCount);peak=Math.max(peak,q.woodFX);if(${n}===0&&q.sizes.some(n=>n>=6)&&q.faceCount&&t>=24)break;}draw();return {started,contact,peak,t,face,...woodCount()}})()`);
   if(n===0&&process.env.CAPTURE_PREFIX)await page.screenshot({path:process.env.CAPTURE_PREFIX+'-break.png'});
   const rest=await run(`(()=>{let peak=0,contact=false,started=false,face=0;for(let t=${first.t};t<50;t++){sim();started||=!!activeSwing;contact||=!!activeSwing?.terrainTouched||!!activeSwing?.wallRebound;const q=woodCount();face=Math.max(face,q.faceCount);peak=Math.max(peak,q.woodFX);}draw();return {started,contact,peak,face,done:!activeSwing,...woodCount()}})()`);
   strikes.push({...rest,started:first.started||rest.started,contact:first.contact||rest.contact,peak:Math.max(first.peak,rest.peak),face:Math.max(first.face,rest.face)});
   if(n===0&&process.env.CAPTURE_PREFIX)await page.screenshot({path:process.env.CAPTURE_PREFIX+'-first-after.png'});
 }
 if(process.env.CAPTURE_PREFIX)await page.screenshot({path:process.env.CAPTURE_PREFIX+'-after.png'});
 // Compare isolated actual grid and rigid-body scar draw using instrumented strokes.
 const render=await run(`(()=>{
   const x=woodX,y=60,i=x+y*W;
   const old=new Map(bondScars);bondScars.clear();
   for(let j=0;j<5;j++){put(x+j,y,4,0);put(x+j,y+1,4,0);}
   for(let j=0;j<5;j++)bondScars.set(gridKey(i+j,i+j+W),[.3,.6,.82,.96,1][j]);
   const paths=[],stroke=g.stroke,move=g.moveTo,line=g.lineTo;let segments=0;
   g.moveTo=function(...args){segments++;return move.apply(this,args)};
   g.stroke=function(...args){paths.push({style:this.strokeStyle,width:this.lineWidth,segments});segments=0;return stroke.apply(this,args)};
   g.lineTo=function(...args){return line.apply(this,args)};
   try{drawBondCracks();const fixed=paths.splice(0);const s=rigidState(Array.from({length:12},(_,j)=>({x:x+j%6,y:y+Math.floor(j/6),m:4})));
    for(let j=0;j<5;j++)s.links.set(j*12+j+6,[.3,.6,.82,.96,1][j]);
    drawContinuousBodies([{rigid:s}],1);return {fixed,rigid:paths,scars:bondScars.size,links:s.links.size};
   }finally{g.stroke=stroke;g.moveTo=move;g.lineTo=line;bondScars.clear();for(const [k,v]of old)bondScars.set(k,v)}
 })()`);
 console.log(JSON.stringify({initial,strikes,render,errors}));
 assert.deepEqual(errors,[]);assert.equal(initial.total,376);
 assert.ok(strikes.some(s=>s.contact&&s.started));assert.ok(strikes.every(s=>s.total===initial.total&&s.ownership&&s.done));
 if(!process.env.REPORT_ONLY){// A blow opens a notch: connected chips leave it, but no long slab may split
  // off and stand beside the trunk, where it hides how deep the cut is.
  assert.ok(strikes[0].sizes.some(n=>n>=6)&&strikes[0].sizes.every(n=>n<=14)&&strikes[0].face>=4&&strikes.every(s=>s.loose<=5),'thick wood sheds connected splinters instead of individual grains');assert.ok(strikes.every(s=>s.peak===0),'no duplicate decorative wood chips in main gameplay');for(const p of [...render.fixed,...render.rigid])assert.ok(!p.segments||p.segments<=2,'only almost broken bonds are visible');assert.equal(render.scars,5);assert.equal(render.links,5);}
 // A narrow plank remains a valid soft obstruction, rather than making
 // every wooden object stop the weapon like stone.
 await page.goto(h.url+'/?scene=adventure&seed=42&detail=2');
 await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'),null,{polling:20});
 await run(`(()=>{const st=adventure.stream;streamRecord(st);streamLoad(st,-202,98);enemies=[];adventure.drops=[];adventure.waterDrops=[];groups=[];heat.clear();burning.clear();kicks.clear();bondScars.clear();
 const x=p.x+22,y=112;p.y=y-p.h;p.dir=1;vy=xrem=yrem=recoil=0;
 for(let u=0;u<W;u++)for(let v=0;v<y;v++)put(u,v,0,0);
 for(let u=x-38;u<x+55;u++)for(let v=0;v<132;v++)put(u,v,v>=y?7:0,0);
 for(let v=65;v<y;v++)put(x,v,4,0);
 rebuild();loosened.clear();rngState=0x12345678;
 })()`);
 await page.keyboard.press('KeyF');
 const thin=await run(`(()=>{let started=false,bounce=false,age=0,duration=0,soft=0;for(let t=0;t<90;t++){sim();const s=activeSwing;if(!s){if(started)break;continue;}started=true;age=Math.max(age,s.age);duration=s.duration;soft=Math.max(soft,s.softYieldCount||0);bounce||=!!s.wallRebound;}return {started,bounce,age,duration,soft,done:!activeSwing}})()`);
 console.log('thin plank',thin);
 assert.ok(thin.started&&thin.done&&thin.soft>0&&thin.age===thin.duration&&!thin.bounce,'thin wooden plank permits follow-through');
 // The same gameplay rule must keep tagged living wood traversable.
 await page.goto(h.url+'/?scene=adventure&seed=42&detail=2');
 await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'),null,{polling:20});
 const tree=await run(`(()=>{const st=adventure.stream;streamRecord(st);streamLoad(st,-202,98);enemies=[];adventure.drops=[];adventure.waterDrops=[];groups=[];heat.clear();burning.clear();kicks.clear();bondScars.clear();
 const x=p.x+22,y=112;p.y=y-p.h;p.dir=1;vy=xrem=yrem=recoil=0;
 for(let u=0;u<W;u++)for(let v=0;v<y;v++)put(u,v,0,0);
 for(let u=x-38;u<x+55;u++)for(let v=0;v<132;v++)put(u,v,v>=y?7:0,0);
 for(let u=x;u<x+8;u++)for(let v=65;v<y;v++){put(u,v,4,0);setFloraTag(u+v*W,128);}
 rebuild();loosened.clear();rngState=0x12345678;cam=Math.round(expViewTarget());snapExpeditionView();
 window.countTree=()=>{let total=0,tagged=0,solid=0;for(let u=x-38;u<x+55;u++)for(let v=0;v<132;v++){const i=u+v*W;if(cellMaterial(i)===4){total++;if(nativePlantAt(i))tagged++;if(actorSolidAt(u,v))solid++;}}return {total,tagged,solid};};
 draw();return countTree();
 })()`);
 await page.keyboard.press('KeyF');
 const treeAfter=await run(`(()=>{let size=0,trapped=0,contact=false;for(let i=0;i<65;i++){sim();trapped+=Number(rectOccupied(p.x,p.y));contact||=!!activeSwing?.terrainTouched;for(const b of groups)if(b.flora)size=Math.max(size,b.cells.length);}draw();return {...countTree(),size,trapped,contact,done:!activeSwing}})()`);
 console.log('tagged native wood',tree,treeAfter);
 assert.equal(tree.total,376);assert.equal(treeAfter.total,tree.total);assert.equal(treeAfter.tagged,tree.tagged);assert.equal(treeAfter.solid,0);assert.ok(treeAfter.contact&&treeAfter.size>=5&&treeAfter.done&&!treeAfter.trapped);
 if(process.env.CAPTURE_PREFIX)await page.screenshot({path:process.env.CAPTURE_PREFIX+'-tree.png'});
 console.log('PASS main gameplay wooden fracture, conservation and restrained visible scars');
}finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
