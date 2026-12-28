const assert=require('node:assert/strict'),{harness}=require('./harness.cjs');
(async()=>{const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));try{
 await page.setViewportSize({width:844,height:390});await page.addInitScript(()=>{requestAnimationFrame=()=>0;Math.random=()=>.4});
 await page.goto(h.url+'/?scene=adventure');await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'),null,{polling:20});
 const run=s=>page.evaluate(s=>window.__test.run(s),s);
 // The offscreen canvas deliberately has no #playfield parent or resize
 // callback. The fallback must draw centered at the physical feet, never
 // reference frame-local coordinates that do not exist in this scope.
 await page.evaluate(()=>ElenMotion.load());
 await page.waitForFunction(()=>ElenMotion.load().naturalWidth>0,null,{polling:20});
 for(const dir of [-1,1]){
  const result=await page.evaluate(dir=>{const c=document.createElement('canvas');c.width=264;c.height=132;const ctx=c.getContext('2d');
   const drawn=ElenMotion.draw(ctx,{x:100,y:96,w:7,h:16,dir},0,null,{moving:false});let count=0,l=264,r=-1,t=132,b=-1;
   const a=ctx.getImageData(0,0,264,132).data;for(let i=3;i<a.length;i+=4)if(a[i]){const k=(i-3)/4,x=k%264,y=Math.floor(k/264);count++;l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);}return{drawn,count,l,r,t,b};
  },dir);
  assert.ok(result.drawn&&result.count>20&&result.l<104&&result.r>103&&result.b>=105&&result.b<=112&&result.t<105,'fallback renders at actor in both directions');
 }

 await page.locator('#packOpen').click();await page.locator('#starterWeaponChoice').selectOption('ramStaff');await page.locator('#panelClose').click();
 await page.waitForFunction(()=>ElenMotion.load().naturalWidth>0,null,{polling:20});assert.equal(await run('heldTool'),23);
 await run('draw();0');await page.waitForTimeout(120);await run('draw();0');
 await page.evaluate(()=>window.scrollTo(0,0));if(process.env.CAPTURE_PREFIX)await page.screenshot({path:process.env.CAPTURE_PREFIX+'-standing.png'});
 await page.keyboard.press('KeyF');const frames=await run(`(()=>{const states=[];for(let j=0;j<44;j++){const s=activeSwing;states.push(s?ElenMotion.frame(s,{moving:false}):-1);sim();draw();}return states})()`);
 console.log('real ram staff action frames',frames);
 assert.ok(new Set(frames).size>=7&&!errors.length);
 await page.locator('#packOpen').click();await page.locator('#starterWeaponChoice').selectOption('blade');await page.locator('#panelClose').click();await run('draw();0');
 assert.equal(await run('heldTool'),4);
 assert.deepEqual(errors,[]);console.log('PASS ram staff actual browser fallback, equipment, full attack frames, previous sprite restoration');
 }finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
