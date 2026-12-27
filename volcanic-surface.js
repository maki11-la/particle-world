/* Volcanic lake surface skin: a bounded game-scale cooling/shear proxy.
 *
 * USGS, Kīlauea summit lake observations (2016): dark crust on the liquid
 * surface drifts, pulls apart and is replaced where molten lava upwells.
 * https://pubs.usgs.gov/publication/sir20185008
 * https://www.usgs.gov/news/photo-and-video-chronology-kilauea-november-26-2016
 * Smithsonian GVP, Erta Ale, May 2022: active lakes with moving surface
 * crust separated by incandescent margins and a lower stand in a pit crater.
 * https://volcano.si.edu/showreport.cfm?doi=10.5479%2Fsi.GVP.BGVN202205-221080
 *
 * This is a visual/material-state approximation, not a second fluid or
 * solidification solver. Skin travels on the actual lava drop; no extra
 * liquid, disconnected cracks, rigid bodies or new terrain are generated.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.VolcanicSurface = api;
})(globalThis, function () {
  'use strict';

  const clamp = n => Math.max(0, Math.min(1, Number.isFinite(n) ? n : 0));
  const free = () => false;
  const cellSize = 2;
  const live = (p,lava) => p && p.m === lava && !p.spent &&
    Number.isFinite(p.x) && Number.isFinite(p.y);
  const v = n => Number.isFinite(n) ? n : 0;

  // Inspect actual local neighbours, rather than a global surface height:
  // this distinguishes pools which happen to lie above one another and
  // handles an overhanging wall, a spill, or a separated spatter droplet.
  function classify(drops,lava,solidAt,visit) {
    const bins = new Map(), pts = [];
    for (const p of drops) if (live(p,lava)) {
      pts.push(p);
      const bx=Math.floor(p.x/cellSize),by=Math.floor(p.y/cellSize);
      let row=bins.get(by);if(!row)bins.set(by,row=new Map());
      const bucket=row.get(bx);
      if(bucket)bucket.push(p);
      else row.set(bx,[p]);
    }
    for(const p of pts){
      let covered=false,under=false,left=0,right=0,shear=0;
      const px=Math.floor(p.x/cellSize),py=Math.floor(p.y/cellSize);
      neighbours: for(let by=py-1;by<=py+1;by++){
       const row=bins.get(by);if(!row)continue;
       for(let bx=px-1;bx<=px+1;bx++){
        const bucket=row.get(bx);if(!bucket)continue;
        for(const q of bucket){
          if(q===p)continue;
          const dx=q.x-p.x,dy=q.y-p.y,ax=Math.abs(dx);
          // The direct top / bottom neighbourhood is ~one particle spacing.
          if(ax<1.12&&dy<-.38&&dy>-2.05){
            // Any overlying real parcel makes this cell non-exposed and
            // its target skin exactly zero; no lateral/shear work matters.
            covered=true;break neighbours;
          }
          if(ax<1.12&&dy>.38&&dy<2.05)under=true;
          if(ax<.35||ax>1.9||Math.abs(dy)>.40+.40*ax)continue;
          const strength=clamp((1.9-ax)/.85);
          if(dx<0)left=Math.max(left,strength);
          else right=Math.max(right,strength);
          const dvx=v(q.vx)-v(p.vx),dvy=v(q.vy)-v(p.vy);
          // Extensional and tangential velocity differences split / shear
          // the cool surface; common translation alone does not fracture it.
          shear=Math.max(shear,Math.max(0,Math.sign(dx)*dvx)+Math.abs(dvy)*.65);
        }
       }
      }
      const roof=!covered&&solidAt(Math.floor(p.x),Math.floor(p.y-.75));
      const exposed=!covered&&!roof;
      // Well-supported, closely spaced neighbouring surface drops can cool
      // as a connected skin. The moving edges and isolated droplets remain hot.
      const lateral=Math.min(left,right);
      const speed=Math.abs(v(p.vy)); // rising spatter/sinking material stays hot
      const instability=clamp(Math.max(shear/.30,speed/.42));
      const capacity=exposed&&under?(.16+.82*lateral)*(1-instability):0;
      visit(p,exposed,clamp(capacity));
    }
  }

  // Initialise only missing (new) state, so restoring a saved crust never
  // silently resets the actual fluid material state.
  function init(drops,lava=9,solidAt=free) {
    classify(drops,lava,solidAt,(p,exposed,target)=>{
      p.skin=Number.isFinite(p.skin)?clamp(p.skin):target;
    });
    return drops;
  }

  // thermal cadence (the game calls this once per its normal heat update).
  // Slow cooling, faster remelting in the liquid, and fast tearing under strain.
  function step(drops,lava=9,solidAt=free) {
    classify(drops,lava,solidAt,(p,exposed,target)=>{
      const skin=clamp(p.skin);
      const rate=target>skin?.20:exposed?.74:.48;
      p.skin=clamp(skin+(target-skin)*rate);
      if(p.skin<.005)p.skin=0;
    });
    return drops;
  }

  // Map the top actual drop to a pixel column in the current camera window.
  // y is the drop centre (not a generated waterline); Infinity means EMPTY.
  // Restrict vertical bounds if drawing independent components in one column.
  // Renderer must clip to its actual lava density field and terrain.
  function surfaceColumns(drops,left,width,lava=9,minY=-Infinity,maxY=Infinity){
    const n=Math.max(0,width|0),y=new Float32Array(n),skin=new Float32Array(n),dist=new Float32Array(n);
    y.fill(Infinity);dist.fill(Infinity);
    for(const p of drops){
      if(!live(p,lava)||p.y<minY||p.y>=maxY)continue;
      const at=p.x-left;
      // A real neighbouring drop may cover adjacent pixel centres, but never
      // bridge a wide air gap or extrapolate beyond its local footprint.
      const lo=Math.max(0,Math.ceil(at-.78-.5)),hi=Math.min(n-1,Math.floor(at+.78-.5));
      for(let x=lo;x<=hi;x++){
        const d=Math.abs(x+.5-at);
        if(p.y<y[x]-.001||Math.abs(p.y-y[x])<=.001&&d<dist[x]){
          y[x]=p.y;skin[x]=clamp(p.skin);dist[x]=d;
        }
      }
    }
    return {y,skin};
  }

  // Optional viscosity enhancement for a cool skin. The base liquid solver
  // remains unchanged unless the runtime explicitly chooses to consume it.
  const viscosityScale = p => 1+1.4*clamp(p&&p.skin);

  return Object.freeze({init,step,surfaceColumns,viscosityScale});
});
