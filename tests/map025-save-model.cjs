'use strict';
const assert=require('node:assert/strict');
const M=require('../expedition.js');
const base=M.fresh();
const parse=s=>M.readSave(JSON.stringify(s));
const snapshot=(width,height)=>({version:1,width,height,fixed:[],loose:[],bodies:[],damage:[],bonds:[]});
assert.equal(M.frontierGenerationCurrent,4);
for(const [w,h] of [[2170,132],[4650,132],[M.terrainWidth,M.terrainHeight],[null,null]]){
 const old=structuredClone(base);
 old.world.terrain=w===null?null:snapshot(w,h);
 const saved=parse(old);
 assert.ok(saved);
 assert.equal(saved.world.frontierGeneration,undefined,'missing remains semantically legacy, without a save rewrite');
 assert.equal(saved.world.frontierSeed,M.frontierSeed);
 assert.deepEqual(saved.world.terrain,old.world.terrain);
 const v1=structuredClone(old);
 v1.world.frontierGeneration=1;
 assert.equal(parse(v1)?.world.frontierGeneration,1);
 const mixed=structuredClone(old);
 mixed.world.frontierGeneration=2;
 if(w!==null&&w!==M.terrainWidth)assert.equal(parse(mixed),null,'v2 documents cannot claim a raster from historic sizes');
 else assert.equal(parse(mixed)?.world.frontierGeneration,2);
}
for(const generation of [-1,0,5,2.5,'2',[],{},null]){
 const invalid=structuredClone(base);invalid.world.frontierGeneration=generation;
 assert.equal(parse(invalid),null,'unknown generation must not regenerate the world silently');
}
for(const generation of [3,4]){
 const candidate=structuredClone(base);candidate.world.frontierGeneration=generation;
 assert.equal(parse(candidate)?.world.frontierGeneration,generation);
}
const current=structuredClone(base);
current.world.frontierGeneration=2;
for(const seed of [0,0x54d19a27,0xffffffff]){
 current.world.frontierSeed=seed;
 const restored=parse(current);
 assert.equal(restored?.world.frontierGeneration,2);
 assert.equal(restored?.world.frontierSeed,seed);
}
for(const seed of [undefined,null,-1,0x100000000,'1',1.5]){
 current.world.frontierSeed=seed;
 assert.equal(parse(current),null,'require an explicit valid seed with generation2');
 assert.throws(()=>M.generateTerraceAddon(seed),RangeError);
}
const layouts=new Set();
for(let seed=0;seed<4096;seed++){
 const plan=M.generateTerraceAddon(seed);
 assert.deepEqual(M.generateTerraceAddon(seed),plan);
 layouts.add(JSON.stringify(plan));
 const {shaft:s,chamber:c,seam:m,timber:t}=plan;
 assert.ok(s.x>=245&&s.x+s.width<=259&&s.width>=12&&s.roofY===82&&s.lip===1);
 assert.ok(c.x0>=236&&c.x0<=s.x-7&&c.x1<=266&&c.x1>s.x+s.width);
 assert.ok(c.ceiling>=89&&c.floor<=112&&c.floor-c.ceiling>=19);
 assert.ok(m.x>=c.x0&&m.x+m.w<=s.x+s.width&&m.y===c.floor&&m.y+m.h<=114);
 assert.ok(t.x>=s.x+s.width&&t.x+t.w<=c.x1&&t.y===c.ceiling&&t.y+t.h===c.floor);
}
assert.ok(layouts.size>100,'the sampled seeds should not differ only in an invisible label');
console.log('PASS MAP-025 versioned generator model, preserved legacy shapes, distinct bounded geometry',layouts.size);
