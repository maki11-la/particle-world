'use strict';
const assert=require('node:assert/strict'),{harness}=require('./harness.cjs');
(async()=>{const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));try{
 await page.setViewportSize({width:390,height:844});
 await page.addInitScript(()=>{requestAnimationFrame=()=>0;Math.random=()=>.4});
 await page.goto(h.url+'/?scene=adventure&seed=42&renderer=canvas');
 await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'));
 const run=s=>page.evaluate(s=>window.__test.run(s),s);
 const fixture=await run(`(()=>{
  streamRecord(adventure.stream);streamLoad(adventure.stream,-202,98);enemies=[];adventure.waterDrops=[];adventure.drops=[];heat.clear();burning.clear();kicks.clear();dust.length=0;groups=[];
  const x=p.x,y=66,m=2;for(let xx=x-45;xx<x+80;xx++)for(let yy=25;yy<86;yy++)put(xx,yy,yy>=82?2:0,0);
  p.y=y;vy=recoil=xrem=yrem=0;p.dir=1;cam=x-30;
  const left=x+p.w+6,right=left+16,top=57;
  for(let yy=top;yy<82;yy++)for(let xx=left;xx<right;xx++)put(xx,yy,m,-1);
  const i=(left+3)+top*W;
  const testCells=()=>{let n=0;for(let xx=x-45;xx<x+80;xx++)for(let yy=25;yy<82;yy++)if(cellMaterial(xx+yy*W)===m)n++;return n};
  window.rubbleFixture={x,left,right,top,i,testCells};
  draw();const opaque=buf[((top*V+(left+3-cam))*4)+3];
  const masks={packed:actorSolidAt(left+3,top),footing:settledFooting(left+3,top),air:actorSolidAt(left-3,top),
    looseSand:false,flying:false,plant:false,dust:false,kicked:false,occupied:false};
  put(left+3,top,3,-1);masks.looseSand=actorSolidAt(left+3,top);put(left+3,top,2,-1);
  put(left-3,top-8,2,-1);masks.flying=actorSolidAt(left-3,top-8);put(left-3,top-8,0);
  put(left+3,top,4,-1);setFloraTag(i,128);masks.plant=actorSolidAt(left+3,top);put(left+3,top,2,-1);setFloraTag(i,0);
  kicks.set(i,{vx:0,vy:-1,rx:0,ry:0});masks.kicked=actorSolidAt(left+3,top);kicks.delete(i);
  const old=p.x,oldY=p.y;p.x=left+2;p.y=top;masks.occupied=actorSolidAt(left+3,top);p.x=old;p.y=oldY;
  emitDust(left-3+.5,top+.5,2);dust[0].size=1;masks.dust=actorSolidAt(left-3,top);
  g.save();g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,c.width,c.height);drawDust();const dustPixel=Array.from(g.getImageData(left-3-cam,top,1,1).data);g.restore();dust.length=0;
  const before=testCells();
  return {x,left,right,top,width:c.width,opaque,masks,dustPixel,before,old:oldY,lab:playLab,gen:adventure.stream.generation};
 })()`);
 assert.equal(fixture.lab,false);assert.equal(fixture.gen,16);assert.equal(fixture.opaque,255);
 assert.deepEqual(fixture.masks,{packed:true,footing:true,air:false,looseSand:false,flying:false,plant:false,dust:false,kicked:false,occupied:false});
 assert.equal(fixture.dustPixel[3],255,'material chips do not become a translucent overlay');
 // On the real input path, walking against a tall loose-rock mound must not
 // pass directly through the material. It may scale a supported step.
 await page.keyboard.down('KeyD');
 const walk=await run(`(()=>{let before=p.x,penetrated=0;for(let i=0;i<35;i++){sim();for(let yy=p.y;yy<p.y+p.h;yy++)for(let xx=p.x;xx<p.x+p.w;xx++)if(cellMaterial(xx+yy*W)===2&&xx>=rubbleFixture.left&&xx<rubbleFixture.right&&yy>=rubbleFixture.top&&yy<82)penetrated++}
 return {before,end:p.x,y:p.y,penetrated,total:rubbleFixture.testCells(),grounded:grounded()};})()`);
 await page.keyboard.up('KeyD');
 assert.ok(walk.end<fixture.right,'player cannot walk straight through packed rock');assert.equal(walk.penetrated,0);assert.equal(walk.total,fixture.before);
 // A real strike can still move the granular material. It does not turn
 // the packed pile into permanent backdrop collision.
 // Grains may fly out of the fixture box, so count the whole loaded raster.
 const all=()=>run('(()=>{let n=0;for(let i=0;i<N;i++)if(cellMaterial(i)===2)n++;return n+":"+adventure.stream.x+","+adventure.stream.y})()');
 await run('p.x-=5; p.dir=1; 0');const rockBefore=await all();
 await page.keyboard.press('KeyF');
 const hit=await run(`(()=>{let started=!!activeSwing,moved=0,peak=0;const cells=()=>{let set=new Set();const {left,right,top}=rubbleFixture;for(let yy=top-12;yy<82;yy++)for(let xx=left-15;xx<right+15;xx++)if(cellMaterial(xx+yy*W)===2)set.add(xx+yy*W);return set};const initial=cells();for(let i=0;i<90;i++){sim();started||=!!activeSwing;peak=Math.max(peak,kicks.size);const current=cells();let displaced=0;for(const k of initial)if(!current.has(k))displaced++;moved=Math.max(moved,displaced);}
 return {started,ended:!activeSwing,peak,moved,total:rubbleFixture.testCells()};})()`);
 assert.ok(hit.started&&hit.ended);assert.ok(hit.moved||hit.peak,'attack transfers momentum to actual packed grains');assert.equal(await all(),rockBefore,'no grain is lost');
 // Physical material is not a second invisible wall at the old position.
 const open=await run(`(()=>{const {left,right,top}=rubbleFixture;for(let yy=top;yy<82;yy++)for(let xx=left;xx<right;xx++)put(xx,yy,0);
  p.y=66;vy=xrem=yrem=0;return {clear:!actorSolidAt(left+3,top),m:cellMaterial(left+3+top*W)};})()`);
 assert.deepEqual(open,{clear:true,m:0});
 await page.keyboard.down('KeyD');const after=await run(`(()=>{const start=p.x;for(let i=0;i<40;i++)sim();return{start,end:p.x};})()`);await page.keyboard.up('KeyD');assert.ok(after.end>fixture.right);
 console.log('PASS packed material remains opaque and collidable, actor moves after actual material removal, decorative dust/air/flora/flying and natural sand nonblocking',fixture,walk,hit,after);
 assert.deepEqual(errors,[]);
 }finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
