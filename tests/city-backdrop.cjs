const assert=require('node:assert/strict');
const City=require('../world-city');const {harness}=require('./harness.cjs');
// Preserve original physical anchoring across raster windows; the
// previous fake cutaway panel implementation is deliberately absent.
let buildings=0,anchorCells=0;
for(const seed of [456,42,0,1,123,777,0xffffffff,0x9e3779b9]){
 const left=1150,w=1530,expected=new Int16Array(w);expected.fill(-32768);
 for(const d of City.plans(seed,left-11,left+w+11))for(const b of d.buildings){const mirror=City.isMirrored(seed,b),x0=Math.max(left,b.x-(mirror?11:0)),x1=Math.min(left+w,b.x+b.w+(mirror?0:11));if(x0<x1){expected.fill(b.floor,x0-left,x1-left);buildings++}}
 const actual=City.anchorFloors(seed,left,w);assert.deepEqual(actual,expected);assert.deepEqual(City.anchorFloors(seed,left+155,w-155),actual.slice(155));for(const n of actual)if(n!==-32768)anchorCells++;
}
assert.ok(buildings>40&&anchorCells>5000);assert.equal(City.drawBackdrop,undefined,'inferred near-building backdrop removed');console.log('city original anchor geometry',{buildings,anchorCells});
(async()=>{const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));try{
 await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;Math.random=()=>.4});await page.goto(h.url+'/?scene=adventure&seed=456&terrain=city');await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream?.cityService'));
 const run=c=>page.evaluate(c=>window.__test.run(c),c);
 const fix=await run(`(()=>{const s=adventure.stream,b=WorldCity.plans(profile.world.seed,1240,2600)[0].buildings[0],en=WorldCity.envelope(b);streamRecord(s);streamLoad(s,b.x+en.landing+8,b.floor-b.rise-16);enemies=[];s.ecoSites=[];snapExpeditionView();draw();return {b,en,wx:b.x+en.landing+45,wy:b.floor-b.rise-10}})()`);
 const sample=()=>run(`(()=>{const s=adventure.stream,x=${fix.wx}-s.x,y=${fix.wy}-s.y;return {m:cellMaterial(x+y*W),pixel:Array.from(g.getImageData(x-cam,y-expViewYPixel,1,1).data),cache:!!s.cityBackdropVisual,services:s.cityService.nodes.length}})()`);
 const before=await sample();assert.equal(before.m,0,'underlying window position is actual air');assert.deepEqual(before.pixel,[104,138,152,255],'empty city bay shows distant sky, not opaque painted wall');assert.ok(!before.cache&&before.services>0);
 // Actual material remains and structural damage is still reflected by
 // the native solver, not inferred from a decorative panel.
 const body=await run(`(()=>{const s=adventure.stream,b=${JSON.stringify(fix.b)};const wx=${fix.wx},y=b.floor-b.rise,i=wx-s.x+(y-s.y)*W,m=cellMaterial(i);for(let x=wx-2;x<=wx+2;x++)for(let yy=y;yy<y+3;yy++)put(x-s.x,yy-s.y,0);rebuild();draw();return{m,cut:cellMaterial(i),services:s.cityService.nodes.length}})()`);
 assert.ok(body.m>0&&body.cut===0&&body.services===before.services);const hole=await sample();assert.deepEqual(hole.pixel,before.pixel);assert.equal(hole.cache,false);
 const saved=await run(`(()=>{const s=adventure.stream,at=[s.x+p.x,s.y+p.y];streamRecord(s);streamLoad(s,3500,74);snapExpeditionView();draw();streamRecord(s);streamLoad(s,...at);snapExpeditionView();draw();persistProfile();return{valid:!!Expedition.readSave(localStorage.getItem(saveKey)),at}})()`);assert.ok(saved.valid);assert.deepEqual((await sample()).pixel,before.pixel);
 await page.reload();await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream?.cityService'));await run('draw();0');assert.deepEqual((await sample()).pixel,before.pixel);assert.equal((await sample()).cache,false);assert.deepEqual(errors,[]);
 console.log('PASS city no artificial near backdrop, actual material damage, real services, distant sky and rebase/reload',{before,hole});
 }finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
