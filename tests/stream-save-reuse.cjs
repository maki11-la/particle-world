const assert=require('node:assert/strict'),Expedition=require('../expedition.js');
const p=Expedition.fresh();p.world.streamGeneration=6;
const chunks=[];
for(let k=0;k<5;k++){let cells=[];for(let i=0;i<4000;i++)cells.push([i,[i%2?2:4,1,(i%19)/20]]);chunks.push([k+',-1',cells])}
p.world.stream={chunks,bonds:[['150,-50,1',.4]],at:[151,-49]};
const raw=JSON.stringify(p),old=Expedition.restore(raw),a=Expedition.readSave(raw),b=Expedition.readSave(raw);
assert.ok(a&&b);assert.deepEqual(a,old);assert.deepEqual(b,a);
a.world.stream.chunks[0][1][0][1][0]=7;
assert.equal(b.world.stream.chunks[0][1][0][1][0],4);
const bad=JSON.parse(raw);bad.world.stream.chunks[0][1][0][1][0]=99;
assert.equal(Expedition.readSave(JSON.stringify(bad)),null);
console.log('PASS large stream save validates once with unchanged, independent normalized profiles and malformed-cell rejection');
