'use strict';
const assert=require('node:assert/strict');
const M=require('../expedition.js');
const {x0,x1,y0,y1,key}=M.frontierCaveChunk,W=M.terrainWidth,H=M.terrainHeight,w=x1-x0,h=y1-y0;
const at=(x,y)=>x+y*W,local=(x,y)=>x-x0+(y-y0)*w;
const empty=(width=W,height=H)=>({version:1,width,height,fixed:[],loose:[],bodies:[],damage:[],bonds:[]});
const read=t=>{
 const p=M.fresh();p.world.terrain=t;
 return M.readSave(JSON.stringify(p));
};
assert.equal(key,'frontier8:235:80');
assert.deepEqual([x0,x1,y0,y1],[4885,4923,80,119]);
const initial=empty();
initial.fixed=[
 [at(x0-2,82),6,1], // crossing left edge
 [at(x0+6,87),3,6], // interior foundation material
 [at(x1-3,112),6,0] // carved void extending across right edge
];
initial.loose=[[at(x1-2,110),4,4]];
initial.bodies=[{runs:[[at(185,84),4,4]],feet:[at(185,84)]}];
initial.damage=[[at(x0+7,87),1.5],[at(14,130),.25]];
initial.bonds=[[at(x0+6,87),at(x0+7,87),.3],[at(5,114),at(5,115),.45]];
assert.ok(read(initial),'terrain is valid before splitting');
const untouched=structuredClone(initial);
const {outside,archive}=M.splitFrontierCaveTerrain(initial);
assert.deepEqual(archive,{version:1,key,fixed:[
 [local(x0,82),4,1],[local(x0+6,87),3,6],[local(x1-3,112),3,0]],
 loose:[[local(x1-2,110),2,4]],bodies:[],damage:[[local(x0+7,87),1.5]],bonds:[[local(x0+6,87),local(x0+7,87),.3]]});
assert.deepEqual(outside.fixed,[[at(x0-2,82),2,1],[at(x1,112),3,0]]);
assert.deepEqual(outside.loose,[[at(x1,110),2,4]]);
assert.deepEqual(outside.bodies,initial.bodies);
assert.deepEqual(M.mergeFrontierCaveTerrain(outside,archive),initial);
assert.deepEqual(initial,untouched,'pure round-trip never writes loaded terrain');

// The canonical checkpoint uses current exterior changes and archived
// interior edits. The temporary cold rendering mask is never persisted.
outside.fixed.push([at(x0+5,115),4,0],[at(420,116),1,0]);
outside.fixed.sort((a,b)=>a[0]-b[0]);
let packed=M.mergeFrontierCaveTerrain(outside,archive);
assert.deepEqual(packed.fixed,[...initial.fixed,[at(420,116),1,0]]);
assert.ok(read(packed),'merged snapshot is an ordinary v1 terrain save');
let reduced=empty();
reduced.fixed=[[at(x0+2,85),1,4]];
let replacement=M.splitFrontierCaveTerrain(reduced).archive;
assert.deepEqual(M.mergeFrontierCaveTerrain(packed,replacement).fixed,
 [[at(x0-2,82),2,1],[at(x0+2,85),1,4],[at(x1,112),3,0],[at(420,116),1,0]],
 'an empty cave delta restores baseline only inside its own stable bounds');

// Test explicit RLE runs across global rows without walking every cell.
const rowWrap=empty();
rowWrap.fixed=[[at(x0,91),W+x1-x0,4]];
const rowSplit=M.splitFrontierCaveTerrain(rowWrap);
assert.deepEqual(rowSplit.archive.fixed,[[local(x0,91),w,4],[local(x0,92),w,4]]);
assert.deepEqual(M.mergeFrontierCaveTerrain(rowSplit.outside,rowSplit.archive),rowWrap);

const cells=Uint8Array.from({length:w*h},(_,i)=>Math.floor(i/w)+y0>=112?2:0);
cells[local(x0+10,89)]=6;cells[local(x0+10,113)]=0;
const encoded=M.encodeFrontierCaveCells(cells);
assert.deepEqual(encoded.fixed,[[local(x0+10,89),1,6],[local(x0+10,113),1,0]]);
assert.deepEqual(M.mergeFrontierCaveTerrain(empty(),encoded).fixed,[[at(x0+10,89),1,6],[at(x0+10,113),1,0]]);
assert.equal(M.encodeFrontierCaveCells(Uint8Array.of(0)),null);

for(const bad of [
 t=>t.bodies.push({runs:[[at(x0+1,86),1,2]],feet:[at(x0+1,86)]}),
 t=>t.bodies.push({runs:[[at(x0-1,94),2,2]],feet:[at(x0-1,94)]}),
 t=>t.bodies.push({runs:[[at(x0+1,86),1,2]],feet:[],fixture:'hall.case',size:1}),
 t=>t.bonds.push([at(x0-1,116),at(x0,116),.2]),
 t=>t.bonds.push([at(x0+7,y1-1),at(x0+7,y1),.2])
]){
 const raw=structuredClone(initial);bad(raw);assert.equal(M.splitFrontierCaveTerrain(raw),null);
 assert.equal(M.mergeFrontierCaveTerrain(raw,archive),null);
}
for(const bad of [
 c=>c.key='frontier8:99:80',c=>c.version=2,
 c=>c.fixed.push([w*h,1,4]),c=>c.fixed=[[w-1,2,1]],c=>c.fixed.push(c.fixed[0]),
 c=>c.damage.push(c.damage[0]),c=>c.bonds.push(c.bonds[0]),
 c=>c.bodies=[{runs:[[local(x0+1,86),2,2]],feet:[]}],
 c=>c.bodies=[{runs:[[local(x0+1,86),1,2]],feet:[local(x0+1,86)]}],
 c=>c.loose=[[local(x0,82),1,2]],c=>c.loose=[[local(x0,116),1,2]]
]){
 const cold=structuredClone(archive);bad(cold);assert.equal(M.mergeFrontierCaveTerrain(initial,cold),null);
}
const free=structuredClone(initial);
free.bodies.push({runs:[[at(x0+9,87),1,4]],feet:[]});
assert.ok(read(free));
const freeSplit=M.splitFrontierCaveTerrain(free);
assert.deepEqual(freeSplit.archive.bodies,[{runs:[[local(x0+9,87),1,4]],feet:[]}]);
assert.deepEqual(M.mergeFrontierCaveTerrain(freeSplit.outside,freeSplit.archive),free);
assert.equal(M.mergeFrontierCaveTerrain(free,archive),null,'new live debris cannot be overwritten by the cold archive');
const noncanonical=empty();
noncanonical.loose=[[at(x0+12,116),1,6]];
assert.ok(read(noncanonical),'historic format permits loose material with an implicit fixed datum');
assert.equal(M.splitFrontierCaveTerrain(noncanonical),null,'leave that legacy representation resident rather than create an invalid archive');
for(const [oldW,oldH] of [[2170,132],[4650,132],[4960,164]]){
 const old=empty(oldW,oldH);old.fixed=[[8+112*oldW,1,0]];
 const result=read(old);
 assert.ok(result);assert.deepEqual(result.world.terrain,old);
 assert.equal(result.world.frontierGeneration,undefined);
 assert.equal(result.world.frontierChunks,undefined);
}
console.log('PASS bounded cave archive: old save shape, row-straddling runs, damage/bond/loose deltas, exact overlay and crossing pinning');
