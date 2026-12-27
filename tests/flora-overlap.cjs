const assert=require('node:assert/strict'),{harness}=require('./harness.cjs');
(async()=>{const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));try{
 await page.addInitScript(()=>{requestAnimationFrame=()=>0;Math.random=()=>.4});
 const run=s=>page.evaluate(s=>window.__test.run(s),s);
 await page.goto(h.url+'/?scene=adventure&seed=42&terrain=nature');await page.waitForFunction(()=>window.__test?.run('!!adventure'));
 const setup=await run(`(()=>{const s=adventure.stream;
 for(const [gx,gy] of [[-4500,205],[-4500,150],[-6419,225],[-6419,170],[-3000,205],[-8000,170],[-4500,270]]){
 streamLoad(s,gx,gy);enemies=[];s.ecoSites=[];
 for(let x=30;x<W-40;x++)for(let y=16;y<H-20;y++){
  let i=x+y*W;if(cellMaterial(i)!==4||!nativePlantAt(i)||!nativePlantAt(i+W)||nativePlantAt(i-W)||!solidAt(x,y-1))continue;
  let len=1;while(y+len<H&&nativePlantAt(i+len*W))len++;
  if(len<7)continue;
  for(let yy=y+Math.floor(len/2);yy<Math.min(H-p.h-2,y+len+10);yy++){
   let xx=x-6;if(![0,1,2,3,4,5,6].some(d=>actorSolidAt(x,yy+p.h+d)))continue;
   let overlap=0,ok=true;
   for(let v=yy;v<yy+p.h;v++)for(let u=xx;u<xx+p.w;u++){if(actorSolidAt(u,v))ok=false;if(nativePlantAt(u+v*W))overlap++}
   if(!ok||overlap<2)continue;
   const wx=s.x+x,wy=s.y+y,px=s.x+xx,py=s.y+yy;streamLoad(s,px,py);p.x=px-s.x;p.y=py-s.y;p.dir=1;vy=xrem=yrem=recoil=0;enemies=[];s.ecoSites=[];cam=Math.round(expViewTarget());snapExpeditionView();
   window.testNativeCount=()=>{let wood=0,leaf=0;for(let j=0;j<N;j++){if(cellMaterial(j)===4)wood++;if(cellMaterial(j)===5)leaf++;}return [wood,leaf]};
   return {world:[wx,wy],position:[px,py],len,overlap,counts:testNativeCount(),lane:[-1,1].map(d=>{let n=0;while(n<20&&!(()=>{for(let v=p.y;v<p.y+p.h;v++)for(let u=p.x+d*(n+1);u<p.x+d*(n+1)+p.w;u++)if(actorSolidAt(u,v))return true;return false})())n++;return n;})};
  }
 }
 }return null;
 })()`);
 console.log('setup',setup);assert.ok(setup,'reachable native hanging stem');
 await page.keyboard.press('KeyF');
 const result=await run(`(async()=>{let trapped=0,detached=0,largest=0,completed=0,dustN=0,hit=0;
 for(let t=0;t<90;t++){sim();if(pendingTopology)await new Promise(r=>setTimeout(r,0));if(rectOccupied(p.x,p.y))trapped++;if(!activeSwing)completed++;if(activeSwing?.terrainTouched)hit++;dustN=Math.max(dustN,dust.filter(d=>d.m===4||d.m===5).length);for(const b of groups){if(b.materials.every(m=>m===4||m===5)){detached++;largest=Math.max(largest,b.cells.length)}}}
 return {hit,trapped,detached,largest,completed,dustN,counts:testNativeCount(),rect:rectOccupied(p.x,p.y),x:p.x,y:p.y,fragments:groups.filter(b=>b.flora).map(b=>b.cells.length)};
 })()`);
 console.log('result',result); assert.equal(result.trapped,0,'player remains passable during actual swing and detachment');
 assert.ok(result.completed>0,'ordinary swing completed');assert.ok(result.detached>0,'actual detached plant');assert.ok(result.largest>=5&&result.fragments.some(n=>n>=5),'a multi-cell fragment survives the full fall');assert.equal(result.dustN,0);assert.deepEqual(result.counts,setup.counts);
 assert.ok(setup.lane[1]>=10,'right side of actual vine is open before attack');
 await page.keyboard.down('KeyD');assert.equal(await run('keys.right'),true);
 const movement=await run(`(()=>{const start=adventure.stream.x+p.x;let trapped=0;for(let n=0;n<40&&adventure.stream.x+p.x-start<10;n++){sim();if(rectOccupied(p.x,p.y))trapped++}return {dx:adventure.stream.x+p.x-start,trapped,clear:!rectOccupied(p.x,p.y)}})()`);
 await page.keyboard.up('KeyD');assert.equal(await run('keys.right'),false);
 console.log('keyboard movement',movement);assert.ok(movement.dx>=10&&movement.clear&&!movement.trapped,'native direction input escapes cut vine');
  const save=await run(`(()=>{const s=adventure.stream;const cells=[];for(const b of groups)for(const i of b.cells){if(nativePlantAt(i)){let x=i%W,y=Math.floor(i/W);cells.push([x+s.x,y+s.y,cellMaterial(i),floraTag(i)]);if(actorSolidAt(x,y))throw Error('detached cell solid');}}persistProfile();return {cells,at:[s.x+p.x,s.y+p.y],valid:!!Expedition.readSave(localStorage.getItem(saveKey))}})()`);
 console.log('saved',save);assert.ok(save.valid&&save.cells.length>=5);
 await page.reload();await page.waitForFunction(()=>window.__test?.run('!!adventure'));
 const reload=await run(`(()=>{let s=adventure.stream;return {valid:!!Expedition.readSave(localStorage.getItem(saveKey)),count:${JSON.stringify(save.cells)}.filter(([x,y,m,tag])=>{let u=x-s.x,v=y-s.y,i=u+v*W;return get(u,v)===m&&floraTag(i)===tag&&nativePlantAt(i)&&!actorSolidAt(u,v)}).length}})()`);
 console.log('reload',reload);assert.ok(reload.valid&&reload.count===save.cells.length);
 const reentry=await run(`(()=>{const s=adventure.stream,[x,y]=${JSON.stringify(save.at)};streamRecord(s);streamLoad(s,x+3100,y);streamRecord(s);streamLoad(s,x,y);return ${JSON.stringify(save.cells)}.every(([wx,wy,m,tag])=>{let u=wx-s.x,v=wy-s.y,i=u+v*W;return get(u,v)===m&&floraTag(i)===tag&&!actorSolidAt(u,v)})})()`);
 assert.ok(reentry,'same nonblocking cut material on chunk return');
 // Second real attack after ordinary keyboard movement and chunk return.
 await page.keyboard.press('KeyF');
 const second=await run(`(()=>{let active=!!activeSwing,trapped=0;for(let n=0;n<75;n++){sim();if(rectOccupied(p.x,p.y))trapped++;active||=!!activeSwing}return {active,ended:!activeSwing,trapped}})()`);
 assert.ok(second.active&&second.ended&&!second.trapped,'second F attack returns to idle without trapping player');
 console.log('second F',second);
  // Separate fresh touch-capable browser context, same generated vine and ordinary touch buttons.
 const context=await h.browser.newContext({viewport:{width:390,height:844},screen:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1});
 try {
  const mobile=await context.newPage(),cdp=await context.newCDPSession(mobile);
  mobile.on('pageerror',e=>errors.push(e.message));await mobile.addInitScript(()=>{requestAnimationFrame=()=>0;Math.random=()=>.4});
  const mr=s=>mobile.evaluate(s=>window.__test.run(s),s);
  await mobile.goto(h.url+'/?scene=adventure&seed=42&terrain=nature');await mobile.waitForFunction(()=>window.__test?.run('!!adventure'));
  const touchSetup=await mr(`(()=>{const s=adventure.stream,[x,y]=${JSON.stringify(setup.position)};streamLoad(s,x,y);p.x=x-s.x;p.y=y-s.y;p.dir=1;vy=xrem=yrem=recoil=0;enemies=[];s.ecoSites=[];touchMovement.set(false);cam=Math.round(expViewTarget());snapExpeditionView();draw();let overlap=0;for(let j=p.y;j<p.y+p.h;j++)for(let i=p.x;i<p.x+p.w;i++)if(nativePlantAt(i+j*W))overlap++;return {x,overlap,clear:!rectOccupied(p.x,p.y)}})()`);
  assert.ok(touchSetup.overlap>0&&touchSetup.clear);
  const point=async(locator,id)=>{const r=await locator.boundingBox();return {id,x:r.x+r.width*.5,y:r.y+r.height*.5}};
  const attack=await point(mobile.locator('#hitButton'),1),right=await point(mobile.locator('[data-key="right"]'),2);
  const send=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
  await send('touchStart',attack);await send('touchStart',attack,right);
  const press=await mr('({hit:keys.hit,right:keys.right,active:!!activeSwing,sources:controlSources.size})');
  assert.ok(press.hit&&press.right&&press.active&&press.sources>=2,'real simultaneous touch attack and direction');
  const touchMove=await mr(`(()=>{const start=adventure.stream.x+p.x;let trapped=0,active=0;for(let n=0;n<45&&adventure.stream.x+p.x-start<10;n++){sim();if(rectOccupied(p.x,p.y))trapped++;if(activeSwing)active++}return {dx:adventure.stream.x+p.x-start,trapped,active}})()`);
  await send('touchEnd',right);await send('touchEnd');
  const release=await mr('({right:keys.right,hit:keys.hit,sources:controlSources.size})');
  console.log('touch',touchSetup,press,touchMove,release);
  assert.ok(touchMove.dx>=10&&!touchMove.trapped&&touchMove.active>0);assert.ok(!release.right&&!release.hit&&release.sources===0);
  // Real constructed wood behind the traversable flora must not inherit its tag.
  const wall=await mr(`(()=>{const s=adventure.stream,[x,y]=${JSON.stringify(setup.position)};streamRecord(s);streamLoad(s,x,y);p.x=x-s.x;p.y=y-s.y;p.dir=1;vy=xrem=yrem=0;enemies=[];s.ecoSites=[];cancelPlayerAttack();
   const wx=p.x+14,wy=p.y-3;let native=0;
   for(let v=wy;v<wy+23;v++)for(let u=wx;u<wx+9;u++){put(u,v,4);if(nativePlantAt(u+v*W))native++}
   dirty=true;rebuild();return {wx,wy,native,solid:actorSolidAt(wx,p.y+4),tag:floraTag(wx+(p.y+4)*W)};
  })()`);
  assert.equal(wall.native,0);assert.ok(wall.solid&&!wall.tag);
  await mobile.keyboard.press('KeyF');
  const wallAfter=await mr(`(()=>{for(let n=0;n<65;n++)sim();let solid=0,tagged=0;for(let y=${wall.wy};y<${wall.wy}+23;y++)for(let x=${wall.wx};x<${wall.wx}+9;x++){if(cellMaterial(x+y*W)===4&&actorSolidAt(x,y))solid++;if(nativePlantAt(x+y*W))tagged++;}return {solid,tagged}})()`);
  console.log('artificial timber behind native flora',wall,wallAfter);
  assert.ok(wallAfter.solid>0&&!wallAfter.tagged,'deep artificial wall remains a collision surface while plant does not');
 }finally{await context.close()}
  // After a reload a native leaf can be a loose cell; a rigid piece
 // pushed upward in a crowded space must not overwrite that leaf.
 const packed=await run(`(()=>{const s=adventure.stream;streamLoad(s,-4500,104);enemies=[];s.ecoSites=[];p.x=400;p.y=70;vy=-1;xrem=yrem=0;
 for(let x=392;x<422;x++)for(let y=60;y<95;y++)put(x,y,0);
 const x=p.x+2,y=p.y-2,i=x+y*W;for(let u=x-5;u<=x+5;u++)for(let v=y-5;v<=y+5;v++)if(!body(u,v))put(u,v,3,-1);
 put(x,y,5,-1);setFloraTag(i,128);put(x,y+1,4,900);rebuild();
 const load=overheadLoad(),count=()=>{let n=0;for(let q=0;q<N;q++)if(floraTag(q)&128)n++;return n;};
 const before=count(),target=[get(x,y),cellOwner(i),floraTag(i)],py=p.y,parts=load.parts.map(b=>b.cells.length);
 const did=load.blocked?null:liftOverhead(load);
 return {before,after:count(),target,now:[get(x,y),cellOwner(i),floraTag(i)],did,blocked:load.blocked,parts,unchanged:p.y===py};
 })()`);
 console.log('packed leaf / rigid lift',packed);
 assert.equal(packed.blocked,false);assert.deepEqual(packed.parts,[1]);assert.deepEqual(packed.target,[5,-1,128]);
 assert.equal(packed.did,false);assert.equal(packed.before,packed.after);assert.deepEqual(packed.now,packed.target);assert.ok(packed.unchanged);
 assert.deepEqual(errors,[]);
 }finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
