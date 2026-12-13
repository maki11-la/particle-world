/* Particle World · expedition-view */
(function (root) {
  'use strict';
  function drawExpedition({
    g,
    adventure,
    cam,
    V,
    W,
    a,
    tick,
    p,
    gunblade,
    toolShapes,
    room: r,
    base,
    near,
    cleared,
  }) {
    if (!adventure) return;
    g.save();
    g.font = '7px monospace';
    for (let d of adventure.drops) {
      let x = d.x - cam;
      if (x < -12 || x > V + 12) continue;
      let def = Expedition.defs[d.item.base],
        v = def.slot === 'weapon' ? (def.tool === 4 ? gunblade : toolShapes[def.tool]) : null,
        y = d.y - 5,
        bob = Math.sin(tick * 0.09) * 1.2,
        col = Expedition.rarities[d.item.rarity].color;
      g.save();
      g.translate(x, y + bob);
      g.fillStyle = '#172831';
      g.fillRect(-9, -5, 18, 10);
      g.strokeStyle = col;
      g.lineWidth = 0.7;
      g.strokeRect(-9, -5, 18, 10);
      if (v) {
        let scale = Math.min(0.65, 15 / (v.length + 5));
        for (let c of v.pixels) {
          g.fillStyle = c.color;
          g.fillRect((c.lx - v.length * 0.45) * scale, c.ly * scale, scale, scale);
        }
      } else {
        g.fillStyle = col;
        g.fillRect(-2, -3, 4, 6);
        g.fillRect(-4, -1, 8, 2);
      }
      g.restore();
      if (Math.abs(p.x + p.w / 2 - d.x) < 32) {
        g.font = '7px sans-serif';
        g.textAlign = 'center';
        let w = g.measureText(def.name).width + 5,
          tx = Math.max(w / 2, Math.min(V - w / 2, x));
        g.fillStyle = '#172831';
        g.fillRect(tx - w / 2, y - 16, w, 9);
        g.fillStyle = col;
        g.fillText(def.name, tx, y - 9);
      }
    }

    for (let obj of r.objects) {
      let f = Expedition.furniture[obj.type],
        x = base + obj.x + f.width / 2 - cam,
        y = 112 - f.height;
      let present = false;
      for (let xx = base + obj.x; xx < base + obj.x + f.width; xx++)
        if (a[xx + y * W]) {
          present = true;
          break;
        }
      if (!present || Math.abs(p.x + p.w / 2 - (x + cam)) > 32) continue;
      g.textAlign = 'center';
      g.fillStyle = '#15242c';
      g.fillRect(x - 19, y - 11, 38, 9);
      g.fillStyle = '#bcd0d4';
      g.fillText(obj.name, x, y - 4);
    }
    for (let d of Expedition.doors(r, adventure)) {
      let x = base + d.x - cam;
      if (x < -22 || x > V + 22) continue;
      g.strokeStyle = near === d ? '#ffdd9a' : '#72b3bd';
      g.lineWidth = near === d ? 1.5 : 0.7;
      g.strokeRect(x - 9, 78, 18, 34);
      g.fillStyle = '#14232b';
      g.fillRect(x - 16, 68, 32, 9);
      g.fillStyle = '#b9e1dd';
      g.textAlign = 'center';
      g.fillText(d.direction, x, 75);
      if (near === d) {
        g.fillStyle = '#ffe3ad';
        g.fillText('調べる', x, 64);
      }
    }
    if (r.extract !== undefined) {
      let x = base + r.extract - cam;
      g.fillStyle = cleared ? '#83e3b7' : '#9e8e7d';
      g.fillRect(x - 6, 78, 12, 2);
      g.textAlign = 'center';
      g.fillText('帰還', x, 74);
    }
    g.restore();
  }
  function drawExpeditionBackdrop(g, r, local, V, wallTiles, adventure) {
    let [dark, wall, trim, light] = r.palette;
    g.save();
    let grad = g.createLinearGradient(0, 0, 0, 112);
    grad.addColorStop(0, dark);
    grad.addColorStop(0.42, wall);
    grad.addColorStop(1, dark);
    g.fillStyle = grad;
    g.fillRect(0, 0, V, 112);
    // Far architectural surfaces, decorative only. Physical furniture is built from map.objects.
    function rect(x, y, w, h, c) {
      g.fillStyle = c;
      g.fillRect(x - local, y, w, h);
    }
    rect(0, 0, 310, 17, dark);
    rect(0, 17, 310, 2, trim);
    rect(0, 92, 310, 20, dark);
    rect(0, 108, 310, 2, trim);
    for (let x = 0; x < 310; x += 16) {
      rect(x, 105, 9, 1, wall);
    }
    for (let x = 10; x < 310; x += 54) {
      rect(x, 22, 46, 67, dark);
      rect(x + 2, 24, 42, 63, wall);
      if (r.theme === 'station') {
        rect(x + 5, 30, 36, 31, '#1a303c');
        rect(x + 7, 32, 32, 27, '#345763');
        rect(x + 8, 33, 30, 3, '#69808a');
        rect(x + 22, 30, 1, 31, trim);
        rect(x + 5, 68, 36, 3, trim);
        rect(x + 7, 71, 32, 8, '#263b45');
      } else {
        for (let y = 30; y < 80; y += 12) {
          rect(x + 7, y, 32, 8, '#292932');
          rect(x + 9, y + 1, 27, 2, trim);
          rect(x + 34, y + 4, 2, 2, light);
        }
      }
      rect(x - 3, 20, 3, 88, trim);
      rect(x + 8, 10, 30, 2, light);
      rect(x + 8, 12, 30, 2, wall);
      // Light pools stay fixed to the ceiling fixtures as the camera tracks.
      let cx = x + 23 - local;
      if (cx < -52 || cx > V + 52) continue;
      let beam = g.createLinearGradient(0, 12, 0, 110);
      beam.addColorStop(0, light + '55');
      beam.addColorStop(0.36, light + '19');
      beam.addColorStop(1, light + '05');
      g.fillStyle = beam;
      g.beginPath();
      g.moveTo(cx - 14, 12);
      g.lineTo(cx + 14, 12);
      g.lineTo(cx + 38, 112);
      g.lineTo(cx - 38, 112);
      g.fill();
      rect(x + 10, 10, 26, 1, '#fff3ce');
      rect(x + 3, 111, 40, 1, light + '44');
    }
    for (let d of Expedition.doors(r, adventure)) {
      rect(d.x - 11, 76, 22, 36, dark);
      rect(d.x - 8, 79, 16, 33, trim);
      rect(d.x - 6, 81, 12, 31, '#18262d');
      rect(d.x + 3, 94, 2, 3, light);
    }
    g.font = 'bold 8px monospace';
    g.fillStyle = light;
    g.textAlign = 'left';
    g.fillText(
      r.cache ? '07 / LOST PROPERTY' : r.theme === 'station' ? '07 / TRANSIT HALL' : '07 / SERVICE WORKSHOP',
      12 - local,
      48,
    );
    if (r.theme === 'station') {
      rect(25, 77, 37, 2, trim);
      rect(155, 76, 36, 2, trim);
      rect(133, 20, 46, 11, dark);
      g.fillStyle = '#d5c28b';
      g.font = '6px monospace';
      g.fillText('LINE 07  →', 137 - local, 27);
    } else if (r.cache) {
      for (let x = 14; x < 300; x += 54) {
        for (let y = 33; y < 82; y += 15) {
          for (let j = 0; j < 3; j++) {
            rect(x + j * 12, y, 11, 10, j === 1 ? '#805b38' : '#695541');
            rect(x + j * 12 + 3, y + 2, 5, 2, '#dbbd88');
          }
          rect(x - 1, y + 10, 38, 2, trim);
        }
      }
    } else {
      rect(135, 65, 46, 2, trim);
      rect(207, 63, 22, 2, trim);
      rect(131, 20, 52, 11, dark);
      g.fillStyle = light;
      g.font = '6px monospace';
      g.fillText('MAINTENANCE', 135 - local, 27);
    }
    for (let [key, hp] of wallTiles) {
      let [tx, ty] = key.split(':').map(Number),
        x = tx * 10,
        y = 24 + ty * 9,
        hh = Math.min(9, 92 - y);
      if (hp === 0) {
        rect(x, y, 10, hh, '#111923');
        rect(x, y, 10, 1, '#58636c');
        rect(x + 9, y, 1, hh, '#36454f');
      } else {
        g.strokeStyle = '#121b22';
        g.lineWidth = 0.7;
        g.beginPath();
        g.moveTo(x - local + 2, y + 1);
        g.lineTo(x - local + 6, y + 4);
        g.lineTo(x - local + 4, y + 7);
        g.stroke();
      }
    }
    const gate = r.passage;
    if (gate && !adventure[gate.flag]) {
      const x = gate.x, column = Math.floor(x / 10);
      const damaged = wallTiles.has(column + ':6') || wallTiles.has(column + ':7');
      rect(x - 5, 78, 10, 14, '#23303b');
      if (gate.flag === 'shortcutOpen') {
        rect(x - 6, 78, 12, 14, '#12242d');
        for (let row = 0; row < 4; row++) {
          if (damaged && row === 2) continue;
          rect(x - 5, 79 + 3 * row, 10, 1, gate.color);
        }
      }
      g.strokeStyle = gate.color;
      g.lineWidth = 1.2;
      g.beginPath();
      g.moveTo(x - local + 1, 78);
      g.lineTo(x - local - 2, 84);
      g.lineTo(x - local + 2, 85);
      g.lineTo(x - local - 1, 92);
      g.stroke();
      if (damaged) rect(x - 5, 85, 4, 1, light);
    }
    if (r.cache) {
      const x = r.cache.x;
      rect(x - 9, 101, 18, 11, '#211c1a');
      rect(x - 8, 103, 16, 8, '#91613e');
      rect(x - 9, adventure.cacheTaken ? 96 : 100, 18, 3, light);
      if (!adventure.cacheTaken) rect(x - 2, 101, 4, 5, '#fff3ce');
      g.fillStyle = light;
      g.textAlign = 'center';
      g.font = '7px sans-serif';
      g.fillText(adventure.cacheTaken ? '回収済み' : '保管箱', x - local, 91);
    }
    g.restore();
  }
  root.ExpeditionView = { drawExpedition, drawExpeditionBackdrop };
})(window);
