const assert = require('node:assert/strict');
const { harness } = require('./harness.cjs');
const M = require('../expedition.js');

// Stage B acceptance: pipes and base utilities in generated worlds.
//
// --- Node-side: generation, shape variance, state, save validation ---
const seedSet = [0, 1, 2, 3, 4, 5, 42, 123, 777, 20261220];
const shapes = new Set(), floods = new Set();
for (const s of seedSet) {
 const plan = M.generateProcgenWorld(s);
 assert.ok(M.validateProcgenWorld(plan), 'seed ' + s + ' validates');
 assert.ok(plan.pipes && plan.pipes.version === 1, 'seed ' + s + ' carries pipes');
 assert.deepEqual(plan.pipes.edges.map(e => e.id), ['supply', 'feed', 'rise', 'apex', 'fall', 'drain']);
 assert.ok(plan.pipeCells.length > 0);
 shapes.add(plan.pipes.service.x + '/' + plan.pipes.flood.x0);
 floods.add(plan.pipes.flood.x0 + '-' + plan.pipes.flood.x1);
}
assert.ok(shapes.size >= 5, 'pipe placement follows each world terrain, not fixed coordinates: ' + [...shapes].join(' '));
assert.ok(floods.size >= 5, 'drain low points vary with the terrain: ' + [...floods].join(' '));

let airPlan = null, plainPlan = null;
for (let s = 0; s < 100 && (!airPlan || !plainPlan); s++) {
 const p = M.generateProcgenWorld(s);
 if (p.pipes.airLock && !airPlan) airPlan = p;
 // The utilities section builds a home on the start clearing,
 // which the game only allows in a cleared room — so the plain
 // fixture seed needs its first slot enemy-free (a room with
 // no posted enemies starts cleared).
 if (!p.pipes.airLock && !plainPlan && !p.enemies.some(e => e.x < 310)) plainPlan = p;
}
assert.ok(airPlan && plainPlan, 'both air-lock and free-flowing seeds exist');
const AIR_SEED = airPlan.seed, PLAIN_SEED = plainPlan.seed;
assert.deepEqual(M.freshProcgenPipeState(airPlan),
 { version: 1, air: 1, supplyOpen: true, ruptured: [], flood: 1, leak: 0, source: M.procgenSupplyCapacity });
assert.deepEqual(M.freshProcgenPipeState(plainPlan),
 { version: 1, air: 0, supplyOpen: true, ruptured: [], flood: 0, leak: 0, source: M.procgenSupplyCapacity });
assert.equal(M.procgenSupplyCapacity, 240);
assert.equal(M.procgenPumpCost, 30);
assert.equal(M.pipeFlow({ supplyOpen: true, air: 0, ruptured: [], source: 0 }), 'none', 'empty source stops the line');
assert.equal(M.pipeFlow({ supplyOpen: true, air: 0, ruptured: [], source: 10 }), 'full');
assert.equal(M.pipeFlow({ supplyOpen: true, air: 0, ruptured: [] }), 'full', 'legacy state without a source is unchanged');
{
 const w = M.fresh();
 w.world.seed = AIR_SEED;
 w.world.pipeState = { version: 1, air: 0, supplyOpen: false, ruptured: ['supply'], flood: .5, leak: .2, source: 123 };
 assert.deepEqual(M.readSave(JSON.stringify(w)).world.pipeState, w.world.pipeState,
  'procgen pipe state (with source and a supply rupture) round-trips');
 for (const bad of [241, -1, 1.5]) {
  const w2 = M.fresh();
  w2.world.procgenSeed = AIR_SEED;
  w2.world.pipeState = { version: 1, air: 0, supplyOpen: true, ruptured: [], flood: 0, leak: 0, source: bad };
  assert.equal(M.readSave(JSON.stringify(w2)), null, 'source out of range rejected: ' + bad);
 }
 // Base frame generalization: plan coordinates (1240 wide) validate
 // only when the save belongs to a generated world.
 const h1 = M.fresh(); h1.world.seed = AIR_SEED; h1.world.home = { room: 'frontier1', x: 400, y: 96 };
 assert.ok(M.readSave(JSON.stringify(h1)), 'plan-frame home (frontier1, x=400) accepted for a procgen save');
 const h2 = M.fresh(); h2.world.home = { room: 'frontier1', x: 400, y: 96 };
 assert.ok(M.readSave(JSON.stringify(h2)), 'v2 has only generated worlds: the plan frame validates every save');
 const h3 = M.fresh(); h3.world.seed = AIR_SEED; h3.world.home = { room: 'frontier0', x: 400, y: 96 };
 assert.equal(M.readSave(JSON.stringify(h3)), null, 'home room must match the slot its plan x falls in');
 const part = { side: 1, kind: 'tank', material: 'metal', offset: 30, water: 10, damaged: false };
 const h4 = M.fresh(); h4.world.seed = AIR_SEED; h4.world.home = { room: 'frontier0', x: 300, y: 96 }; h4.world.parts = [part];
 assert.ok(M.readSave(JSON.stringify(h4)), 'a part crossing the 310 slot line is in frame for a procgen save');
 const h5 = M.fresh(); h5.world.home = { room: 'frontier0', x: 300, y: 96 }; h5.world.parts = [part];
 assert.ok(M.readSave(JSON.stringify(h5)), 'v2 has only generated worlds: the part is in frame for any save');
}

(async () => {
 const h = await harness(), page = h.page, errors = [];
 page.on('pageerror', e => errors.push(e.message));
 const run = code => page.evaluate(code => window.__test.run(code), code);
 const press = () => page.keyboard.press('KeyE');
 const air = M.generateProcgenWorld(AIR_SEED), plain = M.generateProcgenWorld(PLAIN_SEED);
 const pstate = () => run(`(()=>{const st=profile.world.pipeState;return {air:st.air,flood:st.flood,leak:st.leak,source:st.source,supplyOpen:st.supplyOpen,ruptured:st.ruptured.slice()}})()`);
 const pcx = () => run(`p.x+p.w/2-expeditionSlots.get('frontier0')`);
 const pacify = () => run(`for(const s of adventure.states.values())for(const e of s.enemies){e.state='recover';e.timer=100000;e.vx=0;e.vy=0}battle.hp=battle.max;0`);
 const place = async (pt) => {
  await run(`p.x=expeditionSlots.get('frontier0')+${pt.x}-3;p.y=${pt.foot}-16;p.vx=0;p.vy=0;0`);
  await page.waitForTimeout(200);
  await run(`refreshExpeditionContext();0`);
 };
 const contextIs = async (kind, pipePoint) => {
  const c = await run(`shownContext&&{kind:shownContext.kind,pipePoint:shownContext.pipePoint}`);
  assert.deepEqual(c, { kind, pipePoint });
 };
 const waitState = async (check, what) => {
  for (let k = 0; k < 150; k++) { const s = await pstate(); if (check(s)) return s; await page.waitForTimeout(100); }
  assert.fail(what + ': ' + JSON.stringify(await pstate()));
 };
 const freshBoot = async (seed) => {
  const fixture = M.fresh();
  fixture.world.seed = seed;
  await run(`sessionStorage.setItem('__pp_fixture',${JSON.stringify(JSON.stringify(fixture))});0`);
  await page.goto(h.url + '/?scene=adventure&terrain=classic&seed=' + seed);
  await page.waitForFunction(() => window.__test && window.__test.run('!!adventure&&!!adventure.procgen'));
  await pacify();
 };
 try {
  await page.addInitScript(() => {
   Math.random = () => .4;
   const raw = sessionStorage.getItem('__pp_fixture');
   if (raw) {
    sessionStorage.removeItem('__pp_fixture');
    localStorage.setItem('particle-world-expedition-v2-seed-' + JSON.parse(raw).world.seed, raw);
   }
  });
  await page.goto(h.url + '/?scene=adventure&terrain=classic');
  await page.waitForFunction(() => window.__test && window.__test.run('!!adventure'));

  // --- Air lock: deep flood blocks the tunnel; bleed valve remedy ---
  await freshBoot(AIR_SEED);
  assert.deepEqual(await pstate(), { air: 1, flood: 1, leak: 0, source: 240, supplyOpen: true, ruptured: [] },
   'air-locked seed starts flooded with a full source');
  const flood = air.pipes.flood;
  await run(`p.x=expeditionSlots.get('frontier0')+${flood.x0 - 25}-3;p.y=${air.heights[flood.x0 - 25] - 16};p.vx=0;p.vy=0;0`);
  await page.waitForTimeout(200);
  await page.keyboard.down('KeyD');
  await page.waitForTimeout(3000);
  await page.keyboard.up('KeyD');
  const blockedAt = await pcx();
  assert.ok(blockedAt < flood.x0 + 15, 'deep flood pushes the walker back out of the drowned span: cx=' + blockedAt);
  await place(air.pipes.apexValve);
  await contextIs('procgenPipe', 'apex');
  await press();
  assert.equal((await pstate()).air, 0, 'bleed valve clears the air lock');
  await waitState(s => s.flood === 0, 'drainage empties the low point once air is out');
  await run(`p.x=expeditionSlots.get('frontier0')+${flood.x0 - 25}-3;p.y=${air.heights[flood.x0 - 25] - 16};p.vx=0;p.vy=0;0`);
  await page.waitForTimeout(200);
  await page.keyboard.down('KeyD');
  await page.waitForFunction((x1) => window.__test.run('p.x+p.w/2-expeditionSlots.get(\'frontier0\')') > x1, flood.x1 + 5, { timeout: 20000 });
  await page.keyboard.up('KeyD');
  assert.ok(await pcx() > flood.x1, 'the drained tunnel is passable again');

  // --- Pump remedy: consumes the finite source ---
  await freshBoot(AIR_SEED);
  await place(air.pipes.pump);
  await contextIs('procgenPipe', 'pump');
  await press();
  assert.deepEqual(await pstate(), { air: 0, flood: 0, leak: 0, source: 240 - M.procgenPumpCost, supplyOpen: true, ruptured: [] },
   'pump clears air and flood at once and draws down the source');

  // --- Apex knock remedy: damage signature on the apex releases air ---
  await freshBoot(AIR_SEED);
  await page.waitForTimeout(500);
  await run(`(()=>{const cells=procgenPipeCells(adventure.procgen.pipes.edges.find(e=>e.id==='apex'));
   for(const i of cells.slice(0,6))setCellDamage(i,.6);rebuild();return cells.length})()`);
  await waitState(s => s.air === 0, 'a damaged apex (the knock) releases the trapped air');

  // --- Empty source: the pump refuses to run ---
  await freshBoot(AIR_SEED);
  await run(`profile.world.pipeState.source=10;0`);
  await place(air.pipes.pump);
  await contextIs('procgenPipe', 'pump');
  await press();
  const refused = await pstate();
  assert.deepEqual([refused.air, refused.flood, refused.source], [1, 1, 10], 'pump does not run on an insufficient source');

  // --- Rupture: leak drains the source; the shutoff valve stops it ---
  await freshBoot(PLAIN_SEED);
  await run(`(()=>{const edge=adventure.procgen.pipes.edges.find(e=>e.id==='supply');
   // Rupture a whole stretch of the line: clear every exposed
   // supply cell in the first 40 columns of its exposed run
   // (the spans at the tank itself can be buried by the
   // draw-point dive, and a single merged rect of a long
   // ground band is too small a fraction to register).
   const all=procgenPipeCells(edge);if(!all.length)return 0;
   let x0=Infinity;
   for(const i of all)x0=Math.min(x0,i%W);
   const cells=all.filter(i=>i%W-x0<40);
   for(const i of cells){setCellMaterial(i,0);setCellOwner(i,0);setCellDamage(i,0);}rebuild();return cells.length})()`);
  await waitState(s => s.ruptured.includes('supply'), 'clearing a supply span registers a rupture');
  const leakFrom = (await pstate()).source;
  await page.waitForTimeout(1500);
  const leakedTo = (await pstate()).source;
  assert.ok(leakedTo < leakFrom, 'a charged rupture drains the finite source: ' + leakFrom + ' -> ' + leakedTo);
  await place(plain.pipes.supplyValve);
  await contextIs('procgenPipe', 'supply');
  await press();
  assert.equal((await pstate()).supplyOpen, false, 'shutoff valve closes');
  const closedAt = (await pstate()).source;
  await page.waitForTimeout(1500);
  assert.equal((await pstate()).source, closedAt, 'with the valve closed the source stops draining');

  // --- Draw water at the supply point + utilities + save round trip ---
  await freshBoot(PLAIN_SEED);
  await run(`p.x=expeditionSlots.get('frontier0')+${plain.start.x}-3;p.y=112-16;p.vx=0;p.vy=0;
   profile.world.materials={wood:100,metal:100};profile.shards=10;0`);
  await page.waitForTimeout(200);
  assert.equal(await run(`placeHome()`), true, 'home is placed on the generated start clearing');
  const build = async (side, kind, offset) => {
   const opts = await run(`buildOptions(${side},${JSON.stringify(kind)},'metal',${offset})`);
   assert.ok(!opts.reason, kind + ': ' + opts.reason);
   assert.equal(await run(`changePart(${side},${JSON.stringify(kind)},'metal',false,${offset})`), true, kind);
  };
  await build(1, 'tank', 3);
  await build(1, 'pipe', 23);
  await build(1, 'outlet', 41);
  await build(-1, 'generator', 0);
  await build(-1, 'cable', 18);
  await build(-1, 'lamp', 24);
  assert.equal(await run(`utilityStatus(1,'outlet').connected`), true, 'outlet connects through the relay in a generated world');
  assert.equal(await run(`utilityStatus(-1,'lamp').connected`), true, 'lamp connects through the cable in a generated world');
  assert.equal(await run(`operateUtility(1,'outlet')`), true);
  const flow = await run(`(()=>{const start=utilityStatus(1,'tank').water;
   for(let i=0;i<32;i++){tick++;Expedition.advanceClock(profile.world.clock,adventure.room);stepHomeUtilities()}
   return {start,end:utilityStatus(1,'tank').water,drops:adventure.waterDrops.length}})()`);
  assert.ok(flow.drops > 0 && flow.end < flow.start, 'the outlet runs water in a generated world: ' + JSON.stringify(flow));
  await run(`utilityPart(1,'outlet').enabled=false;utilityPart(1,'tank').water=10;0`);
  await place(plain.pipes.supplyPoint);
  await contextIs('procgenPipe', 'draw');
  await press();
  assert.equal(await run(`utilityStatus(1,'tank').water`), 60, 'drawing at the supply point refills the base tank');
  assert.equal((await pstate()).source, 240 - 50, 'the drawn amount comes out of the finite source');
  await run(`persistProfile();0`);
  await page.goto(h.url + '/?scene=adventure&terrain=classic&seed=' + PLAIN_SEED);
  await page.waitForFunction(() => window.__test && window.__test.run('!!adventure&&!!adventure.procgen'));
  assert.equal((await pstate()).source, 190, 'source amount survives reload');
  assert.equal(await run(`utilityStatus(1,'tank').water`), 60, 'tank water survives reload');
  assert.equal(await run(`utilityStatus(1,'outlet').connected`), true, 'utility network survives reload');
  assert.ok(await run(`!!profile.world.home`), 'home survives reload');

  assert.deepEqual(errors, []);
  console.log('PASS procgen-pipes: generation + shape variance, air lock (bleed/pump/knock), deep-flood block, rupture leak + shutoff, draw water, utilities in generated world, save round trip');
 } finally { await h.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
