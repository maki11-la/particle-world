const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ecology = require('../world-ecology.js');
const browser = {};
vm.runInNewContext(fs.readFileSync(require.resolve('../world-ecology.js'), 'utf8'), browser);
const fields = ['temperature', 'moisture', 'geothermal', 'organic', 'geology', 'light'];

for (const seed of [0, 42, -13579]) {
  const solids = new Set(), plants = new Set();
  const counts = new Map();
  let rock = 0;
  for (let x = -2048; x < 2048; x++) {
    const y = 112 + Math.floor(x / 4);
    const c = ecology.climate(seed, x, y);
    assert.deepEqual(Object.keys(c), fields);
    assert.deepEqual(c, { ...browser.WorldEcology.climate(seed, x, y) });
    for (const next of [ecology.climate(seed, x + 1, y), ecology.climate(seed, x, y + 1)]) {
      for (const key of fields) {
        assert.ok(c[key] >= 0 && c[key] <= 1);
        assert.ok(Math.abs(c[key] - next[key]) <= 1 / 16);
      }
    }
    const surface = 105 + (x & 15);
    assert.notEqual(ecology.resource(seed, x, surface), 'lava');
    plants.add(ecology.vegetation(seed, x, surface));
    assert.equal(ecology.vegetation(seed, x, 300), 'none');
    const r = ecology.resource(seed, x, 512);
    assert.equal(r, browser.WorldEcology.resource(seed, x, 512));
    assert.equal(ecology.vegetation(seed, x, surface), browser.WorldEcology.vegetation(seed, x, surface));
    counts.set(r, (counts.get(r) || 0) + 1);
    for (let d = 0; d < 32; d++) {
      const id = ecology.strata(seed, x, surface + d, surface);
      assert.equal(id, browser.WorldEcology.strata(seed, x, surface + d, surface));
      solids.add(id);
      if (id === 2) rock++;
      if (d >= 3 && d < 8) assert.equal(id, 2);
    }
  }
  assert.ok(rock > 4096 * 16);
  assert.deepEqual(solids, new Set([1, 2, 3, 6, 11]));
  assert.deepEqual(plants, new Set(['tree', 'shrub', 'grass', 'none']));
  for (const name of ['water', 'oil', 'acid', 'lava', 'ice']) {
    assert.ok(counts.get(name) >= 40, name + ' seed ' + seed);
  }
}
assert.notDeepEqual(ecology.climate(1, 0, 0), ecology.climate(2, 0, 0));

const stream = require('../world-stream.js');
const resources = new Set(), ruins = new Set(), materials = new Set();
for (let x = -4000; x < 4000; x += 600) {
  for (let y = 0; y < 1500; y += 160) {
    const sites = stream.landscape(42, x, y, 600, 160, ecology, (wx, wy, m) => materials.add(m));
    for (const site of sites) (site.ruin ? ruins : resources).add(site.kind);
  }
}
for (const kind of ['water', 'oil', 'acid', 'lava', 'ice']) {
  assert.ok(resources.has(kind), 'natural deposit ' + kind);
  assert.ok(ruins.has(kind), 'pipe ruin ' + kind);
}
for (const m of [4, 5, 6, 11]) assert.ok(materials.has(m), 'landscape material ' + m);
console.log('WorldEcology OK');
