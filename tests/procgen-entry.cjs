const assert = require('node:assert/strict');
const { harness } = require('./harness.cjs');
const Expedition = require('../expedition.js');
const legacyKey = 'particle-world-expedition-v1';
const slotKey = seed => 'particle-world-expedition-v2-seed-' + seed;
const DEFAULT_SEED = 0x9e3779b9;

// Stage C entry: the generated world is the only world. The entry is
// ?seed=N (default 0x9e3779b9); each seed keeps its own v2 save slot.
// A version-1 save is never read: the old key is left untouched, and a
// v1-shaped payload sitting in a v2 slot is treated as no save (fresh
// start, no crash).
(async () => {
 const h = await harness(), { page } = h, errs = [];
 page.on('pageerror', e => errs.push(e.message));
 const run = s => page.evaluate(s => window.__test.run(s), s);
 const legacy = Expedition.fresh();
 legacy.version = 1; legacy.shards = 4242; legacy.runs = 7;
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

  // 1. ?seed=123 enters the generated world in its own v2 slot; the
  // v1 save under the old key is never read or modified.
  await boot('/?scene=adventure&seed=123');
  assert.equal(await run('saveKey'), slotKey(123));
  assert.equal(await run('profile.world.seed'), 123);
  assert.equal(await run('profile.version'), 2);
  assert.equal(await run('adventure.room'), 'frontier0');
  const planJson123 = await run('JSON.stringify(adventure.procgen)');
  assert.deepEqual(JSON.parse(planJson123), JSON.parse(JSON.stringify(plan123)));
  const backdrop = await run(`(()=>{const x=expeditionSlots.get('frontier0')+adventure.procgen.start.x;return {air:solidAt(x,80),actor:rectOccupied(x,76),floor:solidAt(x,112)}})()`);
  assert.deepEqual(backdrop,{air:false,actor:false,floor:true},'draw-only backdrop never blocks actors; actual ground remains solid');
  assert.equal(await stored(legacyKey), legacyRaw, 'v1 save untouched by v2 boot');
  const slot123 = await storedEventually(slotKey(123));
  assert.ok(slot123, 'v2 slot was written');
  assert.equal(JSON.parse(slot123).world.seed, 123);
  assert.equal(JSON.parse(slot123).version, 2);

  // 2. A different seed is a different generated world and slot.
  await boot('/?scene=adventure&seed=777');
  assert.equal(await run('saveKey'), slotKey(777));
  assert.equal(await run('profile.world.seed'), 777);
  const planJson777 = await run('JSON.stringify(adventure.procgen)');
  assert.notEqual(planJson777, planJson123);
  assert.deepEqual(JSON.parse(planJson777).heights, plan777.heights);
  assert.equal(await stored(legacyKey), legacyRaw, 'v1 save untouched by seed 777');

  // 3. Destruction in the generated world persists across a reload in
  // the same slot.
  await boot('/?scene=adventure&seed=123');
  await run(`window.base0=expeditionSlots.get('frontier0')`);
  const swX = plan123.start.x, swY = plan123.ground + 8;
  const slitCount = () => run(`(()=>{let n=0;for(let dx=0;dx<12;dx++)if(a[base0+${swX}+dx+${swY}*W])n++;return n})()`);
  assert.equal(await slitCount(), 12, 'ground starts solid');
  await run(`cutLine(base0+${swX},${swY},base0+${swX + 11},${swY},2);rebuild();persistProfile();0`);
  assert.equal(await slitCount(), 0, 'slit cut open');
  await page.reload();
  await page.waitForFunction(() => window.__test);
  assert.ok(await waitAdventure(), 'adventure restarted after reload');
  assert.equal(await run('profile.world.seed'), 123);
  assert.equal(await run('JSON.stringify(adventure.procgen)'), planJson123, 'same plan after reload');
  await run(`window.base0=expeditionSlots.get('frontier0')`);
  assert.equal(await slitCount(), 0, 'destruction persists after reload');
  assert.equal(await stored(legacyKey), legacyRaw, 'v1 save untouched by v2 play');

  // 4. A v1-shaped payload in a v2 slot is treated as no save: the
  // world starts fresh from the seed instead of crashing or loading
  // the old progress.
  await page.evaluate(({ k, raw }) => localStorage.setItem(k, raw), { k: slotKey(123), raw: legacyRaw });
  await boot('/?scene=adventure&seed=123');
  assert.equal(await run('profile.world.seed'), 123);
  assert.equal(await run('profile.shards'), 0, 'v1 progress is not carried over');
  assert.equal(await run('profile.runs'), 0);
  assert.ok(await run('!!adventure.procgen'), 'generated world started from the seed');

  // 5. The plain URL (no seed) enters the generated world with the
  // default seed; there is no legacy-map entry left.
  await boot('/?scene=adventure');
  assert.equal(await run('saveKey'), slotKey(DEFAULT_SEED));
  assert.equal(await run('profile.world.seed'), DEFAULT_SEED);
  assert.ok(await run('!!adventure.procgen'), 'default entry is the generated world');
  assert.equal(await run('adventure.room'), 'frontier0');
  // The original roof skin may be stripped without collapsing sound rock.
  await boot("/?scene=adventure&seed=123");
  const tunnelCheck=await run(`(()=>{
   const plan=adventure.procgen,base=expeditionSlots.get("frontier0");
   const flood=plan.pipes.flood;
   const walls=Expedition.procgenTunnelStructure(plan).walls.filter(w=>w.x+w.w<flood.x0||w.x>flood.x1);
   walls.sort((a,b)=>b.w-a.w);const wall=walls[0];
   const x=base+wall.x+4,y=wall.roof-1,far=base+wall.x+wall.w-3;
   const i=x+y*W,core=far+(y-2)*W;
   const before={roof:cellMaterial(core),owner:cellOwner(core),air:solidAt(x,y+2),floor:solidAt(x,112),bearing:tunnelBearing(i)};
   const attack=impact(x,y,22,1,{ux:0,uy:-1,mode:"blunt",charge:1});const chips=[...spallMotion.keys()];rebuild();
   const afterAttack={core:cellOwner(core),spalled:attack.spalled,detached:chips.filter(i=>cellOwner(i)>0).length};
   blastAt(x,y+3);const blastChips=[...spallMotion.keys()];rebuild();
   const afterBlast={core:cellOwner(core),detached:blastChips.filter(i=>cellOwner(i)>0).length};
   for(let dx=0;dx<wall.w;dx++)put(base+wall.x+dx,wall.roof-1,0,0);
   rebuild();const afterStrip={core:cellOwner(core),rock:cellMaterial(core)};
   const flake=far+(y-1)*W;
   for(const j of neighborIndices(flake))if(cellMaterial(j)&&cellOwner(j)===0)bondScars.set(gridKey(flake,j),1);
   rebuild();
   return {before,afterAttack,afterBlast,afterStrip,flake:{owner:cellOwner(flake),rock:cellMaterial(flake)}};
  })()`);
  assert.deepEqual(tunnelCheck.before,{roof:2,owner:0,air:false,floor:true,bearing:true},"grounded sidewall does not block tunnel passage");
  assert.ok(tunnelCheck.afterAttack.core===0&&tunnelCheck.afterAttack.spalled>0&&tunnelCheck.afterAttack.detached>0,"ordinary attack spalls without collapsing roof: "+JSON.stringify(tunnelCheck));
  assert.ok(tunnelCheck.afterBlast.core===0&&tunnelCheck.afterBlast.detached>0,"explosion spalls without collapsing distant rock: "+JSON.stringify(tunnelCheck));
  assert.deepEqual(tunnelCheck.afterStrip,{core:0,rock:2},"stripping roof skin retains sound rock");
  assert.ok(tunnelCheck.flake.owner>0&&tunnelCheck.flake.rock===2,"isolated flake detaches: "+JSON.stringify(tunnelCheck));
  assert.deepEqual(errs, []);
  console.log('PROCGEN ENTRY OK');
 } finally { await h.close(); }
})().catch(e => { console.error(e); process.exit(1); });
