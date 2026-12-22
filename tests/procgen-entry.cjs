const assert = require('node:assert/strict');
const { harness } = require('./harness.cjs');
const Expedition = require('../expedition.js');
const legacyKey = 'particle-world-expedition-v1';
const slotKey = seed => 'particle-world-expedition-procgen-' + seed;

// Entry regression: ?world=procgen&seed=N must enter the generated world
// even when an expedition save already exists. The generated world lives
// in its own per-seed slot, so the expedition save stays byte-identical,
// and generated-world changes persist in the slot across reloads.
(async () => {
 const h = await harness(), { page } = h, errs = [];
 page.on('pageerror', e => errs.push(e.message));
 const run = s => page.evaluate(s => window.__test.run(s), s);
 const legacy = Expedition.fresh();
 legacy.shards = 4242; legacy.runs = 7;
 const legacyRaw = JSON.stringify(legacy);
 const plan123 = Expedition.generateProcgenWorld(123);
 const plan777 = Expedition.generateProcgenWorld(777);
 try {
  await page.addInitScript(({ key, raw }) => {
   window.requestAnimationFrame = () => 0; Math.random = () => .4;
   if (!localStorage.getItem(key)) localStorage.setItem(key, raw);
  }, { key: legacyKey, raw: legacyRaw });
  const waitAdventure = async () => {
   for (let i = 0; i < 100; i++) { if (await run('!!adventure')) return true; await new Promise(r => setTimeout(r, 50)); }
   return false;
  };
  const boot = async url => {
   await page.goto(h.url + url);
   await page.waitForFunction(() => window.__test);
   assert.ok(await waitAdventure(), 'adventure started: ' + url);
  };
  const stored = k => page.evaluate(k => localStorage.getItem(k), k);
  const storedEventually = async k => {
   for (let i = 0; i < 40; i++) { const v = await stored(k); if (v !== null) return v; await new Promise(r => setTimeout(r, 50)); }
   return null;
  };

  // 1. With an expedition save present, the procgen URL still enters
  // the generated world, in its own slot.
  await boot('/?scene=adventure&world=procgen&seed=123');
  assert.equal(await run('saveKey'), slotKey(123));
  assert.equal(await run('profile.world.procgenSeed'), 123);
  assert.equal(await run('adventure.room'), 'frontier0');
  const planJson123 = await run('JSON.stringify(adventure.procgen)');
  assert.deepEqual(JSON.parse(planJson123), JSON.parse(JSON.stringify(plan123)));
  assert.equal(await stored(legacyKey), legacyRaw, 'legacy save untouched by procgen boot');
  const slot123 = await storedEventually(slotKey(123));
  assert.ok(slot123, 'procgen slot was written');
  assert.equal(JSON.parse(slot123).world.procgenSeed, 123);

  // 2. A different seed is a different generated world and slot.
  await boot('/?scene=adventure&world=procgen&seed=777');
  assert.equal(await run('saveKey'), slotKey(777));
  assert.equal(await run('profile.world.procgenSeed'), 777);
  const planJson777 = await run('JSON.stringify(adventure.procgen)');
  assert.notEqual(planJson777, planJson123);
  assert.deepEqual(JSON.parse(planJson777).heights, plan777.heights);
  assert.equal(await stored(legacyKey), legacyRaw, 'legacy save untouched by seed 777');

  // 3. Destruction in the generated world persists across a reload in
  // the same slot (a slit is cut into the ground through the game's
  // real cutting path; v2 plans have no plug, so the swatch is a row
  // of ground cells below the surface of the generated baseline).
  await boot('/?scene=adventure&world=procgen&seed=123');
  await run(`window.base0=expeditionSlots.get('frontier0')`);
  // Cut below the start clearing: its surface is the datum row in
  // every plan, and eight rows under it is solid ground in every
  // plan too (tunnel carves stop at row 111).
  const swX = plan123.start.x, swY = plan123.ground + 8;
  const slitCount = () => run(`(()=>{let n=0;for(let dx=0;dx<12;dx++)if(a[base0+${swX}+dx+${swY}*W])n++;return n})()`);
  assert.equal(await slitCount(), 12, 'ground starts solid');
  await run(`cutLine(base0+${swX},${swY},base0+${swX + 11},${swY},2);rebuild();persistProfile();0`);
  assert.equal(await slitCount(), 0, 'slit cut open');
  await page.reload();
  await page.waitForFunction(() => window.__test);
  assert.ok(await waitAdventure(), 'adventure restarted after reload');
  assert.equal(await run('profile.world.procgenSeed'), 123);
  assert.equal(await run('JSON.stringify(adventure.procgen)'), planJson123, 'same plan after reload');
  await run(`window.base0=expeditionSlots.get('frontier0')`);
  assert.equal(await slitCount(), 0, 'destruction persists after reload');
  assert.equal(await stored(legacyKey), legacyRaw, 'legacy save untouched by procgen play');

  // 4. The plain URL loads the expedition save untouched: no procgen
  // seed, no generated world, station start, progress marker intact.
  await boot('/?scene=adventure');
  assert.equal(await run('saveKey'), legacyKey);
  assert.equal(await run('profile.world.procgenSeed==null'), true);
  assert.equal(await run('!!adventure.procgen'), false);
  assert.equal(await run('adventure.room'), Expedition.map.rooms[0].id);
  assert.equal(await run('profile.shards'), 4242);
  assert.deepEqual(errs, []);
  console.log('PROCGEN ENTRY OK');
 } finally { await h.close(); }
})().catch(e => { console.error(e); process.exit(1); });
