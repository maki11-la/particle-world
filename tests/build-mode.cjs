// Build mode in the real game: placing, joining, removing, saving, and the
// ground rules applying to what was built.
const assert=require('node:assert/strict'),{harness}=require('./harness.cjs');
(async()=>{const h=await harness(),{page}=h,errors=[];try{
 page.on('pageerror',e=>errors.push(e.message));
 await page.setViewportSize({width:390,height:844});
 // A fixed clock keeps the time-budgeted body updates identical between runs.
 await page.addInitScript(()=>{requestAnimationFrame=()=>0;Math.random=()=>.4;let clock=0;performance.now=()=>clock+=.10});
 const run=c=>page.evaluate(c=>window.__test.run(c),c);
 const ready=async()=>{await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'),null,{timeout:90000,polling:100})};
 await page.goto(h.url+'/?scene=adventure&seed=42');await ready();
 await run('draw(1)');

 // A real drag on the canvas places one stone body.
 await page.click('#buildToggle');await page.click('[data-build=stone]');
 // The clicked button keeps focus: Space still jumps and B switches the mode.
 const mode=()=>page.getAttribute('#buildToggle','aria-pressed');
 await run('for(let t=0;t<60;t++)sim()');
 const floor=await run('p.y');
 await page.keyboard.down('Space');
 const top=await run('(()=>{let y=p.y;for(let t=0;t<30;t++){sim();y=Math.min(y,p.y)}return y})()');
 await page.keyboard.up('Space');
 assert.ok(top<floor-3,'jumps while building');assert.equal(await mode(),'true');
 await page.keyboard.press('b');assert.equal(await mode(),'false');
 await page.keyboard.press('b');assert.equal(await mode(),'true');
 await page.click('[data-build=stone]');await run('for(let t=0;t<90;t++)sim();draw(1)');
 const box=await page.locator('#game').boundingBox();
 await page.mouse.move(box.x+box.width*.25,box.y+box.height*.3);await page.mouse.down();
 await page.mouse.move(box.x+box.width*.33,box.y+box.height*.45,{steps:4});await page.mouse.up();
 const dragged=await run('groups.filter(b=>b.built).map(b=>({n:b.cells.length,m:[...new Set(b.materials)]}))');
 assert.equal(dragged.length,1,'one body per drag');assert.ok(dragged[0].n>50);assert.deepEqual(dragged[0].m,[2]);

 const result=await run(`(()=>{
  const out={},built=()=>groups.filter(b=>b.built);
  const run=n=>{for(let t=0;t<n;t++)sim()};
  // A clear bench: flat soil with open air above it.
  enemies=[];adventure.waterDrops=[];groups=[];
  const X=Math.floor(W/2)+60,Y=100;
  for(let y=20;y<H;y++)for(let x=X-40;x<X+80;x++)put(x,y,y<Y?0:1,0);
  rebuild();groups=groups.filter(b=>b.cells.every(i=>i%W<X-40||i%W>=X+80));
  const rect=(x,y,w,h)=>buildCells({x,y,w,h});

  out.terrain=rect(X,Y-2,4,4).length;
  out.self=buildCells({x:Math.floor(p.x),y:Math.floor(p.y),w:2,h:2}).length;

  // Two touching rectangles become one piece; a third apart stays apart.
  buildPlace(rect(X,Y-4,20,4),4);buildPlace(rect(X+4,Y-14,4,10),6);buildPlace(rect(X+40,Y-4,4,4),2);
  out.joined=built().map(b=>b.cells.length).sort((a,b)=>a-b);
  out.mixed=[...new Set(built().find(b=>b.cells.length===120).materials)].sort();

  // Removing the middle leaves two pieces and never touches the ground.
  buildErase({x:X+6,y:Y-20,w:6,h:24});run(60);
  out.split=built().filter(b=>b.cells[0]%W<X+30).length;
  out.ground=[X+6,X+11].every(x=>cellMaterial(x+Y*W)===1);
  out.erasedGround=buildErase({x:X-30,y:Y,w:20,h:10});

  // A tiny placed piece is still a piece after it has rested.
  buildPlace(rect(X+60,Y-2,2,2),2);run(240);
  out.tiny=built().filter(b=>b.cells.length===4).length;

  buildPlace(rect(X+25,Y-1,6,1),GRAVEL);
  out.gravel=[cellMaterial(X+26+(Y-1)*W)===GRAVEL,cellOwner(X+26+(Y-1)*W)];

  // A heavy built column presses into soft soil like any other weight.
  buildPlace(rect(X-30,Y-30,10,30),6);run(240);
  out.sunk=Math.min(...built().find(b=>b.cells.length===300).cells.map(i=>i/W|0))-(Y-30);

  run(240);persistProfile();
  out.saved=built().map(b=>b.cells.length).sort((a,b)=>a-b);
  return out;
 })()`);
 console.log(JSON.stringify(result));
 assert.equal(result.terrain,8,'only empty cells are filled');
 assert.equal(result.self,0,'nothing is placed inside the player');
 assert.deepEqual(result.joined,[16,120]);assert.deepEqual(result.mixed,[4,6]);
 assert.equal(result.split,2);assert.ok(result.ground);assert.equal(result.erasedGround,0);
 assert.ok(result.tiny>=1,'a small placed piece is not turned into grains');
 assert.deepEqual(result.gravel,[true,-1]);
 assert.ok(result.sunk>0,'the built column settles into the soil');

 await page.reload();await ready();
 const after=await run('groups.filter(b=>b.built).map(b=>b.cells.length).sort((a,b)=>a-b)');
 console.log(JSON.stringify({after}));
 assert.deepEqual(after,result.saved,'built pieces survive a reload');
 // Heavy iron dropped onto uneven ground and onto iron stays in one piece:
 // raster points of contact must not crack it into slabs.
 const iron=await run(`(()=>{
  enemies=[];groups=[];adventure.waterDrops=[];const X=Math.floor(W/2)+60;
  for(let y=0;y<H;y++)for(let x=X-40;x<X+100;x++)put(x,y,y<100+((x-X)/9|0)?0:1,0);
  rebuild();groups=[];
  buildPlace(buildCells({x:X,y:30,w:60,h:40}),6);buildPlace(buildCells({x:X+5,y:72,w:34,h:22}),6);
  for(let t=0;t<600;t++)sim();
  return groups.filter(b=>b.built).map(b=>b.cells.length).sort((a,b)=>b-a);
 })()`);
 console.log(JSON.stringify({iron}));
 assert.ok(iron[0]===2400&&iron[1]>=740,'iron resting and landing does not split into slabs');

 // A deep pool must stay on the stored-pair path: overflowing it made a woken
 // lake several times slower.
 const pool=await run(`(()=>{
  groups=[];adventure.waterDrops=[];const X=Math.floor(W/2)+60;
  for(let y=20;y<H;y++)for(let x=X-4;x<X+84;x++)put(x,y,x<X||x>=X+80||y>=110?2:0,0);
  rebuild();groups=[];
  for(let y=60;y<110;y++)for(let x=X;x<X+80;x++)adventure.waterDrops.push(liquidDrop(WATER,x,y));
  const solve=waterPairsDensityDense;let calls=0,overflow=0;
  waterPairsDensityDense=(...x)=>{const q=solve(...x);calls++;if(q.overflow)overflow++;return q};
  for(let t=0;t<120;t++)sim();waterPairsDensityDense=solve;
  return {calls,overflow};
 })()`);
 console.log(JSON.stringify(pool));
 assert.ok(pool.calls>100,'the deep pool uses the dense solver');assert.equal(pool.overflow,0);

 // A standing tree carries a light weight, and snaps under a heavy one.
 await page.reload();await ready();
 const trees=await run(`(()=>{
  enemies=[];groups=[];
  const X=Math.floor(p.x)+120,Y=100;
  for(let y=20;y<H;y++)for(let x=X-40;x<X+40;x++)put(x,y,y<Y?0:1,0);
  const grow=()=>{for(let y=Y-18;y<Y;y++)for(let x=X-1;x<=X+1;x++)put(x,y,4,0);
   adventure.stream.floraTint??=new Uint8Array(N);
   for(let y=Y-18;y<Y;y++)for(let x=X-1;x<=X+1;x++)setFloraTag(x+y*W,129);rebuild()};
  const standing=()=>{let n=0;for(let y=Y-18;y<Y;y++)for(let x=X-1;x<=X+1;x++)if(cellMaterial(x+y*W)===4&&cellOwner(x+y*W)===0)n++;return n};
  const load=(w,h,m)=>{buildPlace(buildCells({x:X-Math.floor(w/2),y:Y-18-h,w,h}),m);for(let t=0;t<240;t++)sim();return standing()};
  grow();const natural=nativePlantAt(X+(Y-2)*W),light=load(5,4,4);
  groups=[];for(let y=20;y<Y;y++)for(let x=X-40;x<X+40;x++)put(x,y,0,0);grow();
  const heavy=load(30,22,6);
  return {natural,light,heavy};
 })()`);
 console.log(JSON.stringify(trees));
 assert.ok(trees.natural);assert.equal(trees.light,54,'a light weight leaves the tree standing');
 assert.ok(trees.heavy<30,'a heavy weight breaks the trunk');
 // Chips broken off a dropped piece become rubble; they do not pile up as
 // bodies that are tested and drawn for ever.
 const chips=await run(`(()=>{
  enemies=[];groups=[];adventure.waterDrops=[];const X=Math.floor(W/2)+60;
  for(let y=0;y<H;y++)for(let x=X-60;x<X+110;x++)put(x,y,y<104?0:2,0);
  rebuild();groups=[];
  buildPlace(buildCells({x:X,y:20,w:60,h:40}),2);buildPlace(buildCells({x:X+8,y:64,w:30,h:16}),2);
  for(let t=0;t<600;t++)sim();
  return groups.filter(b=>b.cells.length>=5&&b.cells.length<16&&b.materials[0]===2).length;
 })()`);
 console.log(JSON.stringify({chips}));
 assert.equal(chips,0,'no chips are left behind as bodies');
 assert.deepEqual(errors,[]);console.log('PASS build mode');
}finally{await h.close?.()}})().catch(e=>{console.error(e);process.exit(1)}).then(()=>process.exit());
