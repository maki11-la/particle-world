'use strict';
const assert=require('node:assert/strict');
const M=require('../expedition.js');
const {harness}=require('./harness.cjs');
const primary='particle-world-expedition-v1',backup=primary+'-backup',ninth=15*M.map.width;
const first=1,second=0xffffffff;
function historical(width,height,legacySeed=601){
 const p=M.fresh(),count=width/M.map.width,cell=(x,y)=>x+y*width;
 p.world.frontierSeed=legacySeed;
 for(const key of ['clock','ecology'])p.world[key].regions=p.world[key].regions.slice(0,count);
 for(const r of M.map.allRooms.slice(count))delete p.world.polity.owners[r.id];
 p.inventory=[{id:'old-axe',base:'boostHammer',rarity:0,level:1,affixes:[]}];
 p.equipped.weapon='old-axe';p.shards=69;
 p.world.terrain={version:1,width,height,fixed:[[cell(410,112),1,0]],loose:[[cell(160,103),1,3]],bodies:[],damage:[],bonds:[]};
 // At the full vertical width the old snapshot already owns this
 // rectangle; smaller saves never described it and get the legacy terrain.
 if(width===M.terrainWidth)for(let y=85;y<112;y++)
  p.world.terrain.fixed.push([cell(ninth+230,y),29,2]);
 p.world.terrain.fixed.sort((a,b)=>a[0]-b[0]);
 return p;
}
(async()=>{
 const h=await harness();
 try{
  async function open({seed,previous=null,fromBackup=false}){
   const page=await h.browser.newPage(),errors=[];
   page.on('pageerror',err=>errors.push(err.message));
   await page.addInitScript(({seed,previous,primary,backup,fromBackup})=>{
    window.requestAnimationFrame=()=>0;window.seedDraws=0;
    Object.defineProperty(crypto,'getRandomValues',{value:array=>{window.seedDraws++;array.fill(seed);return array}});
    if(previous&&!localStorage.getItem(primary)&&!localStorage.getItem(backup)){
     localStorage.setItem(fromBackup?backup:primary,JSON.stringify(previous));
     if(fromBackup)localStorage.setItem(primary,'{broken');
    }
   },{seed,previous,primary,backup,fromBackup});
   await page.goto(h.url+'/?scene=adventure');
   const run=code=>page.evaluate(code=>window.__test.run(code),code);
   const persist=async()=>{
    const s=await run('({ok:persistProfile(),raw:localStorage.getItem(saveKey)})');
    assert.ok(s.ok);
    const save=M.readSave(s.raw);assert.ok(save);
    return save;
   };
   const snapshot=()=>run(`(()=>{
    const logical=captureTerrain();
    const cells=Array.from({length:31},(_,j)=>Array.from({length:40},(_,i)=>{
     const y=82+j,index=${ninth}+230+i+y*W;
     return logical.loose.find(([i,n])=>index>=i&&index<i+n)?.[2]
      ??logical.fixed.find(([i,n])=>index>=i&&index<i+n)?.[2]??(y>=112?2:0);
    }));
    return {seed:profile.world.frontierSeed,generation:profile.world.frontierGeneration??1,
     draws:window.seedDraws,cells,old:get(410,112),loose:get(160,103),shards:profile.shards};
   })()`);
   const proveCold=async plan=>{
    const x=`${ninth}+${plan.shaft.x+4}`,y=plan.chamber.ceiling+1;
    const resident=await run(`[adventure.terraceChunk.resident,get(${x},${y})]`);
    assert.deepEqual(resident,[false,2],'the far cave cells are not resident in the solver');
   };
   return {page,run,persist,snapshot,proveCold,errors};
  }
  const rendered=[];
  for(const seed of [first,second,first]){
   const t=await open({seed});
   try{
    const a=await t.snapshot();
    assert.equal(a.seed,seed);assert.equal(a.generation,3);assert.equal(a.draws,1);
    const plan=M.generateTerraceAddon(seed);
    await t.proveCold(plan);
    assert.equal(a.cells[plan.chamber.ceiling-82][plan.shaft.x+4-230],0,'the physical shaft opens into the seeded chamber');
    assert.equal(a.cells[0][3],1,'original high terrace kept');
    const saved=await t.persist();
    assert.equal(saved.world.frontierGeneration,3);assert.equal(saved.world.frontierSeed,seed);
    // A new profile also records the existing station underpass as a
    // terrain delta. An imported versioned profile can legitimately have no raster.
    if(rendered.length===0){
     const seedOnly=structuredClone(saved);seedOnly.world.terrain=null;
     const q=await open({seed:second,previous:seedOnly});
     try{
      const regenerated=await q.snapshot();
      assert.equal(regenerated.seed,seed);assert.equal(regenerated.generation,3);assert.equal(regenerated.draws,0);
      assert.deepEqual(regenerated.cells,a.cells,'saved versioned seed regenerates the same terrain without a raster');
      await q.proveCold(plan);
      assert.deepEqual(q.errors,[]);
     }finally{await q.page.close()}
    }
    await t.page.reload();
    const b=await t.snapshot();
    assert.deepEqual(b,{...a,draws:0},'same saved seed/version rebuilds the exact same cells despite new browser startup');
    await t.proveCold(plan);
    const cutX=plan.seam.x,cutY=plan.seam.y;
    await t.run("expEnter('frontier7')");
    assert.equal(await t.run('adventure.terraceChunk.resident'),true);
    const oldMat=await t.run(`get(${ninth}+ ${cutX}, ${cutY})`);
    assert.equal(oldMat,6,'mineral has real material');
    await t.run(`put(${ninth}+ ${cutX}, ${cutY},0)`);
    await t.run("expEnter('frontier6')");
    await t.proveCold(plan);
    const archived=await t.persist();
    assert.ok(archived.world.terrain);
    assert.equal(archived.world.frontierChunks,undefined,'only the canonical terrain snapshot is persisted');
    await t.page.reload();
    await t.proveCold(plan);
    await t.run("expEnter('frontier7')");
    assert.equal(await t.run(`get(${ninth}+ ${cutX}, ${cutY})`),0,'saved edited cell must not regenerate from the seed');
    assert.equal((await t.snapshot()).draws,0);
    assert.deepEqual(t.errors,[]);
    rendered.push(a.cells);
   }finally{await t.page.close()}
  }
  assert.deepEqual(rendered[0],rendered[2],'independent sessions with the same seed also agree');
  assert.notDeepEqual(rendered[0],rendered[1],'different seeds create different physical terrain');
  for(const [w,h,fromBackup] of [[2170,132,false],[4650,132,false],[M.terrainWidth,M.terrainHeight,false],[M.terrainWidth,M.terrainHeight,true]]){
   const previous=historical(w,h);
   if(fromBackup)previous.world.terrain=null;
   const t=await open({seed:first,previous,fromBackup});
   try{
    const a=await t.snapshot();
    assert.equal(a.seed,previous.world.frontierSeed);
    assert.equal(a.generation,1);assert.equal(a.draws,0);assert.equal(a.shards,69);
    assert.equal(await t.run('!!adventure.terraceChunk'),false);
    if(!fromBackup){assert.equal(a.old,0);assert.equal(a.loose,3);}
    assert.equal(a.cells[17][19],2,'saved v1 worlds without a new-generation entrance retain solid high terrain');
    const saved=await t.persist();
    assert.equal(saved.world.frontierGeneration,undefined);
    assert.deepEqual(saved.inventory,previous.inventory);
    assert.deepEqual(saved.equipped,previous.equipped);
    await t.page.reload();
    assert.deepEqual(await t.snapshot(),a,'legacy geometry and seed are unchanged after new writes');
    assert.deepEqual(t.errors,[]);
   }finally{await t.page.close()}
  }
  console.log('PASS MAP-025 actual save/reload: independent same/different seed, pristine/edited v3, narrow/horizontal/vertical v1 and legacy backup');
 }finally{await h.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
