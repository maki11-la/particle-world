'use strict';
const assert=require('node:assert/strict'),{harness}=require('./harness.cjs');
(async()=>{const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));try{
 await page.setViewportSize({width:844,height:390});await page.addInitScript(()=>{requestAnimationFrame=()=>0});
 await page.goto(h.url+'/?scene=adventure');await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'));
 // Terrain is blitted from a tile atlas that wraps every 320x192 cells. The
 // pieces must meet on whole backing pixels, or the backdrop shows through as
 // a line that travels with the camera.
 const result=await page.evaluate(()=>window.__test.run(`(()=>{
  enemies=[];for(let i=0;i<N;i++)if(!cellMaterial(i))put(i%W,(i/W)|0,2,0);
  const s=adventure.stream;let worst=255,checked=0,splits=0,most=0,calls=0;
  const real=g.drawImage;g.drawImage=function(...args){calls++;return real.apply(this,args)};
  for(let k=0;k<24;k++){
   cam=Math.max(0,Math.min(W-V,((-s.x-V/2+k*7)%320+320)%320));if(cam>W-V)continue;
   draw();
   const top=expViewYPixel,bottom=top+expeditionViewHeight;
   g.save();const m=g.getTransform();g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,c.width,c.height);g.setTransform(m);g.translate(0,-top);calls=0;drawDetailedTerrain(top,bottom);most=Math.max(most,calls);g.restore();
   const left=s.x+cam;if(Math.floor(left/320)!==Math.floor((left+V-1)/320))splits++;
   const data=g.getImageData(0,0,c.width,c.height).data;
   for(let y=8;y<c.height-8;y++)for(let x=8;x<c.width-8;x++){worst=Math.min(worst,data[4*(y*c.width+x)+3]);checked++}
  }
  g.drawImage=real;return {zoom:c.worldZoom,scale:c.worldDetail,worst,checked,splits,most}})()`));
 assert.ok(result.scale===2&&result.zoom>1&&result.splits>0,'the zoomed tile path is exercised across a wrap '+JSON.stringify(result));
 assert.equal(result.most,1,'the zoomed canvas gets the terrain in one draw, with no internal edges '+JSON.stringify(result));
 assert.equal(result.worst,255,'no see-through line between atlas pieces '+JSON.stringify(result));
 assert.deepEqual(errors,[]);console.log('PASS terrain tile seam',JSON.stringify(result));
}finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
