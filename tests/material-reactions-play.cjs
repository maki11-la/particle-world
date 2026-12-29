'use strict';
const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');

(async()=>{
 const h=await harness(),ctx=await h.browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 const page=await ctx.newPage(),errors=[];
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 const select=(id,value)=>page.locator('#playLab'+id).selectOption(String(value));
 const button=name=>page.locator('#playLabPanel').getByRole('button',{name,exact:true}).tap();
 const canvas=page.locator('#game');
 async function tap(tool,x,y,m){
  await select('Tool',tool);
  if(m){await select('Material',m);await select('Size',4)}
  await canvas.scrollIntoViewIfNeeded();
  const box=await canvas.boundingBox();
  const [x0,y0,w,height]=await run('[expViewPixel,expViewYPixel,V,expeditionViewHeight]');
  const scale=Math.min(box.width/w,box.height/height);
  await canvas.tap({position:{x:(x+.5-x0)*scale+(box.width-w*scale)/2,y:(y+.5-y0)*scale+(box.height-height*scale)/2}});
 }
 async function frames(n,name){
  // Input comes entirely from taps. Drive the normal frame loop in fixed
  // increments so slower devices can also inspect the same reaction fronts.
  const state=await run(`(()=>{
   for(let k=0;k<${n};k++)sim();
   draw();
   const drops=adventure.waterDrops||[],count=m=>drops.filter(d=>d.m===m).length;
   const solids=m=>groups.reduce((n,b)=>n+Array.from(b.cells).filter(i=>
    (m===ICE||i%W>70&&i%W<107&&i<W*112)&&cellMaterial(i)===m&&cellOwner(i)===b.id).length,0);
   return {oil:count(OIL),lit:drops.filter(d=>d.burn>0).length,steam:steamFX.filter(v=>!v.acid).length,
    bubbles:steamFX.filter(v=>v.acid).length,lava:count(LAVA),water:count(WATER),acid:count(ACID),
    stone:solids(24),ice:solids(ICE),flames:flameAir.size};
  })()`);
  if(name&&process.env.CAPTURE_PREFIX)await page.screenshot({path:process.env.CAPTURE_PREFIX+'-'+name+'.png'});
  return state;
 }
 page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.addInitScript(()=>window.requestAnimationFrame=()=>0);
  await page.goto(h.url+'/?scene=play-lab');
  await button('一時停止');
  await tap('material',92,111,8);
  await tap('fire',89,111);
  await button('再開');
  const start=await frames(6),spread=await frames(12,'fire');
  assert.ok(start.lit>0&&spread.lit>start.lit&&spread.flames>0,JSON.stringify({start,spread}));
  await tap('water',92,110);
  const cooled=await frames(12,'water');
  assert.ok(cooled.lit===0&&cooled.steam>0&&cooled.oil===spread.oil,JSON.stringify(cooled));
  const end=await frames(132);
  assert.equal(end.oil,cooled.oil,'no delayed reignition');
  assert.equal(end.flames,0,'residual flames have dispersed');

  await button('まっさらにする');
  await tap('material',92,111,9);
  const lava=await frames(6,'lava');
  await tap('water',92,110);
  const stone=await frames(12,'stone');
  assert.ok(stone.stone>lava.stone&&stone.steam>0&&stone.lava<lava.lava,JSON.stringify(stone));
  assert.equal(stone.stone-lava.stone,lava.lava-stone.lava,'every cooled drop becomes a real stone cell');
  await button('まっさらにする');
  // Leave room below the block to avoid melting the stone floor as well.
  await tap('material',92,88,11);
  const ice=await frames(0,'ice');
  await tap('heat',92,88);
  const melted=await frames(6);
  assert.ok(ice.ice>0&&melted.water===ice.ice&&melted.ice===0,JSON.stringify(melted));
  await tap('freeze',92,88);
  const frozen=await frames(54,'frozen');
  assert.equal(frozen.ice,ice.ice,'one water particle per melted and refrozen cell '+JSON.stringify(frozen));
  await button('まっさらにする');
  await tap('material',92,111,10);
  const acid=await frames(0,'acid');
  const etched=await frames(12,'bubbles');
  assert.ok(acid.acid>etched.acid&&etched.bubbles>0,JSON.stringify(etched));
  assert.deepEqual(errors,[]);
  console.log('PASS PHY-014 touch: fire spread, water quench, stone, ice, acid',JSON.stringify({start,spread,cooled,stone,frozen,etched}));
 }finally{await ctx.close();await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
