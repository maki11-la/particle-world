const assert=require('node:assert/strict'),{harness}=require('./harness.cjs'),E=require('../expedition.js');
(async()=>{const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));try{
 await page.addInitScript(()=>{requestAnimationFrame=()=>0;Math.random=()=>.4});
 await page.goto(h.url+'/?scene=play-lab');const run=s=>page.evaluate(s=>window.__test.run(s),s);
 const r=await run(`(()=>{const results={};const setup=()=>{init(1,true);adventure={naturalReactions:true,waterDrops:[]};tick=6;return adventure;};const at=(x,y)=>x+y*W;
 let w=setup();put(100,51,1);w.waterDrops.push(liquidDrop(WATER,100.5,50.5));materialReactionStep(w);results.mud=[get(100,51),w.waterDrops.length];w.waterDrops.push(liquidDrop(WATER,100.5,50.5));materialReactionStep(w);results.saturated=[get(100,51),w.waterDrops.length];
 w=setup();put(100,51,ASH);w.waterDrops.push(liquidDrop(WATER,100.5,50.5));materialReactionStep(w);results.ashWet=[get(100,51),w.waterDrops.length];
 w=setup();put(100,51,LIMESTONE);w.waterDrops.push(liquidDrop(ACID,100.5,50.5));materialReactionStep(w);results.limestone=[get(100,51),w.waterDrops.map(d=>d.m),steamFX.length>0];
 w=setup();put(100,51,SNOW);w.waterDrops.push(liquidDrop(LAVA,100.5,50.5));materialReactionStep(w);results.lavaSnow=[get(100,51),w.waterDrops.map(d=>d.m),get(100,50),steamFX.length>0];
 w=setup();put(100,51,SNOW);heat.set(at(100,51),.8);meltStep();results.snow=[get(100,51),w.waterDrops.map(d=>d.m)];
 w=setup();put(100,51,MUD);heat.set(at(100,51),.8);meltStep();results.dry=[get(100,51),steamFX.length>0];
 w=setup();put(100,51,HUMUS);heat.set(at(100,51),1);burning.set(at(100,51),{m:HUMUS,age:burnTicks[HUMUS]});burnStep();results.ash=[get(100,51),cellOwner(at(100,51))];
 w=setup();put(100,51,4);heat.set(at(100,51),1);burning.set(at(100,51),{m:4,age:burnTicks[4]});burnStep();results.woodAsh=[get(100,51),cellOwner(at(100,51))];
 w=setup();put(100,51,6);w.waterDrops.push(liquidDrop(WATER,100.5,50.5));for(let i=0;i<NaturalMaterials.wetIronSteps-1;i++)materialReactionStep(w);results.beforeRust=get(100,51);materialReactionStep(w);results.rust=[get(100,51),w.waterDrops.length];w.waterDrops=[liquidDrop(ACID,100.5,50.5)];materialReactionStep(w);results.dissolveRust=[get(100,51),w.waterDrops.map(d=>d.m),steamFX.length>0];return results;
 })()`);
 console.log(r);assert.deepEqual(r,{mud:[12,0],saturated:[12,1],ashWet:[12,0],limestone:[0,['water'],true],lavaSnow:[0,['water'],24,true],snow:[0,['water']],dry:[1,true],ash:[17,-1],woodAsh:[17,-1],beforeRust:6,rust:[18,1],dissolveRust:[0,['water'],true]});
 // The source terrain and saved delta use newly assigned solid IDs only
 // in the independent generation9 save. Old slots keep their validation.
 for(let m=12;m<=18;m++){const p=E.fresh();p.world.streamGeneration=9;p.world.terrain={version:1,width:E.terrainWidth,height:E.terrainHeight,fixed:[[5,1,m]],loose:[],bodies:[],damage:[],bonds:[]};assert.equal(E.readSave(JSON.stringify(p)).world.terrain.fixed[0][2],m);p.world.streamGeneration=8;assert.equal(E.readSave(JSON.stringify(p)),null);}
 assert.deepEqual(errors,[]);console.log('PASS 10 natural material transitions through actual game solver and gen9-only save IDs');
 }finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
