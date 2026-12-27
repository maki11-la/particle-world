const assert=require('node:assert/strict'),{harness}=require('./harness.cjs');
(async()=>{const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));try{
 await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;Math.random=()=>.4});
 await page.goto(h.url+'/?scene=adventure&seed=456&terrain=city');await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'));
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 const fixture=await run(`(()=>{const s=adventure.stream,b=WorldCity.plans(profile.world.seed,1240,2600)[0].buildings[0],en=WorldCity.envelope(b),floor=b.floor-b.rise,door=b.x+en.landing+19;
  streamRecord(s);streamLoad(s,b.x+en.landing+10,floor-16);enemies=[];s.ecoSites=[];battle.hp=100;draw();
  const cells=[];for(let x=door;x<door+6;x++)for(let y=floor-20;y<floor;y++){const i=x-s.x+(y-s.y)*W;cells.push([cellMaterial(i),cellOwner(i)]);}
  return {door,floor,cells,loc:[s.x+p.x,s.y+p.y],clear:!rectOccupied(p.x,p.y)};})()`);
 assert.ok(fixture.clear&&fixture.cells.length===120&&fixture.cells.every(c=>c[0]===4&&c[1]===0),'actual timber door in fixed terrain');
 await page.keyboard.down('ArrowRight');await run('for(let i=0;i<30;i++)sim();draw();0');await page.keyboard.up('ArrowRight');
 const blocked=await run('(()=>{const s=adventure.stream;return [s.x+p.x,p.w,s.y+p.y]})()');
 assert.ok(blocked[0]+blocked[1]<=fixture.door,'normal movement cannot walk through real closed door');
 // Controlled raster damage isolates the portal invariant. Ordinary
 // weapon destruction is separately exercised by city-runtime and
 // city-service-cascade using actual KeyG controls.
 const edit=await run(`(()=>{const s=adventure.stream,x=${fixture.door},y=${fixture.floor};let before=0,after=0;
  for(let xx=x;xx<x+6;xx++)for(let yy=y-20;yy<y;yy++){before+=!!get(xx-s.x,yy-s.y);put(xx-s.x,yy-s.y,0);}
  rebuild();for(let xx=x;xx<x+6;xx++)for(let yy=y-20;yy<y;yy++)after+=!!get(xx-s.x,yy-s.y);draw();return {before,after};})()`);
 assert.deepEqual(edit,{before:120,after:0});
 await page.keyboard.down('ArrowRight');await run('for(let i=0;i<20;i++)sim();draw();0');await page.keyboard.up('ArrowRight');
 const opened=await run('(()=>{const s=adventure.stream;return [s.x+p.x,p.w,s.y+p.y]})()');
 assert.ok(opened[0]>=fixture.door+6,'normal movement passes through physically opened room');
 const saved=await run(`(()=>{const s=adventure.stream,at=[s.x+p.x,s.y+p.y],x=${fixture.door},y=${fixture.floor};streamRecord(s);streamLoad(s,3700,80);streamRecord(s);streamLoad(s,...at);persistProfile();return {m:get(x-s.x,y-10-s.y),valid:!!Expedition.readSave(localStorage.getItem(saveKey)),at};})()`);
 assert.equal(saved.m,0);assert.ok(saved.valid);
 await page.reload();await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'));
 assert.equal(await run(`(()=>{const s=adventure.stream;return get(${fixture.door}-s.x,${fixture.floor}-10-s.y)})()`),0);
 assert.deepEqual(errors,[]);console.log('PASS real upper compartment blocks movement until actual terrain opening; opened portal and position persist',{blocked,opened,saved});
}finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
