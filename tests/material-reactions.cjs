'use strict';
const assert=require('node:assert/strict');
const E=require('../expedition.js');
const {harness}=require('./harness.cjs');

// Preserve every old solid ID, and reject liquid IDs in the solid RLE.
for(const m of [0,1,2,3,4,5,6,7,8,9,10,11,12]){
 const save=E.fresh();
 save.world.terrain={version:1,width:E.terrainWidth,height:E.terrainHeight,
  fixed:[[5,1,m]],loose:[],bodies:[],damage:[],bonds:[]};
 const restored=E.readSave(JSON.stringify(save));
 assert.equal(restored?.world.terrain.fixed[0][2]??null,m<=7||m===11?m:null);
}
(async()=>{
 const h=await harness(),page=h.page,errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 try{
  await page.addInitScript(()=>window.requestAnimationFrame=()=>0);
  await page.goto(h.url+'/?scene=play-lab');
  // Use the actual solver on an empty grid. No frame timer or climate noise.
  const scene=code=>run(`(()=>{
   init(1,true);facility={waterDrops:[]};
   const ds=facility.waterDrops,at=(x,y)=>x+y*W;
   const drop=(m,x=100,y=50)=>{const d=liquidDrop(m,x+.5,y+.5);ds.push(d);return d};
   const step=(n=1)=>{for(let k=0;k<n;k++){tick+=6;thermalStep()}};
   ${code}
  })()`);
  assert.deepEqual(await scene('return [OIL,LAVA,ACID,ICE]'),[8,9,10,11]);
  const fire=await scene(`
   const oil=drop(OIL),second=drop(OIL,101),third=drop(OIL,102);
   flameAir.set(at(100,50),1);step(2);
   const burning=[oil,second,third].filter(d=>d.burn>0).length;
   const oxygen=airDeficit.size;step(12);
   return [burning,oxygen>0,ds.length,flameAir.size>0];
  `);
  assert.deepEqual(fire,[3,true,0,true],'oil spreads by flame and burns away faster than wood');
  assert.deepEqual(await scene(`
   const oil=drop(OIL);put(100,51,2);addHeat(at(100,51),.45);step();
   const lit=oil.burn>0;drop(WATER,100,49);step(12);
   return [lit,oil.burn,ds.length,flameAir.size];
  `),[true,0,2,0],'water quenches oil without consuming the fuel');
  assert.deepEqual(await scene(`
   const oil=drop(OIL);igniteAt(100,50);step();
   const water=drop(WATER,101);let relit=false;
   // A nearby flame can outlast the wet interval of one splash.
   for(let k=0;k<15;k++){
    flameAir.set(at(100,49),.8);step();relit ||= oil.burn>0;
   }
   water.x+=6;step(6);igniteAt(100,50);step();
   return [relit,oil.burn>0];
  `),[false,true],'oil stays quenched in contact with water and can ignite again after drying');
  assert.ok(await scene(`
   const oil=drop(OIL);igniteAt(100,50);airDeficit.set(at(100,50),1);step();
   return !oil.burn&&!flameAir.size;
  `),'oxygen-starved oil cannot burn');
  for(const reverse of [false,true]){
   assert.deepEqual(await scene(`
    drop(LAVA);drop(WATER,101);if(${reverse})ds.reverse();
    tick=5;thermalStep();const before=[ds.length,get(100,50),steamFX.length];
    tick++;thermalStep();
    return [before,ds.length,get(100,50),steamFX.length,groups.some(b=>b.cells.includes(at(100,50)))];
   `),[[2,0,0],0,24,3,true],'water and lava react once, on the heat cadence, in either order');
  }
  assert.deepEqual(await scene(`
   drop(LAVA);put(99,50,4);put(101,50,5);put(100,51,2);
   const oil=drop(OIL,100,49);step();
   const first=heat.get(at(100,51));step();
   return [burning.has(at(99,50)),burning.has(at(101,50)),oil.burn>0,first>0,heat.get(at(100,51))>first];
  `),[true,true,true,true,true],'lava ignites wood, leaves and oil and keeps heating nearby surfaces');
  assert.deepEqual(await scene(`
   put(100,51,ICE);drop(LAVA);step();
   return [get(100,50),get(100,51),ds.map(d=>d.m),molten.size];
  `),[24,0,['water'],0],'lava and ice become obsidian and water');
  for(const m of [1,2,4]){
   assert.deepEqual(await scene(`
    put(100,51,${m},${m===1?-1:0});put(101,50,${m});drop(ACID);step(2);
    return [ds.length,[get(100,51),get(101,50)].sort(),steamFX.some(v=>v.acid)];
   `),[0,[0,m],true],'one acid drop consumes one solid cell and bubbles');
  }
  assert.deepEqual(await scene(`
   drop(ACID);drop(WATER,101);put(100,51,4);step();
   return [ds.map(d=>d.m),get(100,51),steamFX.length];
  `),[['water'],4,0],'dilution wins over corrosion');
  assert.deepEqual(await scene(`
   drop(LAVA);drop(LAVA,102);drop(WATER,101);step();
   return [ds.map(d=>d.m),[get(100,50),get(102,50)].sort(),steamFX.length];
  `),[[9],[0,24],3],'a shared water drop can only cool one lava drop');
  assert.deepEqual(await scene(`
   drop(LAVA,100.4);drop(WATER,101.6);put(101,50,6);step();
   return [ds.length,get(101,50),steamFX.length];
  `),[2,6,0],'drops a short distance apart cannot react through a wall');
  assert.deepEqual(await scene(`
   const d=drop(WATER);d.t=-1;
   for(const i of [at(100,50),...neighborIndices(at(100,50))])put(i%W,Math.floor(i/W),6);
   step();const trapped=[ds.length,get(100,50)];
   put(100,49,0);step();return [trapped,ds.length,get(100,49)];
  `),[[1,6],0,11],'freezing waits for space instead of overwriting terrain or losing water');
  assert.deepEqual(await scene(`
   put(100,50,ICE);heatAt(100,50);step();
   const melted=[ds.length,ds[0]?.m,get(100,50),molten.size];
   ds[0].t=-1;step();return [melted,ds.length,get(100,50)];
  `),[[1,'water',0,0],0,11],'ice melts into a fluid particle and strongly chilled water refreezes');
  assert.deepEqual(await scene(`
   put(100,50,6);addHeat(at(100,50),1);step();
   return [molten.size,[...molten.values()][0]?.m,ds.length];
  `),[1,6,0],'metal still uses the molten layer');
  assert.deepEqual(await scene(`
   put(100,51,4);heat.set(at(100,51),.9);
   for(const m of [ACID,OIL,LAVA])waterMove(liquidDrop(m,100.5,50.9),0,.3);
   const hot=heat.get(at(100,51));waterMove({x:100.5,y:50.9,vx:0,vy:0},0,.3);
   return [hot,heat.get(at(100,51)),steamFX.length];
  `),[.9,.08,3],'only ordinary water cools through swept water contact, including old untyped drops');
  const layers=await scene(`
   for(let x=90;x<=101;x++)put(x,100,2);
   for(let y=75;y<100;y++){put(90,y,2);put(101,y,2)}
   for(let n=0;n<32;n++){
    drop(OIL,92+n%8,96+(n>>3));
    drop(WATER,92+n%8,92+(n>>3));
   }
   for(let k=0;k<160;k++){tick++;waterRelax(facility);thermalStep()}
   return [OIL,WATER].map(m=>{
    const layer=ds.filter(d=>d.m===m),ys=layer.map(d=>d.y).sort((a,b)=>a-b),xs=layer.map(d=>d.x);
    return [layer.length,ys[3],ys[16],ys[28],Math.max(...xs)-Math.min(...xs)];
   });
  `);
  assert.deepEqual(layers.map(l=>l[0]),[32,32],'separation preserves both liquids');
  assert.ok(layers[0][3]<layers[1][1]&&layers[0][4]>8,'oil rises from below water and spreads across it '+JSON.stringify(layers));
  const paints=await scene(`
   const canvas=document.createElement('canvas');canvas.width=V;canvas.height=H;
   const ctx=canvas.getContext('2d');
   return [WATER,OIL,LAVA,ACID].map(m=>{
    ds.length=0;
    for(let x=99;x<=101;x++)for(let y=49;y<=51;y++)drop(m,x,y);
    const before=JSON.stringify(ds);
    ctx.clearRect(0,0,V,H);renderGameWater(ctx,facility);
    if(JSON.stringify(ds)!==before)throw Error('render mutated liquid');
    return Array.from(ctx.getImageData(100,50,1,1).data);
   });
  `);
  assert.equal(new Set(paints.map(c=>c.slice(0,3).join())).size,4,'four distinct liquid colors');
  assert.ok(paints.every(c=>c[3]>0),'all liquids are visible');
  const reads=await run(`[620,4960].map(width=>{
   init(1,true,false,width,132);
   const original=cellMaterial;
   let reads=0;
   try{
    cellMaterial=i=>{reads++;return original(i)};
    const world={waterDrops:[liquidDrop(WATER,30,50)]};
    materialReactionStep(world);const water=reads;
    world.waterDrops.push(liquidDrop(LAVA,100,50),liquidDrop(ACID,150,50));
    materialReactionStep(world);
    return [N,water,reads];
   }finally{cellMaterial=original}
  })`);
  assert.ok(reads[0][1]===0&&reads[0][2]>0&&reads[0][2]<=20,'only local contacts need raster reads');
  assert.deepEqual(reads[0].slice(1),reads[1].slice(1),'expanding the grid does not expand reaction work');
  assert.deepEqual(errors,[]);
  console.log('PASS PHY-014 contacts, phases, oxygen, timing, save IDs, density, render and sparse reads',JSON.stringify({layers,reads}));
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
