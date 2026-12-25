/* Stateless global terrain. The runtime owns the original 1240 x 132 rectangle. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.WorldStream = api;
})(globalThis, function () {
  'use strict';

  function height(seed, knot) {
    let h = Math.imul(knot, 0x9e3779b1) ^ seed;
    h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
    return ((h ^ (h >>> 13)) & 15) - 7;
  }

  // Keep each seam, entrance and tower base level. Beyond them, interpolate
  // between knots 32 cells apart so adjacent columns differ by at most one.
  function surface(seed, x) {
    const distance = x < 0 ? -x : x - 1240;
    if (distance <= 150) return 112;
    // Flatten the approach to each repeating access shaft and climbing route.
    const pad = Math.abs(distance - 600 * Math.round(distance / 600));
    const n = distance - 150;
    const k = Math.floor(n / 32);
    const side = x < 0 ? -1 : 1;
    const a = k === 0 ? 0 : height(seed, side * k);
    const b = height(seed, side * (k + 1));
    return 112 + Math.round((a + (b - a) * (n % 32) / 32) * Math.max(0, Math.min(1, (pad - 150) / 32)));
  }

  // Two 8-wide shelves with a clear 9-wide jump lane between them.
  function shelf(dx, depth) {
    const level = Math.floor(depth / 12);
    const offset = depth - level * 12;
    return offset < 2 && ((level & 1) ? dx : -dx) >= 5 ? 2 : 0;
  }

  function material(seed, x, y) {
    const depth = y - 112;
    if (depth < 0) {
      const side = x < 0 ? -1 : 1;
      const distance = side < 0 ? -x : x - 1240;
      const tower = distance < 0 ? Infinity : side * (distance % 600 - 130);
      if (Math.abs(tower) <= 12) return shelf(tower, depth);
      if (y < 105) return 0;
    }
    const distance = x < 0 ? -x : x - 1240;
    const entry = distance < 0 ? Infinity : (x < 0 ? -1 : 1) * (distance % 600 - 70);
    if (Math.abs(entry) <= 12) return depth <= 1 ? 0 : shelf(entry, depth);
    if (y < 132) return y >= surface(seed, x) ? 2 : 0;

    // Additional shafts start below the original map. Every gallery crosses
    // all shafts, including the two surface entrances.
    const dx = x - 20 - 200 * Math.round((x - 20) / 200);
    if (Math.abs(dx) <= 12) return shelf(dx, depth);
    // The rock between galleries varies by seed and depth. Keep at least
    // 24 clear rows under every overhang and leave the landings open.
    const layer = Math.floor(depth / 48);
    const k = Math.floor(x / 18), t = (x - k * 18) / 18;
    const salt = seed ^ Math.imul(layer, 0x51ed270b);
    const arch = Math.round(height(salt,k)*(1-t)+height(salt,k+1)*t);
    return depth % 48 < 16 + arch ? 2 : 0;
  }

  return Object.freeze({ material });
});
