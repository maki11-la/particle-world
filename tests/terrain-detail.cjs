const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness();
 try{
   let baseline,actorWidth;
  for(const z of [1,2,4]){
   const page=await h.browser.newPage({viewport:{width:1280,height:800}});
   await page.addInitScript(()=>{requestAnimationFrame=()=>0;Math.random=()=>.4});
   await page.goto(h.url+'/?scene=adventure&seed=42&renderer=canvas&detail='+z);
   await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'),null,{polling:20});
   await page.waitForFunction(()=>ElenMotion.load().naturalWidth>0,null,{polling:20});
   await page.evaluate(()=>window.__test.run('draw()'));
   await page.waitForFunction(()=>{window.__test.run('draw()');return !!document.querySelector('#playfield div[aria-hidden=true] canvas')?.style.width},null,{polling:20});
   await page.evaluate(()=>window.__test.run('draw()'));
   const projection=await page.evaluate(()=>window.__test.run(`(()=>{
    const r=c.getBoundingClientRect(),m=g.getTransform(),worldX=V/2+35,worldY=expeditionViewHeight/2-18;
    const scale=Math.min(r.width/V,r.height/expeditionViewHeight),u=coords({clientX:r.left+r.width/2+35*scale*c.worldZoom,clientY:r.top+r.height/2-18*scale*c.worldZoom});
    const sprite=document.querySelector('#playfield div[aria-hidden=true] canvas');
    return {zoom:c.worldZoom,transform:m.a/c.worldDetail,dx:u.x-expViewPixel-worldX,dy:u.y-expViewYPixel-worldY,sprite:parseFloat(sprite.style.width)};
   })()`));
   assert.equal(projection.zoom,1.12);
   assert.ok(Math.abs(projection.transform-1.12)<1e-6);
   assert.ok(Math.abs(projection.dx)<.001&&Math.abs(projection.dy)<.001,'camera crop is inverted in pointer coordinates');
   actorWidth??=projection.sprite;
   assert.ok(Math.abs(actorWidth-projection.sprite)<1,'character sprite must not shrink when terrain backing pixels increase');
   const out=await page.evaluate(()=>window.__test.run(`(()=>{
    heldTool=23;enemies=[];keys.right=true;draw();
    let uploads=0,still=0,changed=0;
    if(detailTiles){
     for(const t of [detailTiles]){
      const f=t.ctx.putImageData.bind(t.ctx);
      t.ctx.putImageData=(...args)=>{uploads++;return f(...args)};
     }
     draw();still=uploads;
     const i=p.x+(p.y+p.h+4)*W,m=a[i];
     a[i]=0;draw();changed=uploads; a[i]=m;draw();
    }
    const ticks=[];
    for(let j=0;j<45;j++){sim();draw();ticks.push([p.x,p.y,vy,grounded()])}
    return {ticks,still,changed,width:c.width};
   })()`));
   assert.equal(out.width,264*z);
   assert.equal(out.still,0);
   if(z>1)assert(out.changed>0&&out.changed<=4);
   if(z===2){
    const result=await page.evaluate(()=>window.__test.run(`(()=>{
const s=adventure.stream,x=cam+80+((31-(s.x+cam+80)%32+32)%32),y=expViewYPixel+40,i=x+y*W;
for(let py=-3;py<=3;py++)for(let px=-5;px<=5;px++){
 const n=i+px+W*py; a[n]=px<=0?1:LIMESTONE;owner[n]=0;
}
draw();
function read(dx,u){
 const xx=x+s.x+dx,yy=y+s.y,t=detailTiles.slots.find(t=>t?.tx===Math.floor(xx/32)&&t.ty===Math.floor(yy/32));
 const j=(xx&31)+(yy&31)*32;
 return [t.seam[j],t.image.data[4*(2*(xx&31)+u+128*(yy&31))+2]];
}
const mask=read(0,1)[0],before=read(0,1)[1],far=read(-1,1)[0],center=read(-2,1)[0];
a[i+1]=0;draw();const gap=read(0,1);
a[i+1]=6;draw();const metal=read(0,1)[0];
a[i+1]=LAVA;draw();const lava=read(0,1)[0];
a[i+1]=LIMESTONE;draw();const after=read(0,1)[1];
let changed=0;
const pixel=new Uint8ClampedArray(4);
for(let row=0;row<64;row++){
 pixel.set(colors[1]);
 grainSeam(pixel,0,LIMESTONE<<8,31,row,1,0,2,0);
 const expected=pixel[2]===colors[LIMESTONE][2]?LIMESTONE:1;
 if(expected===LIMESTONE)changed++;
 for(let k=0;k<3;k++)if(pixel[k]!==colors[expected][k])throw Error("Unexpected mixed colour");
}
return {mask,far,center,before,gap,metal,lava,after,changed}
})()`));
    assert(result.mask&&result.far&&!result.center);
    assert(result.changed>0&&result.changed<64&&!result.gap[0]);
    assert(!result.metal&&!result.lava&&result.after===result.before);
   }
   baseline??=out.ticks;
   assert.deepEqual(out.ticks,baseline);
   await page.close();
  }
 console.log('PASS grain terrain: physical timeline unchanged, dirty tiles, draw projection, sprite scale and material seam');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
