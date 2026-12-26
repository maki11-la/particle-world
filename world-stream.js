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
  function landscape(seed, left, top, width, height, eco, write, home) {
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
      for(let x=68;x<1200;x+=43){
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
  function fillNaturalTerrain(seed,left,top,width,h,eco,out,stride,offset){
    const right=left+width,bottom=top+h;
    for(let x=0;x<width;x++){
      const wx=left+x,f=naturalSurface(seed,wx),column=eco.strataColumn(seed,wx,f);
      for(let y=0,i=offset+x;y<h;y++,i+=stride){const wy=top+y;out[i]=wy>=f?column(wy):0;}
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
  function landscapeNatural(seed,left,top,width,h,eco,write,home){
    if(home)return landscape(seed,left,top,width,h,eco,write,home);
    const right=left+width,bottom=top+h,sites=[];
    const paint=(x,y,m)=>{if(x>=left&&x<right&&y>=top&&y<bottom)write(x,y,m)};
    function site(x,f,ruin){
      if(x+44<left||x-20>=right||f+10<top||f-28>=bottom)return;
      const y=f-(ruin?6:0),kind=eco.resource(seed,x,f),mat=ruin?6:2,id=x+','+f;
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
      site(x,f,naturalHash(seed,n.c,n.l,1033)<.42);
    }
    const surfaceSites=[];
    if(top<160&&bottom>60){
      for(let c=Math.floor((left-64)/caveCell);c<=Math.floor((right+64)/caveCell);c++){
        if(c>=0&&c<5||naturalHash(seed,c,0,1117)>.46)continue;
        let x=c*caveCell+42+Math.floor(naturalHash(seed,c,0,1123)*(caveCell-84));
        if(x>=0&&x<1240)continue;
        const gate=caveEntrance(seed,c);if(gate&&Math.abs(x-gate.x)<40)continue;
        const f=naturalSurface(seed,x);surfaceSites.push(x);site(x,f,naturalHash(seed,c,0,1129)<.38);
      }
      for(let k=Math.floor((left-12)/24);k<=Math.floor((right+12)/24);k++){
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
    sites.sort((a,b)=>a.x-b.x||a.f-b.f);return sites;
  }

  return Object.freeze({material,surface,landscape,fillTerrain,naturalSurface,naturalPlan,detailPlan,fillNaturalTerrain,landscapeNatural});

});
