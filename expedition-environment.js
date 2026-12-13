/* Workshop sprinkler. A finite cycle belongs to the run, not to a rendered frame. */
(function (root) {
  'use strict';
  const duration = 180, fall = 12, pulse = 18;
  function activate(run) {
    if (run.spray !== -1) return false;
    run.spray = duration;
    return true;
  }
  function step(run, zone, base, enemies, {isHot, cool, announce}) {
    const x = base + zone.x;
    if (run.spray === -1 && isHot(x, zone.radius)) {
      activate(run);
      announce('火災検知・自動散水');
    }
    if (run.spray <= 0) return;
    const age = duration - run.spray;
    if (age >= fall) {
      if ((age - fall) % 3 === 0) cool(x, zone.radius);
      const energized = age < fall + pulse;
      if (age === fall) announce('放電！ 水たまりの警備装置が一時停止');
      for (const e of enemies) {
        if (!e.hp || e.x + e.w <= x - zone.radius || e.x >= x + zone.radius) continue;
        if (e.y + e.h >= 75) {
          e.burnUntil = 0;
          e.flameHeat = 0;
        }
        if (!energized || e.y + e.h < 110 || e.sprinklerStunned) continue;
        e.sprinklerStunned = true;
        e.state = 'stun';
        e.stun = Math.max(e.stun, 90);
        e.timer = 0;
        e.flash = 6;
      }
    }
    run.spray--;
  }
  function draw(g, zone, x, run) {
    const age = duration - run.spray, r = zone.radius;
    const live = run.spray === -1 || age < fall + pulse;
    g.save();
    g.fillStyle = '#293b45';
    g.fillRect(x - 3, 18, 6, 37);
    g.fillStyle = '#70bcd3';
    g.fillRect(x - 1, 18, 1, 37);
    g.fillRect(x - 6, 54, 12, 3);
    g.fillStyle = live ? '#ffe382' : '#7b8b91';
    for (let dx = -r; dx < r; dx += 6) g.fillRect(x + dx, 110, 3, 2);
    g.font = 'bold 7px sans-serif';
    g.textAlign = 'center';
    g.fillText(run.spray < 0 ? '散水' : run.spray ? '散水中' : '停止', x, 72);
    if (run.spray > 0) {
      g.fillStyle = '#91e2ff';
      for (let k = 0; k < 36; k++) {
        const t = (age + k * 7) % fall;
        if (t > age) continue;
        const dx = ((k * 19) % 37 - 18) * r / 18;
        g.fillRect(x + dx * (t + 1) / fall, 57 + t * 4.5, 0.7, 2.2);
      }
      if (age >= fall) {
        g.globalAlpha = 0.6;
        g.fillRect(x - r, 109, 2 * r, 3);
        if (live) {
          g.globalAlpha = 1;
          g.strokeStyle = '#fff2ad';
          g.lineWidth = 1;
          g.beginPath();
          g.moveTo(x - r, 110);
          for (let k = 1; k <= 12; k++)
            g.lineTo(x - r + k * r / 6, 109 - (k * 7 + age) % 6);
          g.stroke();
        }
      }
    }
    g.restore();
  }
  root.ExpeditionEnvironment = {duration, activate, step, draw};
})(window);
