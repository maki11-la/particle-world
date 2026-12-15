// An explicitly old width is essential: a fresh save constructed by the
// current executable would already have expanded cell indices.
const assert=require('node:assert/strict');
const M=require('../expedition.js');
const {harness}=require('./harness.cjs');
const old=2170,cell=(x,y)=>x+old*y,save=M.fresh();
delete save.world.frontierSeed;
for(const key of ['clock','ecology'])save.world[key].regions=save.world[key].regions.slice(0,7);
for(const room of M.frontierRooms)delete save.world.polity.owners[room.id];
save.shards=78;
save.inventory.push({id:'pack-item',base:'boostHammer',level:1,rarity:0,affixes:[]});
save.equipped.weapon='pack-item';
Object.assign(save.world,{
 home:{room:'workshop',x:126,y:96},parts:[{side:1,kind:'floor',material:'wood'}],
 storage:[{id:'storage-item',base:'charm',level:1,rarity:0,affixes:[]}],materials:{wood:11,metal:4},
 terrain:{version:1,width:old,height:132,
  // A single RLE cut wraps from the last old X to X=0, NOT into new land.
  fixed:[[cell(410,112),1,0],[cell(old-1,126),2,0]],loose:[[cell(160,103),1,3]],
  bodies:[{runs:[[cell(101,110),2,4],[cell(101,111),2,4]],feet:[cell(101,111),cell(102,111)]}],
  damage:[[cell(old-3,125),1.125]],bonds:[[cell(old-3,125),cell(old-2,125),.55],[cell(5,126),cell(5,127),.35]]}
});
save.checkpoint={room:'workshop',hp:53,rooms:[{id:'hall',hp:[0,0],wall:[],drops:[]},{id:'workshop',hp:[0,0,0],wall:[],drops:[]}]};
assert.ok(M.readSave(JSON.stringify(save)));
(async()=>{
 const h=await harness(),{page}=h,errors=[];
 page.on('pageerror',err=>errors.push(err.message));
 try{
  await page.addInitScript(data=>{
   window.requestAnimationFrame=()=>0;
   const key='particle-world-expedition-v1';
   if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(data));
  },save);
  await page.goto(h.url+'/?scene=adventure');
  const run=code=>page.evaluate(code=>window.__test.run(code),code);
  for(let load=0;load<2;load++){
   if(load)await page.reload();
   const s=await run(`(()=>{
    const built=intactBody(profile.world.parts[0]),body=groups.find(b=>b.cells.includes(101+110*W));
    return {room:adventure.room,hp:battle.hp,
     oldCells:[get(410,112),get(2169,126),get(0,127),get(160,103),get(101,110)],
     feet:Array.from(body.foundation,i=>[i%W,Math.floor(i/W)]),
     floor:Array.from(built.cells,i=>a[i]),saved:persistProfile(),raw:localStorage.getItem(saveKey)};
   })()`);
   assert.equal(s.room,'workshop');assert.equal(s.hp,53);assert.equal(s.saved,true);
   assert.deepEqual(s.oldCells,[0,0,0,3,4]);assert.deepEqual(s.feet,[[101,111],[102,111]]);
   assert.deepEqual(s.floor,Array(10).fill(4));
   const restored=M.readSave(s.raw);assert.ok(restored);
   for(const k of ['inventory','equipped','shards'])assert.deepEqual(restored[k],save[k],k);
   for(const k of ['home','parts','storage','materials'])assert.deepEqual(restored.world[k],save.world[k],k);
   const t=restored.world.terrain,w=t.width;
   assert.equal(w,M.terrainWidth);assert.ok(w>old);
   assert.ok(t.damage.some(([i,d])=>i===old-3+w*125&&d===1.125));
   for(const [a,b,d] of save.world.terrain.bonds){
    const translate=i=>i%old+Math.floor(i/old)*w;
    assert.ok(t.bonds.some(([i,j,s])=>i===translate(a)&&j===translate(b)&&s===d));
   }
  }
  assert.deepEqual(errors,[]);console.log('PASS frontier: v1 width migration, row wrap, support, material, damage, bonds, owned base and gear after reload');
 }finally{await h.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
