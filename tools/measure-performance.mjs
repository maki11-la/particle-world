import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { copyFile, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

async function browserExecutable() {
  if (process.env.PARTICLE_BROWSER) return process.env.PARTICLE_BROWSER;
  if (process.platform === 'win32' && process.env.LOCALAPPDATA) {
    const cache = join(process.env.LOCALAPPDATA, 'ms-playwright');
    const installs = await readdir(cache).catch(() => []);
    const latest = installs.filter(name => /^chromium_headless_shell-\d+$/.test(name))
      .sort((a, b) => Number(b.split('-')[1]) - Number(a.split('-')[1]))[0];
    if (latest) return join(cache, latest, 'chrome-headless-shell-win64', 'chrome-headless-shell.exe');
  }
  throw new Error('Set PARTICLE_BROWSER to a Chromium or Chrome Headless Shell executable.');
}

const executable = await browserExecutable();
const sourcePath = resolve(process.argv[2] || 'index.html');
const profile = await mkdtemp(join(tmpdir(), 'particle-perf-'));
const browser = spawn(executable, [
  '--headless=new', '--no-first-run', '--disable-background-networking',
  '--mute-audio', '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank'
], { stdio: 'ignore', windowsHide: true });
let launchError;
browser.on('error', error => { launchError = error; });
let socket;
try {
  let port;
  for (let attempt = 0; attempt < 100 && !port; attempt++) {
    if (launchError) throw launchError;
    port = await readFile(join(profile, 'DevToolsActivePort'), 'utf8')
      .then(file => file.split(/\r?\n/)[0]).catch(() => null);
    if (!port) await delay(100);
  }
  assert.ok(port, 'Browser debugging port is available');
  const pages = await fetch('http://127.0.0.1:' + port + '/json/list').then(r => r.json());
  socket = new WebSocket(pages.find(page => page.type === 'page').webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true });
    socket.addEventListener('error', reject, { once: true });
  });
  let sequence = 0;
  const pending = new Map();
  socket.addEventListener('close', () => {
    for (const { reject } of pending.values()) reject(new Error('Browser disconnected'));
    pending.clear();
  });
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(data);
    const request = pending.get(message.id);
    if (!request) return;
    pending.delete(message.id);
    if (message.error) request.reject(new Error(message.error.message));
    else request.resolve(message.result);
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++sequence;
    pending.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async expression => {
    const response = await send('Runtime.evaluate', { expression, returnByValue: true, timeout: 60_000 });
    if (response.exceptionDetails) {
      throw new Error(response.exceptionDetails.exception?.description || response.exceptionDetails.text);
    }
    return response.result.value;
  };
  await send('Emulation.setDeviceMetricsOverride', {
    width: 844, height: 390, deviceScaleFactor: 2, mobile: true
  });
  await send('Emulation.setTouchEmulationEnabled', { enabled: true });
  await send('Page.addScriptToEvaluateOnNewDocument', {
    source: 'window.__startupErrors = []; addEventListener("error", e => __startupErrors.push(e.message)); window.requestAnimationFrame = () => 0'
  });
  const source = await readFile(sourcePath, 'utf8');
  const anchor = '})();</script>';
  assert.ok(source.includes(anchor), 'Game closure found');
  const target = join(profile, 'index.html');
  await writeFile(target, source.replace(anchor,
    () => 'window.runParticleScenarios = ' + runScenarios.toString() + ';\n' + anchor));
  const dependencies=new Set([...source.matchAll(/<script src="([^"]+)"/g)].map(match=>match[1]));
  if(source.includes('expedition-ui.js'))dependencies.add('expedition.css');
  for(const file of dependencies)await copyFile(join(dirname(sourcePath),file),join(profile,file));
  await send('Page.enable');
  await send('Page.navigate', { url: pathToFileURL(target).href });
  let ready;
  for (let attempt = 0; attempt < 100 && !ready; attempt++) {
    ready = await evaluate("typeof window.runParticleScenarios === 'function'");
    if (!ready) await delay(50);
  }
  assert.ok(ready, await evaluate('JSON.stringify([location.href, document.title, window.__startupErrors, typeof frame])'));
  const results = await evaluate('window.runParticleScenarios()');
  console.log(JSON.stringify(results, null, 2));
  if (process.env.PARTICLE_BASELINE) {
    const previous = JSON.parse((await readFile(process.env.PARTICLE_BASELINE, 'utf8')).replace(/^\uFEFF/, ''));
    compare(results, previous);
  }
} finally {
  socket?.close();
  browser.kill();
  await rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
}

function compare(current, baseline) {
  assert.match(current[0].fpsAfterStall, /^2 FPS\b/, 'FPS display includes an 800 ms stall');
  for (const kind of ['idle', 'impact', 'load']) {
    assert.deepEqual(current.map(run => run[kind].fingerprint),
      baseline.map(run => run[kind].fingerprint), kind + ' simulation fingerprint');
  }
  for (const [index, tiles] of current[0].waterAppearance.entries()) {
    const prior = baseline[0].waterAppearance[index];
    for (const [tileIndex, coverage] of tiles.entries()) {
      const expected = prior[tileIndex];
      assert.ok(Math.abs(coverage - expected) <= Math.max(2, expected * .03),
        'Water opacity coverage at resolution ' + (index + 1) + ', tile ' + tileIndex);
    }
  }
  const median = values => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
  for (const [label, select, limit] of [
    ['Impact rebuild total', run => run.impact.work.rebuild.total, .85],
    ['Mixed-load flame and smoke draw total', run => run.load.work.drawThermal.total, .6],
    ['Mixed-load water draw total', run => run.load.work.drawGameWater.total, .5]
  ]) {
    const prior = median(baseline.map(select)), next = median(current.map(select));
    console.error(label + ' median: ' + prior + ' → ' + next + ' ms');
    assert.ok(next <= prior * limit, label + ' exceeded the comparison budget');
  }
}

function runScenarios() {
  function check(condition, message) {
    if (!condition) throw new Error(message);
  }

  function run(kind) {
    buildingInit();
    soundOn = false;
    check(R === 2 && facility.officeFloors, '2x office scene');
    if (kind === 'impact') switchOfficeFloor(4);
    const times = [];
    const work = {};
    const originals = { rebuild, gameShock, looseStep, groupStep, thermalStep, gameWaterStep, collectStackLoads, draw, drawGameWater, drawThermal, drawOfficeGrid };
    const timed = name => (...args) => {
      const start = performance.now();
      try { return originals[name](...args); }
      finally { (work[name] ||= []).push(performance.now() - start); }
    };
    const step = () => { sim(); draw(); };
    for (let i = 0; i < 24; i++) step();
    if (kind === 'load') {
      switchOfficeFloor(1);
      for (let y = p.y - 24; y < p.y; y++) for (let x = cam + 8; x < cam + V - 8; x += 3) {
        if (openFlameCell(x + y * W)) flameAir.set(x + y * W, .7);
      }
      for (let n = 0; n < 350; n++) {
        const x = cam + 8 + (n * 13) % (V - 16), y = p.y - 16 + (n * 7) % 32;
        if (!gameWaterFree(x, y)) continue;
        facility.waterDrops.push({ x: x + .3, y: y + .3, vx: .24, vy: 0 });
        smokeFX.push({ x, y: y - 10, vx: .15, vy: -.55, phase: n, t: 90, life: 90, size: .8, shade: .5 });
      }
      check(flameAir.size > 500 && smokeFX.length > 100 && facility.waterDrops.length > 100,
        'Combined workload contains flame, smoke and water');
    }
    [rebuild, gameShock, looseStep, groupStep, thermalStep, gameWaterStep, collectStackLoads, draw, drawGameWater, drawThermal, drawOfficeGrid] =
      Object.keys(originals).map(timed);
    let contact = false;
    const impactCounts = [];
    const loadCounts = [flameAir.size, smokeFX.length, facility.waterDrops.length];
    try {
      for (let i = 0; i < 72; i++) {
        if (kind === 'impact' && [0, 24, 48].includes(i)) {
          const x = (360 + 42) * R, y = 108 * R;
          queueRocketContact(x, y, 1, 0);
        }
        const prev = (work.gameShock || []).length;
        const start = performance.now();
        step();
        const ms = performance.now() - start;
        times.push(ms);
        if ((work.gameShock || []).length > prev) {
          contact ||= bondScars.size > 0;
          impactCounts.push(ms);
        }
      }
      let fingerprint = 2166136261;
      const mix = value => { fingerprint = Math.imul(fingerprint ^ value, 16777619); };
      const materialAt = typeof cellMaterial === 'function' ? cellMaterial : i => a[i];
      const ownerAt = typeof cellOwner === 'function' ? cellOwner : i => owner[i];
      for (let i = 0; i < N; i++) { mix(materialAt(i)); mix(ownerAt(i)); mix(Math.round(cellDamage(i) * 1e6)); }
      for (const [key, value] of bondScars) { mix(key); mix(key / 2 ** 32); mix(Math.round(value * 1e6)); }
      for (const drop of facility.waterDrops) { mix(Math.round(drop.x * 1e6)); mix(Math.round(drop.y * 1e6)); }
      if (kind === 'impact') {
        check(impactCounts.length === 3 && contact, 'Three impacts damaged real material bonds');
        const x = p.x;
        keys.right = true;
        for (let i = 0; i < 5; i++) sim();
        check(p.x > x, 'Player moves after impact');
        switchOfficeFloor(1, 1);
        check(facility.floor === 1 && facility.layer === 1 && cam >= 180 * R, 'Switch floor and depth');
      }
      function summarize(samples) {
        const sorted = [...samples].sort((a, b) => a - b);
        const round = value => Math.round(value * 10) / 10;
        return {
          n: sorted.length, p95: round(sorted[Math.ceil(sorted.length * .95) - 1]),
          max: round(sorted.at(-1)), total: round(sorted.reduce((sum, value) => sum + value, 0))
        };
      }
      return {
        fingerprint: fingerprint >>> 0,
        frame: summarize(times),
        impacts: impactCounts.length ? summarize(impactCounts) : undefined,
        loadCounts: kind === 'load' ? loadCounts : undefined,
        work: Object.fromEntries(Object.entries(work).map(([name, samples]) => [name, summarize(samples)]))
      };
    } finally {
      ({ rebuild, gameShock, looseStep, groupStep, thermalStep, gameWaterStep, collectStackLoads, draw, drawGameWater, drawThermal, drawOfficeGrid } = originals);
    }
  }

  const results = Array.from({ length: 3 }, () =>
    Object.fromEntries(['idle', 'impact', 'load'].map(kind => [kind, run(kind)])));
  buildingInit();
  soundOn = false;
  switchOfficeFloor(4);
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'f' }));
  window.dispatchEvent(new KeyboardEvent('keyup', { key: 'f' }));
  check(gameRockets.length + pendingRocketContacts.length > 0, 'Fire key launches a projectile');
  for (let i = 0; i < 28; i++) sim();
  check(document.getElementById('toolResult').textContent.startsWith('爆発'),
    'Launched projectile reaches the impact handler');
  buildingInit();
  switchOfficeFloor(4);
  for (let i = 0; i < 24; i++) sim();
  const detached = 10 + 10 * W;
  put(10, 10, 2);
  dirty = true;
  gameShock((360 + 42) * R, 108 * R, true);
  const detachedOwner = typeof cellOwner === 'function' ? cellOwner(detached) : owner[detached];
  check(detachedOwner > 0 && !dirty, 'An impact also rebuilds pending terrain edits');
  combatInit();
  check(battle.wave === 1 && enemies.length > 0, 'Combat demo starts with enemies');
  sim();
  draw();
  results[0].waterAppearance = [1, 2, 3].map(resolution => {
    matteInit(false, resolution);
    switchOfficeFloor(1);
    const top = officeViewY();
    for (let y = top + 5; y < top + 60 * R; y += 9) {
      for (let x = cam + 5; x < cam + V; x += 9) {
        if (!gameWaterFree(x, y)) continue;
        facility.waterDrops.push({ x: x + .2, y: y + .4, vx: 0, vy: 0 });
        facility.waterDrops.push({ x: x + 2.2, y: y + 1.4, vx: 0, vy: 0 });
      }
    }
    g.clearRect(0, top, V, 60 * R);
    drawGameWater();
    const pixels = g.getImageData(0, 0, c.width, c.height).data;
    check(facility.waterDrops.length > 50 && pixels.some((v, i) => i % 4 === 3 && v > 0),
      'Water is visible at resolution ' + resolution);
    // Antialiasing changes with path batching. Compare opacity coverage per tile
    // in units of fully opaque pixels, independently of the physics fingerprint.
    const coverage = Array(36).fill(0);
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
      const tile = Math.floor(6 * x / c.width) + 6 * Math.floor(6 * y / c.height);
      coverage[tile] += pixels[4 * (x + y * c.width) + 3];
    }
    return coverage.map(total => total / 255);
  });
  matteInit(false, 2);
  frame(100);
  frame(900);
  results[0].fpsAfterStall = document.getElementById('stats').textContent;
  return results;
}
