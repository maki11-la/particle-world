const assert = require('node:assert/strict');
const E = require('../expedition.js');

// Determinism: the same seed rebuilds the identical plan, and the plan
// carries no runtime state (pure JSON data).
const planA = E.generateProcgenWorld(20261220);
assert.deepEqual(E.generateProcgenWorld(20261220), planA);
assert.deepEqual(JSON.parse(JSON.stringify(planA)), planA);
assert.notDeepEqual(E.generateProcgenWorld(20261221).heights, planA.heights);
assert.throws(() => E.generateProcgenWorld(-1), RangeError);
assert.throws(() => E.generateProcgenWorld(1.5), RangeError);

// Graph structure and placement rules, checked independently of the
// generator's own validator.
function graphOf(plan) {
 const degree = new Map(plan.nodes.map(n => [n.id, 0]));
 const adjacent = new Map(plan.nodes.map(n => [n.id, []]));
 let crossings = 0, natural = 0;
 const layer = new Map(plan.nodes.map(n => [n.id, n.layer]));
 for (const [a, b, kind] of plan.edges) {
  if (kind === 'sealed') continue;
  natural++;
  degree.set(a, degree.get(a) + 1); degree.set(b, degree.get(b) + 1);
  adjacent.get(a).push(b); adjacent.get(b).push(a);
  if (layer.get(a) !== layer.get(b)) crossings++;
 }
 const distance = { start: 0 }, queue = ['start'];
 while (queue.length) {
  const id = queue.shift();
  for (const next of adjacent.get(id)) if (distance[next] === undefined) {
   distance[next] = distance[id] + 1; queue.push(next);
  }
 }
 return { degree, distance, crossings, natural };
}
for (const seed of [0, 1, 7, 42, 999, 20261220]) {
 const plan = E.generateProcgenWorld(seed);
 assert.equal(E.validateProcgenWorld(plan), true);
 assert.ok(plan.nodes.length >= 8 && plan.nodes.length <= 12, 'node count');
 const g = graphOf(plan);
 assert.equal(Object.keys(g.distance).length, plan.nodes.length, 'graph connected');
 assert.ok(g.natural >= plan.nodes.length, 'a loop exists (edges >= nodes)');
 assert.ok(g.crossings >= 2, 'at least two layer crossings');
 const deadEnds = [...g.degree].filter(([id, d]) => d === 1 && id !== 'start' && id !== 'extract');
 assert.ok(deadEnds.length >= 2, 'branch dead ends exist');
 // Placements follow the rules: caches only at dead ends, enemy posts at
 // graph distance >= 2 from the start, never on start/extract.
 for (const c of plan.caches) assert.equal(g.degree.get(c.node), 1, 'cache at a dead end');
 for (const e of plan.enemies) {
  assert.ok(g.distance[e.node] >= 2, 'enemy distance from start');
  assert.ok(e.node !== 'start' && e.node !== 'extract');
 }
 // The two caches must land in different slot rooms: cache state is
 // keyed by room, so a shared room would lose one of them.
 const entries = E.procgenRoomEntries(plan);
 assert.equal(Object.keys(entries.cachesByRoom).length, plan.caches.length);
 assert.equal(Object.values(entries.enemiesByRoom).flat().length, plan.enemies.length);
}

// 256-seed sweep: every seed must generate a valid world; report how
// often the first attempt already passes and how long generation takes.
let firstAttempt = 0, totalMs = 0, maxMs = 0;
const sweepStart = Date.now();
for (let seed = 0; seed < 256; seed++) {
 const t = Date.now();
 const plan = E.generateProcgenWorld(seed);
 const ms = Date.now() - t;
 totalMs += ms; maxMs = Math.max(maxMs, ms);
 assert.equal(E.validateProcgenWorld(plan), true, 'seed ' + seed + ' validates');
 if (plan.attempts === 1) firstAttempt++;
}
const sweepMs = Date.now() - sweepStart;
console.log(`PROCGEN SWEEP 256 seeds: first-attempt ${firstAttempt}/256, avg ${(totalMs / 256).toFixed(1)}ms, max ${maxMs}ms, sweep ${sweepMs}ms`);
assert.equal(firstAttempt, 256, 'every seed passes validation on the first attempt');

// Save round-trip: the seed survives readWorld, and a checkpoint that
// records generated enemy posts and cache states validates against the
// plan (the static room definitions are empty for the region rooms).
const fixture = E.fresh();
fixture.world.procgenSeed = 20261220;
const entries = E.procgenRoomEntries(planA);
const roomsById = new Map();
for (const [id, defs] of Object.entries(entries.enemiesByRoom))
 roomsById.set(id, { id, hp: defs.map(() => 0), spawnIds: defs.map(d => d[2]), wall: [], drops: [] });
for (const id of Object.keys(entries.cachesByRoom))
 if (!roomsById.has(id)) roomsById.set(id, { id, hp: [], wall: [], drops: [] });
fixture.checkpoint = {
 room: 'frontier0', hp: 100, archiveOpen: false,
 rooms: [...roomsById.values()],
 cacheStates: Object.fromEntries(Object.keys(entries.cachesByRoom).map(id => [id, 'taken']))
};
const loaded = E.readSave(JSON.stringify(fixture));
assert.ok(loaded, 'generated save loads');
assert.equal(loaded.world.procgenSeed, 20261220);
assert.deepEqual(loaded.checkpoint.cacheStates, fixture.checkpoint.cacheStates);
const frontier0 = loaded.checkpoint.rooms.find(r => r.id === 'frontier0');
assert.deepEqual(frontier0.hp, entries.enemiesByRoom.frontier0.map(() => 0));
// A checkpoint whose hp roster does not match the plan is rejected.
const tampered = JSON.parse(JSON.stringify(fixture));
tampered.checkpoint.rooms.find(r => r.id === 'frontier0').hp = [];
assert.equal(E.readSave(JSON.stringify(tampered)), null);
// An out-of-range generated seed is rejected; omitting it stays legacy.
const badSeed = E.fresh(); badSeed.world.procgenSeed = -3;
assert.equal(E.readSave(JSON.stringify(badSeed)), null);
const legacy = E.fresh();
assert.ok(E.readSave(JSON.stringify(legacy)));
assert.equal(E.readSave(JSON.stringify(legacy)).world.procgenSeed, undefined);
console.log('PROCGEN WORLD OK');
