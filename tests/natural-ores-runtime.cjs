'use strict';
const assert=require('node:assert/strict'),{harness}=require('./harness.cjs');
(async()=>{const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));try{
 await page.setViewportSize({width:390,height:844});
 await page.addInitScript(()=>{requestAnimationFrame=()=>0;Math.random=()=>.4});
 await page.goto(h.url+'/?scene=adventure&seed=42');
 await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'));
 const run=s=>page.evaluate(s=>window.__test.run(s),s);
 const fixtureOnly=!!process.env.ORE_FIXTURE_ONLY;
 if(!fixtureOnly){
  const natural=await run(`(()=>{let result={};const s=adventure.stream;streamRecord(s);streamLoad(s,-300,350);for(const m of [19,20,21,22]){let cells=0,exposed=0;for(let i=0;i<N;i++)if(cellMaterial(i)===m){cells++;if(neighborIndices(i).some(j=>!cellMaterial(j)))exposed++;}result[m]={cells,exposed};}return {generation:s.generation,result};})()`);
  console.log('natural ore cells in resident',natural);assert.equal(natural.generation,16);assert.ok(Object.values(natural.result).filter(m=>m.cells>0&&m.exposed>0).length>=2);
 }
 const results=[];
 for(let m of [19,20,21,22]){
  const setup=await run(`(()=>{const s=adventure.stream;streamRecord(s);streamLoad(s,-202,98);enemies=[];adventure.waterDrops=[];heat.clear();burning.clear();kicks.clear();bondScars.clear();
    const x=p.x,y=65;for(let u=x-50;u<x+65;u++){for(let v=y-25;v<y+16;v++)put(u,v,0);for(let v=y+16;v<y+20;v++)put(u,v,7,0);}
    p.x=x;p.y=y;p.dir=1;vy=xrem=yrem=recoil=0;playerInv=playerStun=0;
    for(let u=x+16;u<x+22;u++)for(let v=y-9;v<y+16;v++)put(u,v,${m},0);
    rebuild();cam=Math.round(expViewTarget());snapExpeditionView();
    let count=0;for(let i=0;i<N;i++)if(cellMaterial(i)===${m})count++;
    const attrs={mass:mass[${m}],hard:properties[${m}].hard,bond:bondCapacity(${m},${m},0,1,0,123)};
    draw();return {count,attrs};
  })()`);
  await page.keyboard.press('KeyF');
  const impact=await run(`(async()=>{let hit=false,started=false;for(let t=0;t<55;t++){sim();if(pendingTopology)await new Promise(r=>setTimeout(r,0));started||=!!activeSwing;hit||=!!activeSwing?.terrainTouched||!!activeSwing?.wallRebound;}
    let count=0,owners=0;for(let i=0;i<N;i++)if(cellMaterial(i)===${m})count++;for(const b of groups)if(b.cells.some(i=>cellOwner(i)!==b.id))owners++;return{hit,started,count,owners};})()`);
  results.push({m,setup,impact});
  assert.ok(impact.started&&impact.hit,'actual F makes contact '+m);assert.equal(impact.owners,0);assert.equal(impact.count,setup.count,'ore retained after attack '+m);
 }
 const burned=await run(`(()=>{const i=p.x+35+(p.y-1)*W,x=i%W,y=Math.floor(i/W);put(x,y-1,0);put(x-1,y,0);put(x+1,y,0);put(x,y+1,7,0);put(x,y,21,0);heat.set(i,1);tick+=6-tick%6;burning.set(i,{m:21,age:burnTicks[21]});burnStep();return [cellMaterial(i),cellOwner(i)];})()`);
 assert.deepEqual(burned,[17,-1],'real coal burns into ash');assert.deepEqual(errors,[]);
 if(!fixtureOnly){
  const saved=await run(`(()=>{const s=adventure.stream,x=p.x+44,y=p.y+16,positions=[];for(let m=19;m<=22;m++){const xx=x+m-19;put(xx,y,m,0);positions.push([s.x+xx,s.y+y]);}persistProfile();return {positions,valid:!!Expedition.readSave(localStorage.getItem(saveKey))};})()`);
  assert.ok(saved.valid,'new ore save accepts real solid IDs');
  await page.reload();await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'));
  const restore=await run(`(()=>{const s=adventure.stream;return ${JSON.stringify(saved.positions)}.map(([x,y])=>get(x-s.x,y-s.y));})()`);
  assert.deepEqual(restore,[19,20,21,22]);
 }
 console.log('PASS actual exploration F attack, ore mass conservation, ownership, coal ash and gen16 save (integrated only)',JSON.stringify(results),burned);
}finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
