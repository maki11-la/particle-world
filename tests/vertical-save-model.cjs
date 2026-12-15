'use strict';
const assert=require('node:assert/strict');
const M=require('../expedition.js');

const roomWidth=M.map.width,oldHeight=132;
const oldWidths=Array.from({length:13},(_,i)=>(i+3)*roomWidth);
const terrain=(width,height)=>({
 version:1,width,height,fixed:[],loose:[],bodies:[],damage:[],bonds:[]
});
const readTerrain=t=>{
 const save=M.fresh();
 save.world.terrain=t;
 return M.readSave(JSON.stringify(save))?.world.terrain??null;
};
assert.equal(roomWidth,310);
assert.equal(M.terrainWidth,4960);
assert.equal(M.terrainHeight,164);
assert.equal(M.frontierRooms.at(-1).id,'frontier8');
assert.equal(M.frontierRooms.at(-1).name,'段丘の採掘跡');
assert.equal(M.frontierRooms[7].extract,280,'old return landmark is not removed');
assert.equal(M.frontierRooms[8].extract,303);
const climate=M.regionalClimate('frontier8');
assert.ok(Number.isFinite(climate.temperature)&&Number.isFinite(climate.humidity));
assert.deepEqual(M.generateFrontier(M.frontierSeed,8),M.generateFrontier(M.frontierSeed,8));
assert.equal(M.generateFrontier(M.frontierSeed,8).heights.length,310);

for(const w of oldWidths)assert.deepEqual(readTerrain(terrain(w,oldHeight)),terrain(w,oldHeight));
const newest=terrain(M.terrainWidth,M.terrainHeight);
assert.deepEqual(readTerrain(newest),newest);

for(const [w,h] of [[0,132],[930,131],[929,132],[931,132],[2170,164],[4650,164],[4960,132],[4960,163],[4960,165],[5270,164],[Number.MAX_SAFE_INTEGER,164],['4960',164],[4960,'164']]){
 assert.equal(readTerrain(terrain(w,h)),null,'reject unrecognized dimensions: '+w+'×'+h);
}
const i=(x,y,w)=>y*w+x;
for(const w of [2170,4650,M.terrainWidth]){
 const h=w===M.terrainWidth?M.terrainHeight:oldHeight;
 const t=terrain(w,h);
 const last=i(w-1,h-1,w);
 // Last valid packed cell, horizontal and vertical links in the last
 // two rows, and a fixed RLE that crosses the row boundary normally.
 t.fixed=[[i(w-1,h-3,w),2,0]];t.damage=[[last,.5]];
 t.bonds=[[last-1,last,.2],[last-w,last,.4]];t.bonds.sort((a,b)=>a[0]-b[0]);
 assert.deepEqual(readTerrain(t),t);
 for(const mutate of [bad=>bad.fixed.push([last,2,0]),bad=>bad.damage.push([last+1,.5]),bad=>bad.bonds.push([last,last+1,.3]),
  bad=>bad.bonds.push([last-w,last-w+1,.3]),bad=>bad.loose.push([last+1,1,4]),bad=>bad.bodies.push({runs:[[last+1,1,2]],feet:[]})]){
  const bad=structuredClone(t);mutate(bad);assert.equal(readTerrain(bad),null);
 }
}

for(const rosterSize of [7,15]){
 const old=M.fresh();
 delete old.world.frontierSeed;
 for(const key of ['clock','ecology'])old.world[key].regions=old.world[key].regions.slice(0,rosterSize);
 for(const room of M.map.allRooms.slice(rosterSize))delete old.world.polity.owners[room.id];
 old.world.terrain=terrain(rosterSize*roomWidth,oldHeight);
 const save=M.readSave(JSON.stringify(old));
 assert.ok(save);
 assert.deepEqual(save.world.terrain,old.world.terrain,'validation must not reinterpret pre-migration cell indices');
 for(const key of ['clock','ecology'])assert.deepEqual(save.world[key].regions.slice(0,rosterSize),old.world[key].regions);
 assert.equal(save.world.polity.owners.frontier8,null);
}
console.log('PASS vertical save model: legacy and current dimensions, exact old indices, full rosters, last-row cells and malformed input rejection');
