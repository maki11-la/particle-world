/* Particle World · expedition-combat */
(function (root) {
  'use strict';
  function enemyAttackBox(e) {
    let cx = e.x + e.w * 0.5,
      reach = e.range + e.w * 0.5;
    return { x: e.attackDir > 0 ? cx - 2 : cx - reach, y: e.y + 1, w: reach + 2, h: e.h - 1 };
  }
  function updateEnemies(
    enemies,
    p,
    battle,
    adventure,
    tick,
    { lineClear, hurtPlayer, actorBodyImpact, enemyTerrain, actorTerrainImpact, enemyMove },
  ) {
    for (let e of enemies) {
      if (e.flash) e.flash--;
      if (e.attackFlash > 0) e.attackFlash--;
      if (!e.hp) {
        if (e.death) e.death--;
        continue;
      }
      if (battle.result) continue;
      let dx = p.x + p.w * 0.5 - (e.x + e.w * 0.5),
        dy = p.y + p.h * 0.5 - (e.y + e.h * 0.5),
        walk = 0;
      if (e.state === 'stun') {
        if (--e.stun <= 0) {
          e.state = 'recover';
          e.timer = 12;
        }
      } else if (e.state === 'recover') {
        if (--e.timer <= 0) e.state = 'approach';
      } else if (e.state === 'wind') {
        if (--e.timer <= 0) {
          let z = enemyAttackBox(e);
          if (
            p.x < z.x + z.w &&
            p.x + p.w > z.x &&
            p.y < z.y + z.h &&
            p.y + p.h > z.y &&
            lineClear(e.x + e.w * 0.5, e.y + e.h * 0.55, p.x + p.w * 0.5, p.y + p.h * 0.5)
          )
            hurtPlayer(e);
          if (e.state === 'wind') {
            e.state = 'recover';
            e.timer = e.recover;
            e.flash = 4;
            e.attackFlash = 5;
          }
        }
      } else {
        e.dir = dx >= 0 ? 1 : -1;
        if (
          Math.abs(dx) <= e.range + e.w * 0.5 - 2 &&
          Math.abs(dy) < e.h * 0.75 &&
          lineClear(e.x + e.w * 0.5, e.y + e.h * 0.55, p.x + p.w * 0.5, p.y + p.h * 0.5)
        ) {
          e.state = 'wind';
          e.timer = e.wind;
          e.attackDir = e.dir;
        } else if (Math.abs(dx) > e.w * 0.5 + p.w * 0.5 + 1) walk = e.dir * e.speed;
      }
      let launched = adventure && e.impactUntil > tick,
        impactSpeed = Math.abs(e.vx);
      e.remX += walk + e.vx;
      e.vx *= launched ? 0.93 : 0.82;
      while (Math.abs(e.remX) >= 1) {
        let step = Math.sign(e.remX);
        let nx = e.x + step;
        if (nx < p.x + p.w && nx + e.w > p.x && e.y < p.y + p.h && e.y + e.h > p.y) {
          e.remX = 0;
          break;
        }
        if (actorBodyImpact(e, step, 0, impactSpeed)) {
          e.remX = 0;
          break;
        }
        if (
          launched &&
          enemyTerrain(nx, e.y, e.w, e.h) &&
          actorTerrainImpact(e, step, 0, impactSpeed)
        ) {
          e.remX = 0;
          break;
        }
        if (!enemyMove(e, step, 0)) {
          e.remX = 0;
          break;
        }
        e.remX -= step;
      }
      if (!e.hp) continue;
      e.vy = Math.min(adventure ? 5 : 3, e.vy + 0.22);
      e.remY += e.vy;
      while (Math.abs(e.remY) >= 1) {
        let dy = Math.sign(e.remY);
        if (actorBodyImpact(e, 0, dy, Math.abs(e.vy))) {
          e.remY = 0;
          break;
        }
        if (!enemyMove(e, 0, dy)) {
          let bounced = actorTerrainImpact(e, 0, dy, Math.abs(e.vy));
          if (!bounced) e.vy = 0;
          e.remY = 0;
          break;
        }
        e.remY -= dy;
      }
    }
    return enemies.filter((e) => e.hp > 0 || e.death > 0);
  }
  root.ExpeditionCombat = { enemyAttackBox, updateEnemies };
})(window);
