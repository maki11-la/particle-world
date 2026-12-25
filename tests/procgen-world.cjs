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
 let natural = 0;
 for (const [a, b] of plan.edges) {
  natural++;
  degree.set(a, degree.get(a) + 1); degree.set(b, degree.get(b) + 1);
  adjacent.get(a).push(b); adjacent.get(b).push(a);
 }
 const distance = { start: 0 }, queue = ['start'];
 while (queue.length) {
  const id = queue.shift();
  for (const next of adjacent.get(id)) if (distance[next] === undefined) {
   distance[next] = distance[id] + 1; queue.push(next);
  }
 }
 return { degree, distance, natural };
}
for (const seed of [0, 1, 7, 42, 999, 20261220]) {
 const plan = E.generateProcgenWorld(seed);
 assert.equal(plan.version, 2);
 assert.equal(E.validateProcgenWorld(plan), true);
 const structure=E.procgenTunnelStructure(plan);
 assert.ok(structure.walls.length&&structure.bearings.length, "tunnel has grounded sidewall bearings");
 for(const wall of structure.walls){
  assert.equal(wall.floor,112);assert.equal(wall.bed,131);
  for(let x=wall.x;x<wall.x+wall.w;x++){
   assert.ok(wall.roof-plan.heights[x]>=3,"bearing has rock cover");
   for(let y=plan.heights[x];y<wall.roof;y++)assert.ok(structure.bearings.some(([sx,sy])=>sx===x&&sy===y),"rear support extends through roof depth");
   assert.ok(!plan.supports.some(([sx,sy])=>sx===x&&sy===plan.heights[x]),"no artificial tunnel surface pin");
  }
 }
 assert.ok(plan.nodes.length >= 8 && plan.nodes.length <= 14, 'node count');
 assert.ok(plan.nodes.every(n => n.layer === undefined), 'surface only: no layers');
 const g = graphOf(plan);
 assert.equal(Object.keys(g.distance).length, plan.nodes.length, 'graph connected');
 assert.ok(g.natural >= plan.nodes.length, 'a loop exists (edges >= nodes)');
 // Roles: exactly one start, one extract and one service node, with
 // the spec's separations from the start.
 const byRole = r => plan.nodes.filter(n => n.role === r);
 assert.equal(byRole('start').length, 1);
 assert.equal(byRole('extract').length, 1, 'exactly one extract');
 assert.equal(byRole('service').length, 1, 'exactly one service node');
 assert.ok(g.distance.extract >= 3, 'extract separated from start');
 assert.ok(g.distance[byRole('service')[0].id] >= 2, 'service separated from start');
 const deadEnds = [...g.degree].filter(([id, d]) => d === 1 && id !== 'start' && id !== 'extract');
 assert.ok(deadEnds.length >= 1, 'a dead end exists');
 // Placements follow the rules: caches only at dead ends, the base
 // enemy roster exactly once each at graph distance >= 2, never on
 // start/extract, and at most one heavy (boss / elite).
 for (const c of plan.caches) assert.equal(g.degree.get(c.node), 1, 'cache at a dead end');
 const counts = {};
 for (const e of plan.enemies) {
  counts[e.kind] = (counts[e.kind] || 0) + 1;
  assert.ok(g.distance[e.node] >= 2, 'enemy distance from start');
  assert.ok(e.node !== 'start' && e.node !== 'extract');
 }
 for (const k of ['guard', 'charger', 'shield', 'scout', 'gunner']) assert.equal(counts[k], 1, k + ' once');
 assert.ok((counts.boss || 0) + (counts.elite || 0) <= 1, 'at most one heavy');
 // The caches must land in different slot rooms: cache state is
 // keyed by room, so a shared room would lose one of them.
 const entries = E.procgenRoomEntries(plan);
 assert.equal(Object.keys(entries.cachesByRoom).length, plan.caches.length);
 assert.equal(Object.values(entries.enemiesByRoom).flat().length, plan.enemies.length);
}

// 256-seed sweep: every seed must generate a valid world whose graph
// structure genuinely varies (the slice's fixed layout is gone), and
// the optional heavy appears in all three outcomes (none/boss/elite).
let firstAttempt = 0, totalMs = 0, maxMs = 0;
const shapes = new Set(), signatures = new Set(), heavyOutcomes = new Set();
const sweepStart = Date.now();
for (let seed = 0; seed < 256; seed++) {
 const t = Date.now();
 const plan = E.generateProcgenWorld(seed);
 const ms = Date.now() - t;
 totalMs += ms; maxMs = Math.max(maxMs, ms);
 assert.equal(E.validateProcgenWorld(plan), true, 'seed ' + seed + ' validates');
 if (plan.attempts === 1) firstAttempt++;
 shapes.add(plan.nodes.length + '/' + plan.edges.length);
 signatures.add(plan.nodes.map(n => n.role[0]).join('') + '|' + plan.edges.map(e => e[2][0]).sort().join(''));
 const heavy = plan.enemies.find(e => e.kind === 'boss' || e.kind === 'elite');
 heavyOutcomes.add(heavy ? heavy.kind : 'none');
}
const sweepMs = Date.now() - sweepStart;
console.log(`PROCGEN SWEEP 256 seeds: first-attempt ${firstAttempt}/256, avg ${(totalMs / 256).toFixed(1)}ms, max ${maxMs}ms, sweep ${sweepMs}ms`);
console.log(`PROCGEN VARIETY: ${shapes.size} node/edge shapes, ${signatures.size} role/edge signatures, heavy outcomes ${[...heavyOutcomes].sort().join('/')}`);
assert.equal(firstAttempt, 256, 'every seed passes validation on the first attempt');
assert.ok(shapes.size >= 8, 'graph size varies by seed');
assert.ok(signatures.size >= 20, 'graph structure varies by seed');
assert.deepEqual([...heavyOutcomes].sort(), ['boss', 'elite', 'none'], 'heavy is seed-optional in all outcomes');

// Save round-trip: the seed survives readWorld, and a checkpoint that
// records generated enemy posts and cache states validates against the
// plan (the static room definitions are empty for the region rooms).
const fixture = E.fresh();
fixture.world.seed = 20261220;
const entries = E.procgenRoomEntries(planA);
const roomsById = new Map();
for (const [id, defs] of Object.entries(entries.enemiesByRoom))
 roomsById.set(id, { id, hp: defs.map(() => 0), spawnIds: defs.map(d => d[2]), wall: [], drops: [] });
for (const id of Object.keys(entries.cachesByRoom))
 if (!roomsById.has(id)) roomsById.set(id, { id, hp: [], wall: [], drops: [] });
// The current room is always part of the checkpoint, even when the
// plan posts no enemy there (v2 may leave the start slot unguarded).
if (!roomsById.has('frontier0')) roomsById.set('frontier0', { id: 'frontier0', hp: [], wall: [], drops: [] });
fixture.checkpoint = {
 room: 'frontier0', hp: 100,
 rooms: [...roomsById.values()],
 cacheStates: Object.fromEntries(Object.keys(entries.cachesByRoom).map(id => [id, 'taken']))
};
const loaded = E.readSave(JSON.stringify(fixture));
assert.ok(loaded, 'generated save loads');
assert.equal(loaded.world.seed, 20261220);
assert.deepEqual(loaded.checkpoint.cacheStates, fixture.checkpoint.cacheStates);
const frontier0 = loaded.checkpoint.rooms.find(r => r.id === 'frontier0');
assert.deepEqual(frontier0.hp, (entries.enemiesByRoom.frontier0 || []).map(() => 0));
// A checkpoint whose hp roster does not match the plan is rejected.
const tampered = JSON.parse(JSON.stringify(fixture));
const guardedRoom = Object.keys(entries.enemiesByRoom)[0];
tampered.checkpoint.rooms.find(r => r.id === guardedRoom).hp = [];
assert.equal(E.readSave(JSON.stringify(tampered)), null);
// An out-of-range seed is rejected, and a version 1 profile (the old
// room-roster format) is not read at all: it starts fresh instead.
const badSeed = E.fresh(); badSeed.world.seed = -3;
assert.equal(E.readSave(JSON.stringify(badSeed)), null);
const legacy = JSON.parse(JSON.stringify(E.fresh()));
legacy.version = 1; legacy.world.version = 1;
assert.equal(E.readSave(JSON.stringify(legacy)), null);
console.log('PROCGEN WORLD OK');
