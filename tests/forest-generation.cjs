'use strict';
const assert=require('node:assert/strict'), E=require('../expedition.js');
for(let seed=0;seed<256;seed++){
 const ridge=E.generateBranchingFrontier(seed), f=E.generateForest(seed);
 assert.deepEqual(f,E.generateForest(seed));
 assert.equal(f.rects.length,18);
 for(const [x,y,w,h,m] of f.rects){
  assert.ok(x>=310&&x+w<ridge.east,'forest clear of both forks and seam');
  assert.ok(y>=0&&y+h<=ridge.ceiling,'forest stays out of tunnel');
  assert.ok(m===4||m===5);
 }
 assert.ok(f.rects.some(r=>r[4]===5));
}
assert.notDeepEqual(E.generateForest(1),E.generateForest(2));
console.log('PASS forest seed repeatability, bounded physical geometry, clear forks');
