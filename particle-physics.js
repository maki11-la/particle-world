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
  // A felled tree: timber decides the pose and keeps its place. Foliage is
  // light and gives way, so leaves caught between the trunk and the ground
  // slide out sideways to the nearest open cells. Every particle is placed.
  function rasterFoliagePose(s, x, y, angle, blockedAt, onContact, W, inside) {
    const cos = Math.cos(angle), sin = Math.sin(angle), sc = s.scale || 1,
      used = new Set(), out = [], again = [], leaves = [], pressed = [];
    const spot = c => {
      const fx = x + (c.rx * cos - c.ry * sin) * sc, fy = y + (c.rx * sin + c.ry * cos) * sc;
      return { c, fx, fy, xx: Math.round(fx), yy: Math.round(fy) };
    };
    const put = (c, xx, yy, moved) => { used.add(xx + yy * W);const q = { ...c, x: xx, y: yy };if (moved) q.pressed = true;out.push(q); };
    for (const c of s.ref) {
      const q = spot(c);
      if (c.m === 5) { leaves.push(q); continue; }
      if (!inside(q.xx, q.yy) || blockedAt(q.xx, q.yy)) {
        if (onContact) onContact(c, q.xx, q.yy);
        return null;
      }
      if (used.has(q.xx + q.yy * W)) again.push(q); else put(c, q.xx, q.yy);
    }
    for (const q of again) {
      let best = null, score = Infinity;
      for (let r = 1; r <= 4 && !best; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        const nx = q.xx + dx, ny = q.yy + dy;
        if (!inside(nx, ny) || used.has(nx + ny * W) || blockedAt(nx, ny)) continue;
        const d = (nx - q.fx) ** 2 + (ny - q.fy) ** 2;
        if (d < score) { score = d; best = [nx, ny]; }
      }
      if (!best) return null;
      put(q.c, best[0], best[1]);
    }
    const twin = [];
    for (const q of leaves) {
      if (!inside(q.xx, q.yy) || blockedAt(q.xx, q.yy)) pressed.push(q);
      else if (used.has(q.xx + q.yy * W)) twin.push(q);
      else put(q.c, q.xx, q.yy);
    }
    // Two leaves rounded to one square: the gap beside it takes the second.
    for (const q of twin) {
      let best = null, score = Infinity;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const nx = q.xx + dx, ny = q.yy + dy, d = (nx - q.fx) ** 2 + (ny - q.fy) ** 2;
        if (d >= score || !inside(nx, ny) || used.has(nx + ny * W) || blockedAt(nx, ny)) continue;
        score = d; best = [nx, ny];
      }
      if (best) put(q.c, best[0], best[1]); else pressed.push(q);
    }
    if (!pressed.length) return out;
    // Spread from the surface above each pressed leaf, through open cells only,
    // so nothing ever tunnels into a cave below.
    // Climbing costs more than sliding: the layer thins out along the ground.
    const seen = new Set(), rings = [[]], open = [];
    for (const q of pressed) {
      const xx = Math.max(0, Math.min(W - 1, q.xx));let yy = q.yy, n = 0;
      while (n++ < 80 && (!inside(xx, yy) || blockedAt(xx, yy))) yy--;
      if (inside(xx, yy) && !blockedAt(xx, yy)) rings[0].push([xx, yy]);
    }
    for (let cost = 0, visits = 0; cost < rings.length && open.length < pressed.length; cost++) {
      const ring = rings[cost];
      for (let k = 0; ring && k < ring.length && visits < 9000 && open.length < pressed.length; k++) {
        const [xx, yy] = ring[k], key = xx + yy * W;
        if (seen.has(key)) continue;
        seen.add(key); visits++;
        if (!used.has(key)) open.push([xx, yy]);
        for (const [dx, dy, step] of [[0, 1, 1], [1, 0, 1], [-1, 0, 1], [0, -1, 5]]) {
          const nx = xx + dx, ny = yy + dy;
          if (!inside(nx, ny) || seen.has(nx + ny * W) || blockedAt(nx, ny)) continue;
          (rings[cost + step] ??= []).push([nx, ny]);
        }
      }
    }
    if (open.length < pressed.length) {
      if (onContact) onContact(pressed[0].c, pressed[0].xx, pressed[0].yy);
      return null;
    }
    // Keep left leaves left and right leaves right as they spread.
    pressed.sort((a, b) => a.xx - b.xx || a.yy - b.yy);
    open.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    pressed.forEach((q, k) => put(q.c, open[k][0], open[k][1], true));
    return out;
  }
  function rasterPose(s, x, y, angle, blockedAt, onContact, W, inside) {
    if (s.softLeaves) return rasterFoliagePose(s, x, y, angle, blockedAt, onContact, W, inside);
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
      s._refAt = new Map();
      for (const c of s.ref) s._refAt.set(key(c.x,c.y), c);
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
    const steps=fragmentSteps(parent, oldCells, vx, vy, omega, mass, officeFloors);
    let result;
    do { result=steps.next(); } while(!result.done);
    return result.value;
  }
  // The synchronous solver and staged office fragments share the arithmetic,
  // ordering and link remap. A yielded child is private to its iterator.
  function* fragmentSteps(parent, oldCells, vx, vy, omega, mass, officeFloors) {
    let radius = 1,
      weight = 0,
      rx = 0,
      ry = 0;
    for (let j=0;j<oldCells.length;j++) {
      if (j && !(j & 2047)) yield;
      const c = parent.ref[oldCells[j].bid];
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
    for (let bid = 0; bid < oldCells.length; bid++) {
      if (bid && !(bid & 1023)) yield;
      let c = parent.ref[oldCells[bid].bid],
        at = oldCells[bid];
      radius = Math.max(radius, Math.hypot(c.rx-rx, c.ry-ry));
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
      if (bid && !(bid & 2047)) yield;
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
      if (u && !(u & 2047)) yield;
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
      radius,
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
    // Conservative: touching a boundary tile disables the shortcut even
    // when the actual damaged cell is just outside the rectangle.
    function mayContainDamage(x1,y0) {
      if(!activeTiles)return false;
      const end=Math.ceil(x1/32);
      for(let row=y0>>5;row*blocksAcross<counts.length;row++)
        for(let x=0;x<end;x++)if(counts[row*blocksAcross+x])return true;
      return false;
    }
    return {get,set,clear,backing,mayContainDamage};
  }
  // The original surface is kept in its native, row-major typed arrays.
  // Only the new depth band is split: the legacy underlay is normally
  // homogeneous, while the playable eastern slope has edited cells.
  function createDepthBanks(width,height,top,east) {
    const rows=height-top,base=top*width,limit=width*height;
    if(!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||!Number.isSafeInteger(top)||
       !Number.isSafeInteger(east)||east<=0||east>=width||top<1||rows<1)throw RangeError('Invalid depth banks');
    function create(x0,x1){
      const stride=x1-x0,n=rows*stride;
      return {x0,x1,stride,n,material:new Uint8Array(n),owner:new Int32Array(n),runs:null,loads:0,evictions:0};
    }
    const west=create(0,east),mine=create(east,width);
    let dirty=false;
    function mount(b){
      const runs=b.runs;if(!runs)return;
      const material=new Uint8Array(b.n),owner=new Int32Array(b.n);
      for(let k=0,start=0;k<runs.end.length;k++){
        const end=runs.end[k];
        material.fill(runs.material[k],start,end);owner.fill(runs.owner[k],start,end);start=end;
      }
      b.runs=null;b.material=material;b.owner=owner;b.loads++;
    }
    function retire(b){
      if(b.runs)return;
      const {n,material,owner}=b;
      let count=1;
      for(let i=1;i<n;i++)if(material[i]!==material[i-1]||owner[i]!==owner[i-1])count++;
      if(count*9>=n*5)return;
      const runs={end:new Uint32Array(count),material:new Uint8Array(count),owner:new Int32Array(count)};
      for(let j=0,i=1;i<=n;i++){
        if(i<n&&material[i]===material[i-1]&&owner[i]===owner[i-1])continue;
        runs.end[j]=i;runs.material[j]=material[i-1];runs.owner[j]=owner[i-1];j++;
      }
      b.runs=runs;b.material=b.owner=null;b.evictions++;
    }
    function find(runs,index){
      let lo=0,hi=runs.end.length-1;
      while(lo<hi){const mid=(lo+hi)>>>1;if(index<runs.end[mid])hi=mid;else lo=mid+1;}
      return lo;
    }
    function read(i,field){
      if((i|0)!==i||i<base||i>=limit)return;
      const y=(i/width)|0,x=i-y*width,b=x<east?west:mine;
      if(b.runs?.end.length===1)return b.runs[field][0];
      const j=(y-top)*b.stride+x-b.x0;
      return b.runs?b.runs[field][find(b.runs,j)]:b[field][j];
    }
    function write(i,value,field){
      if((i|0)!==i||i<base||i>=limit)return;
      const y=(i/width)|0,x=i-y*width,b=x<east?west:mine,j=(y-top)*b.stride+x-b.x0;
      if(b.runs){
        if(b.runs[field][find(b.runs,j)]===value)return;
        mount(b);dirty=true;
      }
      b[field][j]=value;
    }
    // A rebuild freezes old body numbers but may write new ones during the
    // flood. Parked runs are immutable and can be shared without a copy.
    function snapshotOwners(){
      const left=west.runs||{owner:west.owner.slice()},right=mine.runs||{owner:mine.owner.slice()};
      return i=>{
        const y=(i/width)|0,x=i-y*width,onLeft=x<east;
        const b=onLeft?left:right,j=(y-top)*(onLeft?east:width-east)+x-(onLeft?0:east);
        return b.owner[b.end?find(b,j):j];
      };
    }
    function includesOwner(value){
      return (west.owner||west.runs.owner).includes(value)||(mine.owner||mine.runs.owner).includes(value);
    }
    function update(near){
      dirty=false;
      retire(west);
      if(near)mount(mine);else retire(mine);
    }
    function backing(){
      let materialBytes=base,ownerBytes=base*4,indexBytes=0,snapshotOwnerBytes=ownerBytes;
      const banks=[west,mine].map(b=>{
        const data=b.runs||b,m=data.material.byteLength,o=data.owner.byteLength,d=data.end?.byteLength||0;
        materialBytes+=m;ownerBytes+=o;indexBytes+=d;if(!b.runs)snapshotOwnerBytes+=o;
        return {x0:b.x0,x1:b.x1,y0:top,y1:height,resident:!b.runs,bytes:m+o+d,loads:b.loads,evictions:b.evictions};
      });
      return {mode:'banks',surfaceBytes:base*5,bytes:materialBytes+ownerBytes+indexBytes,
        materialBytes,ownerBytes,indexBytes,snapshotOwnerBytes,denseEquivalentBytes:limit*5,banks};
    }
    function solidWest(){
      return west.runs?.end.length===1&&west.runs.owner[0]===0&&west.runs.material[0]===2;
    }
    return {read,write,includesOwner,snapshotOwners,update,backing,solidWest,needsRetirement:()=>dirty};
  }
  root.ParticlePhysics = { createDepthBanks, impactInput, rasterPose, rigidBondGraph, fragmentState, fragmentSteps, connectedFragments, createDamageTiles };
})(window);
