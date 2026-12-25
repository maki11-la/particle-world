'use strict';
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const { material } = require('../world-stream.js');
const browser = {};
vm.runInNewContext(fs.readFileSync(require.resolve('../world-stream.js'), 'utf8'), browser);
const cell = (x, y) => material(42, x, y);

function clear(x, feet) {
  for (let i = x - 3; i <= x + 3; i++)
    for (let j = feet - 16; j < feet; j++) assert.equal(cell(i, j), 0);
}

for (const side of [-1, 1]) {
  const edge = side < 0 ? 0 : 1240;
  let prev = 112, varied = false, seeded = false;
  for (let d = 1; d <= 2000; d++) {
    const x = edge + side * d;
    if (Math.abs(d % 600 - 70) <= 12) continue;
    let y = 104;
    while (y < 121 && !cell(x, y)) y++;
    assert.ok(y <= 120 && Math.abs(y - prev) <= 1);
    if (d <= 20) assert.equal(y, 112);
    varied ||= y !== 112;
    seeded ||= material(43, x, y) !== 2 || material(43, x, y - 1) !== 0;
    prev = y;
  }
  assert.ok(varied && seeded);
  for (const dir of [-1, 1]) {
    const center = edge + side * (dir < 0 ? 130 : 70);
    if (dir > 0) clear(center, 120);
    for (let step = 1; step <= 100; step++) {
      const feet = 112 + dir * step * 12;
      const landing = center + (step % 2 ? 8 : -8);
      clear(center, feet);
      clear(landing, feet);
      for (let x = landing - 3; x <= landing + 3; x++)
        assert.equal(cell(x, feet), 2);
    }
  }
}

for (const floor of [160, 208, 640, 48160]) {
  for (let x = -400; x <= 1600; x++) {
    const shaft = Math.abs(x - 20 - 200 * Math.round((x - 20) / 200)) <= 12 ||
      (x < 0 && Math.abs(-x % 600 - 70) <= 12) || (x >= 1240 && Math.abs((x-1240) % 600 - 70) <= 12);
    if (!shaft) {
      assert.equal(cell(x, floor), 2);
      for (let y = Math.max(132, floor - 24); y < floor; y++) assert.equal(cell(x, y), 0);
    }
    assert.equal(browser.WorldStream.material(42, x, floor), cell(x, floor));
  }
  for (const center of [-180, -70, 20, 620, 1310, 1420]) clear(center, floor + 8);
}
assert.ok(Array.from({length:200},(_,x)=>cell(x,177)!==material(43,x,177)).some(Boolean));
console.log('WorldStream geometry and module checks passed');
