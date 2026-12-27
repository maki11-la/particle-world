const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const City=require('../world-city'),Stream=require('../world-stream'),Eco=require('../world-ecology'),{harness}=require('./harness.cjs');
const raster=(seed,left,top,w,h)=>{
 const a=new Uint8Array(w*h);
 City.walls.fillTerrain(seed,left,top,w,h,Eco,a,w,0);
 City.walls.landscape(seed,left,top,w,h,Eco,(x,y,m)=>a[(y-top)*w+x-left]=m);
 return {a,get:(x,y)=>a[(y-top)*w+x-left]};
};
let overlap=0,walls=0,kinds=new Set();
for(const seed of [0,1,42,123,456,777,4294967295,2654435769]){
 const left=1240,top=30,w=1100,h=170,all=raster(seed,left,top,w,h),half=raster(seed,1510,top+8,550,120);
 for(let y=top+8;y<top+128;y++)for(let x=1510;x<2060;x++){assert.equal(all.get(x,y),half.get(x,y),'absolute-world generation seam');overlap++;}
 const ds=City.walls.descriptors(seed,left,left+w);
 for(let i=0;i<ds.length;i++){
  const d=ds[i];if(d.x+d.w>=left+w||d.x<left)continue;
  const anchor=City.walls.anchorFloors(seed,d.x,d.w);
  assert.ok(Array.from(anchor).every(v=>v===d.floor));
  for(let x=d.x;x<d.x+d.w;x++){assert.equal(all.get(x,d.floor-1)||0,d.mat);assert.equal(all.get(x,d.floor),2);assert.equal(all.get(x,d.floor+1),2);assert.equal(all.get(x,d.floor-d.h-1),0);}
  if(i>0)assert.ok(ds[i].x-ds[i-1].x-ds[i-1].w>=32,'open arena space between walls');
  kinds.add(d.kind);walls++;
 }
 // Roads are not parcel interiors: every material cell above each true
 // street floor must belong to a real wall descriptor (no roof/slab/shell).
 for(const district of City.plans(seed,left,left+w))for(let x=Math.max(left,district.start);x<Math.min(left+w,district.end);x++){
  const r=City.roadAt(district,x);if(!r)continue;
  const d=ds.find(d=>x>=d.x&&x<d.x+d.w);
  for(let y=Math.max(top,Math.min(r.f,Stream.naturalSurface(seed,x))-16);y<r.f;y++)assert.equal(!!all.get(x,y),!!(d&&y>=d.floor-d.h),'no artificial building material above road');
 }
}
assert.ok(walls>30&&kinds.size===3);console.log('PASS actual wall raster no buildings, grounded walls, open spaces, exact overlap',{walls,overlap,kinds:[...kinds]});
(async()=>{
 const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));
 const preview=process.env.PREVIEW_DIR;
 if(preview)fs.mkdirSync(preview,{recursive:true});
 const snap=async n=>{if(preview)await page.locator('#game').screenshot({path:path.join(preview,n+'.png')})};
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 try{
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;Math.random=()=>.4;let ms=0;performance.now=()=>++ms*.05});
  await page.setViewportSize({width:1050,height:680});
  await page.goto(h.url+'/?scene=adventure&seed=456&terrain=city');await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'));
  const oldKey=await run('saveKey');
  await run('persistProfile();0');
  const old=await page.evaluate(k=>localStorage.getItem(k),oldKey);
  await page.locator('#wallsWorldDemo').click();await page.waitForURL('**/*terrain=walls');await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'));
  const initial=await run(`(()=>{const s=adventure.stream,ds=WorldCity.walls.descriptors(profile.world.seed,1240,2100);return {generation:s.generation,at:[s.x+p.x,s.y+p.y],key:saveKey,solid:rectOccupied(p.x,p.y),start:WorldCity.walls.start(profile.world.seed),valid:!!Expedition.readSave(localStorage.getItem(saveKey)),label:document.getElementById('battleStatus').textContent,ds,props:s.furniture.size,service:s.cityService?.nodes.length??0}})()`);
  assert.equal(initial.generation,5);assert.deepEqual(initial.at,initial.start);assert.ok(initial.valid&&!initial.solid&&initial.label.includes('壁地形'));assert.equal(initial.props,0);assert.equal(initial.service,0);assert.notEqual(initial.key,oldKey);
  assert.equal(await page.locator('#wallsWorldDemo').getAttribute('aria-pressed'),'true');
  const low=initial.ds[0],wood=initial.ds[1];assert.equal(low.kind,'low');assert.equal(wood.kind,'timber');
  await run('enemies=[];adventure.stream.ecoSites=[];for(let i=0;i<5;i++)sim();snapExpeditionView();draw();0');await snap('walls-start');
  await page.keyboard.down('ArrowRight');await run('for(let i=0;i<30;i++)sim();draw();0');await page.keyboard.up('ArrowRight');
  const blocked=await run('(()=>{const s=adventure.stream;return [s.x+p.x,p.w,s.y+p.y]})()');assert.ok(blocked[0]+blocked[1]<=low.x,'real wall blocks walking');
  await page.keyboard.down('ArrowRight');await page.keyboard.press('Space');await run('for(let i=0;i<40;i++)sim();draw();0');await page.keyboard.up('ArrowRight');
  const passed=await run('(()=>{const s=adventure.stream;return [s.x+p.x,p.w,s.y+p.y]})()');
  console.log('actual route',{blocked,passed,low});
  assert.ok(passed[0]>low.x+low.w,'jump over low wall using actual controls');
  await snap('walls-after-jump');
  const setup=await run(`(()=>{const s=adventure.stream,d=${JSON.stringify(wood)};streamRecord(s);streamLoad(s,d.x-20,d.floor-16);enemies=[];s.ecoSites=[];p.dir=1;vy=0;for(let i=0;i<4;i++)sim();snapExpeditionView();draw();return{at:[s.x+p.x,s.y+p.y],len:effectiveTool().length}})()`);
  await snap('walls-before-hit');
  function scan(){return run(`(()=>{const s=adventure.stream,d=${JSON.stringify(wood)},out=[];for(let x=d.x;x<d.x+d.w;x++)for(let y=d.floor-d.h;y<d.floor;y++){let i=x-s.x+(y-s.y)*W;out.push([cellMaterial(i),cellOwner(i),cellDamage(i)])}return out})()`);}
  const before=await scan();
  for(let i=0;i<4;i++){await page.keyboard.press('KeyF');await run('for(let i=0;i<50;i++)sim();draw();0');}
  const after=await scan(),changed=after.filter((c,i)=>c.some((v,j)=>v!==before[i][j])).length;
  console.log('actual hit',{wood,setup,changed,removed:after.filter(c=>c[0]===0).length});
  assert.ok(changed>0,'real ordinary attack alters wall material/bonds');
  await snap('walls-after-hit');
  await run('persistProfile();0');await page.reload();await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'));
  const reload=await scan();assert.ok(reload.some((c,i)=>c.some((v,j)=>v!==before[i][j])),'wall damage remains after reload');
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),oldKey),old,'former city save unchanged');
  assert.deepEqual(errors,[]);console.log('PASS actual UI wall mode, ordinary jump and damage, independent save, reload, no building props');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
