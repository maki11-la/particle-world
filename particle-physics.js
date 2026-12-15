/* Particle World · particle-physics */
(function (root) {
  'use strict';
  // Common contact input for grid damage, springs and simulated actors.
  // The raw direction remains available to the existing fracture model.
  function impactInput(x, y, magnitude, dx, dy) {
    if (!Number.isFinite(x) || !Number.isFinite(y) ||
        !Number.isFinite(magnitude) || magnitude <= 0 ||
        !Number.isFinite(dx) || !Number.isFinite(dy)) return null;
    const length = Math.hypot(dx, dy);
    if (!Number.isFinite(length)) return null;
    return {x, y, magnitude, dx, dy, length,
      unitX: length ? dx / length : 0, unitY: length ? dy / length : 0};
  }
  function rasterPose(s, x, y, angle, blockedAt, onContact, W, inside) {
    let cos = Math.cos(angle),
      sin = Math.sin(angle),
      used = new Set(),
      out = [],
      duplicates = [],
      sc = s.scale || 1;
    // Reserve each distinct primary cell before relocating rounding duplicates.
    for (let c of s.ref) {
      let fx = x + (c.rx * cos - c.ry * sin) * sc,
        fy = y + (c.rx * sin + c.ry * cos) * sc,
        xx = Math.round(fx),
        yy = Math.round(fy),
        key = xx + yy * W;
      if (!inside(xx, yy) || blockedAt(xx, yy)) {
        if (onContact) onContact(c, xx, yy);
        return null;
      }
      if (used.has(key)) {
        duplicates.push({ c, fx, fy, xx, yy });
        continue;
      }
      used.add(key);
      out.push({ ...c, x: xx, y: yy });
    }
    for (let { c, fx, fy, xx, yy } of duplicates) {
      let best = null,
        score = Infinity;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          let nx = xx + dx,
            ny = yy + dy,
            k = nx + ny * W;
          if (!inside(nx, ny) || used.has(k) || blockedAt(nx, ny)) continue;
          let d = (nx - fx) ** 2 + (ny - fy) ** 2;
          if (d < score) {
            score = d;
            best = { x: nx, y: ny, key: k };
          }
        }
      if (!best) return null;
      used.add(best.key);
      out.push({ ...c, x: best.x, y: best.y });
    }
    return out;
  }
  // Local rigid-body bonds use stable per-body cell IDs so rotation does not erase cracks.
  function rigidBondGraph(s, W) {
    const n = s.ref.length,
      key = (x, y) => x + y * (W + 2);
    if (s._adjRef !== s.ref) {
      s._refAt = new Map(s.ref.map((c) => [key(c.x, c.y), c]));
      s._adj = new Map();
      s._adjRef = s.ref;
    }
    if (s._nodeSource !== s.current) {
      s._nodes = new Array(n);
      for (let c of s.current) s._nodes[c.bid] = c;
      s._nodeSource = s.current;
    }
    const nodes = s._nodes,
      adj = s._adj;
    function edges(i) {
      let es = adj.get(i);
      if (es) return es;
      es = [];
      let c = s.ref[i];
      if (c)
        for (let [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          let d = s._refAt.get(key(c.x + dx, c.y + dy));
          if (d)
            es.push({
              to: d.bid,
              key: Math.min(i, d.bid) * n + Math.max(i, d.bid),
              axis: dx ? 0 : 1,
            });
        }
      adj.set(i, es);
      return es;
    }
    return {
      node: (i) => nodes[i],
      edges,
      damage: (e) => s.links.get(e.key) || 0,
      set: (e, v) => {
        if (s.links.get(e.key) !== v) {
          s.links.set(e.key, v);
          s._bondVersion = (s._bondVersion || 0) + 1;
        }
      },
      wear: (i, v) => {
        let c = nodes[i];
        if (!c) return;
        c.fatigue = Math.min(0.95, (c.fatigue || 0) + v);
        s.ref[i].fatigue = c.fatigue;
      },
    };
  }
  // Preserve the original continuous orientation and local shape on separation.
  function fragmentState(parent, oldCells, vx, vy, omega, mass, officeFloors) {
    let refs = oldCells.map((c) => parent.ref[c.bid]),
      weight = 0,
      rx = 0,
      ry = 0;
    for (let c of refs) {
      let w = mass[c.m];
      weight += w;
      rx += c.rx * w;
      ry += c.ry * w;
    }
    rx /= weight;
    ry /= weight;
    let scale = parent.scale || 1,
      transform = (p) => ({
        x: p.x + (rx * Math.cos(p.angle) - ry * Math.sin(p.angle)) * scale,
        y: p.y + (rx * Math.sin(p.angle) + ry * Math.cos(p.angle)) * scale,
        angle: p.angle,
      });
    let pose = transform(parent),
      prevPose = transform(parent.prevPose || parent),
      current = new Array(oldCells.length),
      ref = new Array(oldCells.length);
    for (let bid = 0; bid < refs.length; bid++) {
      let c = refs[bid],
        at = oldCells[bid];
      if (officeFloors && !c.part) {
        ref[bid] = {
          x: c.x,
          y: c.y,
          m: c.m,
          slot: bid,
          artProp: c.artProp,
          artX: c.artX,
          artY: c.artY,
          bid,
          fatigue: c.fatigue,
          rx: c.rx - rx,
          ry: c.ry - ry,
        };
        current[bid] = { ...ref[bid], x: at.x, y: at.y, fatigue: at.fatigue };
      } else {
        current[bid] = { ...at, slot: bid, bid };
        ref[bid] = { ...c, slot: bid, bid, rx: c.rx - rx, ry: c.ry - ry };
      }
    }
    let links = new Map(),
      n = parent.ref.length;
    // Dense remap for a large remainder, sparse for small splinters.
    let ids = oldCells.length * 8 >= n ? new Uint32Array(n) : null,
      sparse = ids ? null : new Map();
    for (let bid = 0; bid < oldCells.length; bid++) {
      let old = oldCells[bid].bid;
      if (ids) ids[old] = bid + 1;
      else sparse.set(old, bid);
    }
    if (
      parent._fragmentLinksVersion !== (parent._bondVersion || 0) ||
      parent._fragmentLinksSize !== parent.links.size
    ) {
      let byNode = new Map();
      for (let [key, value] of parent.links) {
        let bid = Math.floor(key / n);
        if (!byNode.has(bid)) byNode.set(bid, []);
        byNode.get(bid).push({ to: key % n, value });
      }
      parent._fragmentLinks = byNode;
      parent._fragmentLinksVersion = parent._bondVersion || 0;
      parent._fragmentLinksSize = parent.links.size;
    }
    for (let u = 0; u < oldCells.length; u++) {
      let edges = parent._fragmentLinks.get(oldCells[u].bid);
      if (!edges) continue;
      for (let e of edges) {
        let w = ids ? ids[e.to] - 1 : sparse.get(e.to);
        if (w >= 0) links.set(Math.min(u, w) * ref.length + Math.max(u, w), e.value);
      }
    }
    let visual = parent._visual
      ? {
          from: transform(parent._visual.from),
          to: transform(parent._visual.to),
          start: parent._visual.start,
          span: parent._visual.span,
        }
      : undefined;
    return {
      ...pose,
      prevPose,
      _visual: visual,
      weight,
      vx,
      vy,
      omega,
      current,
      ref,
      links,
      scale,
      radius: Math.max(1, ...ref.map((c) => Math.hypot(c.rx, c.ry))),
      grace: 2,
    };
  }
  function connectedFragments(s, graph, mass) {
    let seen = new Set(),
      out = [];
    for (let c of s.current) {
      if (seen.has(c.bid)) continue;
      let q = [c.bid],
        part = [];
      seen.add(c.bid);
      for (let k = 0; k < q.length; k++) {
        let i = q[k];
        part.push(graph.node(i));
        for (let e of graph.edges(i))
          if (graph.damage(e) < 1 && !seen.has(e.to)) {
            seen.add(e.to);
            q.push(e.to);
          }
      }
      let w = 0,
        x = 0,
        y = 0;
      for (let c of part) {
        let v = mass[c.m],
          ref = s.ref[c.bid];
        w += v;
        x += ref.rx * v;
        y += ref.ry * v;
      }
      x /= w;
      y /= w;
      let dx = x * Math.cos(s.angle) - y * Math.sin(s.angle),
        dy = x * Math.sin(s.angle) + y * Math.cos(s.angle);
      out.push({ cells: part, vx: s.vx - s.omega * dy, vy: s.vy + s.omega * dx, omega: s.omega });
    }
    return out.length > 1 ? out : null;
  }
  // Expedition fatigue is normally sparse. Keep the fixed world indices
  // used by the solver and saves, but allocate only occupied 32×32 tiles.
  function createDamageTiles(width, height) {
    const size=width*height, blocksAcross=Math.ceil(width/32);
    const counts=new Uint16Array(blocksAcross*Math.ceil(height/32)), blocks=new Array(counts.length);
    let activeTiles=0, activeCells=0;
    const zero=v=>v===0&&!Object.is(v,-0);
    const valid=i=>Number.isInteger(i)&&i>=0&&i<size;
    function get(i) {
      if(!valid(i))return undefined;
      if(!activeTiles)return 0;
      const y=Math.floor(i/width),x=i-y*width;
      const block=blocks[(x>>5)+(y>>5)*blocksAcross];
      return block?block[(x&31)+(y&31)*32]:0;
    }
    function set(i,value) {
      if(!valid(i))return;
      const v=Math.fround(value);
      if(!activeTiles&&zero(v))return;
      const y=Math.floor(i/width),x=i-y*width,index=(x>>5)+(y>>5)*blocksAcross;
      const cell=(x&31)+(y&31)*32;
      let block=blocks[index];
      if(!block){
        if(zero(v))return;
        block=blocks[index]=new Float32Array(1024);activeTiles++;
      }
      const wasEmpty=zero(block[cell]),isEmpty=zero(v);
      if(wasEmpty!==isEmpty){
        const delta=isEmpty?-1:1;
        activeCells+=delta;counts[index]+=delta;
      }
      if(!counts[index]){blocks[index]=undefined;activeTiles--;return;}
      block[cell]=v;
    }
    function clear(start=0,end=size) {
      if(!activeTiles)return;
      if(start===0&&end===size){blocks.fill(undefined);counts.fill(0);activeTiles=activeCells=0;return;}
      for(let i=start;i<end;i++)set(i,0);
    }
    function backing() {
      const tileBytes=activeTiles*4096;
      return {mode:'tiles',activeTiles,activeCells,tileBytes,indexBytes:counts.byteLength,
        bytes:tileBytes+counts.byteLength,denseEquivalentBytes:size*4};
    }
    return {get,set,clear,backing};
  }
  root.ParticlePhysics = { impactInput, rasterPose, rigidBondGraph, fragmentState, connectedFragments, createDamageTiles };
})(window);
