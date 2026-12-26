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
  return Object.freeze({material,surface,landscape});

});
