const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const City=require('../world-city'),Stream=require('../world-stream'),Eco=require('../world-ecology'),{harness}=require('./harness.cjs');
const raster=(seed,left,top,w,h)=>{
 const a=new Uint8Array(w*h);
 City.breach.fillTerrain(seed,left,top,w,h,Eco,a,w,0);
 City.breach.landscape(seed,left,top,w,h,Eco,(x,y,m)=>a[(y-top)*w+x-left]=m);
 return {a,get:(x,y)=>a[(y-top)*w+x-left]};
};
let overlap=0,walls=0,kinds=new Set();
for(const seed of [0,1,42,123,456,777,4294967295,2654435769]){
 const left=1240,top=-70,w=1100,h=270,all=raster(seed,left,top,w,h),half=raster(seed,1510,top+8,550,200);
 for(let y=top+8;y<top+208;y++)for(let x=1510;x<2060;x++){assert.equal(all.get(x,y),half.get(x,y),'absolute-world generation seam');overlap++;}
 const ds=City.breach.descriptors(seed,left,left+w);
 for(let i=0;i<ds.length;i++){
  const d=ds[i];if(d.x+d.w>=left+w||d.x<left)continue;
  const anchor=City.breach.anchorFloors(seed,d.x,d.w);
  assert.ok(Array.from(anchor).every(v=>v===d.floor));
  for(let x=d.x;x<d.x+d.w;x++){assert.ok(d.w>=14&&d.h>=80);assert.equal(all.get(x,d.floor-1)||0,d.mat);assert.equal(all.get(x,d.floor),2);assert.equal(all.get(x,d.floor+1),2);assert.equal(all.get(x,d.floor-d.h-1),0);}
  if(i>0)assert.ok(ds[i].x-ds[i-1].x-ds[i-1].w>=32,'open arena space between walls');
  kinds.add(d.kind);walls++;
 }
 // Roads are not parcel interiors: every material cell above each true
 // street floor must belong to a real wall descriptor (no roof/slab/shell).
 for(const district of City.plans(seed,left,left+w))for(let x=Math.max(left,district.start);x<Math.min(left+w,district.end);x++){
  const r=City.roadAt(district,x);if(!r)continue;
  const d=ds.find(d=>x>=d.x&&x<d.x+d.w);
  for(let y=Math.max(top,Math.min(r.f,Stream.naturalSurface(seed,x))-16);y<r.f;y++)assert.equal(!!all.get(x,y),!!(d&&y>=d.floor-d.h&&(!(d.floor-y>=11&&d.floor-y<=23)||x-d.x<5)&&(!(d.floor-y>23&&(d.floor-y)%(d.kind==='masonry'?12:20)<=1)||(x-d.x>=Math.floor(d.w/2)-(d.kind==='masonry'?1:2)&&x-d.x<Math.floor(d.w/2)+(d.kind==='masonry'?1:2)))),'no artificial building material above road');
 }
}
assert.ok(walls>30&&kinds.size===3);console.log('PASS thick wall raster, grounded physical joints, open spaces, exact overlap',{walls,overlap,kinds:[...kinds]});
(async()=>{
 const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));
 const preview=process.env.PREVIEW_DIR;
 if(preview)fs.mkdirSync(preview,{recursive:true});
 const snap=async n=>{if(preview)await page.locator('#game').screenshot({path:path.join(preview,n+'.png')})};
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 let frame=0;
 const frameSnap=()=>snap('frame'+String(frame++).padStart(4,'0'));
 const ticks=async n=>{
  for(let i=0;i<n;i+=preview?5:n){
   await run('for(let i=0;i<'+Math.min(preview?5:n,n-i)+';i++)sim();draw();0');
   if(preview)await frameSnap();
  }
 };
 const boot=async mode=>{await page.goto(h.url+'/?scene=adventure&seed=456&terrain='+mode);await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'))};
 const pos=()=>run('(()=>{const s=adventure.stream;return {x:s.x+p.x,y:s.y+p.y,w:p.w,h:p.h,grounded:grounded(),solid:rectOccupied(p.x,p.y),hp:battle.hp}})()');
 try{
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;Math.random=()=>.4;let ms=0;performance.now=()=>++ms*.05});
  await page.setViewportSize({width:1050,height:680});
  await boot('city');await run('persistProfile();0');const oldKey=await run('saveKey'),old=await page.evaluate(k=>localStorage.getItem(k),oldKey);
  await page.locator('#wallsWorldDemo').click();await page.waitForURL('**/*terrain=walls');await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'));
  await run('persistProfile();0');const wallKey=await run('saveKey'),oldWall=await page.evaluate(k=>localStorage.getItem(k),wallKey);

  await page.locator('#breachWorldDemo').click();await page.waitForURL('**/*terrain=breach');await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'));
  const initial=await run(`(()=>{const s=adventure.stream,ds=WorldCity.breach.descriptors(profile.world.seed,1240,2100);return {generation:s.generation,at:[s.x+p.x,s.y+p.y],key:saveKey,solid:rectOccupied(p.x,p.y),start:WorldCity.breach.start(profile.world.seed),valid:!!Expedition.readSave(localStorage.getItem(saveKey)),label:document.getElementById('battleStatus').textContent,ds,props:s.furniture.size,service:s.cityService?.nodes.length??0,view:[V,expeditionViewHeight]}})()`);
  assert.equal(initial.generation,6);assert.deepEqual(initial.at,initial.start);assert.ok(initial.valid&&!initial.solid&&initial.label.includes('破壊進行'));assert.equal(initial.props,0);assert.equal(initial.service,0);assert.notEqual(initial.key,oldKey);assert.notEqual(initial.key,wallKey);
  assert.deepEqual(initial.view,[264,132],'no camera shrink/zoom');
  assert.equal(await page.locator('#breachWorldDemo').getAttribute('aria-pressed'),'true');
  const wall=initial.ds[0];assert.ok(wall.w>=14&&wall.h>=80);
  // Enemy AI is disabled only to isolate ordinary locomotion and physical
  // wall interactions in this replay. The existing game is otherwise unchanged.
  await run('enemies=[];adventure.stream.ecoSites=[];0');await ticks(5);await snap('walls-start');
  const scan=()=>run(`(()=>{const s=adventure.stream,d=${JSON.stringify(wall)},cells=[],fixedAbove=[];for(let y=d.floor-d.h;y<d.floor;y++)for(let x=d.x;x<d.x+d.w;x++){let i=x-s.x+(y-s.y)*W;if(i<0||i>=W*H)throw Error('wall not resident');let m=cellMaterial(i);cells.push(m);if(m&&y<d.floor-20&&cellOwner(i)===0)fixedAbove.push(i)}return{cells,fixedAbove:fixedAbove.length,groups:groups.filter(g=>!g.foundation?.length).map(g=>g.cells.length),pos:[s.x+p.x,s.y+p.y]}})()`);
  const intact=await scan(),startCount=intact.cells.filter(Boolean).length;
  await page.keyboard.down('ArrowRight');await ticks(20);await page.keyboard.up('ArrowRight');
  const blocked=await pos();assert.ok(blocked.x+blocked.w<=wall.x,'physical solid wall blocks walking');await snap('walls-blocked');
  await page.keyboard.down('ArrowRight');await page.keyboard.press('Space');await ticks(10);await page.keyboard.press('Space');await ticks(50);await page.keyboard.up('ArrowRight');
  const notJumped=await pos();assert.ok(notJumped.x+notJumped.w<=wall.x&&notJumped.grounded,'actual double jump cannot pass high wall');
  assert.deepEqual((await scan()).cells,intact.cells,'jump does not damage barrier');
  let strikes=0,maxReleased=0,passed=null;
  for(;strikes<14;){
   // Give the original authored melee swing a short approach, then walk
   // toward the surface. These are real Arrow/F key events throughout.
   await page.keyboard.down('ArrowLeft');await ticks(3);await page.keyboard.up('ArrowLeft');
   await page.keyboard.down('ArrowRight');await ticks(1);await page.keyboard.up('ArrowRight');
   await page.keyboard.press('KeyF');strikes++;await ticks(50);
   const impact=await scan();maxReleased=Math.max(maxReleased,...impact.groups,0);
   await page.keyboard.down('ArrowRight');await ticks(16);await page.keyboard.up('ArrowRight');
   const moved=await pos();if(moved.x>wall.x+wall.w+2){passed=moved;break;}
  }
  assert.ok(passed,'ordinary attacks and walking breach the actual wall, no skip/teleport');
  assert.ok(maxReleased>=100,'large physical upper wall actually detached');
  await ticks(100);const landed=await pos(),after=await scan();const remaining=after.cells.filter(Boolean).length;
  assert.ok(landed.grounded&&!landed.solid&&landed.x>wall.x+wall.w&&landed.hp>0&&landed.y===wall.floor-landed.h,'reaches far side on street level, not a jump bypass');
  assert.ok(remaining<startCount*.25&&after.fixedAbove===0,'upper obstruction genuinely gone');
  await snap('walls-after-breach');
  console.log('actual breach route',{wall,blocked,notJumped,strikes,maxReleased,startCount,remaining,landed});
  await run('persistProfile();0');await page.reload();await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'));
  const reloaded=await pos(),reload=await scan();assert.deepEqual([reloaded.x,reloaded.y],[landed.x,landed.y]);assert.deepEqual(reload.cells,after.cells,'destroyed wall persists exactly after reload');
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),oldKey),old,'old city save untouched');
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),wallKey),oldWall,'old small-wall save untouched');
  await page.setViewportSize({width:390,height:844});await run('draw();0');await snap('walls-phone');
  const phone=await run('({view:[V,expeditionViewHeight]})');
  assert.deepEqual(phone.view,[264,132]);
  assert.deepEqual(errors,[]);console.log('PASS actual high-wall breach, unchanged camera, old saves, reload and mobile viewport');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
