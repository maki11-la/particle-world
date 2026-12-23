/* Particle World · expedition-view */
(function (root) {
  'use strict';
  // The hall has windows over wood wainscoting. The workshop has steel panels.
  function wallMaterial(room, x, y) {
    const panel = (x - 10) % 54;
    if (room.theme === 'station' && panel >= 5 && panel < 41 && y >= 30 && y < 61)
      return 'glass';
    if (room.theme === 'station' && y >= 78 && Math.abs(x - room.passage.x) > 5)
      return 'wood';
    return 'metal';
  }
  const chips = {
    wood: ['#f6c07c', '#ae6b41', '#d39755'],
    glass: ['#d6fdff', '#80cedc', '#a7e7fa'],
    metal: ['#fffad4', '#ffce60', '#ff8e41'],
  };
  function fracture(fx, material, x, y, tick, count) {
    const palette = chips[material];
    for (let k = 0; k < count && fx.length < 100; k++) {
      const a = (x * 0.7 + y + tick * 0.13 + k * 2.4);
      const speed = (material === 'metal' ? 2.8 : 1.45) * (0.6 + (k % 4) * 0.19);
      fx.push({
        x, y, material, color: palette[k % 3], size: 1 + (k % 3) * 0.55,
        vx: Math.cos(a) * speed, vy: Math.sin(a) * speed - 0.85,
        t: (material === 'metal' ? 7 : 16) + k % 5,
      });
    }
  }
  function drawChips(g, fx, cam) {
    for (const f of fx) {
      const x = f.x - cam, y = f.y;
      g.globalAlpha = Math.min(1, f.t / 6);
      g.fillStyle = f.color;
      if (f.material === 'metal') {
        g.strokeStyle = f.color;
        g.lineWidth = 0.65;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x - 1.3 * f.vx, y - 1.3 * f.vy);
        g.stroke();
      } else if (f.material) {
        g.save();
        g.translate(x, y);
        g.rotate(f.t * f.vx * 0.2);
        if (f.material === 'glass') {
          g.beginPath();
          g.moveTo(-f.size, -0.6);
          g.lineTo(f.size, 0);
          g.lineTo(-0.4, f.size);
          g.closePath();
          g.fill();
        } else g.fillRect(-f.size, -0.45, f.size * 2, 0.9);
        g.restore();
      } else g.fillRect(x, y, f.size, f.size);
    }
  }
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
    nearFloor,
    encounter,
    encounterNear,
    liftBusy,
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
    for (let d of Expedition.doors(r, adventure, true)) {
      let x = base + d.x - cam;
      if (x < -22 || x > V + 22) continue;
      g.strokeStyle = d.color || (near === d ? '#ffdd9a' : '#72b3bd');
      g.lineWidth = near === d ? 1.5 : 0.7;
      g.strokeRect(x - 9, 78, 18, 34);
      g.fillStyle = '#14232b';
      g.fillRect(x - 16, 68, 32, 9);
      g.fillStyle = '#b9e1dd';
      g.textAlign = 'center';
      if (d.hazard) {
        g.fillStyle = d.color;
        g.fillRect(x - 8, 87, 16, 2);
        g.fillRect(x - 8, 92, 16, 2);
      }
      g.fillText(d.hazard || d.direction, x, 75);
      if (near === d) {
        g.fillStyle = '#ffe3ad';
        g.fillText('調べる', x, 64);
      }
    }
    for (const stop of r.floorStops || []) {
      const x=base+stop.x-cam,y=stop.foot;
      if(x<-20||x>V+20)continue;
      const active=nearFloor===stop;
      g.strokeStyle=active?'#ffe3ad':'#72b3bd';
      g.lineWidth=active?1.5:0.7;
      g.strokeRect(x-7,y-13,14,12);
      g.fillStyle='#14232b';
      g.fillRect(x-18,y-23,36,9);
      g.fillStyle=active?'#ffe3ad':'#b9e1dd';
      g.textAlign='center';
      const lift=r.floorAccess==='lift',name=lift?(liftBusy?'扉閉鎖中':'昇降機'):'非常階段';
      g.fillText(stop.id+'F '+name,x,y-16);
      if(lift){
        g.fillStyle=liftBusy?'#efad57':'#84e5bb';
        g.fillRect(x+8,y-11,2,3);
      }
    }
    if(encounter){
      const x=base+encounter.x-cam,y=98,active=encounter===encounterNear;
      g.fillStyle='#241c2b';
      g.fillRect(x-6,y,12,11);
      g.strokeStyle=active?'#fff0c5':'#efc870';
      g.lineWidth=active?1.5:0.8;
      g.strokeRect(x-6,y,12,11);
      g.textAlign='center';g.fillStyle='#ffdc88';
      g.fillText('!',x,y-3);
      if(active){
        g.fillStyle='#1e1f25';g.fillRect(x-37,y-20,74,9);
        g.fillStyle='#fff2cf';g.fillText(encounter.name,x,y-13);
      }
    }
    if (r.extract !== undefined) {
      let x = base + r.extract - cam;
      g.fillStyle = cleared ? '#83e3b7' : '#9e8e7d';
      g.fillRect(x - 6, 78, 12, 2);
      g.textAlign = 'center';
      g.fillText(r.id==='trial'?'非常口':'帰還', x, 74);
    }
    g.restore();
  }
  // Small, transparent strips reused per room. Shapes stay inside the
  // background windows; every door, wall scar and gameplay marker stays 1:1.
  const parallaxMotifs = {
    station: { pitch: 52, far: [[2,11,9,13],[12,4,13,20],[27,9,8,15],[37,14,13,10]], near: [[0,18,52,3],[17,3,3,21],[19,6,9,2]] },
    industrial: { pitch: 49, far: [[1,8,14,16],[16,11,13,13],[33,5,11,19]], near: [[0,7,49,3],[9,8,4,16],[33,12,2,12]] },
    archive: { pitch: 46, far: [[0,13,10,11],[11,10,14,14],[31,12,12,12]], near: [[0,18,46,2],[0,5,46,2],[25,5,3,19]] },
    factory: { pitch: 60, far: [[2,15,10,9],[14,7,21,17],[20,2,9,6],[42,12,15,12]], near: [[0,6,60,3],[11,9,4,13],[16,19,18,3]] },
    lab: { pitch: 50, far: [[4,8,10,16],[18,3,15,21],[35,10,8,14]], near: [[0,16,50,2],[9,2,2,22],[26,3,3,16],[28,8,11,2]] },
    ruin: { pitch: 58, far: [[1,6,12,18],[13,12,8,12],[27,4,13,20],[41,15,14,9]], near: [[2,3,5,21],[7,14,12,3],[35,9,19,5]] },
    trial: { pitch: 51, far: [[0,15,14,9],[21,8,15,16],[36,13,13,11]], near: [[0,4,51,2],[0,19,51,2],[22,6,4,13]] },
  };
  const parallaxCache = new WeakMap(), paneTop = 35, paneHeight = 24;
  function parallaxTextures(room, width) {
    let cached = parallaxCache.get(room);
    if (cached?.width === width) return cached.layers;
    const motif = parallaxMotifs[room.theme] || parallaxMotifs.industrial;
    const [dark,,trim] = room.palette;
    const layers = [motif.far, motif.near].map((shapes, i) => {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = paneHeight;
      const g = canvas.getContext('2d');
      g.globalAlpha = i ? .62 : .78;
      g.fillStyle = i ? trim : dark;
      for (let x = -motif.pitch, n = 0; x < width; x += motif.pitch, n++) {
        const rise = i ? 0 : n % 3 - 1;
        for (const [dx,y,w,h] of shapes) g.fillRect(x + dx, y + rise, w, h + 1);
      }
      return canvas;
    });
    parallaxCache.set(room, { width, layers });
    return layers;
  }
  function drawWindowDepth(g, r, local, V, reducedMotion) {
    const width = Expedition.map.width, visible = Math.min(V, width);
    const layers = parallaxTextures(r, width);
    g.save();
    g.beginPath();
    for (let x = 10; x < width; x += 54) {
      const left = x + 7 - local;
      if (left + 32 <= 0 || left >= V) continue;
      // Keep the center mullion and window frame anchored to the room.
      g.rect(left, paneTop, 15, paneHeight);
      g.rect(left + 16, paneTop, 16, paneHeight);
    }
    g.clip();
    for (let i = 0; i < layers.length; i++) {
      const speed = reducedMotion ? 1 : i ? .58 : .23;
      const shift = Math.max(0, Math.min(width - visible, Math.round(local * speed)));
      g.drawImage(layers[i], shift, 0, visible, paneHeight, 0, paneTop, visible, paneHeight);
    }
    g.restore();
  }
  // Draw-only assets. Each strip wraps seamlessly, needs no scene-sized
  // buffers and follows a different fraction of the same camera position.
  const frontierSpan=1240, frontierH=112;
  const frontierMotion=[[.16,.20],[.38,.48],[.67,.74]];
  const frontierSkies=[
    [42,61,73],[48,70,70],[70,64,68],[57,67,83],[46,73,82],
    [62,61,71],[83,68,59],[55,65,89],[49,57,71],
  ];
  let frontierArt;
  function getFrontierArt(){
    if(frontierArt)return frontierArt;
    frontierArt=frontierMotion.map(()=>{
      const c=document.createElement('canvas');c.width=frontierSpan;c.height=frontierH;
      return c;
    });
    const tau=Math.PI*2, bend=(x,n,phase)=>Math.sin(x/frontierSpan*tau*n+phase);
    const silhouette=(g,color,top)=>{
      g.fillStyle=color;g.beginPath();g.moveTo(0,frontierH);
      for(let x=0;x<=frontierSpan;x+=4)g.lineTo(x,Math.round(top(x)));
      g.lineTo(frontierSpan,frontierH);g.fill();
    };
    const distant=frontierArt[0].getContext('2d');
    silhouette(distant,'#7b929a',x=>59-13*Math.abs(bend(x,4,.4))-6*bend(x,7,0));
    silhouette(distant,'#6b858d',x=>67-17*Math.abs(bend(x,3,1.9))-5*bend(x,5,2));
    const woods=frontierArt[1].getContext('2d');
    silhouette(woods,'#536f70',x=>77+bend(x,5,.4)*6+bend(x,9,1)*3);
    for(let x=-20;x<frontierSpan+20;x+=5){
      const y=Math.round(76+bend(x,5,.4)*6+bend(x,9,1)*3);
      const h=4+(Math.floor((x+20)/5)%4)*2;
      woods.fillStyle='#536b67';
      woods.fillRect(x+1,y-h,1,h+2);
      woods.fillRect(x,y-h+3,3,h);
    }
    const works=frontierArt[2].getContext('2d');
    // The old elevated line is visibly distant: missing spans, low arch
    // openings and dismantled catenary frames never touch the physics grid.
    for(let n=-1;n<=10;n++){
      const x=38+n*124, y=68+(n%2+2)%2*5;
      const quad=(dx,dy,w,h,color)=>{works.fillStyle=color;works.fillRect(x+dx,y+dy,w,h);};
      quad(-2,0,8,25,'#4f625b');quad(1,4,2,21,'#66766b');
      quad(12,0,49,5,'#52665f');quad(13,0,44,1,'#77867a');
      quad(16,5,5,20,'#52645e');quad(49,5,6,20,'#52645e');
      quad(19,5,32,3,'#52645e');quad(22,8,6,2,'#52645e');
      quad(44,8,6,2,'#52645e');quad(58,5,5,17,'#495d58');
      quad(30,-13,2,13,'#607972');quad(30,-13,16,2,'#607972');quad(44,-11,2,4,'#607972');
    }
    return frontierArt;
  }
  function frontierSky(x){
    const t=Math.max(0,Math.min(frontierSkies.length-1,x/Expedition.map.width-.5));
    const a=frontierSkies[Math.floor(t)],b=frontierSkies[Math.ceil(t)],f=t%1;
    return a.map((v,i)=>Math.round(v+(b[i]-v)*f));
  }
  function drawFrontierDepth(g,x,top,V,reduced){
    g.save();g.beginPath();g.rect(0,0,V,frontierH);g.clip();
    const sky=g.createLinearGradient(0,0,0,frontierH);
    const shade=frontierSky(x+V/2);
    sky.addColorStop(0,'rgb('+shade.join(',')+')');
    sky.addColorStop(.53,'rgb('+shade.map((v,i)=>v+[67,72,70][i]).join(',')+')');
    sky.addColorStop(1,'#859591');
    g.fillStyle=sky;g.fillRect(0,0,V,frontierH);
    for(let i=0;i<frontierMotion.length;i++){
      const [horizontal,vertical]=frontierMotion[i];
      const scroll=Math.round(x*(reduced?1:horizontal));
      const sx=((scroll%frontierSpan)+frontierSpan)%frontierSpan;
      const sy=reduced?0:Math.round(Math.min(Math.max(0,top),32)*(1-vertical));
      const strip=getFrontierArt()[i];
      for(let dx=-sx;dx<V;dx+=frontierSpan)g.drawImage(strip,dx,sy);
    }
    g.restore();
  }
  const lampColors={
    ceiling:['rgba(255,221,153,.30)','rgba(255,216,148,.17)','rgba(255,216,148,.025)'],
    utility:['rgba(255,238,174,.29)','rgba(255,222,146,.13)','rgba(255,222,146,0)'],
    flame:['rgba(252,167,87,.26)','rgba(246,130,68,.13)','rgba(246,130,68,0)'],
  };
  const lightRays=new Map(),lightCache=new WeakMap();
  function rays(kind){
    if(lightRays.has(kind))return lightRays.get(kind);
    const cone=kind==='ceiling',count=cone?21:24,angle=cone?.43:Math.PI;
    const out=Array.from({length:count},(_,i)=>{
      const a=Math.PI/2-angle+2*angle*i/(cone?count-1:count);
      return [Math.cos(a),Math.sin(a)];
    });
    lightRays.set(kind,out);return out;
  }
  function drawOccludedLights(g,key,lights,cam,stamp,occluded,reduced=false){
    let prior=lightCache.get(key);
    if(!prior||prior.stamp!==stamp){prior={stamp,items:new Map()};lightCache.set(key,prior);}
    const next=new Map();
    g.save();g.globalAlpha=reduced?.65:1;
    for(const {x,y,kind,radius,lo,hi} of lights){
      const id=[kind,x,y,radius,lo,hi].join(':');
      let ends=prior.items.get(id);
      if(!ends)ends=rays(kind).map(([dx,dy])=>{
        let length=radius;
        for(let d=1;d<=radius;d++){
          const xx=Math.floor(x+dx*d),yy=Math.floor(y+dy*d);
          if(xx<lo||xx>=hi||occluded(xx,yy)){length=d;break;}
        }
        return [x+dx*length,y+dy*length];
      });
      next.set(id,ends);
      const sx=x-cam,c=lampColors[kind],gradient=g.createRadialGradient(sx,y,0,sx,y,radius);
      gradient.addColorStop(0,c[0]);gradient.addColorStop(.53,c[1]);gradient.addColorStop(1,c[2]);
      g.fillStyle=gradient;g.beginPath();
      if(kind==='ceiling'){g.moveTo(sx,y);for(const [xx,yy] of ends)g.lineTo(xx-cam,yy);}
      else {g.moveTo(ends[0][0]-cam,ends[0][1]);for(const [xx,yy] of ends.slice(1))g.lineTo(xx-cam,yy);}
      g.closePath();g.fill();
    }
    prior.items=next;g.restore();
  }
  const pristineWall=new Map();
  function drawExpeditionBackdrop(g, r, local, V, wallTiles = pristineWall, adventure, reducedMotion = false, cache = null, viewTop = 0) {
    if(r.frontier!==undefined){
      drawFrontierDepth(g,local+r.frontier*Expedition.map.width,viewTop,V,reducedMotion);
      return;
    }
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
        rect(x + 5, 30, 36, 31, dark);
        rect(x + 7, 32, 32, 27, wall);
        rect(x + 22, 30, 1, 31, trim);
        for (let y = 66; y < 80; y += 12) {
          rect(x + 7, y, 32, 8, '#292932');
          rect(x + 9, y + 1, 27, 2, trim);
          rect(x + 34, y + 4, 2, 2, light);
        }
      }
      rect(x - 3, 20, 3, 88, trim);
      rect(x + 8, 10, 30, 2, light);
      rect(x + 8, 12, 30, 2, wall);
      // Hall and workshop use live occlusion rather than a painted cone.
      if(r.id==='hall'||r.id==='workshop'){rect(x + 10, 10, 26, 1, '#fff3ce');continue;}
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
    drawWindowDepth(g, r, local, V, reducedMotion);
    if (r.theme === 'station') {
      for (let x = 0; x < 310; x += 10) {
        rect(x, 78, 9, 14, '#594439');
        rect(x, 78, 9, 1, '#91654a');
        rect(x + 2, 82, 1, 7, '#47392f');
      }
    }
    if (r.theme === 'trial') {
      for(let x=12;x<305;x+=18){
        rect(x,95,12,2,wall);
        rect(x,95,3,2,light);
      }
      rect(23,54,35,7,trim);
      rect(251,54,35,7,trim);
      rect(52,56,3,3,light);
      rect(280,56,3,3,light);
    }
    if (r.theme === 'lab') {
      for (let x = 82; x <= 208; x += 42) {
        rect(x, 23, 31, 14, dark);
        rect(x + 1, 25, 29, 8, wall);
        rect(x + 4, 29, 23, 2, light);
      }
      rect(93, 51, 26, 24, light + '38');
      rect(94, 54, 24, 14, trim + '80');
      rect(106, 36, 2, 16, trim);
    }
    if (r.theme === 'ruin') {
      rect(67, 16, 104, 38, '#dfbc8a');
      rect(170, 19, 34, 31, '#bf9b77');
      rect(166, 16, 3, 39, trim);
      for (const [x,y,w,h] of [[70,54,29,4],[92,58,13,4],[121,54,37,6],[163,54,28,2]]) rect(x,y,w,h,trim);
      for (let x = 69; x < 204; x += 21) rect(x, 67 + (x % 5), 12, 2, wall);
      if(adventure?.courtyard===r.id&&r.cellar){
        const c=r.cellar,w=c.east-c.west+1;
        rect(c.west,20,w,c.surface-20,'#9d9880');
        rect(c.west,73,w,4,'#776d5f');rect(c.west,77,w,c.surface-77,'#695844');
        rect(c.west,c.surface,w,6,'#3d3029');
        g.fillStyle='#fff0d2';g.font='6px sans-serif';g.textAlign='center';
        g.fillText('外庭',(c.west+c.east)*.5-local,87);
      }
    }
    for (let d of Expedition.doors(r, adventure, true)) {
      rect(d.x - 11, 76, 22, 36, dark);
      rect(d.x - 8, 79, 16, 33, trim);
      rect(d.x - 6, 81, 12, 31, '#18262d');
      rect(d.x + 3, 94, 2, 3, light);
      // The emergency is inside the tunnel, not loose water or heat on
      // the playable floor. Keep its tell inside the door frame.
      if (d.hazard) {
        const left = d.x - 6;
        if (adventure.serviceRoute.id === 'flood') {
          rect(left, 98, 12, 14, '#266899');
          rect(left, 98, 12, 1, d.color);
          rect(left + 2, 101, 5, 1, '#70acd6');
          // Standing water spreads in front of the sealed door while
          // the drain line is air-locked; it recedes as the pipe drains.
          const flood = adventure.pipeState?.flood ?? 1;
          if (flood > 0) {
            const depth = Math.max(2, Math.round(flood * 13));
            rect(d.x - 34, 112 - depth, 68, depth, 'rgba(46,110,168,.5)');
            rect(d.x - 34, 112 - depth, 68, 1, '#8fd0f2');
          }
        } else if (adventure.serviceRoute.id === 'fire') {
          [8, 14, 10, 16, 9, 12].forEach((h, i) => {
            rect(left + 2*i, 112 - h, 2, h, '#cf522d');
            rect(left + 2*i, 118 - h, 2, h - 6, d.color);
          });
        } else {
          rect(left, 81, 12, 31, '#090f13');
          rect(left + 4, 83, 4, 2, d.color);
        }
      }
    }
    if (r.theme === 'factory') {
      rect(60, 32, 184, 4, trim);
      for (let x = 69; x < 239; x += 24) {
        rect(x, 34, 6, 2, light);
        rect(x + 5, 36, 1, 12, wall);
        rect(x + 3, 47, 5, 2, trim);
      }
      rect(72, 94, 58, 2, wall);
      for (let x = 74; x < 128; x += 8) rect(x, 94, 3, 1, light);
    }
    g.font = 'bold 8px monospace';
    g.fillStyle = light;
    g.textAlign = 'left';
    if(r.id!=='workshop')g.fillText(
      r.theme === 'trial' ? '11 / TEST TRACK' : r.theme === 'lab' ? '09 / ENVIRONMENT LAB' : r.theme === 'ruin' ? '10 / CIVIC RUINS' : r.theme === 'factory' ? '08 / ASSEMBLY PLANT' : r.theme === 'archive' ? '07 / LOST PROPERTY' : r.theme === 'station' ? '07 / TRANSIT HALL' : '07 / SERVICE WORKSHOP',
      12 - local,
      48,
    );
    if (r.theme === 'station') {
      // Passenger-side building section: deep metal ceiling ribs, a
      // suspended departures board, and a tiled wall datum beneath the glazing.
      rect(0, 3, 310, 5, '#23343d');
      rect(0, 7, 310, 2, '#7b8580');
      rect(0, 16, 310, 2, '#8e7054');
      for (let x=9;x<310;x+=54) {
        rect(x, 7, 3, 17, '#748285');
        rect(x+3, 15, 4, 5, '#263943');
        rect(x+6, 61, 37, 3, '#6b8388');
        rect(x+3, 65, 43, 2, '#182c35');
      }
      rect(42, 18, 2, 3, '#61757b');
      rect(91, 18, 2, 3, '#61757b');
      rect(36, 20, 63, 20, '#7b6242');
      rect(38, 22, 59, 16, '#18242b');
      rect(38, 29, 59, 1, '#654e33');
      g.fillStyle='#e4bf76';g.font='bold 7px monospace';
      g.fillText('07  →   EAST', 41-local, 28);
      g.fillStyle='#b6c3b7';g.font='6px monospace';
      g.fillText('08:14  08:26', 41-local, 36);
      rect(25, 77, 37, 2, trim);
      rect(155, 76, 36, 2, trim);
      rect(133, 20, 46, 11, dark);
      g.fillStyle = '#d5c28b';
      g.font = '6px monospace';
      g.fillText('LINE 07  →', 137 - local, 27);
    } else if (r.id === 'workshop') {
      // Behind the playable props: a broad sheet-metal service spine,
      // rather than a second row of passenger-window silhouettes.
      rect(0, 6, 310, 7, '#292c35');
      rect(0, 7, 310, 2, '#807775');
      for(const [x,w] of [[0,58],[96,45],[169,56],[265,45]])rect(x,70,w,2,'#745d4d');
      // Angled return plenums at each end flank an open middle bay.
      // Keep the existing distant depth visible only in that middle bay.
      for (const x of [17,71,179,233,287]) {
        rect(x-2, 33, 36, 26, '#242932');
        rect(x, 34, 32, 23, '#454953');
        rect(x, 34, 32, 2, '#858183');
        rect(x+30, 35, 2, 22, '#2f3038');
        for (let y=39;y<55;y+=4) {
          rect(x+4,y,24,2,'#252b33');
          rect(x+4,y+2,24,1,'#575560');
        }
      }
      rect(102, 21, 49, 9, '#232a30');
      g.fillStyle='#c9b28c';g.font='6px monospace';
      g.fillText('WATER / 07', 106-local, 28);
    } else if (r.theme === 'archive') {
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
    // World pipe line fixtures in the workshop: two valve wheels and an
    // apex status lamp. The tube itself is real terrain, drawn by the
    // cell renderer; only the fittings and state live here.
    if (r.id === 'workshop' && adventure.pipeState) {
      const st = adventure.pipeState, net = Expedition.pipeNetworks.find(n => n.room === r.id);
      if (net) {
        const wheel = (pt, open) => {
          const x = pt.x - local, y = pt.y;
          g.strokeStyle = open ? '#a8c6cf' : '#7a6a58';
          g.lineWidth = 1.1;
          g.beginPath(); g.arc(x, y, 3.4, 0, Math.PI * 2); g.stroke();
          g.beginPath();
          g.moveTo(x - 3.4, y); g.lineTo(x + 3.4, y);
          g.moveTo(x, y - 3.4); g.lineTo(x, y + 3.4);
          g.stroke();
          if (!open) { g.fillStyle = '#c9534a'; g.fillRect(x - 1, y - 1, 2, 2); }
        };
        wheel(net.supplyValve, st.supplyOpen);
        wheel(net.apexValve, st.air < .5);
        // A slim vent cock under the feed run serves the apex valve.
        rect(net.apexValve.x, 89, 1, net.apexValve.y - 89, '#5d707a');
        const lamp = st.ruptured.includes(net.apexEdge) ? '#e5534b' : st.air >= .5 ? '#f2b544' : '#69d58c';
        g.fillStyle = '#141c22';
        g.fillRect(net.apexTop.x - local - 2, net.apexTop.y, 5, 4);
        g.fillStyle = lamp;
        g.fillRect(net.apexTop.x - local - 1, net.apexTop.y + 1, 3, 2);
        g.fillStyle = '#cfe6ee';
        g.font = '5px monospace';
        g.textAlign = 'center';
        g.fillText(st.air >= .5 ? 'AIR' : 'DRAIN', net.apexTop.x - local, net.apexTop.y - 2);
        if (st.leak > 0) {
          const depth = Math.max(1, Math.round(st.leak * 5));
          rect(108, 112 - depth, 176, depth, 'rgba(46,110,168,.45)');
          rect(108, 112 - depth, 176, 1, '#8fd0f2');
        }
      }
    }
    // Stage B: generated-world pipe fixtures — valve wheels and the
    // apex lamp at the service clearing, the flood band over this
    // slot's share of the drowned tunnel span, the leak pool at the
    // clearing, and a source gauge over the reservoir. Plan
    // coordinates become room-local through the slot index.
    if (adventure.procgen?.pipes && adventure.pipeState) {
      const slot = Expedition.frontierRooms.indexOf(r);
      if (slot >= 0 && slot < 4) {
        const st = adventure.pipeState, net = adventure.procgen.pipes, off = slot * 310;
        const inSlot = x => x >= off && x < off + 310;
        const wheel = (pt, open) => {
          const x = pt.x - off - local, y = pt.y;
          g.strokeStyle = open ? '#a8c6cf' : '#7a6a58';
          g.lineWidth = 1.1;
          g.beginPath(); g.arc(x, y, 3.4, 0, Math.PI * 2); g.stroke();
          g.beginPath();
          g.moveTo(x - 3.4, y); g.lineTo(x + 3.4, y);
          g.moveTo(x, y - 3.4); g.lineTo(x, y + 3.4);
          g.stroke();
          if (!open) { g.fillStyle = '#c9534a'; g.fillRect(x - 1, y - 1, 2, 2); }
        };
        if (inSlot(net.supplyValve.x)) wheel(net.supplyValve, st.supplyOpen);
        if (inSlot(net.apexValve.x)) wheel(net.apexValve, st.air < .5);
        if (inSlot(net.apexTop.x)) {
          const lamp = st.ruptured.includes(net.apexEdge) ? '#e5534b' : st.air >= .5 ? '#f2b544' : '#69d58c';
          g.fillStyle = '#141c22';
          g.fillRect(net.apexTop.x - off - local - 2, net.apexTop.y, 5, 4);
          g.fillStyle = lamp;
          g.fillRect(net.apexTop.x - off - local - 1, net.apexTop.y + 1, 3, 2);
          g.fillStyle = '#cfe6ee';
          g.font = '5px monospace';
          g.textAlign = 'center';
          g.fillText(st.air >= .5 ? 'AIR' : 'DRAIN', net.apexTop.x - off - local, net.apexTop.y - 2);
        }
        if (st.flood > 0) {
          const fx0 = Math.max(net.flood.x0, off), fx1 = Math.min(net.flood.x1, off + 309);
          if (fx1 >= fx0) {
            const depth = Math.max(2, Math.round(st.flood * 14));
            rect(fx0 - off, 112 - depth, fx1 - fx0 + 1, depth, 'rgba(46,110,168,.45)');
            rect(fx0 - off, 112 - depth, fx1 - fx0 + 1, 1, '#8fd0f2');
          }
        }
        if (st.leak > 0 && inSlot(net.service.x)) {
          const depth = Math.max(1, Math.round(st.leak * 5));
          rect(net.service.x - off - 24, net.service.foot - depth, 55, depth, 'rgba(46,110,168,.45)');
          rect(net.service.x - off - 24, net.service.foot - depth, 55, 1, '#8fd0f2');
        }
        const src = net.sourceCells[0];
        if (src && src[0] + src[2] > off && src[0] < off + 310) {
          const gx = Math.max(src[0], off) - off,
            gw = Math.min(src[0] + src[2], off + 310) - Math.max(src[0], off),
            frac = Math.max(0, Math.min(1, (st.source ?? 0) / (net.supplyCapacity || 240)));
          rect(gx, src[1] - 4, gw, 2, '#141c22');
          rect(gx, src[1] - 4, Math.max(0, Math.round(gw * frac)), 2, '#57b6e8');
        }
      }
    }
    for (let [key, hp] of wallTiles) {
      let [tx, ty] = key.split(':').map(Number),
        x = tx * 10,
        y = 24 + ty * 9,
        hh = Math.min(9, 92 - y);
      const material = wallMaterial(r, x + 5, y + hh / 2);
      if (hp === 0) {
        rect(x, y, 10, hh, '#111923');
        rect(x, y, 10, 1, '#58636c');
        rect(x + 9, y, 1, hh, '#36454f');
        if (material === 'glass') {
          rect(x + 2, y, 1, 3, '#b8e6ec');
          rect(x + 7, y + hh - 2, 1, 2, '#87cdd6');
        } else if (material === 'wood') {
          rect(x, y + 2, 4, 1, '#bb8556');
          rect(x + 7, y + 5, 3, 1, '#966342');
        }
      } else if (material === 'metal') {
        rect(x + 2, y + 2, 6, 4, '#17232a');
        rect(x + 3, y + 5, 4, 1, '#8ba7b4');
      } else {
        g.strokeStyle = material === 'glass' ? '#d6fdff' : '#231914';
        g.lineWidth = 0.7;
        g.beginPath();
        g.moveTo(x - local + 2, y + 1);
        g.lineTo(x - local + 6, y + 4);
        g.lineTo(x - local + 4, y + 7);
        g.stroke();
      }
    }
    if (r.sprinkler) ExpeditionEnvironment.draw(g, r.sprinkler, r.sprinkler.x - local, adventure);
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
    if (cache) {
      const x = r.cache.x, accent=r.cache.relic?'#ffe195':'#a0efce', dy=(cache.foot??112)-112;
      rect(x - 9, 101 + dy, 18, 11, '#211c1a');
      rect(x - 8, 103 + dy, 16, 8, '#91613e');
      rect(x - 9, (cache.open ? 96 : 100) + dy, 18, 3, accent);
      if (!cache.open) rect(x - 2, 101 + dy, 4, 5, accent);
      if(cache.open&&(cache.shards||cache.relic)){
        const px=cache.pickupX;
        if(cache.shards){rect(px-5,108 + dy,5,3,'#ffca67');rect(px-3,106 + dy,4,2,'#fff0b4');}
        if(cache.relic){rect(px+1,105 + dy,5,5,'#e4abff');rect(px+3,103 + dy,1,9,'#fff3fb');}
      }
      g.fillStyle = accent;
      g.textAlign = 'center';
      g.font = '7px sans-serif';
      g.fillText(cache.open&&!cache.shards&&!cache.relic?'回収済み':r.cache.name,x-local,91 + dy);
    }
    g.restore();
  }
  function drawRepresentative(g,x,foot,name) {
    g.save();
    g.fillStyle='#14252a';
    g.fillRect(x-5,foot-11,10,9);
    g.fillRect(x-4,foot-3,3,3);
    g.fillRect(x+1,foot-3,3,3);
    g.fillStyle='#82c9c1';
    g.fillRect(x-4,foot-10,8,6);
    g.fillStyle='#f0bb87';
    g.fillRect(x-3,foot-15,6,5);
    g.fillStyle='#37434a';
    g.fillRect(x-3,foot-16,6,2);
    g.fillStyle='#f5d280';
    g.fillRect(x+1,foot-9,2,2);
    g.font='7px sans-serif';g.textAlign='center';g.lineWidth=2;
    g.strokeStyle='#101b22';g.strokeText(name,x,foot-19);
    g.fillStyle='#e5faf1';g.fillText(name,x,foot-19);
    g.restore();
  }
  root.ExpeditionView = { drawOccludedLights, drawExpedition, drawExpeditionBackdrop, drawRepresentative, wallMaterial, fracture, drawChips };
})(window);
