'use strict';
const assert=require('node:assert/strict'), E=require('../expedition.js');
const key=(x,y)=>x+','+y;
const adjacent=([x,y])=>[[x-1,y],[x+1,y],[x,y-1],[x,y+1]];
function connected(cells){
 const all=new Set(cells.map(c=>key(...c))),seen=new Set(),todo=[cells[0]];
 while(todo.length){const c=todo.pop(),k=key(...c);if(seen.has(k))continue;seen.add(k);for(const n of adjacent(c))if(all.has(key(...n)))todo.push(n);}
 return seen.size===all.size;
}
for(let seed=0;seed<256;seed++){
 const ridge=E.generateBranchingFrontier(seed), f=E.generateForest(seed),occupied=new Map(),assemblies=new Map();
 assert.deepEqual(f,E.generateForest(seed));
 assert.equal(f.parts.length,21);
 for(const p of f.parts){
  assert.ok(connected(p.cells),p.id);
  assert.ok(p.material===(p.kind==='leaves'?5:4));
  if(!assemblies.has(p.assembly))assemblies.set(p.assembly,[]);
  assemblies.get(p.assembly).push(...p.cells);
  for(const [x,y] of p.cells){
   assert.ok(x>=310&&x<ridge.east&&y>=0&&y<ridge.heights[x],'forest clear of mouths, seam and tunnel');
   assert.ok(!occupied.has(key(x,y)),'no particle overwritten');
   occupied.set(key(x,y),p);
  }
 }
 for(const cells of assemblies.values())assert.ok(connected(cells),'bonded assembly must be connected');
 for(const p of f.parts.filter(p=>p.kind==='leaves'))assert.ok(p.cells.some(([x,y])=>occupied.get(key(x,y+1))?.material===4),'each leaf part has wood support');
 for(const p of f.parts.filter(p=>p.kind==='trunk'))assert.ok(p.cells.some(([x,y])=>y+1===ridge.heights[x]),'root footing');
}
assert.notDeepEqual(E.generateForest(1),E.generateForest(2));
console.log('PASS forest particle parts, connected assemblies, leaf support, no overlap, seed repeatability');
