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
  function fillNaturalTerrain(seed,left,top,width,h,eco,out,stride,offset,generation=2){
    const right=left+width,bottom=top+h;
    for(let x=0;x<width;x++){
      const wx=left+x,f=naturalSurface(seed,wx),column=(generation===7?eco.biomeStrataColumn:generation===4?eco.urbanStrataColumn:generation>=3?eco.naturalStrataColumn:eco.strataColumn)(seed,wx,f);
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
    for(let k=Math.floor((left-halo)/17);k<=Math.floor((right+halo)/17);k++){
      const x=k*17+8+Math.floor((naturalHash(seed,k,0,1721)-.5)*6),f=naturalSurface(seed,x),c=eco.climate(seed,x,f);
      if(c.temperature<.30||c.moisture<.24||naturalHash(seed,k,0,1723)>.42+.4*c.moisture)continue;
      const type=c.organic>.40&&c.moisture>.34&&naturalHash(seed,k,0,1727)<.42?'shrub':'grass';
      if(!protectedSite(x,type==='shrub'?9:4))understory.push({x,f,k,type});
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
      const {x,f,type}=p,r=type==='tree'?6:type==='shrub'?3:1,depth=type==='tree'?9:type==='shrub'?4:2;
      // A mature tree requires humus/cohesive soil and a nearly stable
      // rooting ledge. Dry sand can host grass and scrub, while bare
      // rock, frozen caps and cave roofs with holes have no established tree.
      for(let dx=-r;dx<=r;dx++){
        const y=naturalSurface(seed,x+dx);
        if(Math.abs(y-f)>(type==='tree'?3:2))return false;
        for(let d=0;d<depth;d++){
          const m=get(x+dx,y+d);
          if(!m||m===11||d<2&&(type==='tree'?m!==1:m!==1&&m!==3))return false;
        }
      }
      return true;
    }
    const trees=mature.filter(suitable);
    function shape(p){
      const {x,f,k,type}=p,rand=s=>naturalHash(seed,k,0,s),r=type==='tree'?25:type==='shrub'?9:4,a=x-r,b=x+r+1,t=f-(type==='tree'?120:type==='shrub'?15:6),z=f+(type==='tree'?10:type==='shrub'?4:1),w=b-a;
      const grid=new Uint8Array(w*(z-t));
      function put(wx,wy,m){
        if(wx<a||wx>=b||wy<t||wy>=z)return;
        const raw=get(wx,wy);
        // Only actual connected soil can become root wood; crown or grass
        // never overwrites a natural solid. Roots may not bridge empty caves.
        if(raw&&(m!==4||(raw!==1&&raw!==3)||wy<f-3))return;
        if(!raw&&wy>=f+2)return;
        grid[(wy-t)*w+wx-a]=m;
      }
      function blob(cx,cy,rx,ry,s){
        for(let dy=-ry;dy<=ry;dy++){
          const contour=rx*Math.sqrt(Math.max(0,1-dy*dy/(ry*ry)));
          const lw=Math.floor(contour*(.82+.21*naturalHash(seed,k,dy,s)));
          const rw=Math.floor(contour*(.82+.21*naturalHash(seed,k,dy,s^127)));
          for(let dx=-lw;dx<=rw;dx++)put(cx+dx,cy+dy,5);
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
        const m=grid[(yy-t)*w+xx-a];if(m)write(xx,yy,m);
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
  function naturalBiomes(seed,left,top,w,h,eco,paint,allow){
    const right=left+w,bottom=top+h,sites=[];
    const clean=(x,y,r)=>{
      if(x+r>=0&&x-r<1240||!allow({left:x-r,right:x+r+1,buried:y>naturalSurface(seed,x)+35}))return false;
      for(let k=Math.floor((x-r)/caveCell)-1;k<=Math.floor((x+r)/caveCell)+1;k++){
        const gate=caveEntrance(seed,k);
        if(gate&&Math.abs(x-gate.x)<r+30)return false;
      }
      return true;
    };
    const sample=(x,y,w,h)=>{
      const a=new Uint8Array(w*h);
      fillNaturalTerrain(seed,x,y,w,h,eco,a,w,0,7);
      return (u,v)=>u>=x&&u<x+w&&v>=y&&v<y+h?a[(v-y)*w+u-x]:-1;
    };
    // Surface water occupies an uneven depression following the natural bank
    // profile, never a floating rectangle or an artificial tank.
    if(top<160&&bottom>-40)for(let c=Math.floor((left-140)/caveCell);c<=Math.floor((right+140)/caveCell);c++){
      if(c>=0&&c<5||naturalHash(seed,c,0,1117)<=.46||naturalHash(seed,c,0,1801)>.72)continue;
      let x=c*caveCell+55+Math.floor(naturalHash(seed,c,0,1803)*(caveCell-110)),r=32+Math.floor(naturalHash(seed,c,0,1807)*13);
      const f=naturalSurface(seed,x),cl=eco.climate(seed,x,f);
      if(cl.moisture<.40||cl.temperature<.32||!clean(x,f,r+6))continue;
      let lip=Math.max(naturalSurface(seed,x-r),naturalSurface(seed,x+r),f)+1;
      const get=sample(x-r-2,lip-22,2*r+5,63),bed=[];
      let valid=true;
      const shift=Math.round((naturalHash(seed,c,0,1817)-.5)*14);
      for(let u=-r;u<=r;u++){
        const t=u<shift?(shift-u)/(r+shift):(u-shift)/(r-shift),edge=Math.max(0,(t-.10)/.90);
        const depth=Math.round((27+4*cl.moisture)*Math.pow(Math.max(0,1-edge),1.70)*(.94+.12*naturalNoise(seed,x+u,11,1811)));
        const y=Math.max(lip+depth,naturalSurface(seed,x+u));
        // Require intact native bed and banks; never fill over a cave opening.
        if(y>lip+34||get(x+u,y)<=0||get(x+u,y+1)<=0||get(x+u,y+2)<=0){valid=false;break}
        bed.push(y);
      }
      if(!valid)continue;
      for(let u=-r;u<=r;u++){
        for(let v=naturalSurface(seed,x+u);v<bed[u+r];v++)paint(x+u,v,0);
        if(Math.abs(u)<r-2&&bed[u+r]>lip+2)paint(x+u,bed[u+r],3);
      }
      sites.push({x,y:lip-1,f:lip,id:x+','+lip,kind:'water',pool:true,stock:384,span:r-4,extent:r+5,depth:Math.max(...bed)-lip,passive:true});
    }
    // Lava gathers only in hot underground chambers with a verified
    // enclosed natural floor. A pool is an existing cavity, not a stone box.
    for(const n of naturalPlan(seed,left,top,w,h).nodes){
      if(n.l===0||n.rx<25||n.x+40<left||n.x-40>=right||n.y+60<top||n.y-35>=bottom||
         eco.climate(seed,n.x,n.y).geothermal<.50||naturalHash(seed,n.c,n.l,1851)>.85||!clean(n.x,n.y,35))continue;
      // Existing ruin/resource sites own their chamber.
      if(naturalHash(seed,n.c,n.l,1021)<=.36)continue;
      const r=24,get=sample(n.x-r-2,n.y-8,2*r+5,65);
      let best=null;
      for(let y=n.y+11;y<=n.y+40;y++){
        let a=n.x,b=n.x;
        if(get(a,y)!==0)continue;
        while(a>n.x-r&&get(a-1,y)===0)a--;
        while(b<n.x+r&&get(b+1,y)===0)b++;
        if(a===n.x-r||b===n.x+r||b-a<12||b-a>42)continue;
        let capacity=0,ok=true;
        for(let x=a;x<=b&&ok;x++){
          let f=y;
          while(f<y+12&&get(x,f)===0)f++;
          if(f===y+12||get(x,f)<=0||get(x,f+1)<=0){ok=false;break}
          if((x===a&&Array.from({length:f-y},(_,i)=>get(x-1,y+i)).some(m=>m<=0))||(x===b&&Array.from({length:f-y},(_,i)=>get(x+1,y+i)).some(m=>m<=0))){ok=false;break}
          capacity+=f-y;
        }
        // The existing native collision grid must enclose both banks.
        if(ok&&capacity>=48&&capacity<=170&&(!best||capacity>best.capacity))best={a,b,y,capacity};
      }
      if(!best)continue;
      const x=Math.floor((best.a+best.b)/2),y=best.y;
      if(eco.climate(seed,x,y).geothermal<.60)continue;
      if(x>=left&&x<right&&y>=top&&y<bottom)
        sites.push({x,y:y-1,f:y,id:x+','+y,kind:'lava',pool:true,stock:Math.min(72,Math.ceil(best.capacity*.65)),span:Math.max(2,Math.floor((best.b-best.a)/2)-2),passive:true,buried:true});
    }
    // Colonies follow damp cave surfaces, rather than decorating one
    // arbitrarily chosen point per cavern. One padded sample is shared by
    // all vegetation candidates, avoiding a separate terrain build per tuft.
    const tileW=68,tileH=64,plantPad=58,colonies=[];
    const reserved=naturalPlan(seed,left-plantPad,top-plantPad,w+plantPad*2,h+plantPad*2).nodes
      .filter(n=>naturalHash(seed,n.c,n.l,1021)<=.36);
    for(let cy=Math.floor((top-plantPad)/tileH);cy<=Math.floor((bottom+plantPad)/tileH);cy++)
    for(let cx=Math.floor((left-plantPad)/tileW);cx<=Math.floor((right+plantPad)/tileW);cx++){
      const x=cx*tileW+24+Math.floor(naturalHash(seed,cx,cy,1861)*20),y=cy*tileH+32;
      if(x+28<left||x-28>=right||y+53<top||y-29>=bottom||y<120||x+28>=0&&x-28<1240)continue;
      const f=naturalSurface(seed,x),cl=eco.climate(seed,x,y);
      if(y<f+22||cl.moisture<.40||cl.temperature<.28||cl.geothermal>.72||
         !allow({left:x-28,right:x+29,buried:y>f+35}))continue;
      if(y<f+52&&!clean(x,y,28))continue;
      if(reserved.some(n=>Math.abs(x-n.x)<50&&Math.abs(y-n.y-17)<51))continue;
      colonies.push({x,y,cx,cy,cl});
    }
    if(colonies.length){
      // Only the union bounding box of candidate footprints is sampled.
      const a=Math.min(...colonies.map(c=>c.x-30)),b=Math.max(...colonies.map(c=>c.x+31));
      const t=Math.min(...colonies.map(c=>c.y-30)),z=Math.max(...colonies.map(c=>c.y+76));
      const sw=b-a,sh=z-t,mask=new Uint8Array(sw*sh);
      // Geometry is independent of the chosen strata. Rasterize the same
      // cave silhouette with a constant solid marker; resolve real geology
      // lazily only at the candidate attachment cells (never sand or ice).
      fillNaturalTerrain(seed,a,t,sw,sh,{biomeStrataColumn:()=>()=>2},mask,sw,0,7);
      const get=(wx,wy)=>wx>=a&&wx<b&&wy>=t&&wy<z?mask[(wy-t)*sw+wx-a]:-1;
      const columns=new Array(sw);
      const rootable=(wx,wy)=>{
        if(get(wx,wy)!==2)return false;
        const i=wx-a,col=columns[i]||(columns[i]=eco.biomeStrataColumn(seed,wx,naturalSurface(seed,wx)));
        const m=col(wy);return m===1||m===2||m===6;
      };
      for(const {x,y,cx,cy,cl} of colonies){
        // Three possible roots across each humid patch; varying clearance
        // gives lengths from short tendrils to down-hanging leafy curtains.
        for(const d of [-16,0,16]){
          const u=x+d+Math.round((naturalHash(seed,cx,cy,1862+d)-.5)*4);
          const moisture=eco.climate(seed,u,y).moisture;
          if(moisture<.40||naturalHash(seed,cx,cy,1867+d)>.65+.32*moisture)continue;
          let roof=null;
          for(let v=y-25;v<=y+23;v++)if(get(u,v)===0&&rootable(u,v-1)&&get(u,v-2)>0){roof=v;break}
          if(roof===null)continue;
          const desired=10+Math.floor(22*naturalHash(seed,cx,cy,1869+d));
          let clear=0;while(clear<desired+19&&get(u,roof+clear)===0)clear++;
          const len=Math.min(desired,clear-19);
          if(len<6)continue;
          let px=u;
          for(let k=0;k<len;k++){
            const v=roof+k,nx=u+Math.round(2*Math.sin(k*.43+cx+d)*k/len);
            if(get(nx,v)!==0||get(px,v)!==0)break;
            paint(px,v,4);if(nx!==px)paint(nx,v,4);
            for(const side of [-1,1])if(k>0&&k%4!==0&&get(nx+side,v)===0){
              paint(nx+side,v,5);
              if(k%5===2&&get(nx+side*2,v)===0)paint(nx+side*2,v,5);
            }
            px=nx;
          }
        }
        // Broad moss beds catch the actual, irregular floor rather than
        // stopping the entire bed when the centre is over a gap.
        const r=18+Math.floor(7*cl.moisture);
        for(let u=-r;u<=r;u++){
          const wx=x+u;
          for(let v=y+25;v>=y-25;v--){
            if(get(wx,v)!==0||!rootable(wx,v+1)||get(wx,v+2)<=0||
               naturalNoise(seed,wx,5,1871)<.14)continue;
            paint(wx,v,5);
            if(Math.abs(u)<r*.95&&get(wx,v-1)===0&&naturalNoise(seed,wx,7,1873)>.20){
              paint(wx,v-1,5);
              if(cl.moisture>.58&&get(wx,v-2)===0&&naturalNoise(seed,wx,7,1877)>.38)paint(wx,v-2,5);
            }
            break;
          }
        }
        // Sideways moss patches hug cohesive cave walls. Require adequate
        // open width before adding at most two cells; it does not fill caves
        // with green solid or replace the hard substrate.
        for(const side of [-1,1])for(let v=y-17;v<=y+17;v++){
          for(let dx=0;dx<=24;dx++){
            const wx=x+side*dx;
            if(get(wx,v)!==0||!rootable(wx+side,v)||get(wx+2*side,v)<=0)continue;
            let open=0;while(open<12&&get(wx-side*open,v)===0)open++;
            if(open<12||naturalNoise(seed,v,5,1881+cx)>.91||naturalNoise(seed,v,12,1883+cy)<.36)break;
            paint(wx,v,5);
            if(cl.moisture>.57&&naturalNoise(seed,v,6,1887+cx)>.49)paint(wx-side,v,5);
            break;
          }
        }
      }
    }
    return sites;
  }
  function landscapeNatural(seed,left,top,width,h,eco,write,home,generation=2,allowVegetation=()=>true){
    if(home)return landscape(seed,left,top,width,h,eco,write,home,generation);
    const right=left+width,bottom=top+h,sites=[];
    const paint=(x,y,m)=>{if(x>=left&&x<right&&y>=top&&y<bottom)write(x,y,m)};
    function site(x,f,ruin){
      if(x+44<left||x-20>=right||f+10<top||f-28>=bottom)return;
      const y=f-(ruin?6:0),rawKind=eco.resource(seed,x,f),kind=generation===7&&rawKind==='ice'&&(f-naturalSurface(seed,x)>80||eco.climate(seed,x,f).geothermal>.60)?'water':rawKind,mat=ruin?6:2,id=x+','+f;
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
    const biomes=generation===7?naturalBiomes(seed,left,top,width,h,eco,paint,allowVegetation):[];
    const plantFilter=generation===7?p=>allowVegetation(p)&&!biomes.some(b=>b.kind==='water'&&p.left<b.x+b.extent&&p.right>b.x-b.extent):allowVegetation;
    if(generation>=3)naturalVegetation(seed,left,top,width,h,eco,paint,plantFilter,generation);
    sites.push(...biomes.filter(b=>b.x>=left&&b.x<right&&b.f>=top&&b.f<bottom));
    sites.sort((a,b)=>a.x-b.x||a.f-b.f);return sites;
  }

  return Object.freeze({material,surface,landscape,fillTerrain,naturalSurface,naturalPlan,detailPlan,fillNaturalTerrain,landscapeNatural});

});
