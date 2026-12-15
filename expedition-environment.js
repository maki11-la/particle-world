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
    // This is the actual spray-zone anchor, not another interactable.
    // Turquoise is the live reservoir level; the amber status is useful
    // even when the existing floor-range indicators are obscured by props.
    const active = run.spray > 0;
    const level = run.spray < 0 ? 8 : Math.ceil(run.spray * 8 / duration);
    const box = (dx,y,w,h,color) => {g.fillStyle=color;g.fillRect(x+dx,y,w,h);};
    box(-45, 15, 91, 5, '#202d36');
    box(-45, 15, 91, 2, '#788b91');
    for (const dx of [-37,-18,17,36]) {
      box(dx,13,3,8,'#39464e');
      box(dx,13,1,8,'#a5a99f');
    }
    box(-3, 18, 6, 36, '#293b45');
    box(-2, 19, 2, 34, '#70a7b5');
    box(-10, 33, 21, 16, '#27333b');
    box(-8, 34, 17, 13, '#59696b');
    box(-7, 36, 6, 10, '#1a292f');
    if (level) box(-6, 46-level, 4, level, '#80c4c7');
    box(1, 38, 5, 5, active ? '#ffe181' : live ? '#92c6ae' : '#6c5653');
    box(-7, 52, 14, 5, '#6a868f');
    box(-5, 56, 10, 1, active ? '#b3e8f4' : '#576b72');
    g.fillStyle = live ? '#ffe382' : '#7b8b91';
    for (let dx = -r; dx < r; dx += 6) g.fillRect(x + dx, 110, 3, 2);
    g.font = 'bold 7px sans-serif';
    g.textAlign = 'center';
    g.fillText(run.spray < 0 ? '散水' : run.spray ? '散水中' : '停止', x, 72);
    if (run.spray > 0) {
      // Falls widen from the nozzle; each streak lies on the same
      // time/space trajectory as the existing spray cycle.
      g.strokeStyle='#87d3e6';g.lineWidth=.60;g.globalAlpha=.80;g.beginPath();
      for (let k = 0; k < 36; k++) {
        const t = (age + k * 7) % fall;
        if (t > age) continue;
        const dx = ((k * 19) % 37 - 18) * r / 18;
        const x1=x+dx*(t+1)/fall,y=57+t*4.5;
        g.moveTo(x1,y);g.lineTo(x1+dx/fall*.42,y+1.7+t*.16);
      }
      g.stroke();
      if (age >= fall) {
        g.globalAlpha=.63;g.fillStyle='#529da8';g.fillRect(x-r,109,2*r,3);
        g.globalAlpha=.72;g.strokeStyle='#c1ece3';g.lineWidth=.55;g.beginPath();
        for(let k=0;k<11;k++){
         const off=-r+(k*11+age*2)%(2*r),foamY=110-(k+age)%3*.46;
         g.moveTo(x+off,foamY);g.lineTo(x+off+1.3,foamY-.18);
        }
        g.stroke();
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
