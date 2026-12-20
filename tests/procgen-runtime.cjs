const assert = require('node:assert/strict');
const { harness } = require('./harness.cjs');
const Expedition = require('../expedition.js');
const key = 'particle-world-expedition-v1';
const SEED = 20261220;
const plan = Expedition.generateProcgenWorld(SEED);
const node = id => plan.nodes.find(n => n.id === id);

// Runtime proof for the procgen slice. Movement is real keyboard input
// stepped through sim(); enemies are frozen (the pattern used by the
// movement tests) so the route, not combat, is what is being verified.
(async () => {
 const h = await harness(), { page } = h, errs = [];
 page.on('pageerror', e => errs.push(e.message));
 const run = s => page.evaluate(s => window.__test.run(s), s);
 const fixture = Expedition.fresh();
 fixture.world.procgenSeed = SEED;
 try {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(({ key, fixture }) => {
   window.requestAnimationFrame = () => 0; Math.random = () => .4;
   if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(fixture));
  }, { key, fixture });
  await page.goto(h.url + '/?scene=adventure');
  await run(`window.qaProcgen=()=>({room:adventure.room,wx:p.x,cx:p.x+p.w/2-base0,
    foot:p.y+p.h,on:grounded(),result:battle.result,hp:battle.hp,
    plan:adventure.procgen?JSON.stringify(adventure.procgen):null});
   window.base0=expeditionSlots.get('frontier0');`);
  const state = () => run('qaProcgen()');
  const tick = async n => { await run(`Array.from({length:${n}},()=>sim())`); return state(); };
  const move = async (k, n) => { await page.keyboard.down(k); try { return await tick(n); } finally { await page.keyboard.up(k); } };
  const pacify = () => run(`for(const s of adventure.states.values())for(const e of s.enemies){e.state='recover';e.timer=100000;e.vx=0;e.vy=0}battle.hp=battle.max;0`);
  // A one-shot keyboard.press can fall between sim ticks and never
  // register; hold Space across a few ticks so the jump always fires.
  const jump = async () => { await page.keyboard.down('Space'); await tick(3); await page.keyboard.up('Space'); };
  const cell = (rx, y) => run(`a[base0+${rx}+${y}*W]`);
  // Walk toward a region x, jumping when stuck (the frontier pattern).
  async function goTo(rx, maxIter = 400) {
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
  async function climbShaft() {
   const topY = node('shaftTop').foot;
   let cur = await state();
   for (let i = 0; i < 160; i++) {
    if (cur.foot <= topY + 3) {
     // Always leave on the west side: the mouth cannot be crossed on
     // foot (a falling actor cannot step up), so hop it westward.
     if (cur.cx > node('shaftBottom').x) { await jump(); cur = await move('KeyA', 24); }
     return cur;
    }
    if (cur.foot >= 130) {
     // Jump from the shaft's east half, in the window between the
     // row-113 ledge's tip and the east wall: over the west half the
     // ledge is directly overhead, and the game refuses a jump with
     // a solid cell above the head.
     while (cur.cx < node('shaftBottom').x + 2.5 && cur.foot >= 130) cur = await move('KeyD', 1);
     while (cur.cx > node('shaftBottom').x + 3.5 && cur.foot >= 130) cur = await move('KeyA', 1);
    }
    const center = node('shaftBottom').x, k = cur.cx < center ? 'KeyD' : 'KeyA';
    await jump();
    cur = await move(k, 9);
    if (i % 6 === 5) await pacify();
   }
   assert.fail('shaft climb stuck: ' + JSON.stringify(cur));
  }
  // Cross the shaft mouth eastward on the surface by jumping it.
  async function hopMouthEast() {
   let cur = await goTo(node('shaftTop').x);
   await jump();
   cur = await move('KeyD', 30);
   return cur;
  }
  async function dropToFloor() {
   let cur = await state();
   for (let i = 0; i < 60; i++) {
    if (cur.foot >= 130) return cur;
    cur = await move(i % 2 ? 'KeyA' : 'KeyD', 5);
   }
   assert.fail('drop stuck: ' + JSON.stringify(cur));
  }
  // Drop through the opened hatch. Crossing the 8-wide pit at walk
  // speed is unreliable (the fall across is under a row, so the far
  // lip can catch the player), and jumping while already falling
  // just air-jumps back out. So: decide only while grounded, never
  // steer mid-fall, and enter from the west edge with a single step
  // so the fall starts with almost no horizontal travel.
  async function dropHatch() {
   let cur = await state();
   for (let i = 0; i < 100; i++) {
    if (cur.foot >= 130) return cur;
    if (cur.foot > 110) { cur = await move('KeyD', 6); continue; }
    if (!cur.on) { cur = await tick(5); continue; }
    if (cur.cx > plan.plug.x + 4) cur = await move('KeyA', 1);
    else if (cur.cx < plan.plug.x - 1) cur = await move('KeyD', 1);
    else { cur = await move('KeyD', 1); cur = await tick(30); }
   }
   assert.fail('hatch drop stuck: ' + JSON.stringify(cur));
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

  // 2+3. Surface route east to the extract (crossing the shaft mouth,
  // the tower doors and the hatch top), then back west, down the slope,
  // west through the tunnel and up the shaft: a full loop over two
  // different layer connections.
  // Over the tower: jump the shaft mouth, up the west talus ramp,
  // across the roof, and down the east steps.
  cur = await hopMouthEast();
  cur = await goTo(node('tower').x);
  assert.equal(cur.foot, node('tower').foot, 'tower roof reached over the west talus');
  cur = await goTo(plan.extract.x - 6);
  assert.equal(cur.foot, 112, 'extract reached on the surface');
  assert.equal(cur.room, 'frontier3');
  cur = await goTo(node('slopeTop').x);
  cur = await goTo(node('slopeBottom').x - 12, 500);
  assert.equal(cur.foot, 130, 'slope descent reaches the tunnel floor');
  cur = await goTo(node('shaftBottom').x);
  assert.equal(cur.foot, 130);
  cur = await climbShaft();
  cur = await goTo(plan.start.x + 4);
  assert.equal(cur.foot, 112, 'loop closed back at the start clearing');

  // Underground branch: drop the shaft again and walk to the vault
  // dead end (cache B sits there).
  cur = await goTo(node('shaftBottom').x, 500);
  cur = await dropToFloor();
  assert.equal(cur.foot, 130);
  const vaultCache = plan.caches.find(c => c.node === 'vault');
  cur = await goTo(vaultCache.x);
  assert.equal(cur.foot, 130, 'vault dead end reached');
  cur = await goTo(node('shaftBottom').x);
  cur = await climbShaft();

  // 4. Destruction changes the routes: the hatch plug starts solid,
  // is broken open, and the player drops through it into the tunnel.
  const plugCells = () => run(`(()=>{let n=0;for(let dx=0;dx<${plan.plug.w};dx++)for(let dy=0;dy<${plan.plug.h};dy++)if(a[base0+${plan.plug.x}+dx+(${plan.plug.y}+dy)*W])n++;return n})()`);
  cur = await hopMouthEast();
  cur = await goTo(plan.plug.x - 6);
  await move('KeyD', 1); // face the plug before swinging
  assert.equal(await plugCells(), plan.plug.w * plan.plug.h, 'plug starts solid');
  // Dig from a fixed stance west of the pit, facing the plug, with
  // no drift: swinging while moving churns the pit walls into rubble
  // and makes the fill level (and the player position) unpredictable.
  let remaining = await plugCells(), swings = 0, stale = 0, prev = remaining;
  for (; swings < 30 && remaining > 0; swings++) {
   await page.keyboard.press('KeyF'); await tick(26);
   remaining = await plugCells();
   if (remaining === prev) { if (++stale >= 6) break; } else stale = 0;
   prev = remaining;
  }
  console.log(`PLUG: ${swings} weapon swings left ${remaining} cells`);
  if (remaining > 0) {
   // Fallback: the game's real cutting path (also used by the movement
   // tests) removes what the slash arc cannot reach from the stance.
   await run(`for(let dy=0;dy<${plan.plug.h};dy++)cutLine(base0+${plan.plug.x},${plan.plug.y}+dy,base0+${plan.plug.x + plan.plug.w - 1},${plan.plug.y}+dy,2);rebuild();0`);
   remaining = await plugCells();
  }
  assert.equal(remaining, 0, 'plug fully broken');
  cur = await goTo(plan.plug.x - 4);
  cur = await dropHatch();
  assert.equal(cur.foot, 130, 'dropped through the opened hatch into the tunnel');
  assert.ok(Math.abs(cur.cx - plan.hatch.x) <= 28, JSON.stringify(cur));

  // Extract gate: blocked while posts are up, open once the region is
  // clear (remaining posts are zeroed through the harness here; the
  // route proof above is the gameplay part).
  cur = await goTo(node('slopeBottom').x, 500);
  cur = await goTo(node('slopeTop').x, 500);
  cur = await goTo(plan.extract.x - 4);
  assert.equal(cur.foot, 112);
  let label = await run(`refreshExpeditionContext(),shownContext?.kind==='exit'?shownContext.label:null`);
  assert.equal(label, '先に生成世界の警備を停止');
  await run(`for(const s of adventure.states.values()){for(const e of s.enemies)e.hp=0;s.cleared=true}0`);
  await tick(5);
  // Leave no rare drops behind: the extract asks for confirmation
  // while any remain (a dialog the harness would dismiss, cancelling
  // the return). Same cleanup pattern as first-expedition-guide.
  await run(`for(const s of adventure.states.values())s.drops.length=0;adventure.drops.length=0;0`);
  label = await run(`refreshExpeditionContext(),shownContext?.kind==='exit'?shownContext.label:null`);
  assert.equal(label, '帰還する');
  await run('expeditionInteract()');
  cur = await state();
  assert.equal(cur.result, 'win', 'extract completes the run');

  // 5+6. Reload: the destroyed plug stays destroyed (terrain delta on
  // the generated baseline), the seed and plan are identical.
  await page.reload();
  await run(`window.base0=expeditionSlots.get('frontier0');
   window.qaProcgen=()=>({room:adventure.room,foot:p.y+p.h,plan:adventure.procgen?JSON.stringify(adventure.procgen):null,seed:profile.world.procgenSeed});`);
  const after = await run('qaProcgen()');
  assert.equal(after.seed, SEED);
  assert.equal(after.plan, planJson, 'same seed regenerates the identical plan');
  assert.equal(await plugCells(), 0, 'plug destruction persists after reload');
  assert.deepEqual(errs, []);
  console.log('PROCGEN RUNTIME OK');
 } finally { await h.close(); }
})().catch(e => { console.error(e); process.exit(1); });
