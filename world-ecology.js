(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.WorldEcology = api;
})(globalThis, function () {
  'use strict';

  function knot(seed, x, y) {
    let h = seed ^ Math.imul(x, 0x9e3779b1) ^ Math.imul(y, 0x51ed270b);
    h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  // Bilinear fields in global coordinates, continuous across negative chunk edges.
  function field(seed, x, y, size) {
    const i = Math.floor(x / size), j = Math.floor(y / size);
    const u = x / size - i, v = y / size - j;
    const a = knot(seed, i, j) * (1 - u) + knot(seed, i + 1, j) * u;
    const b = knot(seed, i, j + 1) * (1 - u) + knot(seed, i + 1, j + 1) * u;
    return a * (1 - v) + b * v;
  }

  const temperature = (seed, x, y) => field(seed ^ 101, x, y, 64);
  const moisture = (seed, x, y) => field(seed ^ 211, x, y, 48);
  const geology = (seed, x, y) => field(seed ^ 307, x, y, 16);

  function climate(seed, x, y) {
    return {
      temperature: temperature(seed, x, y),
      moisture: moisture(seed, x, y),
      geothermal: field(seed ^ 401, x, y, 40),
      organic: field(seed ^ 503, x, y, 32),
      geology: geology(seed, x, y),
      // WorldStream surface spans rows 105..120.
      light: Math.max(0, Math.min(1, (144 - y) / 32))
    };
  }

  function strata(seed, x, y, surface) {
    const depth = y - surface;
    // Sample the thin cap at the surface so its columns stay cohesive.
    if (depth < 3) {
      if (temperature(seed, x, surface) < 0.29) return 11;
      if (moisture(seed, x, surface) < 0.32) return 3;
      return geology(seed, x, surface) > 0.72 ? 2 : 1;
    }
    // Continuous supporting rock before the first possible ore vein.
    return depth >= 8 && geology(seed, x, y) > 0.78 ? 6 : 2;
  }

  function resource(seed, x, y) {
    const c = climate(seed, x, y);
    if (y >= 144 && c.geothermal > 0.69) return 'lava';
    if (c.temperature < 0.32) return 'ice';
    if (c.geology > 0.63 && c.moisture > 0.35) return 'acid';
    if (c.organic > 0.57 && c.moisture < 0.62) return 'oil';
    return 'water';
  }

  function vegetation(seed, x, y) {
    const c = climate(seed, x, y);
    if (c.light < 0.4 || c.temperature < 0.29 || c.moisture < 0.25) return 'none';
    if (c.moisture > 0.56 && c.organic > 0.48) return 'tree';
    return c.moisture < 0.43 || c.organic < 0.35 ? 'shrub' : 'grass';
  }

  return Object.freeze({ climate, strata, resource, vegetation });
});
