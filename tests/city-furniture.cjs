const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;Math.random=()=>.4});
  await page.setViewportSize({width:900,height:680});
  const run=s=>page.evaluate(s=>window.__test.run(s),s);
  await page.goto(h.url+'/?scene=adventure&seed=456&terrain=city');
  await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'));
  const inspect=()=>run(`(()=>{let s=adventure.stream;return groups.filter(b=>b.cityFurniture).map(b=>({id:b.cityFurniture,idn:b.id,n:b.cells.length,x:b.rigid?.x+s.x,y:b.rigid?.y+s.y,angle:b.rigid?.angle,vx:b.rigid?.vx,rest:b.rigid?.rest,parked:b.cityFurnitureParked,base:b.foundation.length,weight:b.rigid?.weight,cells:Array.from(b.cells,i=>[i%W+s.x,Math.floor(i/W)+s.y,cellOwner(i),cellMaterial(i),cellDamage(i)]),contacts:Array.from(b.cells).filter(i=>cellOwner(i+W)===0&&cellMaterial(i+W)).length}))})()`);
  let before=await inspect();console.log('resident furniture',before.map(({cells,...r})=>r));
  assert.ok(before.length>2&&before.some(b=>b.id.endsWith(',barrel')&&b.contacts));
  assert.ok(before.every(b=>!b.base&&b.cells.every(c=>c[2]===b.idn)));
  const barrel=before.find(b=>b.id.endsWith(',barrel')&&b.id.includes(',0,')&&b.contacts);
  assert.ok(barrel);
  const setup=await run(`(()=>{const s=adventure.stream,b=groups.find(b=>b.cityFurniture===${JSON.stringify(barrel.id)}),x=Math.min(...b.cells.map(i=>i%W)),y=Math.max(...Array.from(b.cells,i=>Math.floor(i/W)));
    enemies=[];s.ecoSites=[];p.x=x-8;p.y=y+1-p.h;p.dir=1;vy=0;cam=Math.max(0,p.x-80);snapExpeditionView();draw();return [p.x+s.x,p.y+s.y]})()`);
  if(process.env.PREVIEW_DIR)await page.locator('#game').screenshot({path:process.env.PREVIEW_DIR+'/furniture-before.png'});
  await page.keyboard.down('ArrowRight');
  for(let frame=0;frame<15;frame++){
   await run('for(let i=0;i<3;i++)sim();draw();0');
   if(process.env.PREVIEW_DIR)await page.locator('#game').screenshot({path:process.env.PREVIEW_DIR+'/frame'+String(frame).padStart(3,'0')+'.png'});
  }
  await page.keyboard.up('ArrowRight');
  const after=await inspect(),b2=after.find(b=>b.id===barrel.id);
  console.log('push',setup,barrel.x,barrel.angle,b2&&[b2.x,b2.angle,b2.vx,b2.n]);
  assert.ok(b2&&Math.abs(b2.x-barrel.x)>0.3,'normal movement pushes independent barrel');
  if(process.env.PREVIEW_DIR)await page.locator('#game').screenshot({path:process.env.PREVIEW_DIR+'/furniture-after-push.png'});
  assert.ok(Math.abs(b2.angle)>.03,'push changes continuous rigid orientation');
  const snap=()=>run(`(()=>{const s=adventure.stream;streamRecord(s);return JSON.stringify(s.furniture.get(${JSON.stringify(barrel.id)}));})()`);
  const state=await snap();
  const away=await run(`(()=>{const s=adventure.stream,at=[s.x+p.x,s.y+p.y];streamLoad(s,4200,100);streamRecord(s);streamLoad(s,...at);persistProfile();return {valid:!!Expedition.readSave(localStorage.getItem(saveKey)),warn:saveWarning}})()`);
  assert.ok(away.valid&&!away.warn);
  assert.equal(await snap(),state,'moved rigid body identity, pose, native raster and damage survive departure');
  const clipped=await run(`(()=>{const s=adventure.stream,at=[s.x+p.x,s.y+p.y];streamLoad(s,${barrel.x|0},162);const parked=groups.some(b=>b.cityFurniture===${JSON.stringify(barrel.id)}&&b.cityFurnitureParked&&b.frontierDormant);streamRecord(s);streamLoad(s,...at);return parked})()`);
  assert.ok(clipped,'partially resident furniture remains a parked body, not loose gravel');
  assert.equal(await snap(),state,'partial edge transit retains complete original body');
  await run('persistProfile();0');
  await page.reload();await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'));
  assert.equal(await snap(),state,'rigid body survives reload without extra spawn');
  const strikeSetup=await run(`(()=>{let s=adventure.stream,b=groups.find(b=>b.cityFurniture===${JSON.stringify(barrel.id)}),x=Math.min(...Array.from(b.cells,i=>i%W)),y=Math.max(...Array.from(b.cells,i=>Math.floor(i/W)));enemies=[];s.ecoSites=[];p.x=x-10;p.y=y+1-p.h;p.dir=1;vy=0;cam=Math.max(0,p.x-80);snapExpeditionView();draw();
    const id='city-furniture-probe';profile.inventory.push({id,base:'boostHammer',rarity:0,level:1,affixes:[]});Expedition.equip(profile,id);applyEquipment(false);return [p.x+s.x,p.y+s.y]})()`);
  const beforeAttack=await inspect();
  let afterAttack;
  for(let attack=0;attack<4;attack++){
   await page.keyboard.press('KeyF');
   for(let f=0;f<25;f++){
    await run('for(let i=0;i<2;i++)sim();draw();0');
    if(process.env.PREVIEW_DIR&&attack===0)await page.locator('#game').screenshot({path:process.env.PREVIEW_DIR+'/frame'+String(15+f).padStart(3,'0')+'.png'});
   }
   afterAttack=await inspect();
   const pieces=afterAttack.filter(b=>b.id===barrel.id);
   if(pieces.length!==1||pieces[0].n!==b2.n||pieces[0].cells.some(c=>c[4]>0))break;
  }
  const pieces=afterAttack.filter(b=>b.id===barrel.id),cellCount=pieces.reduce((n,b)=>n+b.n,0);
  console.log('native attack',strikeSetup,pieces.map(({cells,...b})=>b),'total',cellCount);
  assert.ok(cellCount<=barrel.n);
  assert.ok(pieces.length!==1||cellCount!==b2.n||pieces[0].cells.some(c=>c[4]>0),'native attack causes material damage or physical fragments');
  const fractured=await snap();
  await run('persistProfile();0');
  await page.reload();await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'));
  assert.equal(await snap(),fractured,'damaged rigid fragments and tombstones survive reload');
  if(process.env.PREVIEW_DIR)await page.locator('#game').screenshot({path:process.env.PREVIEW_DIR+'/furniture-after-attack.png'});
  // Native cut / regroup on a second barrel tests real body fragmentation,
  // including severed bonds and neighboring fixed floor safety.
  const split=await run(`(()=>{const s=adventure.stream,b=groups.find(b=>b.cityFurniture&&b.cityFurniture.endsWith(',2,barrel')&&b.rigid);if(!b)throw Error('upper barrel unavailable');
   const id=b.cityFurniture,x0=Math.min(...Array.from(b.cells,i=>i%W)),x1=Math.max(...Array.from(b.cells,i=>i%W)),y0=Math.min(...Array.from(b.cells,i=>Math.floor(i/W))),y1=Math.max(...Array.from(b.cells,i=>Math.floor(i/W))),n=b.cells.length;
   const floor=Array.from({length:x1-x0+1},(_,j)=>[cellMaterial(x0+j+(y1+1)*W),cellOwner(x0+j+(y1+1)*W)]);
   const old=Array.from(b.cells,i=>[i,cellMaterial(i)]);
   cutLine(x0,Math.floor((y0+y1)/2),x1,Math.floor((y0+y1)/2),1);rebuild();
   const pieces=groups.filter(g=>g.cityFurniture===id),count=pieces.reduce((n,g)=>n+g.cells.length,0),left=old.filter(([i,m])=>cellMaterial(i)===m).length;
   const sameFloor=JSON.stringify(floor)===JSON.stringify(Array.from({length:x1-x0+1},(_,j)=>[cellMaterial(x0+j+(y1+1)*W),cellOwner(x0+j+(y1+1)*W)]));
   persistProfile();return {id,n,count,left,sameFloor,pieces:pieces.map(g=>g.cells.length),state:JSON.stringify(s.furniture.get(id))}
  })()`);
  console.log('native cut',split.id,split.n,split.count,split.left,split.pieces,split.sameFloor);
  assert.ok(split.pieces.length>=2&&split.count===split.left&&split.count<split.n&&split.sameFloor);
  await page.reload();await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'));
  assert.equal(await run(`JSON.stringify(adventure.stream.furniture.get(${JSON.stringify(split.id)}))`),split.state);
  const malformed=await run(`(()=>{const raw=localStorage.getItem(saveKey),bad=[];
   const mutate=fn=>{const copy=JSON.parse(raw),list=copy.world.stream.furniture,body=list.find(e=>e[1].length)[1][0];fn(body,list,copy);bad.push(Expedition.readSave(JSON.stringify(copy))===null)};
   mutate(b=>b.pose[3]=1e100);mutate(b=>b.cells[0][3]=1e13);mutate(b=>b.cells.push(b.cells[0]));mutate((b,list)=>list.push(list[0]));mutate((b,list,copy)=>copy.world.streamGeneration=3);
   return bad;})()`);
  assert.deepEqual(malformed,[true,true,true,true,true]);
  const cost=await run(`(()=>{const s=adventure.stream,at=[s.x+p.x,s.y+p.y],n=[];for(let i=0;i<5;i++){let t=performance.now();streamRecord(s);streamLoad(s,4200,100);streamRecord(s);streamLoad(s,...at);n.push(performance.now()-t)}return n})()`);
  console.log('PC city furniture full roundtrip rebase cost (ms), includes terrain, actors and fluid:',cost);
  assert.deepEqual(errors,[]);
  console.log('PASS actual city independent native furniture / floor separation / player push / rebase / reload');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exit(1)});
