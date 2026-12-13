/* Particle World · expedition-combat */
(function (root) {
  'use strict';
  function enemyAttackBox(e) {
    let cx = e.x + e.w * 0.5,
      reach = e.range + e.w * 0.5;
    if(e.kind==='gunner')return {x:e.attackDir>0?cx:cx-e.range,y:e.y+Math.floor(e.h*.48)-1,w:e.range,h:3};
    if(e.kind==='charger'&&e.state==='wind')return {x:e.attackDir>0?cx:cx-e.range,y:e.y+2,w:e.range,h:e.h-2};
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
      } else if(e.state==='charge'){
        walk=e.attackDir*e.chargeSpeed;
        const gap=(p.x+p.w*.5-(e.x+e.w*.5))*e.attackDir;
        if(gap>=0&&gap<=e.w*.5+p.w*.5+e.chargeSpeed+1&&Math.abs(dy)<e.h*.7&&lineClear(e.x+e.w*.5,e.y+e.h*.55,p.x+p.w*.5,p.y+p.h*.5)){
          hurtPlayer(e);
          if(e.state==='charge'){e.state='recover';e.timer=e.recover;e.attackFlash=5;}
          walk=0;
        }else if(--e.timer<=0){e.state='recover';e.timer=e.recover;walk=0;}
      } else if (e.state === 'wind') {
        if (--e.timer <= 0) {
          if(e.kind==='charger'){
            e.state='charge';e.timer=15;e.attackFlash=5;
          }else{
          let z = enemyAttackBox(e);
          if (
            p.x < z.x + z.w &&
            p.x + p.w > z.x &&
            p.y < z.y + z.h &&
            p.y + p.h > z.y &&
            (e.kind==='gunner'?lineClear(e.x+e.w*.5,z.y+1,p.x+p.w*.5,z.y+1):lineClear(e.x + e.w * 0.5, e.y + e.h * 0.55, p.x + p.w * 0.5, p.y + p.h * 0.5))
          )
            hurtPlayer(e);
          if (e.state === 'wind') {
            e.state = 'recover';
            e.timer = e.recover;
            e.flash = 4;
            e.attackFlash = e.kind==='gunner'?9:5;
          }
          }
        }
      } else {
        e.dir = dx >= 0 ? 1 : -1;
        if(e.kind==='gunner'&&Math.abs(dx)<16&&Math.abs(dy)<12&&lineClear(e.x+e.w*.5,e.y+e.h*.55,p.x+p.w*.5,p.y+p.h*.5))walk=-e.dir*e.speed;
        else if (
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
          if(e.state==='charge'){e.state='recover';e.timer=e.recover;}
          else if(e.kind==='gunner'&&e.state==='approach'&&walk*e.dir<0){e.state='wind';e.timer=e.wind;e.attackDir=e.dir;}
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
  // One event per construct in a short window, independent of particle count
  // and how many substeps the physics solver needs for this displacement.
  function debrisContacts(enemies, state, cells, speed, tick, damage, downward, solidAt) {
    if (speed < 1.5 || !state.weight) return;
    const amount = Math.min(32, Math.ceil(Math.sqrt(state.weight) * speed * 0.65));
    for (const enemy of enemies) {
      if (!enemy.hp || enemy.debrisUntil > tick) continue;
      if (Math.abs(state.x - enemy.x - enemy.w / 2) > state.radius * (state.scale || 1) + enemy.w / 2 + 3 ||
          Math.abs(state.y - enemy.y - enemy.h / 2) > state.radius * (state.scale || 1) + enemy.h / 2 + 3) continue;
      const hit = cells.some(c => c.x >= enemy.x && c.x < enemy.x + enemy.w &&
        c.y >= enemy.y && c.y < enemy.y + enemy.h);
      if (!hit) continue;
      enemy.debrisUntil = tick + 12;
      // A glancing touch or an airborne construct only takes impact damage.
      const center = enemy.x + Math.floor(enemy.w / 2);
      const pinned = downward && speed >= 3 && state.weight >= 48 &&
        solidAt(center, enemy.y + enemy.h) &&
        cells.some(c => c.y === enemy.y && Math.abs(c.x - center) <= 1);
      damage(enemy, pinned ? enemy.hp : amount, pinned);
    }
  }
  root.ExpeditionCombat = { enemyAttackBox, updateEnemies, debrisContacts };
})(window);
