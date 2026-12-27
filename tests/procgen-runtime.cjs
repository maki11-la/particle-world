const assert = require('node:assert/strict');
const { harness } = require('./harness.cjs');
const Expedition = require('../expedition.js');
const SEED = 20261220;
const key = 'particle-world-expedition-v2-seed-' + SEED;
const plan = Expedition.generateProcgenWorld(SEED);
const node = id => plan.nodes.find(n => n.id === id);
const parentOf = leaf => plan.edges.find(e => e[2] === 'spur' && e[1] === leaf.id)[0];

// Runtime proof for the generated surface world (v2). Movement is
// real keyboard input stepped through sim(); enemies are frozen (the
// pattern used by the movement tests) so the route, not combat, is
// what is being verified. The route visits every graph node: the
// spine anchors on the surface, each balcony leaf up its ramp, one
// hill through its datum tunnel, and finally the extract.
(async () => {
 const h = await harness(), { page } = h, errs = [];
 page.on('pageerror', e => errs.push(e.message));
 const run = s => page.evaluate(s => window.__test.run(s), s);
 const fixture = Expedition.fresh();
 fixture.world.seed = SEED;
 try {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(({ key, fixture }) => {
   window.requestAnimationFrame = () => 0; Math.random = () => .4;
   if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(fixture));
  }, { key, fixture });
  await page.goto(h.url + '/?scene=adventure&terrain=classic&seed=' + SEED);
  await run(`window.qaProcgen=()=>({room:adventure.room,wx:p.x+(adventure.stream?.x??0),cx:p.x+(adventure.stream?.x??0)+p.w/2-base0,
    foot:p.y+(adventure.stream?.y??0)+p.h,on:grounded(),result:battle.result,hp:battle.hp,
    plan:adventure.procgen?JSON.stringify(adventure.procgen):null});
   window.base0=expeditionSlots.get('frontier0');`);
  const state = () => run('qaProcgen()');
  const tick = async n => { await run(`Array.from({length:${n}},()=>sim())`); return state(); };
  const move = async (k, n) => { await page.keyboard.down(k); try { return await tick(n); } finally { await page.keyboard.up(k); } };
  const pacify = () => run(`for(const s of adventure.states.values())for(const e of s.enemies){e.state='recover';e.timer=100000;e.vx=0;e.vy=0}battle.hp=battle.max;0`);
  // A one-shot keyboard.press can fall between sim ticks and never
  // register; hold Space across a few ticks so the jump always fires.
  const jump = async () => { await page.keyboard.down('Space'); await tick(3); await page.keyboard.up('Space'); };
  // Walk toward a region x, jumping when stuck (the frontier pattern).
  async function goTo(rx, maxIter = 500) {
   let cur = await state(), stuck = 0;
   for (let i = 0; i < maxIter; i++) {
    if (Math.abs(cur.cx - rx) <= 3 && cur.on) return cur;
    const prev = cur, k = cur.cx < rx ? 'KeyD' : 'KeyA';
    // Creep in 1-tick steps near the target: a 6-tick burst moves 12
    // cells and can oscillate straight over the +-3 window forever.
    cur = await move(k, Math.abs(cur.cx - rx) <= 14 ? 1 : 6);
    stuck = Math.abs(cur.wx - prev.wx) < .5 ? stuck + 1 : 0;
    if (stuck >= 2) {
     await jump(); cur = await move(k, 14); stuck = 0;
     await pacify();
    }
   }
   assert.fail(`goTo(${rx}) stuck at ${JSON.stringify(cur)}`);
  }
  const atNode = (cur, n, label) => {
   assert.ok(Math.abs(cur.cx - n.x) <= 6, `${label}: at node x (${JSON.stringify(cur)} vs ${n.x})`);
   assert.ok(Math.abs(cur.foot - n.foot) <= 2, `${label}: at node foot (${JSON.stringify(cur)} vs ${n.foot})`);
  };
  // Reach a hilltop anchor on the surface: walk in from a foot
  // anchor, drop into the mouth trench, and jump from the trench
  // onto the roof at the passage entrance, then walk the roof.
  async function goHilltop(n) {
   const edge = plan.edges.find(e => e[2] === 'tunnel' && node(e[0]).x < n.x && node(e[1]).x > n.x);
   const west = node(edge[0]), east = node(edge[1]);
   for (const [from, dir] of [[west, 'KeyD'], [east, 'KeyA']]) {
    await goTo(from.x);
    let cur = await state();
    for (let i = 0; i < 60; i++) {
     if (Math.abs(cur.cx - n.x) <= 3 && cur.on && Math.abs(cur.foot - n.foot) <= 2) return cur;
     if (cur.foot === 112 && Math.abs(cur.cx - n.x) > 60 && Math.sign(cur.cx - n.x) !== (dir === 'KeyD' ? -1 : 1)) break;
     cur = await move(dir, 6);
     if (cur.foot === 112 && Math.abs(cur.cx - from.x) > 24) {
      await jump();
      cur = await move(dir, 12);
      // The jump carries the walker above the roof line; it lands
      // a few ticks later, so wait for the landing before judging.
      for (let j = 0; j < 8 && !cur.on; j++) cur = await move(dir, 4);
      if (cur.on && cur.foot < 112) {
       const top = await goTo(n.x);
       if (Math.abs(top.foot - n.foot) <= 2) return top;
      }
     }
    }
   }
   assert.fail('goHilltop ' + n.id);
  }
  // Reach a balcony leaf: from its parent anchor, walk east off the
  // clearing and jump onto the floating steps, then walk the shelf.
  async function goLeaf(leaf) {
   const parent = node(parentOf(leaf));
   for (let attempt = 0; attempt < 3; attempt++) {
    await goTo(parent.x);
    // The first step starts 22 columns east of the parent; jump
    // from just west of it (walking further slides under the steps,
    // where the head clearance caps the jump at a row).
    await move('KeyD', 6);
    await jump();
    let cur = await move('KeyD', 10);
    for (let j = 0; j < 8 && !cur.on; j++) cur = await move('KeyD', 4);
    if (cur.on && cur.foot < parent.foot) {
     const top = await goTo(leaf.x);
     if (Math.abs(top.cx - leaf.x) <= 6 && Math.abs(top.foot - leaf.foot) <= 2) return top;
    }
   }
   assert.fail(`goLeaf(${leaf.id}) stuck`);
  }

  // Boot: spawn at the generated start, on the surface clearing.
  let cur = await state();
  assert.equal(cur.room, 'frontier0');
  assert.equal(cur.foot, 112);
  assert.ok(Math.abs(cur.cx - plan.start.x) <= 6, JSON.stringify(cur));
  const planJson = cur.plan;
  assert.ok(planJson && JSON.parse(planJson).seed === SEED);
  await pacify();

  // 1. Move left and right from the start.
  const startCx = cur.cx;
  cur = await move('KeyA', 25);
  assert.ok(cur.cx < startCx - 8, 'moves left: ' + JSON.stringify(cur));
  cur = await move('KeyD', 50);
  assert.ok(cur.cx > startCx + 8, 'moves right: ' + JSON.stringify(cur));

  // 2. Tunnel proof: cross the first hill at datum level. Walking
  // east without jumping drops into the west mouth trench and runs
  // through the tunnel (foot stays on the datum row under the hill);
  // only the east exit wall needs a jump. A state sampled on the
  // datum row near the hilltop anchor can only be inside the tunnel
  // system — the surface there is the hilltop, dozens of rows up.
  const [westId, eastId] = plan.edges.find(e => e[2] === 'tunnel');
  const west = node(westId), east = node(eastId);
  const top = plan.nodes.filter(n => n.x > west.x && n.x < east.x).sort((a, b) => a.x - b.x)[0];
  cur = await goTo(west.x);
  atNode(cur, west, 'tunnel west foot');
  let inTunnel = false, stuck = 0;
  for (let i = 0; i < 500 && Math.abs(cur.cx - east.x) > 4; i++) {
   if (cur.foot === 112 && Math.abs(cur.cx - top.x) <= 60) inTunnel = true;
   // The jump can pass the east anchor between samples. goTo below walks back to it.
   if(cur.cx>east.x)break;
   const prev = cur;
   cur = await move('KeyD', 4);
   // Only a grounded stall counts: jumping mid-fall out of the west
   // mouth would air-jump the walker onto the roof instead of
   // letting it drop into the passage.
   stuck = cur.on && Math.abs(cur.wx - prev.wx) < .5 ? stuck + 1 : 0;
   if (stuck >= 2) { await jump(); cur = await move('KeyD', 10); stuck = 0; await pacify(); }
  }
  assert.ok(inTunnel, 'crossed the hill through its datum tunnel');
  cur = await goTo(east.x);
  atNode(cur, east, 'tunnel east foot');

  // 3. Visit every remaining surface anchor (spine, service,
  // extract), then every balcony leaf up its ramp.
  for (const n of plan.nodes.filter(n => n.role !== 'leaf')) {
   const hilltop = plan.edges.some(e => e[2] === 'tunnel' && node(e[0]).x < n.x && node(e[1]).x > n.x);
   cur = hilltop ? await goHilltop(n) : await goTo(n.x);
   atNode(cur, n, 'visit ' + n.id);
  }
  assert.equal(cur.room, 'frontier3', 'extract sits in the east slot');
  for (const leaf of plan.nodes.filter(n => n.role === 'leaf')) {
   cur = await goLeaf(leaf);
   atNode(cur, leaf, 'visit ' + leaf.id);
  }

  // 4. Extract gate: blocked while posts are up, open once the
  // region is clear (remaining posts are zeroed through the harness
  // here; the route proof above is the gameplay part).
  cur = await goTo(plan.extract.x - 4);
  assert.equal(cur.foot, 112);
  // The walk can leave a dodge (move-tap) running, which masks the
  // exit context with a "busy" one; the dodge timer only runs down
  // while the actor moves, so shuffle in place until it expires.
  const exitLabel = async () => {
   for (let i = 0; i < 12; i++) {
    const label = await run(`refreshExpeditionContext(),shownContext?.kind==='exit'?shownContext.label:null`);
    if (label) return label;
    await move(i % 2 ? 'KeyD' : 'KeyA', 3);
   }
   return null;
  };
  assert.equal(await exitLabel(), '先に生成世界の警備を停止');
  await run("tick+= (15-tick%15)%15; expeditionStep()");
  assert.match(await page.locator("#objective").textContent(), /\u751f\u6210\u4e16\u754c\u306e\u8b66\u5099\u3092\u505c\u6b62/);
  await run(`for(const s of adventure.states.values()){for(const e of s.enemies)e.hp=0;s.cleared=true}0`);
  await tick(5);
  // Leave no rare drops behind: the extract asks for confirmation
  // while any remain (a dialog the harness would dismiss, cancelling
  // the return). Same cleanup pattern as first-expedition-guide.
  await run(`for(const s of adventure.states.values())s.drops.length=0;adventure.drops.length=0;0`);
  assert.equal(await exitLabel(), '帰還する');
  await run("tick+= (15-tick%15)%15; expeditionStep()");
  assert.match(await page.locator("#objective").textContent(), /\u30a2\u30af\u30b7\u30e7\u30f3\u300d\u3067\u5e30\u9084/);
  await run('expeditionInteract()');
  cur = await state();
  assert.equal(cur.result, 'win', 'extract completes the run');

  // 5. Reload: the seed and plan are identical.
  await page.reload();
  await run(`window.base0=expeditionSlots.get('frontier0');
   window.qaProcgen=()=>({room:adventure.room,foot:p.y+(adventure.stream?.y??0)+p.h,plan:adventure.procgen?JSON.stringify(adventure.procgen):null,seed:profile.world.seed});`);
  const after = await run('qaProcgen()');
  assert.equal(after.seed, SEED);
  assert.equal(after.plan, planJson, 'same seed regenerates the identical plan');
  // Exercise the retained firearm after generating a fresh world.
  await run("profile.equipped.weapon=null;applyEquipment();battle.result='';gamePaused=false;p.dir=1");
  await page.keyboard.press('KeyG');
  await run('for(let i=0;i<8;i++)sim()');
  assert.ok(await run('adventure.fireDone'), 'gunblade really discharges in generated terrain');
  assert.equal(await page.locator('#fieldConversation').count(),0,'retired membership UI removed');
  assert.deepEqual(errs, []);
  console.log('PROCGEN RUNTIME OK');
 } finally { await h.close(); }
})().catch(e => { console.error(e); process.exit(1); });
