/* Stateless global terrain. The runtime owns the original 1240 x 132 rectangle. */
(function (root, factory) {
  const api = factory(typeof module==='object'&&module.exports?require('./natural-regions'):root.NaturalRegions,typeof module==='object'&&module.exports?require('./natural-forest'):root.NaturalForest,typeof module==='object'&&module.exports?require('./natural-wetlands'):root.NaturalWetlands,typeof module==='object'&&module.exports?require('./natural-karst'):root.NaturalKarst,typeof module==='object'&&module.exports?require('./natural-cave-garden'):root.NaturalCaveGarden,typeof module==='object'&&module.exports?require('./natural-mine'):root.NaturalMine);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.WorldStream = api;
})(globalThis, function (NaturalRegions,NaturalForest,NaturalWetlands,NaturalKarst,NaturalCaveGarden,NaturalMine) {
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

  // Fill raw terrain before the landscape overlay. Each column has one
  // fixed surface, access-lane coordinates and arch interpolation; reuse
  // these across rows instead of hashing the same coordinates per cell.
  // `out` is the resident raster; only the specified rectangle is written.
  function fillTerrain(seed, left, top, width, heightRows, eco, out, stride, offset) {
    for (let ix = 0; ix < width; ix++) {
      const x = left + ix, side = x < 0 ? -1 : 1;
      const distance = side < 0 ? -x : x - 1240;
      const tower = distance < 0 ? Infinity : side * (distance % 600 - 130);
      const entry = distance < 0 ? Infinity : side * (distance % 600 - 70);
      const shaft = x - 20 - 200 * Math.round((x - 20) / 200);
      const floor = surface(seed, x), strata = eco.strataColumn(seed, x, floor);
      const k = Math.floor(x / 18), t = (x - k * 18) / 18;
      let lastLayer = NaN, arch = 0;
      for (let iy = 0, index = offset + ix; iy < heightRows; iy++, index += stride) {
        const y = top + iy, depth = y - 112;
        let m;
        if (depth < 0 && Math.abs(tower) <= 12) m = shelf(tower, depth);
        else if (depth < 0 && y < 105) m = 0;
        else if (Math.abs(entry) <= 12) m = depth <= 1 ? 0 : shelf(entry, depth);
        else if (y < 132) m = y >= floor ? 2 : 0;
        else if (Math.abs(shaft) <= 12) m = shelf(shaft, depth);
        else {
          const layer = Math.floor(depth / 48);
          if (layer !== lastLayer) {
            lastLayer = layer;
            const salt = seed ^ Math.imul(layer, 0x51ed270b);
            arch = Math.round(height(salt, k) * (1 - t) + height(salt, k + 1) * t);
          }
          m = depth % 48 < 16 + arch ? 2 : 0;
        }
        out[index] = m && y >= 105 ? strata(y) : m;
      }
    }
  }

// Geometry stays separate from the terrain mask used for traversal proofs.
  function landscape(seed, left, top, width, height, eco, write, home, generation=1) {
    const sites=[], right=left+width, bottom=top+height;
    const paint=(x,y,m)=>{if(x>=left&&x<right&&y>=top&&y<bottom)write(x,y,m)};
    function plant(x,f,small){
      const type=eco.vegetation(seed,x,f);
      if(type==='none')return;
      const h=small?1:type==='tree'?11:type==='shrub'?4:1;
      for(let k=1;k<=h;k++)paint(x,f-k,k===h?5:4);
      if(h>1)for(let dx=-3;dx<=3;dx++)for(let dy=-2;dy<=1;dy++){
        if(dx&&dx*dx+dy*dy<10&&f-h+dy<f)paint(x+dx,f-h+dy,5);
      }
    }
    function site(x,f,ruin,buried=false){
      if(x+44<left||x-20>=right||f+10<top||f-28>=bottom)return;
      const kind=eco.resource(seed,x,f),id=x+','+f;
      // A shallow, open mineral pool or a sealed tank with a drain line.
      const y=buried?f+3:f-(ruin?6:0);
      const mat=ruin?6:2;
      for(let dx=-6;dx<=6;dx++)for(let dy=0;dy<=7;dy++){
        const shell=Math.abs(dx)===6||dy===7||ruin&&dy===0;
        paint(x+dx,y+dy,shell?mat:kind==='ice'&&dy>=3?11:0);
      }
      if(ruin){
        for(let dx=7;dx<=25;dx++)paint(x+dx,y+5,6);
        for(let dy=2;dy<=7;dy++)paint(x+25,y+dy,6);
        for(let dx=-9;dx<=27;dx++)paint(x+dx,y+8,2);
        for(let dy=0;dy<7;dy++)paint(x-8,y+dy,4);
        for(let dx=-8;dx<=-3;dx++)paint(x+dx,y-1,6);
      }
      sites.push({x,y,f,id,kind,ruin,buried});
    }
    if(home){
      if(generation<3)for(let x=68;x<1200;x+=43){
        const f=home.heights[x];
        if(f<=110&&home.heights[x-1]===f&&home.heights[x+1]===f&&!home.carves.some(r=>r[0]===x))paint(x,f,eco.vegetation(seed,x,f)==='none'?2:5);
      }
      for(let k=0;k<4;k++)site(k*310+158,112,true,true);
      return sites;
    }
    if(top<132&&bottom>84){
      for(let x=Math.floor((left-5)/23)*23;x<right+5;x+=23){
        const d=x<0?-x:x-1240;if(d<0)continue;
        const t=d%600;
        if(t<170||Math.abs(t-220)<48||Math.abs(t-410)<48)continue;
        plant(x,surface(seed,x),false);
      }
      for(const side of [-1,1]){
        const start=side<0?0:1240;
        const lo=side<0?-right:left-start,hi=side<0?-left:right-start;
        for(let k=Math.max(0,Math.floor((lo-60)/600));k<=Math.floor((hi+60)/600);k++){
          for(const d of [220,410]){
            const x=start+side*(600*k+d);
            site(x,surface(seed,x),d===220);
          }
        }
      }
    }
    for(let f=160+48*Math.max(0,Math.ceil((top-170)/48));f<bottom+28;f+=48){
      for(let x=100+200*Math.floor((left-150)/200);x<right+30;x+=200){
        const d=x<0?-x:x-1240;
        if(d>=0&&Math.abs(d%600-70)<58)continue;
        site(x,f,eco.climate(seed,x,f).geology>.55);
      }
    }
    return sites;
  }
  // Natural exterior generation, version 2. Logical tiles are only an
  // indexing aid: all coordinates, connection decisions and shapes derive
  // from the world seed, not from the resident window or a repeated prefab.
  const caveCell=248,caveStep=115,caveFirst=194;
  function naturalHash(seed,x,y,salt=0){
    let h=seed^Math.imul(x,0x9e3779b1)^Math.imul(y,0x85ebca6b)^salt;
    h=Math.imul(h^(h>>>16),0x7feb352d);h=Math.imul(h^(h>>>15),0x846ca68b);
    return ((h^(h>>>16))>>>0)/4294967296;
  }
  function naturalNoise(seed,x,size,salt){
    const k=Math.floor(x/size),t=x/size-k,u=t*t*(3-2*t);
    return naturalHash(seed,k,0,salt)*(1-u)+naturalHash(seed,k+1,0,salt)*u;
  }
  function naturalSurface(seed,x){
    if(x>=0&&x<1240)return 112;
    const d=x<0?-x:x-1240,w=Math.min(1,d/94);
    return 112+Math.round(w*(36*(naturalNoise(seed,x,228,13)-.5)+16*(naturalNoise(seed,x,74,97)-.5)+6*(naturalNoise(seed,x,29,151)-.5)));
  }
  function caveNode(seed,c,l){
    const x=c*caveCell+32+Math.floor(naturalHash(seed,c,l,211)*(caveCell-64))+Math.round(70*(naturalNoise(seed,c*caveCell,940,313)-.5));
    const stratum=l===0?0:52*(naturalHash(seed,0,l,359)-.5);
    const y=caveFirst+l*caveStep+Math.round(stratum+38*(naturalHash(seed,c,l,307)-.5)+64*(naturalNoise(seed,x,720,401+l*17)-.5)+28*(naturalNoise(seed,x,240,433+l*31)-.5));
    const chamber=naturalHash(seed,c,l,503)>.64;
    return {c,l,x,y,rx:(chamber?35:17)+Math.floor(naturalHash(seed,c,l,517)*21),ry:(chamber?25:16)+Math.floor(naturalHash(seed,c,l,509)*13),id:c+','+l};
  }
  function caveEntrance(seed,c){
    if(c>=0&&c<5)return null;
    if(c!==-1&&c!==5&&naturalHash(seed,c,0,601)>.32)return null;
    const n=caveNode(seed,c,0),left=c*caveCell+18,right=(c+1)*caveCell-18;
    // The opening itself is offset from the cavern. Its ramp follows a
    // walkable slope rather than an artificial ladder or identical shaft.
    let x=Math.abs(n.x-left)>Math.abs(n.x-right)?left:right;
    x+=Math.round((naturalHash(seed,c,0,607)-.5)*20);
    return {x,y:naturalSurface(seed,x)-7,id:'surface,'+c};
  }
  function cavePath(seed,a,b,key){
    // Select a deterministic bend, allowing steep macro edges to turn
    // back on themselves instead of requiring a vertical jump.
    const dx=b.x-a.x,dy=b.y-a.y,rand=naturalHash(seed,a.c??b.c,a.l??b.l,701+(b.c??0)*11+(b.l??0));
    let mx,my;
    if(Math.abs(dx)>=Math.abs(dy)+24){
      mx=Math.round((a.x+b.x)/2+(rand-.5)*Math.min(40,Math.abs(dx)*.2));
      const linear=a.y+(b.y-a.y)*(mx-a.x)/dx;
      const lo=Math.max(a.y-Math.abs(mx-a.x),b.y-Math.abs(mx-b.x));
      const hi=Math.min(a.y+Math.abs(mx-a.x),b.y+Math.abs(mx-b.x));
      my=Math.round(Math.max(lo,Math.min(hi,linear+(rand-.5)*22)));
    }else{
      const c=a.c??b.c,lo=c*caveCell-24-Math.floor(rand*58),hi=(c+1)*caveCell+24+Math.floor((1-rand)*58);
      const span=x=>Math.abs(a.x-x)+Math.abs(b.x-x);
      mx=rand<.5?lo:hi;
      if(span(mx)<Math.abs(dy)+16)mx=span(lo)>span(hi)?lo:hi;
      const ax=Math.abs(mx-a.x),bx=Math.abs(mx-b.x);
      my=Math.round(a.y+dy*ax/Math.max(1,ax+bx));
    }
    return {key,points:[a,{x:mx,y:my},b],radius:14+Math.floor(rand*5),salt:Math.floor(rand*1000000)};
  }
  // A finer planning grid is independent of the streaming/resident window.
  // Smooth region weights vary how many secondary pockets are present:
  // compact rock, clustered rooms and branching narrow passages coexist.
  const detailCell=82,detailStep=58,detailFirst=218;
  function detailDensity(seed,x,y){
    const a=Math.floor(x/440),b=Math.floor(y/250);
    let u=x/440-a,v=y/250-b;u=u*u*(3-2*u);v=v*v*(3-2*v);
    const row=l=>naturalHash(seed,a,l,1439)*(1-u)+naturalHash(seed,a+1,l,1439)*u;
    return row(b)*(1-v)+row(b+1)*v;
  }
  function detailNode(seed,c,l){
    if(l<0)return null;
    const x=c*detailCell+9+Math.floor(naturalHash(seed,c,l,1447)*(detailCell-18));
    const y=detailFirst+l*detailStep+8+Math.floor(naturalHash(seed,c,l,1451)*(detailStep-16));
    const density=detailDensity(seed,x,y);
    if(naturalHash(seed,c,l,1453)>.16+.54*density)return null;
    // Preserve a clear approach into and through the first cavern near home.
    if(y<naturalSurface(seed,x)+70||((x>=-248&&x<0||x>=1240&&x<1488)&&y<340))return null;
    const big=naturalHash(seed,c,l,1459)<density*.26;
    return {c,l,x,y,rx:(big?23:10)+Math.floor(naturalHash(seed,c,l,1471)*(big?17:11)),
      ry:(big?20:11)+Math.floor(naturalHash(seed,c,l,1481)*(big?12:8)),id:'detail,'+c+','+l,density};
  }
  function detailParent(n,macroNode){
    const c=Math.floor(n.x/caveCell),l=Math.max(0,Math.round((n.y-caveFirst)/caveStep));
    let best=null,d=Infinity;
    for(let i=c-1;i<=c+1;i++)for(let j=Math.max(0,l-1);j<=l+1;j++){
      const p=macroNode(i,j),dx=p.x-n.x,dy=p.y-n.y;
      const cost=dx*dx+dy*dy*1.5;
      if(cost<d){best=p;d=cost}
    }
    return d>32*32&&d<170*170?best:null;
  }
  function detailPath(seed,a,b){
    const u=naturalHash(seed,a.c,a.l,1499+(b.c??0)*31+(b.l??0));
    const dx=b.x-a.x,dy=b.y-a.y;let mx=(a.x+b.x)/2+(u-.5)*22;
    if(Math.abs(dx)<Math.abs(dy)+12){
      const span=(Math.abs(dy)+18)/2;
      mx=(u<.5?Math.min(a.x,b.x)-span:Math.max(a.x,b.x)+span);
    }
    mx=Math.round(mx);
    const ax=Math.abs(mx-a.x),bx=Math.abs(mx-b.x);
    const my=Math.round(a.y+dy*ax/Math.max(1,ax+bx));
    return {key:a.id+'>'+b.id,points:[a,{x:mx,y:my},b],radius:9+Math.floor(u*4),salt:Math.floor(u*1e6),detail:true};
  }
  function detailPlan(seed,left,top,width,h){
    const right=left+width,bottom=top+h,nodes=[],paths=[];
    // Every path is owned by a detail cell. Its full possible extent is
    // bounded; enumerate the same halo regardless of which chunk is cut.
    const c0=Math.floor((left-350)/detailCell),c1=Math.floor((right+350)/detailCell);
    const l0=Math.max(0,Math.floor((top-detailFirst-260)/detailStep));
    const l1=Math.max(0,Math.floor((bottom-detailFirst+260)/detailStep));
    const memo=new Map(),parents=new Map();
    function macroNode(c,l){const key=c+','+l;if(!parents.has(key))parents.set(key,caveNode(seed,c,l));return parents.get(key);}
    function candidate(c,l){
      const key=c+','+l;if(memo.has(key))return memo.get(key);
      const n=detailNode(seed,c,l),p=n&&detailParent(n,macroNode),v=p?{n,p}:null;
      memo.set(key,v);return v;
    }
    for(let c=c0;c<=c1;c++)for(let l=l0;l<=l1;l++){
      const v=candidate(c,l);if(!v)continue;
      const {n,p}=v;nodes.push(n);paths.push(detailPath(seed,n,p));
      // Nearby pockets sometimes reconnect, rather than all being cul-de-sacs.
      for(const [dc,dl] of [[1,0],[0,1],[1,1]]){
        if(naturalHash(seed,c,l,1511+dc*7+dl*13)>.18+n.density*.21)continue;
        const other=candidate(c+dc,l+dl);
        if(other&&Math.hypot(other.n.x-n.x,other.n.y-n.y)<125)paths.push(detailPath(seed,n,other.n));
      }
    }
    return {nodes,paths};
  }
  function naturalPlan(seed,left,top,width,h){
    const nodes=[],paths=[],entrances=[],keys=new Set(),right=left+width,bottom=top+h;
    const c0=Math.floor((left-caveCell-80)/caveCell),c1=Math.floor((right+caveCell+80)/caveCell);
    const l0=Math.max(0,Math.floor((top-caveFirst-180)/caveStep)),l1=Math.max(0,Math.floor((bottom-caveFirst+180)/caveStep));
    function edge(a,b){
      // Canonical endpoints guarantee a single identical carve, even when
      // neighbouring nodes both request the same connection.
      if(a.id>b.id)[a,b]=[b,a];const key=a.id+'>'+b.id;
      if(keys.has(key))return;keys.add(key);paths.push(cavePath(seed,a,b,key));
    }
    for(let c=c0;c<=c1;c++)for(let l=l0;l<=l1;l++){
      const n=caveNode(seed,c,l);nodes.push(n);
      // Acyclic parent relation decreases |column| + depth, guaranteeing
      // a path to layer zero; random extra edges create loops/shortcuts.
      // Each band of three macro columns has one seed-selected descent;
      // no arbitrarily long layer can become an inaccessible parallel hall.
      const block=Math.floor(c/3),descent=block*3+Math.floor(naturalHash(seed,block,l,803)*3);
      if(l>0&&(c===0||c===descent||naturalHash(seed,c,l,809)<.48))edge(n,caveNode(seed,c,l-1));
      else if(c!==0)edge(n,caveNode(seed,c-Math.sign(c),l));
      if(naturalHash(seed,c,l,811)<.22)edge(n,caveNode(seed,c+1,l));
      if(naturalHash(seed,c,l,821)<.18)edge(n,caveNode(seed,c,l+1));
      if(l===0){const gate=caveEntrance(seed,c);if(gate){entrances.push(gate);paths.push(cavePath(seed,{...gate,c,l},n,gate.id+'>'+n.id));}}
    }
    return {nodes,paths,entrances};
  }
  function fillNaturalTerrainRaw(seed,left,top,width,h,eco,out,stride,offset,generation=2,solidOnly=false){
    const right=left+width,bottom=top+h;
    if(solidOnly){
      // Only private packed 0/2 silhouette arrays use this path. Filling a
      // whole typed raster is faster than calling a constant column
      // function once per cell. Clear exactly the same surface cells.
      out.fill(2);
      // naturalSurface is bounded by 112 ± (36+16+6)/2.
      if(top<141)for(let x=0;x<width;x++){
        const f=naturalSurface(seed,left+x);
        for(let y=top,i=x;y<Math.min(bottom,f);y++,i+=width)out[i]=0;
      }
    }else for(let x=0;x<width;x++){
      const wx=left+x,f=naturalSurface(seed,wx),column=(generation>=15&&eco.oreStrataColumn?eco.oreStrataColumn:generation>=10&&eco.depthStrataColumn?eco.depthStrataColumn:generation>=7?eco.biomeStrataColumn:generation===4?eco.urbanStrataColumn:generation>=3?eco.naturalStrataColumn:eco.strataColumn)(seed,wx,f);
      const cold=generation<9||NaturalRegions.zone(seed,wx,eco).temperature<.34;
      for(let y=0,i=offset+x;y<h;y++,i+=stride){const wy=top+y,m=wy>=f?column(wy):0;out[i]=!cold&&m===11?(wy-f<12?1:2):m;}
    }
    function carve(x,y0,y1){if(x<left||x>=right)return;for(let y=Math.max(top,y0);y<=Math.min(bottom-1,y1);y++)out[offset+(x-left)+(y-top)*stride]=0;}
    const plan=naturalPlan(seed,left,top,width,h);
    // Chambers are asymmetric, rough-edged rock pockets. Their silhouette
    // and tunnel width are spatial fields, not a repeated circular stamp.
    function pocket(n,salt){
      const pad=Math.ceil(n.ry*1.24)+1;if(n.y+pad<top||n.y-pad>=bottom)return;
      for(let x=Math.max(left,n.x-n.rx);x<=Math.min(right-1,n.x+n.rx);x++){
        const q=Math.sqrt(Math.max(0,1-((x-n.x)/n.rx)**2));
        const up=Math.round(q*n.ry*(.82+.42*naturalNoise(seed,x,21,salt)));
        const down=Math.round(q*n.ry*(.82+.42*naturalNoise(seed,x,19,salt^991)));
        carve(x,n.y-up,n.y+down);
      }
    }
    const details=detailPlan(seed,left,top,width,h);
    for(const n of plan.nodes)pocket(n,Math.imul(n.c,137)^Math.imul(n.l,151));
    for(const n of details.nodes)pocket(n,Math.imul(n.c,1723)^Math.imul(n.l,1741));
    for(const p of [...plan.paths,...details.paths]){
      const [a,m,b]=p.points,pad=p.radius+32;
      if(Math.max(a.y,m.y,b.y)+pad<top||Math.min(a.y,m.y,b.y)-pad>=bottom||Math.max(a.x,m.x,b.x)+pad<left||Math.min(a.x,m.x,b.x)-pad>=right)continue;
      // Rounded bends and two independently varying walls make sloping
      // corridors irregular, joined caves rather than straight V shafts.
      pocket({x:m.x,y:m.y,rx:p.radius+4,ry:p.radius+2},p.salt);
      for(let j=0;j<2;j++){
        const a=p.points[j],b=p.points[j+1],lo=Math.min(a.x,b.x),hi=Math.max(a.x,b.x);
        if(lo===hi){carve(lo,Math.min(a.y,b.y)-p.radius,Math.max(a.y,b.y)+p.radius);continue;}
        for(let x=Math.max(left,lo);x<=Math.min(right-1,hi);x++){
          const t=(x-a.x)/(b.x-a.x),envelope=4*t*(1-t);
          const curve=envelope*(naturalNoise(seed,x,54,p.salt+j*13)-.5)*Math.min(23,Math.abs(b.x-a.x)*.16);
          const y=Math.round(a.y+(b.y-a.y)*t+curve);
          const up=p.radius+Math.round((p.detail?4:8)*naturalNoise(seed,x,47,p.salt+31)+3*naturalNoise(seed,x,13,p.salt+41));
          const down=p.radius+Math.round((p.detail?4:7)*naturalNoise(seed,x,39,p.salt+61)+3*naturalNoise(seed,x,17,p.salt+71));
          carve(x,y-up,y+down);
        }
      }
    }
  }
  // The native rock/cavity raster is immutable and coordinate-aligned.
  // Cache small terrain tiles across successive resident shifts and karst
  // queries; never retain references to mutable simulation arrays. Generate
  // a single bounding rectangle of missing tiles (rather than rerunning
  // cave planning hundreds of times at cold load).
  const nativeTiles=new Map(),nativeTileW=155,nativeTileH=32,nativeTileLimit=256;
  let nativeTileSeed,nativeTileEco,nativeTileGeneration;
  function fillNaturalTerrain(seed,left,top,width,h,eco,out,stride,offset,generation=2){
    if(generation<13||width*h>260000||width<=0||h<=0||typeof out.set!=='function')
      return fillNaturalTerrainRaw(seed,left,top,width,h,eco,out,stride,offset,generation);
    if(nativeTileSeed!==seed||nativeTileEco!==eco||nativeTileGeneration!==generation){nativeTiles.clear();nativeTileSeed=seed;nativeTileEco=eco;nativeTileGeneration=generation;}
    const right=left+width,bottom=top+h,tw=nativeTileW,th=nativeTileH;
    const tx0=Math.floor(left/tw),tx1=Math.ceil(right/tw),ty0=Math.floor(top/th),ty1=Math.ceil(bottom/th);
    let ml=Infinity,mr=-Infinity,mt=Infinity,mb=-Infinity;
    const entries=[];
    for(let ty=ty0;ty<ty1;ty++)for(let tx=tx0;tx<tx1;tx++){
      const key=tx+','+ty,prior=nativeTiles.get(key);
      if(prior){nativeTiles.delete(key);nativeTiles.set(key,prior);}
      else{ml=Math.min(ml,tx);mr=Math.max(mr,tx);mt=Math.min(mt,ty);mb=Math.max(mb,ty);}
      entries.push({tx,ty,key,prior});
    }
    let raster=null,rw=0,rl=0,rt=0;
    if(ml!==Infinity){
      rl=ml*tw;rt=mt*th;rw=(mr-ml+1)*tw;
      const rh=(mb-mt+1)*th;raster=new Uint8Array(rw*rh);
      fillNaturalTerrainRaw(seed,rl,rt,rw,rh,eco,raster,rw,0,generation);
    }
    for(const e of entries){
      const wx=e.tx*tw,wy=e.ty*th;
      let tile=e.prior;
      if(!tile){
        tile=new Uint8Array(tw*th);
        for(let j=0;j<th;j++)tile.set(raster.subarray((wy+j-rt)*rw+wx-rl,(wy+j-rt)*rw+wx-rl+tw),j*tw);
        nativeTiles.set(e.key,tile);
        if(nativeTiles.size>nativeTileLimit)nativeTiles.delete(nativeTiles.keys().next().value);
      }
      const a=Math.max(left,wx),b=Math.min(right,wx+tw),t=Math.max(top,wy),z=Math.min(bottom,wy+th);
      for(let y=t;y<z;y++){
        const start=(y-wy)*tw+a-wx;
        out.set(tile.subarray(start,start+b-a),offset+(y-top)*stride+a-left);
      }
    }
  }
  // New worlds use human-scale vegetation in the material grid, not
  // decorative markers. All candidates and shapes are global-coordinate
  // functions; clipping to a resident window happens only after a plant is
  // fully accepted. A whole-plant filter lets a city protect its roads.
  function naturalVegetation(seed,left,top,width,h,eco,write,allow=()=>true,generation=3){
    const right=left+width,bottom=top+h,halo=96;
    if(top>166||bottom<-50)return;
    function protectedSite(x,r){
      // No plants inside the original home or its continuous approach to
      // the first cave opening. The existing settlement owns that surface.
      if(x+r>=0&&x-r<1240)return true;
      const east=caveEntrance(seed,5),west=caveEntrance(seed,-1);
      if(x>=1240&&x-r<=east.x+30||x<0&&x+r>=west.x-30)return true;
      const c=Math.floor(x/caveCell);
      for(let k=c-1;k<=c+1;k++){
        const gate=caveEntrance(seed,k);
        if(gate&&Math.abs(x-gate.x)<r+27)return true;
        if(k>=0&&k<5||naturalHash(seed,k,0,1117)>.46)continue;
        const sx=k*caveCell+42+Math.floor(naturalHash(seed,k,0,1123)*(caveCell-84));
        if(sx>=0&&sx<1240||gate&&Math.abs(sx-gate.x)<40)continue;
        // The fluid source and connected drain occupy a real footprint.
        if(x+r>=sx-18&&x-r<=sx+35)return true;
      }
      return false;
    }
    const mature=[],understory=[];
    // Jittered widely spaced tree stems; moisture and organic matter
    // create groves, dry and cold exposed ground remains mostly bare.
    for(let k=Math.floor((left-halo)/52);k<=Math.floor((right+halo)/52);k++){
      const x=k*52+26+Math.floor((naturalHash(seed,k,0,1701)-.5)*12),f=naturalSurface(seed,x);
      const c=eco.climate(seed,x,f);
      if(c.temperature<.33||c.moisture<.48||c.organic<.39||naturalNoise(seed,x,176,1709)<.24||naturalHash(seed,k,0,1711)>.88)continue;
      if(!protectedSite(x,25))mature.push({x,f,k,type:'tree'});
    }
    const underStep=generation>=7?12:17;
    for(let k=Math.floor((left-halo)/underStep);k<=Math.floor((right+halo)/underStep);k++){
      const x=k*underStep+Math.floor(underStep/2)+Math.floor((naturalHash(seed,k,0,1721)-.5)*6),f=naturalSurface(seed,x),c=eco.climate(seed,x,f);
      if(c.temperature<.30||c.moisture<(generation>=7?.14:.24)||naturalHash(seed,k,0,1723)>.42+.4*c.moisture)continue;
      let type=c.organic>.40&&c.moisture>.34&&naturalHash(seed,k,0,1727)<.42?'shrub':'grass';
      if(generation>=7){
        const form=naturalHash(seed,k,0,1740);
        if(c.moisture<.28&&c.temperature>.55&&form<.72)type='cactus';
        else if(c.moisture>.70&&form<.24)type='reed';
        else if(c.moisture>.63&&form<.45)type='sedge';
        else if(c.moisture>.47&&c.organic>.32&&form<.58)type='fern';
        else if(c.moisture>.32&&c.organic>.35&&form<.74)type='meadow';
        else if(c.organic>.60&&c.moisture>.42&&form>.90)type='sapling';
        else if(c.moisture>.43&&c.organic>.40&&form>.76)type='berry';
      }
      const radius=type==='sapling'?12:type==='shrub'||type==='fern'||type==='berry'?9:type==='sedge'||type==='reed'||type==='meadow'||type==='cactus'?6:4;
      if(!protectedSite(x,radius))understory.push({x,f,k,type});
    }
    const candidates=[...mature,...understory];
    if(!candidates.length)return;
    // One shallow, deterministic sample of the actual carved ground per
    // landscape window. Never infer root support from nominal height alone.
    // No full terrain copy, and no row below the rooting zone is sampled.
    const sampleLeft=left-halo-33,sampleRight=right+halo+33,sw=sampleRight-sampleLeft;
    let st=Infinity,sb=-Infinity;
    for(let x=sampleLeft;x<sampleRight;x++){const f=naturalSurface(seed,x);st=Math.min(st,f);sb=Math.max(sb,f+13);}
    const ground=new Uint8Array(sw*(sb-st));
    fillNaturalTerrain(seed,sampleLeft,st,sw,sb-st,eco,ground,sw,0,generation);
    const get=(x,y)=>x<sampleLeft||x>=sampleRight||y<st||y>=sb?0:ground[(y-st)*sw+x-sampleLeft];
    function suitable(p){
      const {x,f,type}=p,r=type==='tree'?6:type==='sapling'?3:type==='shrub'||type==='fern'||type==='berry'?3:1,depth=type==='tree'?9:type==='sapling'?5:type==='shrub'||type==='fern'||type==='berry'?4:2;
      // A mature tree requires humus/cohesive soil and a nearly stable
      // rooting ledge. Dry sand can host grass and scrub, while bare
      // rock, frozen caps and cave roofs with holes have no established tree.
      for(let dx=-r;dx<=r;dx++){
        const y=naturalSurface(seed,x+dx);
        if(Math.abs(y-f)>(type==='tree'?3:2))return false;
        for(let d=0;d<depth;d++){
          const m=get(x+dx,y+d);
          if(!m||m===11||d<2&&(type==='tree'||type==='sapling'?m!==1:m!==1&&m!==3))return false;
        }
      }
      return true;
    }
    const trees=mature.filter(suitable);
    function shape(p){
      const {x,f,k,type}=p,rand=s=>naturalHash(seed,k,0,s),r=type==='tree'?25:type==='sapling'?12:type==='shrub'||type==='fern'||type==='berry'?9:type==='sedge'||type==='reed'||type==='meadow'||type==='cactus'?6:4,a=x-r,b=x+r+1,t=f-(type==='tree'?120:type==='sapling'?30:type==='shrub'||type==='fern'||type==='sedge'||type==='berry'||type==='meadow'||type==='cactus'||type==='reed'?18:6),z=f+(type==='tree'?10:type==='sapling'?6:type==='shrub'||type==='fern'||type==='berry'?4:1),w=b-a;
      const grid=new Uint8Array(w*(z-t)),tints=generation>=7?new Uint8Array(grid.length):null;
      function put(wx,wy,m,tint=0){
        if(wx<a||wx>=b||wy<t||wy>=z)return;
        const raw=get(wx,wy);
        // Only actual connected soil can become root wood; crown or grass
        // never overwrites a natural solid. Roots may not bridge empty caves.
        if(raw&&(m!==4||(raw!==1&&raw!==3)||wy<f-3))return;
        if(!raw&&wy>=f+2)return;
        const i=(wy-t)*w+wx-a;grid[i]=m;if(tints)tints[i]=m===5?tint:0;
      }
      function blob(cx,cy,rx,ry,s,tint=0){
        for(let dy=-ry;dy<=ry;dy++){
          const contour=rx*Math.sqrt(Math.max(0,1-dy*dy/(ry*ry)));
          const lw=Math.floor(contour*(.82+.21*naturalHash(seed,k,dy,s)));
          const rw=Math.floor(contour*(.82+.21*naturalHash(seed,k,dy,s^127)));
          for(let dx=-lw;dx<=rw;dx++)put(cx+dx,cy+dy,5,tint);
        }
      }
      // Orthogonal raster connection, also for a one-cell branch tip.
      function limb(ax,ay,bx,by,thick=0){
        const steps=Math.max(Math.abs(bx-ax),Math.abs(by-ay),1);let px=ax,py=ay;
        for(let i=0;i<=steps;i++){
          const u=i/steps,nx=Math.round(ax+(bx-ax)*u),ny=Math.round(ay+(by-ay)*u),rr=Math.round(thick*(1-u));
          if(nx!==px&&ny!==py)put(nx,py,4);
          for(let dy=-rr;dy<=rr;dy++)for(let dx=-rr;dx<=rr;dx++)if(Math.abs(dx)+Math.abs(dy)<=rr+1)put(nx+dx,ny+dy,4);
          px=nx;py=ny;
        }
      }
      if(type==='tree'){
        const age=rand(1741),form=rand(1769),columnar=form>.66;
        const height=age>.87?70+Math.floor(rand(1745)*19):26+Math.floor(age/.87*29),lean=Math.round((rand(1743)-.5)*7),cx=x+lean,cy=f-height;
        // Broad spreading and slender columnar crown forms share actual
        // tapered branches. Each has asymmetrical staggered leaf masses.
        // Roughly 4–12m tall relative to the 1.7m / 16-cell actor.
        const lobes=columnar?[
          [cx,cy-7,9+Math.floor(rand(1747)*3),15+Math.floor(rand(1751)*3)],
          [cx-6,cy+4,7+Math.floor(rand(1753)*3),10+Math.floor(rand(1757)*2)],
          [cx+7,cy+1,7+Math.floor(rand(1759)*3),9+Math.floor(rand(1763)*2)],
          [cx+Math.sign(lean||1)*2,cy-15,6,8]
        ]:[
          [cx,cy-6,12+Math.floor(rand(1747)*5),10+Math.floor(rand(1751)*5)],
          [cx-(9+Math.floor(rand(1753)*4)),cy+1+Math.floor(rand(1757)*5),10+Math.floor(rand(1753)*3),9+Math.floor(rand(1757)*4)],
          [cx+10,cy-3+Math.floor(rand(1759)*7),9+Math.floor(rand(1759)*4),10+Math.floor(rand(1763)*3)],
          [cx+Math.sign(lean||1)*6,cy-10,8,8]
        ];
        lobes.forEach((l,i)=>blob(...l,1771+i));
        // Stem flare and structural fork are wood, not leaf silhouettes.
        for(let d=-2;d<=height;d++){
          const u=Math.max(0,d/height),xx=x+Math.round(lean*u*u);
          const rr=d<3?3:d<12?2:d<height*.68?1:0;
          for(let dx=-rr;dx<=rr;dx++)put(xx+dx,f-d,4);
        }
        limb(x+Math.round(lean*.25),f-Math.floor(height*.52),lobes[1][0],lobes[1][1],2);
        limb(x+Math.round(lean*.45),f-Math.floor(height*.67),lobes[2][0],lobes[2][1],2);
        limb(cx,cy,lobes[3][0],lobes[3][1],1);
        // Flared roots turn into the existing soil without inventing a
        // supporting floor or stretching through air below an overhang.
        for(const side of [-1,1]){
          limb(x+side*2,f+1,x+side*6,f+4,1);
          limb(x+side*3,f+2,x+side*3,f+8,1);
        }
      }else if(type==='sapling'){
        const height=14+Math.floor(rand(1811)*10),lean=Math.round((rand(1813)-.5)*5);
        limb(x,f+1,x+lean,f-height,1);
        for(const side of [-1,1]){
          const cx=x+lean+side*5,cy=f-height+3+Math.floor(rand(1815+side)*4);
          blob(cx,cy,5,4,1817+side);
          limb(x,f-Math.floor(height*.45),cx,cy);
        }
        blob(x+lean,f-height,5,6,1819);limb(x,f+1,x-3,f+4);limb(x,f+1,x+3,f+4);
      }else if(type==='fern'){
        // Curved fronds with leaflets; roots in real moist soil, not floating sprites.
        const hh=6+Math.floor(rand(1821)*5);
        limb(x,f,x,f-hh,0);
        for(const side of [-1,1])for(let d=1;d<=7;d++){
          const yy=f-Math.round(hh*Math.sin(d*Math.PI/15))+(d>5?d-5:0),xx=x+side*d;
          for(let q=0;q<=1;q++)put(xx,yy+q,5);
          if(d%2===0){put(xx,yy-1,5);put(xx-side,yy+1,5)}
        }
        for(let d=1;d<hh;d+=2){put(x-1,f-d,5);put(x+1,f-d,5);}
      }else if(type==='sedge'){
        // Dense grass-like sedges with narrow tapered uprights in wet ground.
        for(let dx=-3;dx<=3;dx++){
          const len=5+Math.floor(rand(1831+dx)*8),root=naturalSurface(seed,x+dx);
          for(let j=1;j<=len;j++){
            const xx=x+dx+Math.round(dx*j/(len*3));
            put(xx,root-j,5);if(j%4===0)put(xx-Math.sign(dx),root-j,5);
          }
        }
      }else if(type==='meadow'){
        // Four dissimilar wildflowers, each stem connected to the actual
        // local ground. Petal and centre cells retain leaf physics.
        for(const dx of [-4,0,4]){
          const root=naturalSurface(seed,x+dx),len=3+Math.floor(rand(1911+dx)*5),tint=rand(1915+dx)>.5?3:8;
          for(let j=1;j<=len;j++)put(x+dx,root-j,5);
          put(x+dx-1,root-len,5,tint);put(x+dx+1,root-len,5,tint);put(x+dx,root-len-1,5,tint);
          put(x+dx,root-len,5,9);
        }
      }else if(type==='berry'){
        const hh=7+Math.floor(rand(1931)*4);
        blob(x,f-hh+2,6,4,1933,1);limb(x,f,x,f-hh+2,1);
        for(const dx of [-4,0,4]){
          const yy=f-hh+2+Math.floor(rand(1935+dx)*3);
          put(x+dx,yy,5,4);put(x+dx,yy+1,5,4);
        }
      }else if(type==='reed'){
        for(let dx=-4;dx<=4;dx+=2){
          const root=naturalSurface(seed,x+dx),len=8+Math.floor(rand(1951+dx)*7);
          for(let j=1;j<=len;j++)put(x+dx,root-j,5,2);
          put(x+dx,root-len,5,7);put(x+dx,root-len-1,5,7);
          if(dx)put(x+dx-Math.sign(dx),root-3,5,2);
        }
      }else if(type==='cactus'){
        const hh=8+Math.floor(rand(1971)*7);
        for(let j=1;j<=hh;j++)for(let dx=-1;dx<=1;dx++)put(x+dx,f-j,5,6);
        for(const side of [-1,1]){
          const base=3+Math.floor(rand(1973+side)*4),arm=3+Math.floor(rand(1975+side)*3);
          for(let dx=1;dx<=3;dx++)put(x+side*dx,f-base,5,6);
          for(let j=1;j<=arm;j++)put(x+side*3,f-base-j,5,6);
        }
      }else if(type==='shrub'){
        const height=6+Math.floor(rand(1781)*5);
        blob(x,f-height+2,5,4,1783);
        blob(x-3,f-height+4,3,3,1787);
        blob(x+3,f-height+3,4,3,1789);
        const stem=f-height+3;
        limb(x,f,x,stem,1);
        limb(x,f-1,x-3,stem+1);
        limb(x,f-1,x+3,stem);
      }else{
        // Low, clumped grassy blades rather than a one-pixel "tree".
        for(let dx=-2;dx<=2;dx++){
          const height=2+Math.floor(rand(1791+dx)*3),y=naturalSurface(seed,x+dx);
          for(let d=1;d<=height;d++)put(x+dx,y-d,5);
        }
      }
      // New frond/grass/sapling silhouettes may cross pixel diagonals.
      // Keep only the connected components that actually reach terrain.
      if(generation>=7){
        const reached=new Uint8Array(grid.length),queue=new Int32Array(grid.length);let head=0,tail=0;
        const add=i=>{if(grid[i]&&!reached[i]){reached[i]=1;queue[tail++]=i}};
        for(let i=0;i<grid.length;i++)if(grid[i]){
          const wx=a+i%w,wy=t+Math.floor(i/w);
          if(get(wx,wy)>0||get(wx,wy+1)>0||get(wx-1,wy)>0||get(wx+1,wy)>0)add(i);
        }
        while(head<tail){const i=queue[head++],u=i%w;if(u>0)add(i-1);if(u<w-1)add(i+1);if(i>=w)add(i-w);if(i+w<grid.length)add(i+w)}
        for(let i=0;i<grid.length;i++)if(!reached[i])grid[i]=0;
      }
      // Find exact occupied bounds (the city should not reject empty padding).
      let l=b,rr=a,tt=z,bb=t;
      for(let i=0;i<grid.length;i++)if(grid[i]){
        const xx=a+i%w,yy=t+Math.floor(i/w);
        l=Math.min(l,xx);rr=Math.max(rr,xx+1);tt=Math.min(tt,yy);bb=Math.max(bb,yy+1);
      }
      if(l>=rr||tt>=bb||l>=right||rr<=left||tt>=bottom||bb<=top)return;
      const desc={x,f,type,left:l,right:rr,top:tt,bottom:bb};
      if(!allow(desc))return;
      for(let yy=Math.max(t,top);yy<Math.min(z,bottom);yy++)for(let xx=Math.max(a,left);xx<Math.min(b,right);xx++){
        const i=(yy-t)*w+xx-a,m=grid[i];// Root wood replaces existing solid soil; it must remain supporting terrain.
        if(m)write(xx,yy,m,generation>=7&&get(xx,yy)===0?(128|(tints?.[i]||0)):0);
      }
    }
    // Understory responds to canopy shade, but never overlaps a tree stem
    // or its flared root. Render tree wood after ground vegetation.
    for(const p of understory){
      if(trees.some(tr=>Math.abs(tr.x-p.x)<10))continue;
      if(trees.some(tr=>Math.abs(tr.x-p.x)<23)&&naturalHash(seed,p.k,0,1801)>.35)continue;
      if(suitable(p))shape(p);
    }
    for(const p of trees)shape(p);
  }

  // Generation 7 uses the same global cave network, with actual organic
  // particles and finite fluid basins. Each feature is accepted in a bounded
  // world-space sample before clipping: no seam-dependent geometry.
  // Candidate basin geometry is immutable and independent of resident
  // clipping. Bound the cache to a small recent set; misses run the exact
  // same deterministic scan. No mutable liquid/save state is cached.
  // The initial stock is the exact number of real drops, not a separate
  // source budget. Use the same world-space staggered lattice for metadata
  // and runtime materialization so neither can silently disagree.
  function waterPoolPoints(pool,visit){
    let count=0;
    for(let row=0,y=pool.f+1.5;y<pool.f+pool.depth;y+=1.00,row++)
      for(let x=pool.leftBank+.55+(row%2)*.55;x<pool.rightBank+1;x+=1.10){
        const bed=pool.bed[Math.floor(x)-pool.leftBank];
        if(y>=bed-.12)continue;
        count++;if(visit)visit(x,y);
      }
    return count;
  }
  const undergroundBasins=new Map(),deepLakeCache=new Map(),basinCacheLimit=256;
  const silhouetteCache=new Map(),silhouetteLimit=1048576;
  let silhouetteBytes=0,silhouetteSeed;
  function fillSilhouette(seed,left,top,width,h,out){
    fillNaturalTerrainRaw(seed,left,top,width,h,null,out,width,0,7,true);
  }
  function getSilhouette(seed,left,top,width,h,cache){
    if(silhouetteSeed!==seed){silhouetteCache.clear();silhouetteBytes=0;silhouetteSeed=seed;}
    const key=left+','+top+','+width+','+h;
    let a=cache&&silhouetteCache.get(key);
    if(a){silhouetteCache.delete(key);silhouetteCache.set(key,a);return a;}
    a=new Uint8Array(width*h);fillSilhouette(seed,left,top,width,h,a);
    if(cache&&a.length<=silhouetteLimit/4){
      silhouetteCache.set(key,a);silhouetteBytes+=a.length;
      while(silhouetteBytes>silhouetteLimit){
        const old=silhouetteCache.keys().next().value;silhouetteBytes-=silhouetteCache.get(old).length;silhouetteCache.delete(old);
      }
    }
    return a;
  }
  function naturalBiomes(seed,left,top,w,h,eco,paint,allow,generation=7){
    const right=left+w,bottom=top+h,sites=[],wetBasins=[],hotBasins=[],chemicalBasins=[],waterHalo=generation>=16?320:generation>=13?210:120,surfaceHalo=generation>=16?320:generation>=8?220:waterHalo;
    const clean=(x,y,r)=>{
      if(x+r>=0&&x-r<1240||!allow({left:x-r,right:x+r+1,buried:y>naturalSurface(seed,x)+35}))return false;
      for(let k=Math.floor((x-r)/caveCell)-1;k<=Math.floor((x+r)/caveCell)+1;k++){
        const gate=caveEntrance(seed,k);
        if(gate&&Math.abs(x-gate.x)<r+30)return false;
      }
      return true;
    };
    let deepMask=null;
    const contains=(r,x,y,w,h)=>r&&x>=r.left&&y>=r.top&&x+w<=r.right&&y+h<=r.bottom;
    const readMask=(r,x,y)=>r.mask[(y-r.top)*r.width+x-r.left];
    const sample=(x,y,w,h)=>{
      if(contains(deepMask,x,y,w,h))return (u,v)=>u>=x&&u<x+w&&v>=y&&v<y+h?readMask(deepMask,u,v):-1;
      // Pool acceptance checks only solid/air, never material composition.
      const a=getSilhouette(seed,x,y,w,h,generation>=13);
      return (u,v)=>u>=x&&u<x+w&&v>=y&&v<y+h?a[(v-y)*w+u-x]:-1;
    };
    // Gen16 reserves natural load-bearing rock below every wet column.
    // Reserve about one character height; never manufacture a wall in an
    // existing cave. The old generation keeps its old acceptance exactly.
    const bedReserve=generation>=16?16:0;
    const nativeBed=(get,x,y,old=3)=>{
      const depth=bedReserve||old;
      if(get.bedRun)return get.bedRun(x,y)>=depth;
      for(let k=0;k<depth;k++)if(get(x,y+k)<=0)return false;
      return true;
    };
    // Gen15 excavates a deeper central trough only where native rock
    // continues below the accepted bed. The old sill, width and waterline
    // remain; no sealed wall is manufactured in pre-existing cave air.
    // Keep active reservoirs bounded: wide lakes remain wide, but the
    // additional liquid stock is limited to a centered portion of the bed.
    function deepenPool(pool,extra,limit,ceiling=Infinity){
      if(generation<15||!extra)return pool;
      const {leftBank:l,rightBank:r,f,x}=pool,old=pool.bed,bed=Array.from(old);
      const reserve=bedReserve||4,maxY=f+pool.depth+extra+reserve+1;
      const get=sample(l-1,f,bed.length+2,maxY-f+1);
      const caps=new Int32Array(bed.length);
      for(let i=0;i<bed.length;i++){
        const u=l+i,base=old[i],t=Math.abs(u-x)/Math.max(1,u<x?x-l:r-x);
        const target=Math.min(ceiling-reserve,base+Math.round(extra*Math.pow(Math.max(0,1-t*t),2.4)));
        let cap=base;
        for(let y=base;y<=target+reserve-1;y++){
          if(get(u,y)<=0)break;
          cap=Math.max(base,y-reserve+1);
        }
        caps[i]=cap;
      }
      // Adjacent columns have to retain a native shoulder. A deepening
      // may not put fluid against an uncut tunnel beside its floor.
      for(let i=1;i<bed.length-1;i++)
        bed[i]=Math.max(old[i],Math.min(caps[i],caps[i-1],caps[i+1]));
      const capacity=bed.reduce((n,y)=>n+y-f,0);
      if(capacity===pool.capacity)return pool;
      if(capacity>limit){
        const k=Math.max(0,Math.min(1,(limit-pool.capacity)/(capacity-pool.capacity)));
        for(let i=0;i<bed.length;i++)bed[i]=old[i]+Math.floor((bed[i]-old[i])*k);
      }
      const deep={...pool,bed,capacity:bed.reduce((n,y)=>n+y-f,0),depth:Math.max(...bed)-f};
      deep.stock=waterPoolPoints(deep);
      return deep;
    }
    // Reference morphology: Erta Ale's steep open pit, solidified lava
    // stands/terraces and radiating basalt flows, rather than a generic cave
    // filled with orange fluid. Actual material columns form the shield,
    // crater walls, staggered ledges and a lower, enclosed magma floor.
    const surfaceVolcanoes=[],ordinarySurfaceCache=new Map();
    if(generation>=8&&top<250&&bottom>0){
      const halo=generation>=11?1100:generation>=10?650:430;
      for(const phase of generation>=12?[3,2,0]:generation>=11?[3,0]:[0])
      for(let k=Math.floor((left-halo)/(caveCell*2));k<=Math.floor((right+halo)/(caveCell*2));k++){
        const c=k*2;
        if(c>=0&&c<5||phase===3&&k%2!==0||phase===0&&naturalHash(seed,c,0,2117)>.65)continue;
        const center=c*caveCell+124+Math.round((naturalHash(seed,c,0,2119)-.5)*20);
        for(const shift of phase>=2?[0,-64,64,-124,124]:[0,-18,18,-28,28]){
          for(const size of phase===3?[3]:phase===2?[4]:generation>=10?[2,1,0]:[0]){
          const wide=size>0,giant=size===2,mega=size>=3,fallback=size===4;
          const x=center+shift,native=naturalSurface(seed,x),cl=eco.climate(seed,x,native+20);
          if(cl.geothermal<(fallback?.48:mega?.51:.54))continue;
          const pitL=(fallback?217:mega?276:giant?143:wide?116:68)+Math.floor(naturalHash(seed,c,0,2121)*11),pitR=(fallback?218:mega?277:giant?144:wide?117:69)+Math.floor(naturalHash(seed,c,0,2123)*11),core=Math.max(pitL,pitR);
          if(!clean(x,native,core+4))continue;
          let flankL=(fallback?265:mega?335:wide?191:145)+Math.floor(naturalHash(seed,c,0,2125)*24),flankR=(fallback?265:mega?335:wide?191:145)+Math.floor(naturalHash(seed,c,0,2127)*24);
          // Ordinary freshwater keeps its canonical basin. Reject a pit
          // near a lake; only outer flow fringes may taper before its shore.
          let conflict=false;
          for(let j=Math.floor((x-flankL-100)/caveCell);j<=Math.floor((x+flankR+100)/caveCell);j++){
            const water=ordinarySurface(j);if(!water)continue;
            if(water.rightBank+Math.max(pitL,52)+34>=x&&water.leftBank-Math.max(pitR,52)-34<=x){conflict=true;break;}
            if(water.rightBank<x&&water.rightBank+5>=x-flankL)flankL=Math.min(flankL,x-water.rightBank-6);
            if(water.leftBank>x&&water.leftBank-5<=x+flankR)flankR=Math.min(flankR,water.leftBank-x-6);
          }
          if(conflict||flankL<pitL+42||flankR<pitR+42||flankL+flankR<260)continue;
          const regionLeft=x-flankL,regionRight=x+flankR;
          if(regionLeft<1240&&regionRight>=0||!allow({left:regionLeft,right:regionRight+1,buried:false})||generation>=11&&surfaceVolcanoes.some(p=>p.regionLeft<=regionRight&&p.regionRight>=regionLeft))continue;
          // Protect independent surface resource/outlet footprints; the
          // crater never obscures an existing settlement or its utilities.
          let blocked=false;
          for(let j=Math.floor((regionLeft-32)/caveCell);j<=Math.floor((regionRight+32)/caveCell);j++){
            if(j>=0&&j<5||naturalHash(seed,j,0,1117)>.46)continue;
            const sx=j*caveCell+42+Math.floor(naturalHash(seed,j,0,1123)*(caveCell-84)),gate=caveEntrance(seed,j);
            if(gate&&Math.abs(sx-gate.x)<40)continue;
            if(sx+27>=regionLeft&&sx-10<=regionRight){blocked=true;break;}
          }
          if(blocked&&generation<10)continue;
          const bankRadius=fallback?175:mega?226:giant?111:wide?83:generation>=10?53:38;
          const l=x-bankRadius-Math.floor(naturalHash(seed,c,0,2129)*10),r=x+bankRadius+1+Math.floor(naturalHash(seed,c,0,2131)*10);
          const f=Math.max(native,naturalSurface(seed,l),naturalSurface(seed,r))+(mega?1:12);
          const checkRock=sample(l-6,f-2,r-l+13,(mega?64:28)+bedReserve),bed=[];
          // A slightly uneven bench at the bottom and rough banks. The
          // fluid plane is far below the rim and strictly inside the pit.
          // Wide caldera: more shoreline, not a deeper expensive fluid mass.
          const bedDepth=(fallback?22:mega?38:giant?8:wide?10:12)+Math.floor(naturalHash(seed,c,0,2133)*4);
          let valid=true;
          for(let u=l;u<=r;u++){
            const t=u<x?(x-u)/(x-l):(u-x)/(r-x),q=Math.max(0,1-Math.max(0,(t-.25)/.75));
            const y=f+Math.round(bedDepth*Math.pow(q,.82)*(.91+.18*naturalNoise(seed,u,14,2135)));
            if(!nativeBed(checkRock,u,y,4)){valid=false;break;}
            bed.push(y);
          }
          // Also require real solid behind both near-vertical basin sides.
          if(!valid)continue;
          for(let u=l-5;u<l&&valid;u++)for(let y=f;y<=f+3;y++)if(checkRock(u,y)<=0)valid=false;
          for(let u=r+1;u<=r+5&&valid;u++)for(let y=f;y<=f+3;y++)if(checkRock(u,y)<=0)valid=false;
          if(!valid)continue;
          let depth=Math.max(...bed)-f;const capacity=bed.reduce((sum,y)=>sum+y-f,0),extent=Math.max(x-l,r-x)+4;
          let pool={x,y:f-1,f,id:x+','+f,kind:'lava',pool:true,large:true,volcanic:true,crater:true,...(mega&&!fallback?{mega:true}:{}),buried:false,span:Math.min(x-l,r-x)-2,extent,leftBank:l,rightBank:r,depth,capacity,bed,passive:true,heatRadius:Math.max(flankL,flankR),regionLeft,regionRight,craterLeft:x-pitL,craterRight:x+pitR};
          pool.stock=waterPoolPoints(pool);
          if(generation>=15){
            pool=deepenPool(pool,depth<30?28:18,Math.max(capacity,Math.min(Math.round(capacity*1.55),capacity+2600)));
            depth=pool.depth;bed.splice(0,bed.length,...pool.bed);
          }
          const rimL=Math.min(f-34,naturalSurface(seed,pool.craterLeft)-24-Math.floor(naturalHash(seed,c,0,2137)*13)),rimR=Math.min(f-34,naturalSurface(seed,pool.craterRight)-24-Math.floor(naturalHash(seed,c,0,2139)*13));
          pool.rimLeftY=rimL;pool.rimRightY=rimR;
          surfaceVolcanoes.push(pool);
          // Piecewise irregular crater wall with lava stand benches; former
          // liquid levels are physical terraced outcrops rather than decals.
          function wall(t,rim,leftSide){
            const shelf=leftSide?.28:.36,upper=leftSide?.65:.57;
            if(t<.045)return f-9*t/.045;
            if(t<shelf)return f-9;
            if(t<shelf+.04)return f-9-15*(t-shelf)/.04;
            if(t<upper)return f-24;
            if(t<upper+.06)return f-24+(rim-f+24)*(t-upper)/.06;
            return rim;
          }
          const gateXs=[];
          for(let j=Math.floor((regionLeft-35)/caveCell);j<=Math.floor((regionRight+35)/caveCell);j++){const gate=caveEntrance(seed,j);if(gate)gateXs.push(gate.x);}
          const paintL=Math.max(left,regionLeft),paintR=Math.min(right,regionRight+1),paintB=Math.min(bottom,f+depth+80);
          const get=paintR>paintL&&paintB>top?sample(paintL,top,paintR-paintL,paintB-top):()=>-1;
          for(let u=paintL;u<paintR;u++){
            const ground=naturalSurface(seed,u),side=u<x?-1:1,d=Math.abs(u-x),p=u<x?pitL:pitR,flank=u<x?flankL:flankR,rim=u<x?rimL:rimR,bank=u<x?x-l:r-x;
            let target;
            if(u>=l&&u<=r)target=bed[u-l];
            else if(d<p){target=Math.round(wall((d-bank)/(p-bank),rim,side<0)+(naturalNoise(seed,u,5,2141)-.5)*3);target=Math.min(f-1,target);}
            else{
              const blend=Math.max(0,1-(d-p)/(flank-p)),raise=(naturalSurface(seed,u<x?pool.craterLeft:pool.craterRight)-rim)*Math.pow(blend,1.35);
              const gateFade=Math.min(1,...gateXs.map(g=>Math.max(0,(Math.abs(u-g)-34)/20)));
              target=ground-Math.round((raise+(naturalNoise(seed,u,19,2143)-.5)*4*blend)*gateFade);
            }
            const col=(generation>=15&&eco.oreStrataColumn?eco.oreStrataColumn:eco.biomeStrataColumn)(seed,u,ground);
            // The excavated profile becomes genuine void. Rock layers are
            // physical basalt with solidified flow boundaries. Existing
            // cave air below the crater floor is retained, not concealed.
            if(target>ground)for(let y=ground;y<target;y++)paint(u,y,0);
            const thickness=d<=p?43:Math.max(gateXs.some(g=>Math.abs(u-g)<55)?72:3,Math.round(24*(1-(d-p)/(flank-p))));
            for(let y=Math.max(top,target);y<Math.min(bottom,Math.max(ground,target)+thickness);y++){
              if(y>=ground&&get(u,y)<=0)continue;
              if(y>=ground&&(col(y)===6||generation>=15&&col(y)>=19)&&y-target>5)continue;
              const z=y-target+Math.round(3*naturalNoise(seed,u,22,2145));
              const oxidized=z>2&&(z%12===0||z%12===1)&&naturalNoise(seed,u,36,2147)>.32;
              const glazed=y-target<2+Math.round(2*naturalNoise(seed,u,9,2149));
              paint(u,y,2,glazed?18:oxidized?(naturalNoise(seed,u,27,2151)>.73?17:19):16);
            }
          }
          // A reservoir can be primed once any part of the province becomes
          // resident; descriptor carries its actual shoreline and floor.
          if(regionRight>=left-90&&regionLeft<right+90&&f+depth>=top-60&&Math.min(rimL,rimR)<bottom+60)sites.push(pool);
          break;
          }
          if(surfaceVolcanoes.some(p=>p.x===center+shift))break;
        }
      }
    }
    // Generation 8 retains the small ponds and adds much wider, playable
    // lakes. Each accepted lake is a single undivided native basin, not a
    // chain of little reservoirs or repeated copies. The old generation
    // retains its exact canonical center, banks and bed for saved deltas.
    function surfaceBasin(c,x,r,large=false){
      const f=naturalSurface(seed,x),cl=eco.climate(seed,x,f);
      if(cl.moisture<.40||cl.temperature<.32||!clean(x,f,r+6))return null;
      const lip=Math.max(naturalSurface(seed,x-r),naturalSurface(seed,x+r),f)+1;
      if(generation===7&&(x<left-waterHalo||x>=right+waterHalo||lip<top-waterHalo||lip>=bottom+waterHalo))return null;
      const get=sample(x-r-2,lip-22,2*r+5,63+bedReserve),bed=[];
      const shift=Math.round((naturalHash(seed,c,0,1817)-.5)*(large?28:14));
      for(let u=-r;u<=r;u++){
        const t=u<shift?(shift-u)/(r+shift):(u-shift)/(r-shift),flat=.10,edge=Math.max(0,(t-flat)/(1-flat));
        const depth=Math.round((large?28+4*cl.moisture:27+4*cl.moisture)*Math.pow(Math.max(0,1-edge),large?2.10:1.70)*(.94+.12*naturalNoise(seed,x+u,11,1811)));
        const y=Math.max(lip+depth,naturalSurface(seed,x+u));
        // Intact floor (including underground cavity check) and uncut
        // banks remain real, load-bearing material.
        if(y>lip+34||!nativeBed(get,x+u,y))return null;
        bed.push(y);
      }
      const capacity=bed.reduce((sum,y)=>sum+Math.max(0,y-lip),0);
      const pool={x,y:lip-1,f:lip,id:x+','+lip,kind:'water',pool:true,span:r-4,extent:r+5,leftBank:x-r,rightBank:x+r,depth:Math.max(...bed)-lip,capacity,bed,passive:true};
      if(large)pool.large=true;
      pool.stock=waterPoolPoints(pool);
      return deepenPool(pool,large?28:18,Math.round(pool.capacity*(large?1.55:1.7)));
    }
    // Canonical ordinary lake plan is shared with volcano exclusion. A
    // rejected volcano cannot silently remove any existing freshwater.
    function ordinarySurface(c){
      if(ordinarySurfaceCache.has(c))return ordinarySurfaceCache.get(c);
      let pool=null;
      if(!(c>=0&&c<5||naturalHash(seed,c,0,1117)<=.46||naturalHash(seed,c,0,1801)>.92)){
        const x=c*caveCell+55+Math.floor(naturalHash(seed,c,0,1803)*(caveCell-110)),r=32+Math.floor(naturalHash(seed,c,0,1807)*13);
        if(generation>=8&&naturalHash(seed,c,0,1991)<.76){
          // Each broad lake stays within its own canonical macro strip.
          const cx=c*caveCell+124+Math.round((naturalHash(seed,c,0,1993)-.5)*26),rr=74+Math.floor(naturalHash(seed,c,0,1995)*8);
          for(const dx of [0,-12,12,-22,22]){pool=surfaceBasin(c,cx+dx,rr,true);if(pool)break;}
        }
        if(!pool)pool=surfaceBasin(c,x,r);
      }
      ordinarySurfaceCache.set(c,pool);return pool;
    }
    if(top<160+surfaceHalo&&bottom>-40-surfaceHalo)for(let c=Math.floor((left-surfaceHalo-140)/caveCell);c<=Math.floor((right+surfaceHalo+140)/caveCell);c++){
      const pool=ordinarySurface(c);
      if(!pool||surfaceVolcanoes.some(v=>pool.leftBank<=v.regionRight&&pool.rightBank>=v.regionLeft))continue;
      const {x:px,f:lip,leftBank,rightBank,bed}=pool;
      if(px<left-surfaceHalo||px>=right+surfaceHalo||lip<top-surfaceHalo||lip>=bottom+surfaceHalo)continue;
      for(let u=leftBank;u<=rightBank;u++){
        for(let v=naturalSurface(seed,u);v<bed[u-leftBank];v++)paint(u,v,0);
        if(u>leftBank+2&&u<rightBank-2&&bed[u-leftBank]>lip+2)paint(u,bed[u-leftBank],3);
      }
      // Wider shoreline can influence flora near clipped seams; keep a
      // complete descriptor before filtering runtime sites to the window.
      if(px>=left-surfaceHalo&&px<right+surfaceHalo&&lip>=top-surfaceHalo&&lip<bottom+surfaceHalo)wetBasins.push(pool);
      if(rightBank+5>=left-(generation>=8?120:70)&&leftBank-5<right+(generation>=8?120:70)&&lip>=top-38&&lip<bottom+120)sites.push(pool);
    }
    // Gen9 saturated lowlands include real shallow, broad swale pools.
    // The water table is represented by actual liquid in a sealed basin,
    // not by painting a blue pond or randomly adding muddy pixels.
    if(generation>=9&&top<184&&bottom>48)for(let c=Math.floor((left-260)/caveCell);c<=Math.floor((right+260)/caveCell);c++){
      const center=c*caveCell+124+Math.round((naturalHash(seed,c,0,2711)-.5)*26);
      if(NaturalRegions.zone(seed,center,eco).name!=='wetland'||naturalHash(seed,c,0,2713)>.78)continue;
      for(const shift of [-56,54]){
        const x=center+shift,r=20+Math.floor(naturalHash(seed,c,shift,2715)*10),f0=naturalSurface(seed,x);
        if(!clean(x,f0,r+5)||surfaceVolcanoes.some(v=>x+r+24>=v.regionLeft&&x-r-24<=v.regionRight)||
           wetBasins.some(v=>!v.buried&&x+r+30>=v.leftBank&&x-r-30<=v.rightBank))continue;
        let blocked=false;
        for(let j=Math.floor((x-r-40)/caveCell);j<=Math.floor((x+r+40)/caveCell);j++){
          if(j>=0&&j<5||naturalHash(seed,j,0,1117)>.46)continue;
          const sx=j*caveCell+42+Math.floor(naturalHash(seed,j,0,1123)*(caveCell-84)),gate=caveEntrance(seed,j);
          if(gate&&Math.abs(sx-gate.x)<40)continue;
          if(sx+28>=x-r&&sx-12<=x+r){blocked=true;break;}
        }
        if(blocked)continue;
        const f=Math.max(f0,naturalSurface(seed,x-r),naturalSurface(seed,x+r))+1;
        const get=sample(x-r-2,f-26,2*r+5,52+bedReserve),bed=[];let valid=true;
        for(let u=-r;u<=r;u++){
          const d=Math.max(0,1-Math.abs(u/r)),y=Math.max(naturalSurface(seed,x+u),f+Math.round(7*Math.pow(d,.65)+naturalNoise(seed,x+u,7,2717)*1.8*d));
          if(!nativeBed(get,x+u,y)){valid=false;break;}bed.push(y);
        }
        if(!valid)continue;
        const depth=Math.max(...bed)-f,capacity=bed.reduce((n,y)=>n+y-f,0);
        const pool={x,y:f-1,f,id:x+','+f,kind:'water',pool:true,marsh:true,passive:true,buried:false,leftBank:x-r,rightBank:x+r,extent:r+5,span:r-2,bed,depth,capacity};
        pool.stock=waterPoolPoints(pool);if(pool.stock<45)continue;
        for(let u=-r;u<=r;u++){for(let y=naturalSurface(seed,x+u);y<bed[u+r];y++)paint(x+u,y,0);if(Math.abs(u)<r-1)paint(x+u,bed[u+r],12);}
        wetBasins.push(pool);if(pool.rightBank>=left-90&&pool.leftBank<right+90&&f+depth>=top&&f<bottom+60)sites.push(pool);
      }
    }
    // Wild geothermal pools and natural bitumen seeps. Geometry is a native
    // surface depression, never a manufactured tank or timed outlet.
    // References: USGS Kawah Ijen acidic crater lake / silica alteration;
    // NHM Los Angeles natural asphalt seeps. The game uses abstract fluids.
    if(generation>=10&&top<236&&bottom>0){
      for(let c=Math.floor((left-350)/caveCell);c<=Math.floor((right+350)/caveCell);c++){
        if(c>=0&&c<5||naturalHash(seed,c,0,2941)>.82)continue;
        const center=c*caveCell+124;
        for(const shift of [0,-18,18,-34,34]){
          const x=center+shift,g=naturalSurface(seed,x),cl=eco.climate(seed,x,g),zone=NaturalRegions.zone(seed,x,eco).name;
          if(zone==='wetland')continue;
          const kind=cl.geothermal>.52?'acid':cl.temperature>.34&&cl.organic>.30&&naturalHash(seed,c,0,2943)<.65?'oil':null;
          if(!kind)continue;
          const r=kind==='acid'?42+Math.floor(naturalHash(seed,c,0,2945)*15):24+Math.floor(naturalHash(seed,c,0,2945)*12);
          const shore=kind==='acid'?32:15;
          if(!clean(x,g,r+shore)||surfaceVolcanoes.some(v=>x+r+shore+8>=v.regionLeft&&x-r-shore-8<=v.regionRight))continue;
          let conflict=false;
          for(let j=c-1;j<=c+1;j++){const p=ordinarySurface(j);if(p&&x+r+50>=p.leftBank&&x-r-50<=p.rightBank)conflict=true;}
          // Adjacent marshes get ample untouched room: their shallow swales
          // deliberately keep the freshwater and hydrothermal zones apart.
          if(conflict||[x-r-34,x+r+34].some(u=>NaturalRegions.zone(seed,u,eco).name==='wetland'))continue;
          const f=Math.max(g,naturalSurface(seed,x-r),naturalSurface(seed,x+r))+1;
          const get=sample(x-r-4,f-2,2*r+9,32+bedReserve),bed=[];let valid=true;
          const depth0=kind==='acid'?13+Math.floor(naturalHash(seed,c,0,2947)*4):6+Math.floor(naturalHash(seed,c,0,2947)*4);
          const offset=Math.round((naturalHash(seed,c,0,2949)-.5)*r*.4);
          for(let u=-r;u<=r;u++){
            const t=u<offset?(offset-u)/(offset+r):(u-offset)/(r-offset);
            const y=Math.max(naturalSurface(seed,x+u),f+Math.round(depth0*Math.pow(Math.max(0,1-t*t),1.4)*(.89+.22*naturalNoise(seed,x+u,11,2951))));
            if(y>f+23||!nativeBed(get,x+u,y,4)){valid=false;break;}
            bed.push(y);
          }
          if(!valid)continue;
          const leftBank=x-r,rightBank=x+r,capacity=bed.reduce((n,y)=>n+y-f,0),regionLeft=x-r-shore,regionRight=x+r+shore;let depth=Math.max(...bed)-f;
          let pool={x,y:f-1,f,id:x+','+f,kind,pool:true,naturalSeep:true,large:true,buried:false,span:r-2,extent:r+shore,leftBank,rightBank,depth,capacity,bed,passive:true,regionLeft,regionRight};
          pool.stock=waterPoolPoints(pool);if(pool.stock<60)continue;
          if(generation>=15){
            pool=deepenPool(pool,kind==='acid'?26:18,Math.round(pool.capacity*(kind==='acid'?2.1:2.5)));
            depth=pool.depth;bed.splice(0,bed.length,...pool.bed);
          }
          const shoreGround=Array.from({length:regionRight-regionLeft+1},(_,i)=>naturalSurface(seed,regionLeft+i));
          const shoreTop=Math.min(...shoreGround),shoreBottom=Math.max(...shoreGround,f+depth)+13;
          const shoreRock=sample(regionLeft,shoreTop,shoreGround.length,shoreBottom-shoreTop);
          for(let u=regionLeft;u<=regionRight;u++){
            const native=shoreGround[u-regionLeft];
            const inBasin=u>=leftBank&&u<=rightBank;
            const floor=inBasin?bed[u-leftBank]:native;
            if(inBasin)for(let y=native;y<floor;y++)paint(u,y,0);
            // Silica-like inert gravel in the acid game pool retains a
            // natural impermeable lining; soil/mud at oil seeps stays real.
            const mat=kind==='acid'?13:12;
            const dist=Math.max(0,Math.abs(u-x)-r),fade=Math.max(0,1-dist/(shore+1));
            // Mineralization is strongest near the actual seep. Keep
            // native soil beyond the core, rather than replacing the
            // entire shore with a sterile strip of mineral gravel.
            if(generation>=12&&!inBasin&&dist>Math.floor(shore*.55))continue;
            // Siliceous, sulfur-yellow, iron-stained gravel is a genuine
            // substrate. Weathering varies in thickness and tapers to the
            // original ground; no visual-only block or separate collision.
            const thickness=kind==='acid'?Math.max(1,Math.round((3+9*naturalNoise(seed,u,12,2953))*fade)):Math.max(1,Math.round(3*fade));
            for(let y=floor;y<floor+thickness;y++){
              if(shoreRock(u,y)<=0)continue; // never seal native cave air or cave mouths
              const patch=naturalNoise(seed,u,13,2955+Math.floor((y-floor)/3));
              const tint=kind==='acid'?(patch>.65?20:patch>.37?21:22):23;
              paint(u,y,mat,tint);
            }
          }
          chemicalBasins.push(pool);
          if(regionRight>=left-120&&regionLeft<right+120&&f+depth>=top-38&&f<bottom+120)sites.push(pool);
          break;
        }
      }
    }
    // A later widened cave chamber must not carve into the reserved floor
    // of an already planned surface basin. Inspect only painted coordinates:
    // the surface planner is active throughout the reserve's Y band.
    const surfaceBeds=bedReserve?[...surfaceVolcanoes,...wetBasins,...chemicalBasins].filter(p=>p.bed&&!p.buried):[];
    const protectedSurfaceBed=(x,y)=>surfaceBeds.some(p=>x>=p.leftBank&&x<=p.rightBank&&y>=p.bed[x-p.leftBank]&&y<p.bed[x-p.leftBank]+bedReserve);
    const caveNodes=naturalPlan(seed,left,top,w,h).nodes;
    // Gen13: broad geological chambers connected to a real macro cave.
    // The native bed and banks must be solid; never wall off a pre-existing
    // tunnel to manufacture a tank. Cache canonical accepted/rejected plans.
    const deepLakes=[];
    if(generation>=13){
      const planned=[],candidates=[];
      // Only node coordinates are required here; the existing cave graph
      // is already rasterized. Do not construct unused path arrays.
      for(let c=Math.floor((left-420)/caveCell);c<=Math.floor((right+420)/caveCell);c++)
      for(let l=Math.max(0,Math.floor((top-caveFirst-370)/caveStep));l<=Math.max(0,Math.floor((bottom-caveFirst+300)/caveStep));l++){
        const n=caveNode(seed,c,l);
        if(n.x+(bedReserve?420:300)<left||n.x-(bedReserve?420:300)>=right||n.y+(bedReserve?400:300)<top||n.y-(bedReserve?320:230)>=bottom)continue;
        candidates.push(n);
      }
      const deepKey=n=>seed+':'+(generation>=16?'16:':generation>=15?'15:':'')+n.id;
      const cached=new Map(candidates.filter(n=>deepLakeCache.has(deepKey(n))).map(n=>[n.id,deepLakeCache.get(deepKey(n))]));
      const kinds=new Map();
      const misses=candidates.filter(n=>{
        if(cached.has(n.id))return false;
        const cl=eco.climate(seed,n.x,n.y);
        const kind=n.l>0&&cl.geothermal>=.55?'lava':cl.moisture>=.27&&cl.temperature>=.22&&cl.geothermal<.55?'water':
          generation>=15&&((n.l===0&&cl.geothermal>=.55&&cl.moisture>=.26)||(cl.geothermal>=.42&&cl.geothermal<.55))?'acid':null;
        kinds.set(n.id,kind);
        return !!kind;
      });
      // A single native silhouette for uncached candidates replaces
      // repeated graph planning and rasterization per lake.
      let mask=null,bedRuns=null;
      if(misses.length){
        const l=Math.min(...misses.map(n=>n.x-165)),r=Math.max(...misses.map(n=>n.x+166)),t=Math.min(...misses.map(n=>n.y-55)),b=Math.max(...misses.map(n=>n.y+129+bedReserve));
        const width=r-l,a=new Uint8Array(width*(b-t));
        fillSilhouette(seed,l,t,width,b-t,a);
        deepMask={left:l,top:t,right:r,bottom:b,width,height:b-t,mask:a};
        mask=(x,y)=>x>=l&&x<r&&y>=t&&y<b?a[(y-t)*width+x-l]:-1;
        if(bedReserve){
          // One bounded reverse row pass replaces repeated 16-cell scans
          // for the hundreds of candidate shapes at the same cave node.
          const runs=new Uint8Array(a.length),last=a.length-width;
          for(let i=a.length-1;i>=0;i--)if(a[i])runs[i]=i>=last?1:Math.min(bedReserve,runs[i+width]+1);
          bedRuns=(x,y)=>x>=l&&x<r&&y>=t&&y<b?runs[(y-t)*width+x-l]:0;
        }
      }
      for(const n of candidates){
        const key=deepKey(n);
        let pool=cached.get(n.id);
        if(pool===undefined){
          pool=null;
          const kind=kinds.get(n.id);
          if(kind){
            const get=(x,y)=>x>=n.x-165&&x<n.x+166&&y>=n.y-55&&y<n.y+129+bedReserve?mask(x,y):-1;
            if(bedRuns)get.bedRun=(x,y)=>x>=n.x-165&&x<n.x+166&&y>=n.y-55&&y+bedReserve<=n.y+129+bedReserve?bedRuns(x,y):0;
            // Place the widened air chamber over an asymmetric basin. The
            // waterline is below the existing connected cave centre.
            search:for(const r of (bedReserve?[104,96,88,76,64,56,50,48]:[104,96,88,76,64,56,50]))for(const shift of (bedReserve?[0,-18,18,-32,32,-48,48,-8,8,-24,24,-40,40,-56,56]:[0,-18,18,-32,32,-48,48])){
              const x=n.x+shift,a=x-r,b=x+r;
              if(a<n.c*caveCell+18||b>(n.c+1)*caveCell-18||Math.abs(shift)>r-8)continue;
              const depth=kind==='lava'?25:kind==='acid'?30:31,shape=new Uint8Array(2*r+1);
              shape.fill(255);
              // The shape is invariant across candidate waterlines. Compute
              // its columns lazily so rejected early beds stay cheap.
              for(const dy of (bedReserve?[12,18,26,34,42,50,58,66,8,22,30,38,46,54,62,70,74]:[12,18,26,34,42,50,58,66])){
                const f=n.y+dy,bed=[];
                let capacity=0,ok=true;
                for(let u=a;u<=b;u++){
                  let d=shape[u-a];
                  if(d===255){
                    const t=(u-x)/r,base=Math.pow(Math.max(0,1-t*t),1.3);
                    d=shape[u-a]=Math.max(0,Math.round(depth*base*(.86+.27*naturalNoise(seed,u,19,3107+n.l))));
                  }
                  let y=f+d;
                  if(d>2&&!nativeBed(get,u,y)){
                    for(let k=1;k<=12;k++){
                      if(nativeBed(get,u,y+k)){y+=k;break;}
                      if(y-k>=f+2&&nativeBed(get,u,y-k)){y-=k;break;}
                    }
                  }
                  // An intact sill and several native supporting rows are
                  // necessary; the basin has no newly erected floor.
                  if(!nativeBed(get,u,y)){ok=false;break;}
                  bed.push(y);capacity+=y-f;
                }
                if(ok)for(let i=0;i<bed.length;i++){
                  const bottom=Math.max(bed[i],bed[i-1]??f,bed[i+1]??f)+(bedReserve?bedReserve-1:1);
                  if(bedReserve){
                    // The entire sloping side needs support; check its start
                    // and the final reserve band without changing ownership.
                    for(let y=bed[i];y<=bottom-bedReserve;y++)if(get(a+i,y)<=0){ok=false;break;}
                    if(ok&&!nativeBed(get,a+i,bottom-bedReserve+1))ok=false;
                  }else for(let y=bed[i];y<=bottom;y++)if(get(a+i,y)<=0){ok=false;break;}
                  if(!ok)break;
                }
                if(!ok||capacity<1250)continue;
                const widest=bed.reduce((sum,y)=>sum+(y>f+2),0);
                if(widest<90)continue;
                // Verify the original cave node intersects the upper air
                // chamber and the lake has dry headroom above the surface.
                const roof=n.y-24;
                pool={x,y:f-1,f,id:x+','+f,kind,pool:true,buried:true,span:r-3,extent:r+5,leftBank:a,rightBank:b,depth:Math.max(...bed)-f,capacity,bed,passive:true,large:true,deepLake:true,roof,...(kind==='lava'?{volcanic:true,heatRadius:r+32}:{})};
                pool.stock=waterPoolPoints(pool);break search;
              }
            }
          }
          deepLakeCache.set(key,pool);
          if(deepLakeCache.size>basinCacheLimit)deepLakeCache.delete(deepLakeCache.keys().next().value);
        }
        if(pool)planned.push(pool);
      }
      // Keep vertically overlapping chambers separate, favouring the
      // shallower candidate. Decisions depend on canonical neighbours,
      // not the order chunks happen to be loaded.
      const roofFloor=p=>p.roof-(bedReserve?Math.ceil((p.f-p.roof)*.08)+1:0);
      for(const pool of planned){
        if(planned.some(q=>q!==pool&&(generation<15||q.kind!=='acid'||pool.kind==='acid')&&q.f<pool.f&&q.leftBank-18<=pool.rightBank+18&&q.rightBank+18>=pool.leftBank-18&&q.f+q.depth+(bedReserve||8)>=roofFloor(pool)))continue;
        // Added acid pockets must not displace a previously valid water
        // or magma lake regardless of which candidate sits higher.
        if(generation>=15&&pool.kind==='acid'&&planned.some(q=>q.kind!=='acid'&&q.leftBank-18<=pool.rightBank+18&&q.rightBank+18>=pool.leftBank-18&&q.f+q.depth+(bedReserve||8)>=roofFloor(pool)&&pool.f+pool.depth+(bedReserve||8)>=roofFloor(q)))continue;
        deepLakes.push(pool);
      }
      if(generation>=15)for(let i=0;i<deepLakes.length;i++){
        const p=deepLakes[i];
        const below=deepLakes.filter(q=>q.f>p.f&&q.leftBank-18<=p.rightBank+18&&q.rightBank+18>=p.leftBank-18);
        const ceiling=Math.min(Infinity,...below.map(q=>roofFloor(q)-(bedReserve||8)));
        deepLakes[i]=deepenPool(p,p.kind==='lava'?25:30,Math.min(Math.round(p.capacity*1.65),p.capacity+2200),ceiling);
      }
      const protectsBed=(p,x,y)=>x>=p.leftBank&&x<=p.rightBank&&y>=p.bed[x-p.leftBank]&&y<p.bed[x-p.leftBank]+bedReserve;
      for(const pool of deepLakes){
        const reservedAbove=bedReserve?deepLakes.filter(p=>p!==pool&&p.f<pool.f&&p.rightBank>=pool.leftBank-18&&p.leftBank<=pool.rightBank+18):[];
        const acidBed=pool.kind==='acid'?sample(pool.leftBank,pool.f,pool.bed.length,pool.depth+4):null;
        if(pool.kind==='lava')hotBasins.push(pool);else if(pool.kind==='acid')chemicalBasins.push(pool);else wetBasins.push(pool);
        if(pool.rightBank>=left&&pool.leftBank<right&&pool.f+pool.depth>=top&&pool.f<bottom)sites.push(pool);
        for(let x=Math.max(left,pool.leftBank-18);x<=Math.min(right-1,pool.rightBank+18);x++){
          const u=(x-pool.x)/(pool.extent+13);
          const arch=Math.sqrt(Math.max(0,1-u*u));
          const roof=pool.f-Math.round((pool.f-pool.roof)*arch*(.92+.16*naturalNoise(seed,x,17,3139)));
          const bed=pool.bed[x-pool.leftBank]??pool.f;
          for(let y=Math.max(top,roof);y<Math.min(bottom,bed);y++)if(!bedReserve||!protectedSurfaceBed(x,y)&&!reservedAbove.some(p=>protectsBed(p,x,y)))paint(x,y,0);
          if(pool.kind==='acid'&&x>=pool.leftBank&&x<=pool.rightBank){
            const i=x-pool.leftBank,edge=Math.max(bed,pool.bed[i-1]??pool.f,pool.bed[i+1]??pool.f);
            for(let y=bed;y<edge+3;y++)if(acidBed(x,y)>0)paint(x,y,13,20+Math.floor(naturalNoise(seed,x+y*2,8,3187)*3));
          }
        }
        if(pool.kind==='water'&&pool.rightBank+18>=left&&pool.leftBank-18<right&&pool.f+(generation>=14?10:0)>=top&&pool.f-(generation>=14?14:6)<bottom){
          const get=sample(pool.leftBank-18,pool.f-30,pool.rightBank-pool.leftBank+37,generation>=14?42:36);
          for(const side of [-1,1])for(let d=4;d<=15;d++){
            const x=(side<0?pool.leftBank:pool.rightBank)+side*d;
            if(x+(generation>=14?6:0)<left||x-(generation>=14?6:0)>=right||get(x,pool.f)<=0||get(x,pool.f+1)<=0)continue;
            const u=(x-pool.x)/(pool.extent+13),arch=Math.sqrt(Math.max(0,1-u*u));
            const roof=pool.f-Math.round((pool.f-pool.roof)*arch*(.92+.16*naturalNoise(seed,x,17,3139)));
            if(pool.f-roof<19)continue;
            const hh=2+Math.floor(4*naturalNoise(seed,x,5,3177));
            for(let y=pool.f-hh;y<pool.f;y++)paint(x,y,5,128);
            if(generation>=14){
              const col=eco.depthStrataColumn(seed,x,naturalSurface(seed,x));
              NaturalCaveGarden.substrate(seed,x,pool.f,.82,.22,true,(gx,gy)=>{
                const m=col(gy);return get(gx,gy)>0&&(m===1||m===2||m===12||m===14||m===15);
              },paint);
            }
            if(generation>=14)NaturalCaveGarden.floor(seed,x,pool.f-1,.82,.22,true,(gx,gy)=>{
              const bank=(gx<pool.leftBank?pool.leftBank-gx:gx-pool.rightBank);
              if(bank<3||bank>17||gy>=pool.f)return false;
              const q=(gx-pool.x)/(pool.extent+13);
              const r=pool.f-Math.round((pool.f-pool.roof)*Math.sqrt(Math.max(0,1-q*q))*(.92+.16*naturalNoise(seed,gx,17,3139)));
              return gy>=r;
            },(gx,gy,m,t=0)=>paint(gx,gy,m,128|t));
          }
        }
      }
    }
    // Lava gathers only in hot underground chambers with a verified
    // enclosed natural floor. A pool is an existing cavity, not a stone box.
    for(const n of caveNodes){
      const wide=generation>=8,pad=generation>=13?260:wide?180:40;
      if(deepLakes.some(b=>Math.abs(b.x-n.x)<b.extent+110&&Math.abs(b.f-n.y)<95))continue;
      if(n.l===0||n.rx<25||n.x+pad<left||n.x-pad>=right||n.y+(generation>=13?260:wide?180:60)<top||n.y-(generation>=13?260:wide?180:35)>=bottom||
         eco.climate(seed,n.x,n.y).geothermal<.50||naturalHash(seed,n.c,n.l,1851)>.85||!clean(n.x,n.y,35))continue;
      // Existing ruin/resource sites own their chamber.
      if(naturalHash(seed,n.c,n.l,1021)<=.36)continue;
      const r=wide?42:24,startY=wide?4:11,limit=wide?20:12,get=sample(n.x-r-2,n.y-8,2*r+5,(wide?77:65)+bedReserve);
      let best=null;
      for(let y=n.y+startY;y<=n.y+40;y++){
        let a=n.x,b=n.x;
        if(get(a,y)!==0)continue;
        while(a>n.x-r&&get(a-1,y)===0)a--;
        while(b<n.x+r&&get(b+1,y)===0)b++;
        if(a===n.x-r||b===n.x+r||b-a<12||b-a>(wide?70:42))continue;
        let capacity=0,ok=true,bed=[];
        for(let x=a;x<=b&&ok;x++){
          let f=y;
          while(f<y+limit&&get(x,f)===0)f++;
          if(f===y+limit||!nativeBed(get,x,f,2)){ok=false;break}
          if((x===a&&Array.from({length:f-y},(_,i)=>get(x-1,y+i)).some(m=>m<=0))||(x===b&&Array.from({length:f-y},(_,i)=>get(x+1,y+i)).some(m=>m<=0))){ok=false;break}
          capacity+=f-y;bed.push(f);
        }
        if(wide){let headroom=0;for(let v=y-1;v>=y-17&&get(n.x,v)===0;v--)headroom++;if(headroom<17)ok=false;}
        // The existing native collision grid must enclose both banks.
        if(ok&&capacity>=48&&capacity<=(wide?450:170)&&(!best||capacity>best.capacity))best={a,b,y,capacity,bed};
      }
      if(!best)continue;
      const x=Math.floor((best.a+best.b)/2),y=best.y;
      if(eco.climate(seed,x,y).geothermal<.60)continue;
      if(wide){
        const depth=Math.max(...best.bed)-y,extent=Math.ceil((best.b-best.a+1)/2)+4;
        const pool={x,y:y-1,f:y,id:x+','+y,kind:'lava',pool:true,span:Math.max(2,Math.floor((best.b-best.a)/2)-2),passive:true,buried:true,leftBank:best.a,rightBank:best.b,depth,extent,capacity:best.capacity,bed:best.bed,large:true,volcanic:true,heatRadius:Math.max(45,Math.min(65,extent+26))};
        pool.stock=waterPoolPoints(pool);hotBasins.push(pool);
        if(pool.x+pool.heatRadius>=left&&pool.x-pool.heatRadius<right&&pool.f+pool.heatRadius>=top&&pool.f-pool.heatRadius<bottom)sites.push(pool);
      }else if(x>=left&&x<right&&y>=top&&y<bottom)
        sites.push({x,y:y-1,f:y,id:x+','+y,kind:'lava',pool:true,stock:Math.min(72,Math.ceil(best.capacity*.65)),span:Math.max(2,Math.floor((best.b-best.a)/2)-2),passive:true,buried:true});
    }
    // An irregular hot host-rock zone surrounds the actual magma. It never
    // fills a cave opening or changes its outline. Bare hard basalt replaces
    // weak/icy strata only where the native silhouette is already solid.
    function volcanicAt(b,x,y){
      return x>=b.leftBank-12&&x<=b.rightBank+12&&y>=b.f-25&&y<=b.f+b.depth+8||
        ((x-b.x)/(b.extent+28))**2+((y-b.f+3)/(b.depth+28))**2<=.88+.24*naturalNoise(seed,x,13,2011);
    }
    if(generation>=8)for(const b of hotBasins){
      const x0=Math.max(left,b.x-b.extent-33),x1=Math.min(right,b.x+b.extent+34),y0=Math.max(top,b.f-b.depth-36),y1=Math.min(bottom,b.f+b.depth+36);
      if(x0>=x1||y0>=y1)continue;
      const get=sample(x0,y0,x1-x0,y1-y0);
      const resources=caveNodes.filter(n=>naturalHash(seed,n.c,n.l,1021)<=.36).map(n=>({x:n.x+Math.round((naturalHash(seed,n.c,n.l,1031)-.5)*16),f:n.y+17})).filter(n=>n.x+31>=x0&&n.x-10<x1&&n.f+10>=y0&&n.f-15<y1);
      const deepLocal=deepLakes.filter(q=>q.rightBank+18>=x0&&q.leftBank-18<x1&&q.roof-5<y1&&q.f+q.depth>=y0);
      for(let x=x0;x<x1;x++){
        const native=(generation>=15&&eco.oreStrataColumn?eco.oreStrataColumn:eco.biomeStrataColumn)(seed,x,naturalSurface(seed,x));
        for(let y=y0;y<y1;y++)if(get(x,y)>0&&!deepLocal.some(q=>x>=q.leftBank-18&&x<=q.rightBank+18&&y>=q.roof-5&&y<(q.bed[x-q.leftBank]??q.f)+(generation>=15&&q.kind==='acid'?8:0))&&volcanicAt(b,x,y)&&!resources.some(n=>x>=n.x-10&&x<=n.x+31&&y>=n.f-15&&y<=n.f+10)){
          const m=native(y);if(m===6||generation>=15&&m>=19)continue; // preserve mineral ore
          paint(x,y,2,naturalNoise(seed,x+y*2,17,2017)>.60?17:16);
        }
      }
    }
    // Water follows cool, humid underground chambers rather than the lava
    // field. Fill existing enclosed hollows only: no invented tank walls,
    // and a dry connection still remains above the waterline.
    // Only detail nodes are needed here; their links are already carved
    // by fillNaturalTerrain. Enumerate the same canonical accepted nodes
    // without constructing an extra corridor graph for this query.
    const detailWater=[],parents=new Map();
    const macroNode=(c,l)=>{const k=c+','+l;if(!parents.has(k))parents.set(k,caveNode(seed,c,l));return parents.get(k)};
    const nodeHalo=waterHalo+60;
    for(let c=Math.floor((left-nodeHalo)/detailCell);c<=Math.floor((right+nodeHalo)/detailCell);c++)
      for(let l=Math.max(0,Math.floor((top-detailFirst-nodeHalo)/detailStep));l<=Math.max(0,Math.floor((bottom-detailFirst+nodeHalo)/detailStep));l++){
        const n=detailNode(seed,c,l);
        if(n&&n.rx>=24&&naturalHash(seed,n.c,n.l,1893)<.75&&detailParent(n,macroNode)&&
           !caveNodes.some(q=>Math.abs(q.x-n.x)<80&&Math.abs(q.y-n.y)<65))detailWater.push(n);
      }
    const waterNodes=[...caveNodes,...detailWater];
    const waterCandidates=waterNodes.filter(n=>{
      if(deepLakes.some(b=>Math.abs(b.x-n.x)<b.extent+110&&Math.abs(b.f-n.y)<95))return false;
      if(n.x+waterHalo+60<left||n.x-waterHalo-60>=right||n.y+waterHalo+60<top||n.y-waterHalo-60>=bottom||
         n.y<naturalSurface(seed,n.x)+66||naturalHash(seed,n.c,n.l,1891)>.91||
         (n.density===undefined&&naturalHash(seed,n.c,n.l,1021)<=.36)||!clean(n.x,n.y,42))return false;
      const cl=eco.climate(seed,n.x,n.y);
      return cl.moisture>=.39&&cl.temperature>=.30&&cl.geothermal<.50;
    });
    // All basin checks share one bounded, inexpensive silhouette; only
    // occupancy matters here, never the exact rock composition.
    const r=48;
    let waterMask=null;
    const resolved=new Map(),misses=[],key=n=>seed+':'+(generation>=16?'16:':'')+n.id;
    // Cache only accepted descriptors (and rejected null candidates).
    // Refresh the eviction order without mutating the candidate itself.
    for(const n of waterCandidates){
      const k=key(n);
      if(undergroundBasins.has(k)){
        const pool=undergroundBasins.get(k);undergroundBasins.delete(k);undergroundBasins.set(k,pool);resolved.set(k,pool);
      }else misses.push(n);
    }
    function remember(n,pool){
      const k=key(n);resolved.set(k,pool);undergroundBasins.set(k,pool);
      if(undergroundBasins.size>basinCacheLimit)undergroundBasins.delete(undergroundBasins.keys().next().value);
    }
    if(misses.length){
      const sl=Math.min(left-62,...misses.map(n=>n.x-r-2)),sr=Math.max(right+62,...misses.map(n=>n.x+r+3));
      const st=Math.min(top-90,...misses.map(n=>n.y-20)),sb=Math.max(bottom+110,...misses.map(n=>n.y+70+bedReserve));
      const sw=sr-sl,sh=sb-st;
      if(contains(deepMask,sl,st,sw,sh))waterMask=deepMask;
      else{
        const mask=new Uint8Array(sw*sh);
        fillSilhouette(seed,sl,st,sw,sh,mask);
        waterMask={left:sl,top:st,right:sr,bottom:sb,width:sw,height:sh,mask};
      }
      const get=(x,y)=>x>=sl&&x<sr&&y>=st&&y<sb?readMask(waterMask,x,y):-1;
    const runs=new Uint8Array((2*r+5)*83);
    for(const n of misses){
      const cell=(x,y)=>x>=n.x-r-2&&x<n.x+r+3&&y>=n.y-16&&y<n.y+67+bedReserve?get(x,y):-1;
      const bx=n.x-r-2,by=n.y-16,bw=2*r+5,bh=83;
      for(let yy=bh-1;yy>=0;yy--)for(let xx=0;xx<bw;xx++){
        const i=yy*bw+xx;
        const here=readMask(waterMask,bx+xx,by+yy);
        runs[i]=yy+1<bh&&here===readMask(waterMask,bx+xx,by+yy+1)?Math.min(25,runs[i+bw]+1):1;
      }
      const runAt=(wx,wy)=>runs[(wy-by)*bw+wx-bx];
      let best=null;
      for(let y=n.y+3;y<=n.y+43;y++){
        // Connected waterlines can live at either side of a chamber
        // entrance. A canonical row scan selects the largest natural
        // basin without bias towards the central vertical tunnel.
        for(let a=n.x-r;a<=n.x+r;){
          if(cell(a,y)!==0){a++;continue;}
          let b=a;
          while(b<n.x+r&&cell(b+1,y)===0)b++;
          const start=a;a=b+1;
          const width=b-start+1;
          if(start===n.x-r||b===n.x+r||width<9||width>74)continue;
          let capacity=0,depth=0,ok=true;
          for(let x=start;x<=b&&ok;x++){
            const f=y+runAt(x,y);
            if(f===y+25||!nativeBed(cell,x,f,2)){ok=false;break}
            // At the edges, the bank has to remain sealed all the way
            // down to the native floor. No liquid above a blocked chute.
            if(x===start||x===b){
              const wall=x===start?x-1:x+1;
              if(cell(wall,y)<=0||runAt(wall,y)<f-y)ok=false;
            }
            depth=Math.max(depth,f-y);capacity+=f-y;
          }
          if(!ok||capacity<42||capacity>565||depth<5)continue;
          const x=Math.floor((start+b)/2),cl=eco.climate(seed,x,y);
          if(cl.moisture<.36||cl.temperature<.28||cl.geothermal>=.55)continue;
          // Need a free approach above the source, not a flooded roof.
          let headroom=0;
          for(let k=1;k<=22&&cell(x,y-k)===0;k++)headroom++;
          if(headroom<17)continue;
          const score=capacity-Math.abs(x-n.x)*.8;
          if(!best||score>best.score)best={x,y,depth,width,capacity,score,leftBank:start,rightBank:b};
        }
      }
      if(!best){remember(n,null);continue;}
      const {x,y,width,depth,capacity,leftBank,rightBank}=best;
      const bed=Array.from({length:width},(_,i)=>y+runAt(leftBank+i,y));
      const pool={x,y:y-1,f:y,id:x+','+y,kind:'water',pool:true,buried:true,span:Math.max(2,Math.floor(width/2)-2),extent:Math.floor(width/2)+4,leftBank,rightBank,depth,capacity,bed:Object.freeze(bed),passive:true};
      pool.stock=waterPoolPoints(pool);
      remember(n,Object.freeze(pool));
    }
    }
    for(const n of waterCandidates){
      const pool=resolved.get(key(n));if(!pool||hotBasins.some(b=>Math.abs(b.x-pool.x)<b.extent+pool.extent+12&&Math.abs(b.f-pool.f)<b.depth+pool.depth+8))continue;
      const {x,f:y}=pool;
      if(x>=left-waterHalo&&x<right+waterHalo&&y>=top-waterHalo&&y<bottom+waterHalo)wetBasins.push(pool);
      if(x>=left&&x<right&&y>=top&&y<bottom)sites.push({...pool});
    }
    // A finite groundwater seep emerges from a wet native rock face.
    // Canonical coordinates and stock allow existing ecology persistence
    // to remember a drained spring across chunk transitions, with no
    // artificial tank or painted water.
    if(generation>=15){
      const springPad=bedReserve?260:160,springHalo=bedReserve?225:60,sourceHalo=bedReserve?260:80;
      const springs=naturalPlan(seed,left-springPad,top-springPad,w+springPad*2,h+springPad*2).nodes;
      for(const n of springs){
        if(n.x+springHalo<left||n.x-springHalo>=right||n.y+springHalo<top||n.y-springHalo>=bottom)continue;
        const cl=eco.climate(seed,n.x,n.y);
        if(cl.moisture<.41||cl.geothermal>.55||naturalHash(seed,n.c,n.l,3251)>.75)continue;
        const get=sample(n.x-55,n.y-56,111,116);
        let source=null;
        const sign=naturalHash(seed,n.c,n.l,3253)<.5?-1:1;
        search:for(let k=0;k<=40;k+=4)for(const side of [sign,-sign]){
          const x=n.x+side*k;
          for(let y=n.y-42;y<=n.y+8;y++){
            if(get(x,y)!==0||get(x,y-1)<=0)continue;
            let clear=true;
            for(let d=0;d<14;d++)if(get(x,y+d)!==0){clear=false;break;}
            if(!clear||[...deepLakes,...wetBasins,...hotBasins,...chemicalBasins].some(q=>q.bed&&x>=q.leftBank-22&&x<=q.rightBank+22&&y+18>=((q.roof??q.f)-4)&&y<=q.f+q.depth+12))continue;
            source={x,y,f:y,id:x+','+y,kind:'water',spring:true,pool:false,stock:240+Math.floor(naturalHash(seed,n.c,n.l,3257)*145),buried:true,passive:true};
            break search;
          }
        }
        if(source&&source.x>=left-sourceHalo&&source.x<right+sourceHalo&&source.y>=top-sourceHalo&&source.y<bottom+sourceHalo)sites.push(source);
      }
    }
    const floraPaint=(x,y,m,tint=0)=>paint(x,y,m,128|tint);
    // Colonies follow damp cave surfaces, rather than decorating one
    // arbitrarily chosen point per cavern. One padded sample is shared by
    // all vegetation candidates, avoiding a separate terrain build per tuft.
    const tileW=60,tileH=58,plantPad=58,colonies=[];
    const lifePad=plantPad+(generation>=10?105:0);
    const plantPlan=naturalPlan(seed,left-lifePad,top-lifePad,w+lifePad*2,h+lifePad*2);
    const reserved=plantPlan.nodes
      .filter(n=>naturalHash(seed,n.c,n.l,1021)<=.36);
    for(let cy=Math.floor((top-plantPad)/tileH);cy<=Math.floor((bottom+plantPad)/tileH);cy++)
    for(let cx=Math.floor((left-plantPad)/tileW);cx<=Math.floor((right+plantPad)/tileW);cx++){
      const x=cx*tileW+24+Math.floor(naturalHash(seed,cx,cy,1861)*20),y=cy*tileH+32;
      if(x+(generation>=14?48:28)<left||x-(generation>=14?48:28)>=right||y+53<top||y-(generation>=14?38:29)>=bottom||y<120||generation<13&&x+28>=0&&x-28<1240)continue;
      const f=naturalSurface(seed,x),cl=eco.climate(seed,x,y);
      const waters=wetBasins.filter(b=>Math.abs(x-b.x)<=(generation>=13?b.extent+45:70)&&Math.abs(y-b.f)<=60);
      // The humidity of a real nearby water body sustains broader moss
      // colonies. This uses fully resolved global basin candidates, not
      // the list of currently resident fluid emitters.
      if(waters.length)cl.moisture=Math.max(cl.moisture,.72);
      if(y<f+22||cl.moisture<(generation>=13?.30:.40)||cl.temperature<.28||cl.geothermal>(generation>=13?.65:.72)||
         !allow({left:x-28,right:x+29,buried:y>f+35}))continue;
      if(y<f+52&&!clean(x,y,28))continue;
      if(generation<13&&reserved.some(n=>Math.abs(x-n.x)<50&&Math.abs(y-n.y-17)<51))continue;
      const lifeAt=(wx,wy)=>{
        const life=NaturalRegions.caveLife(wx,wy,naturalSurface(seed,wx),cl,plantPlan.entrances,waters.length>0);
        // Fictional shade-adapted cave moss/ferns and fungi: wet passages
        // are vegetated even without direct sunlight, not hot dry rock.
        if(generation>=13&&cl.moisture>=.36&&cl.geothermal<.54){
          life.green=life.green||life.depth<180||waters.length>0||cl.moisture>.62||(generation>=14&&cl.moisture>=.48&&life.depth<480);
          life.roots=life.roots||life.depth<180&&cl.organic>.22;
          life.fungi=Math.max(life.fungi,cl.moisture*.8);
        }
        return life;
      };
      if(generation>=10){const life=lifeAt(x,y);if(life.depth>126&&life.fungi<=0)continue;}
      colonies.push({x,y,cx,cy,cl,waters,lifeAt});
    }
    if(colonies.length){
      // Only the union bounding box of candidate footprints is sampled.
      const a=Math.min(...colonies.map(c=>c.x-(generation>=14?48:30))),b=Math.max(...colonies.map(c=>c.x+(generation>=14?49:31)));
      const t=Math.min(...colonies.map(c=>c.y-(generation>=14?50:30))),z=Math.max(...colonies.map(c=>c.y+76));
      const sw=b-a,sh=z-t,shared=contains(waterMask,a,t,sw,sh)?waterMask:contains(deepMask,a,t,sw,sh)?deepMask:null;
      const mask=shared?shared.mask:new Uint8Array(sw*sh);
      // Geometry is independent of the chosen strata. Rasterize the same
      // cave silhouette with a constant solid marker; resolve real geology
      // lazily only at the candidate attachment cells (never sand or ice).
      if(!shared)fillSilhouette(seed,a,t,sw,sh,mask);
      const get=(wx,wy)=>wx>=a&&wx<b&&wy>=t&&wy<z?
        shared?readMask(shared,wx,wy):mask[(wy-t)*sw+wx-a]:-1;
      const columns=new Array(sw);
      const nativeMaterial=(wx,wy)=>{
        if(get(wx,wy)!==2)return 0;
        const i=wx-a,col=columns[i]||(columns[i]=(generation>=10&&eco.depthStrataColumn?eco.depthStrataColumn:eco.biomeStrataColumn)(seed,wx,naturalSurface(seed,wx)));
        return col(wy);
      };
      const rootable=(wx,wy)=>{
        const m=nativeMaterial(wx,wy);return m===1||m===2||m===6||(generation>=10&&(m===12||m===15));
      };
      const surfaceHazards=[...surfaceVolcanoes,...chemicalBasins];
      for(const {x,y,cx,cy,cl,waters,lifeAt} of colonies){
        // All vegetation probes fit inside the sampled candidate rectangle.
        // Discard only strictly non-intersecting exclusion zones once, not
        // every cell. The ellipse multiplier is at most below sqrt(1.12);
        // rounded conservative radius 1.1 retains all actual hot cells.
        const l=x-(generation>=14?48:40),rr=x+(generation>=14?48:40),t=y-65,b=y+90;
        const deepLocal=deepLakes.filter(q=>q.rightBank+18>=l&&q.leftBank-18<=rr&&q.roof-10<=b&&q.f+q.depth+5>=t);
        const hotLocal=hotBasins.filter(q=>{
          const rx=(q.extent+28)*1.1,ry=(q.depth+28)*1.1;
          return (q.rightBank+12>=l&&q.leftBank-12<=rr&&q.f-25<=b&&q.f+q.depth+8>=t)||
                 (q.x+rx>=l&&q.x-rx<=rr&&q.f-3+ry>=t&&q.f-3-ry<=b);
        });
        const surfaceLocal=surfaceHazards.filter(q=>q.regionRight>=l&&q.regionLeft<=rr&&q.f+q.depth+35>=t);
        const dry=(wx,wy)=>!deepLocal.some(b=>wx>=b.leftBank-18&&wx<=b.rightBank+18&&wy>=b.roof-10&&wy<=b.f+b.depth+5)&&!waters.some(b=>wx>=b.leftBank&&wx<=b.rightBank&&wy>=b.f-1&&wy<=b.f+b.depth)&&!hotLocal.some(b=>volcanicAt(b,wx,wy))&&!surfaceLocal.some(b=>wx>=b.regionLeft&&wx<=b.regionRight&&wy<=b.f+b.depth+35);
        const open=(wx,wy)=>get(wx,wy)===0&&dry(wx,wy);
        // Preserve the pool volume for real fluid; new leaf or wood cells
        // may not replace its free waterline or dam the natural bottom.
        // Three possible roots across each humid patch; varying clearance
        // gives lengths from short tendrils to down-hanging leafy curtains.
        if(generation>=10||generation<9||y-naturalSurface(seed,x)<86)for(const d of [-16,0,16]){
          const u=x+d+Math.round((naturalHash(seed,cx,cy,1862+d)-.5)*4);
          const moisture=waters.length?cl.moisture:eco.climate(seed,u,y).moisture;
          if(moisture<.40||naturalHash(seed,cx,cy,1867+d)>.65+.32*moisture)continue;
          let roof=null;
          for(let v=y-25;v<=y+23;v++)if(open(u,v)&&rootable(u,v-1)&&get(u,v-2)>0){roof=v;break}
          if(roof===null)continue;
          const life=generation>=10?lifeAt(u,roof):null;
          if(life&&!life.green&&!life.roots)continue;
          const desired=life&&!life.green?7+Math.floor(11*naturalHash(seed,cx,cy,1869+d)):10+Math.floor(22*naturalHash(seed,cx,cy,1869+d));
          let clear=0;while(clear<desired+19&&open(u,roof+clear))clear++;
          const len=Math.min(desired,clear-19);
          if(len<6)continue;
          let px=u;
          const roots=life&&!life.green||naturalHash(seed,cx,cy,1891)>.72&&cl.organic>.44;
          for(let k=0;k<len;k++){
            const v=roof+k,nx=u+Math.round(2*Math.sin(k*.43+cx+d)*k/len);
            if(!open(nx,v)||!open(px,v))break;
            floraPaint(px,v,4);if(nx!==px)floraPaint(nx,v,4);
            if(roots&&k<len*.54&&open(nx+1,v))floraPaint(nx+1,v,4);
            if(roots&&k>0&&k%6===0&&open(nx-1,v))floraPaint(nx-1,v,4);
            for(const side of [-1,1])if((!life||life.green&&lifeAt(nx,v).green)&&(!roots||k>len*.72)&&k>0&&k%4!==0&&open(nx+side,v)){
              floraPaint(nx+side,v,5);
              if(k%5===2&&open(nx+side*2,v))floraPaint(nx+side*2,v,5);
            }
            px=nx;
          }
        }
        // Broad moss beds catch the actual, irregular floor rather than
        // stopping the entire bed when the centre is over a gap.
        const r=(generation>=14&&cl.moisture>=.45?38:21)+Math.floor(5*cl.moisture);
        if(generation>=10||generation<9||y-naturalSurface(seed,x)<86)for(let u=-r;u<=r;u++){
          const wx=x+u;
          for(let v=y+25;v>=y-25;v--){
            if(!open(wx,v)||!rootable(wx,v+1)||get(wx,v+2)<=0||
               (generation<14||cl.moisture<.45)&&naturalNoise(seed,wx,5,1871)<.14||generation>=10&&!lifeAt(wx,v).green)continue;
            if(generation>=14){
              NaturalCaveGarden.substrate(seed,wx,v+1,cl.moisture,cl.geothermal,waters.length>0,(gx,gy)=>{
                if(!dry(gx,gy))return false;
                const m=nativeMaterial(gx,gy);
                return m===1||m===2||m===12||m===14||m===15;
              },paint);
            }
            floraPaint(wx,v,5);
            if(Math.abs(u)<r*.95&&open(wx,v-1)&&naturalNoise(seed,wx,7,1873)>.20){
              floraPaint(wx,v-1,5);
              if(cl.moisture>.52&&open(wx,v-2)&&naturalNoise(seed,wx,7,1877)>.27){
                floraPaint(wx,v-2,5);
                if(cl.moisture>.71&&open(wx,v-3)&&open(wx,v-19)&&naturalNoise(seed,wx,10,1879)>.50)floraPaint(wx,v-3,5);
              }
            }
            // Small fern-like tufts are rooted to the cave floor and
            // made from the same passable, destructible organic cells.
            if(generation>=14)NaturalCaveGarden.floor(seed,wx,v,cl.moisture,cl.geothermal,waters.length>0,(gx,gy)=>gx>=x-48&&gx<=x+48&&gy>=y-50&&open(gx,gy),floraPaint);
            else if(generation>=13&&cl.moisture>=.48&&((wx%9)+9)%9===0&&naturalNoise(seed,wx,13,3191)>.30){
              const hh=3+Math.floor(5*naturalNoise(seed,wx,7,3193));
              let clear=true;
              for(let dy=0;dy<hh+15;dy++)if(!open(wx,v-dy)){clear=false;break;}
              if(clear)for(let k=1;k<=hh;k++){
                floraPaint(wx,v-k,4);
                for(const side of [-1,1]){
                  const dx=Math.min(4,1+Math.floor(k*.65));
                  if(open(wx+side*dx,v-k)&&open(wx+side,v-k+1)){
                    for(let j=1;j<=dx;j++)if(open(wx+side*j,v-k))floraPaint(wx+side*j,v-k,5,3);
                  }
                }
              }
            }
            break;
          }
        }
        // Moist, low-light pockets: stalk-and-cap fungi and shelf growth,
        // alongside moss. Validate entire small footprint and spare passage
        // height before painting; all cells have actual organic material.
        if((generation>=10||cl.organic>.36)&&cl.moisture>.53&&cl.geothermal<.58){
          for(const d of [-10,10]){
            const u=x+d+Math.round((naturalHash(seed,cx,cy,1893+d)-.5)*5);
            if(naturalHash(seed,cx,cy,1895+d)>.78)continue;
            let f=null;
            for(let v=y+22;v>=y-20;v--)if(open(u,v)&&rootable(u,v+1)&&get(u,v+2)>0){f=v;break}
            if(f===null)continue;
            const life=generation>=10?lifeAt(u,f):null;
            if(life&&naturalHash(seed,cx,cy,1901+d)>life.fungi)continue;
            const tint=life&&life.depth>65?12:5;
            const height=3+Math.floor(4*naturalHash(seed,cx,cy,1897+d)),radius=2+Math.floor(3*naturalHash(seed,cx,cy,1899+d));
            let safe=true;
            for(let dx=-radius;dx<=radius&&safe;dx++)for(let dy=0;dy<height+19;dy++)if(!open(u+dx,f-dy)){safe=false;break}
            if(!safe)continue;
            for(let k=0;k<height;k++)floraPaint(u,f-k,4);
            // Umbrella-shaped cap, narrower at the tip.
            for(let dx=-radius;dx<=radius;dx++){
              floraPaint(u+dx,f-height,5,tint);
              if(Math.abs(dx)<radius)floraPaint(u+dx,f-height-1,5,tint);
              if(Math.abs(dx)<radius*.5)floraPaint(u+dx,f-height-2,5,tint);
            }
          }
        }
        // Sideways moss patches hug cohesive cave walls. Require adequate
        // open width before adding at most two cells; it does not fill caves
        // with green solid or replace the hard substrate.
        if(generation>=10||generation<9||y-naturalSurface(seed,x)<86)for(const side of [-1,1])for(let v=y-17;v<=y+17;v++){
          for(let dx=0;dx<=24;dx++){
            const wx=x+side*dx;
            if(!open(wx,v)||!rootable(wx+side,v)||get(wx+2*side,v)<=0)continue;
            let clearWidth=0;while(clearWidth<12&&open(wx-side*clearWidth,v))clearWidth++;
            if(generation>=10&&!lifeAt(wx,v).green||clearWidth<12||naturalNoise(seed,v,5,1881+cx)>.94||naturalNoise(seed,v,12,1883+cy)<.24)break;
            floraPaint(wx,v,5);
            if(cl.moisture>.48&&open(wx-side,v)&&naturalNoise(seed,v,6,1887+cx)>.32)floraPaint(wx-side,v,5);
            break;
          }
        }
      }
    }
    if(generation>=9&&bottom>160){
      const pad=generation>=15?230:110,L=left-pad,T=top-pad,R=right+pad,B=bottom+pad;
      // Only native cells actually probed by the local accepted karst
      // candidates are sampled. Cache fixed global raster tiles, instead
      // of building a full second resident-height + halo during each load.
      const tileW=192,tileH=128,tiles=new Map();
      const read=(x,y)=>{
        if(x<L||x>=R||y<T||y>=B)return -1;
        const tx=Math.floor(x/tileW),ty=Math.floor(y/tileH),key=tx+','+ty;
        let a=tiles.get(key);if(!a){a=new Uint8Array(tileW*tileH);fillNaturalTerrain(seed,tx*tileW,ty*tileH,tileW,tileH,eco,a,tileW,0,generation>=13?generation:generation>=10?10:8);tiles.set(key,a);}
        return a[x-tx*tileW+(y-ty*tileH)*tileW];
      };
      const zone=x=>NaturalRegions.zone(seed,x,eco);
      const nearby=naturalPlan(seed,left-pad,top-pad,w+pad*2,h+pad*2).nodes;
      const details=detailPlan(seed,left-pad,top-pad,w+pad*2,h+pad*2).nodes;
      const plannerSites=nearby.filter(n=>naturalHash(seed,n.c,n.l,1021)<=.36).map(n=>{const x=n.x+Math.round((naturalHash(seed,n.c,n.l,1031)-.5)*16),f=n.y+17;return{x,f,id:x+','+f,kind:'resource'};});
      const hazards=[...new Map([...sites,...wetBasins,...hotBasins,...surfaceVolcanoes,...chemicalBasins,...plannerSites].map(s=>[s.id,s])).values()];
      NaturalKarst.apply({seed,left,top,w,h,eco,nodes:[...nearby,...details],read,paint:generation>=13?(x,y,m,t)=>{if(!deepLakes.some(b=>x>=b.leftBank-22&&x<=b.rightBank+22&&y>=b.roof-8&&y<=b.f+b.depth+5))paint(x,y,m,t)}:paint,sites:hazards,allow,zone,depthAware:generation>=10,richDripstone:generation>=15});
      if(generation>=15&&NaturalMine)NaturalMine.apply({seed,left,top,w,h,eco,nodes:nearby,read,paint,sites:hazards});
    }
    // The original spring is native air; later moss or formations must
    // not occupy its actual outlet/drip column (even passable flora blocks
    // gameWaterFree). Reopen only the previously validated air cells.
    for(const spring of sites)if(spring.spring)for(let y=spring.y;y<spring.y+14;y++)paint(spring.x,y,0);
    return sites;
  }
  // Apply broad climate/soil regions and real forest & wetland communities
  // to the new generation only. Save deltas of the old generations keep the
  // exact prior terrain. Every decision uses absolute coordinates.
  function regionalLandscape(seed,left,top,w,h,eco,paint,biomes,allow,expanded=false,generation=9){
    if(top>195||top+h<10)return;
    const pad=150,L=left-pad,T=58,W=w+2*pad,H=156,base=new Uint8Array(W*H);
    fillNaturalTerrain(seed,L,T,W,H,eco,base,W,0,9);
    const readNative=(x,y)=>x<L||x>=L+W||y>=T+H?-1:y<T?0:base[x-L+(y-T)*W];
    const maps=new Map(),zones=new Map(),cols=new Map();
    const zone=x=>{if(!zones.has(x))zones.set(x,NaturalRegions.zone(seed,x,eco));return zones.get(x)};
    // Preserve the pre-existing roads, authored facilities, cave entrances,
    // crater/flow footprints and water basins. Fade landform relief into
    // protected areas rather than leaving vertical chunk boundaries.
    const blocked=[],seepPlantExclusions=[],reliefOnly=[];
    for(const b of biomes){
      if(b.crater||b.naturalSeep){
        const shade=b.kind==='acid'?18:4;
        const range=[b.regionLeft-shade,b.regionRight+shade+1];blocked.push(range);
        if(generation>=12&&b.naturalSeep){
          reliefOnly.push(range);
          // Keep the actual pooled fluid and altered substrate bare, but
          // allow neighboring natural ground to support rooted vegetation.
          // On the outer bank a small, deterministic transition replaces
          // the previous additional 18-cell blanket ban.
          const core=Math.floor((b.leftBank-b.regionLeft)*.55)+3;
          seepPlantExclusions.push([b.leftBank-core,b.rightBank+core+1]);
        }
      }
      else if(b.pool&&!b.buried&&b.kind==='water'){const q=NaturalWetlands.shoreBounds(b);blocked.push([q.left,q.right]);}
    }
    for(let c=Math.floor((L-160)/caveCell);c<=Math.floor((L+W+160)/caveCell);c++){
      const gate=caveEntrance(seed,c);if(gate)blocked.push([gate.x-38,gate.x+39]);
      if(c>=0&&c<5||naturalHash(seed,c,0,1117)>.46)continue;
      const sx=c*caveCell+42+Math.floor(naturalHash(seed,c,0,1123)*(caveCell-84));
      if(sx>=0&&sx<1240||gate&&Math.abs(sx-gate.x)<40)continue;
      const z=NaturalRegions.zone(seed,sx,eco).name;
      if((z==='forest'||z==='grassland')&&naturalHash(seed,c,0,1129)<.12)blocked.push([sx-14,sx+31]);
    }
    blocked.push([0,1240]);
    const distance=x=>{let d=Infinity;for(const [l,r] of blocked){d=Math.min(d,x<l?l-x:x>=r?x-r+1:0);}return d;};
    const roadOK=(x,r=0)=>allow({left:x-r,right:x+r+1,buried:false});
    const col=x=>{if(!cols.has(x))cols.set(x,NaturalRegions.column(seed,x,eco));return cols.get(x);};
    const record=x=>{
      if(maps.has(x))return maps.get(x);
      const raw=naturalSurface(seed,x),dist=distance(x),eligible=Boolean(dist&&roadOK(x)&&readNative(x,raw)>0);
      let actual=raw;
      if(eligible){
        const roadFade=roadOK(x,32)?1:roadOK(x,20)?.65:roadOK(x,10)?.3:0;
        const delta=Math.round(NaturalRegions.heightDelta(seed,x,raw,eco)*Math.min(1,dist/32)*roadFade);
        const wanted=raw+delta;
        if(wanted<=raw||readNative(x,wanted)>0)actual=wanted;
      }
      const value={raw,actual,eligible,profile:eligible?col(x):null};maps.set(x,value);return value;
    };
    const surface=x=>record(x).actual;
    const regionalSolid=(x,y,rec=record(x))=>{
      const {raw,actual,eligible,profile}=rec,native=readNative(x,y);
      if(!eligible)return native;
      if(y<actual)return 0;
      if(y>=actual+55||y>=raw&&native<=0)return native;
      return profile(y-actual,y<raw?undefined:native);
    };
    for(let x=left;x<left+w;x++){
      const rec=record(x),{raw,actual,eligible}=rec;
      if(!eligible)continue;
      for(let y=Math.max(top,Math.min(raw,actual));y<Math.min(top+h,Math.max(raw,actual)+55);y++){
        const m=regionalSolid(x,y,rec);if(m>=0&&m!==readNative(x,y))paint(x,y,m);
      }
    }
    // Existing lake shoreline transfers smoothly from bare gravel to
    // saturated mud/humus and actual rooted wetland plant communities.
    const shoreAllow=p=>allow(p)&&!(p.right>0&&p.left<1240)&&!biomes.some(b=>(b.crater||b.naturalSeep)&&p.left<=b.regionRight&&p.right>b.regionLeft);
    NaturalWetlands.apply({seed,left,top,w,h,sites:biomes,surface,zone,allow:shoreAllow,paint,get:readNative,expanded});
    const plantBlocked=generation>=12?blocked.filter(range=>!reliefOnly.includes(range)).concat(seepPlantExclusions):blocked;
    const forestAllow=p=>allow(p)&&!(p.right>0&&p.left<1240)&&!plantBlocked.some(([l,r])=>p.left<r&&p.right>l);
    NaturalForest.apply({seed,left,top,w,h,eco,surface,zone,allow:forestAllow,paint,read:regionalSolid,expanded});
  }
  function landscapeNatural(seed,left,top,width,h,eco,write,home,generation=2,allowVegetation=()=>true){
    if(home)return landscape(seed,left,top,width,h,eco,write,home,generation);
    const right=left+width,bottom=top+h,sites=[];
    const paint=(x,y,m,tint=0)=>{if(x>=left&&x<right&&y>=top&&y<bottom)write(x,y,m,tint)};
    function site(x,f,ruin){
      if(x+44<left||x-20>=right||f+10<top||f-28>=bottom)return;
      const y=f-(ruin?6:0),rawKind=eco.resource(seed,x,f),kind=generation>=7&&rawKind==='ice'&&(f-naturalSurface(seed,x)>80||eco.climate(seed,x,f).geothermal>.60)?'water':rawKind,mat=ruin?6:2,id=x+','+f;
      for(let dx=-6;dx<=6;dx++)for(let dy=0;dy<=7;dy++){
        const shell=Math.abs(dx)===6||dy===7||ruin&&dy===0;
        paint(x+dx,y+dy,shell?mat:kind==='ice'&&dy>=3?11:0);
      }
      if(ruin){
        for(let dx=7;dx<=25;dx++)paint(x+dx,y+5,6);
        for(let dy=2;dy<=7;dy++)paint(x+25,y+dy,6);
        for(let dx=-9;dx<=27;dx++)paint(x+dx,y+8,2);
        for(let dy=0;dy<7;dy++)paint(x-8,y+dy,4);
        for(let dx=-8;dx<=-3;dx++)paint(x+dx,y-1,6);
      }
      sites.push({x,y,f,id,kind,ruin,buried:f>naturalSurface(seed,x)+8});
    }
    const plan=naturalPlan(seed,left,top,width,h);
    for(const n of plan.nodes){
      if(naturalHash(seed,n.c,n.l,1021)>.36)continue;
      const x=n.x+Math.round((naturalHash(seed,n.c,n.l,1031)-.5)*16),f=n.y+17;
      const ruin=naturalHash(seed,n.c,n.l,1033)<.42;
      if(generation>=10||generation>=9&&!ruin)sites.push({x,y:f-17,f,id:x+','+f,kind:'cave',enemyKind:'guard',enemyOnly:true,buried:true});
      else site(x,f,ruin);
    }
    const surfaceSites=[];
    if(top<160&&bottom>60){
      for(let c=Math.floor((left-64)/caveCell);c<=Math.floor((right+64)/caveCell);c++){
        if(c>=0&&c<5||naturalHash(seed,c,0,1117)>.46)continue;
        let x=c*caveCell+42+Math.floor(naturalHash(seed,c,0,1123)*(caveCell-84));
        if(x>=0&&x<1240)continue;
        const gate=caveEntrance(seed,c);if(gate&&Math.abs(x-gate.x)<40)continue;
        const f=naturalSurface(seed,x);surfaceSites.push(x);
        const z=generation>=9?NaturalRegions.zone(seed,x,eco).name:null;
        const ruin=generation>=9?(z==='forest'||z==='grassland')&&naturalHash(seed,c,0,1129)<.12:naturalHash(seed,c,0,1129)<.38;
        if(generation>=10||generation>=9&&!ruin)sites.push({x,y:f-17,f,id:x+','+f,kind:'field',enemyKind:'scout',enemyOnly:true,buried:false});
        else site(x,f,ruin);
      }
      if(generation<3)for(let k=Math.floor((left-12)/24);k<=Math.floor((right+12)/24);k++){
        if(naturalHash(seed,k,0,1213)>.58)continue;
        const x=k*24+Math.floor(naturalHash(seed,k,0,1217)*21);
        if(x>=0&&x<1240)continue;
        const gate=caveEntrance(seed,Math.floor(x/caveCell));
        if(gate&&Math.abs(x-gate.x)<26||surfaceSites.some(s=>Math.abs(x-s)<41))continue;
        const f=naturalSurface(seed,x),type=eco.vegetation(seed,x,f);
        if(type==='none')continue;
        const hh=type==='tree'?7+Math.floor(naturalHash(seed,k,0,1223)*8):type==='shrub'?2+Math.floor(naturalHash(seed,k,0,1229)*4):1;
        for(let y=1;y<=hh;y++)paint(x,f-y,y===hh?5:4);
        if(hh>1){const r=type==='tree'?3:2;for(let dx=-r;dx<=r;dx++)for(let dy=-2;dy<=1;dy++)if(dx&&dx*dx+dy*dy<=r*r)paint(x+dx,f-hh+dy,5);}
      }
    }
    const biomes=generation>=7?naturalBiomes(seed,left,top,width,h,eco,paint,allowVegetation,generation):[];
    const plantFilter=generation>=7?p=>allowVegetation(p)&&!biomes.some(b=>b.crater?p.left<=b.regionRight&&p.right>=b.regionLeft:b.kind==='water'&&!b.buried&&p.left<b.x+b.extent&&p.right>b.x-b.extent):allowVegetation;
    if(generation>=9)regionalLandscape(seed,left,top,width,h,eco,paint,biomes,allowVegetation,generation>=10,generation);
    else if(generation>=3)naturalVegetation(seed,left,top,width,h,eco,paint,plantFilter,generation);
    sites.push(...biomes.filter(b=>generation>=8&&b.crater?b.regionRight>=left&&b.regionLeft<right&&b.f+b.depth>=top-60&&Math.min(b.rimLeftY,b.rimRightY)<bottom+60:generation>=8&&b.volcanic?b.x+b.heatRadius>=left&&b.x-b.heatRadius<right&&b.f+b.heatRadius>=top&&b.f-b.heatRadius<bottom:generation>=8&&(b.large||b.marsh)?b.rightBank>=left&&b.leftBank<right&&b.f+b.depth>=top&&b.f<bottom:b.x>=left&&b.x<right&&b.f>=top&&b.f<bottom));
    sites.sort((a,b)=>a.x-b.x||a.f-b.f);return sites;
  }

  return Object.freeze({material,surface,landscape,fillTerrain,naturalSurface,naturalPlan,detailPlan,fillNaturalTerrain,landscapeNatural,waterPoolPoints});

});
