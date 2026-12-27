// Native vegetation for the reference-grounded gen9 world.
// Reference: NPS Katahdin forest canopy/understory/floor layers:
// https://www.nps.gov/kaww/learn/nature/forests.htm
// NPS Olympic forest mosses colonize fallen logs, stems and damp surfaces:
// https://www.nps.gov/olym/learn/nature/mosses.htm
// NPS Yukon plant communities: low, ground-hugging mats on tundra/talus:
// https://www.nps.gov/yuch/learn/nature/plants.htm
// NPS Olympic rainforest: layered shrub and epiphyte habitats:
// https://www.nps.gov/olym/learn/nature/temperate-rain-forests.htm
// NPS Mount Rainier wildflowers: salal shrub layer roughly 1–2 m:
// https://home.nps.gov/mora/learn/nature/forest-wildflowers-white.htm
// This is a deterministic game-scale plan, not a biological growth solver.
// Every visible stem, leaf, moss mat, and log is a real material grid cell.
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.NaturalForest=api;
})(globalThis,function(){
  'use strict';
  const WOOD=4,LEAF=5,HUMUS=14,PASS=128;
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  function hash(seed,x,y=0,s=0){
    let h=(seed>>>0)^Math.imul(x|0,0x9e3779b1)^Math.imul(y|0,0x85ebca6b)^Math.imul(s|0,0x27d4eb2d);
    h=Math.imul(h^(h>>>16),0x7feb352d);h=Math.imul(h^(h>>>15),0x846ca68b);
    return ((h^(h>>>16))>>>0)/4294967296;
  }
  function noise(seed,x,size,s){
    const k=Math.floor(x/size),u=(x-k*size)/size,t=u*u*(3-2*u);
    return hash(seed,k,0,s)*(1-t)+hash(seed,k+1,0,s)*t;
  }
  function zoneName(z){
    const n=(typeof z==='string'?z:z?.name??z?.kind??z?.type??z?.zone??'grassland').toLowerCase();
    if(/desert|arid|dune/.test(n))return 'desert';
    if(/tundra|alpine|snow|polar|cold/.test(n))return 'tundra';
    if(/boreal|taiga|conifer/.test(n))return 'boreal';
    if(/wetland|marsh|swamp|riparian|wet/.test(n))return 'wetland';
    if(/forest|woodland|temperate|rainforest/.test(n))return 'forest';
    return 'grassland';
  }
  function apply({seed,left,top,w,h,eco,surface,zone,allow=()=>true,paint,read,expanded=false}){
    if(!Number.isFinite(w)||!Number.isFinite(h)||w<=0||h<=0)return [];
    const right=left+w,bottom=top+h,halo=108,descs=[];
    const base=(x,y)=>read?read(x,y):(y>=surface(x)&&y<surface(x)+9?1:0);
    const zAt=x=>zoneName(zone(x));
    const climate=x=>eco?.climate?.(seed,x,surface(x))||{};
    const fertile=m=>m===1||m===12||m===13||m===14;
    const solid=m=>Number.isInteger(m)&&m>0&&m!==8&&m!==9&&m!==10;
    const intersects=(a,b,t,z)=>a<right&&b>left&&t<bottom&&z>top;
    const approved=d=>allow({...d,buried:false})!==false;
    function support(x,r,depth,tolerance,requireFertile){
      const f=surface(x);
      for(let xx=x-r;xx<=x+r;xx++){
        const y=surface(xx);
        if(Math.abs(y-f)>tolerance)return false;
        for(let d=0;d<depth;d++){
          const m=base(xx,y+d);
          if(!solid(m)||(d===0&&requireFertile&&!fertile(m)))return false;
        }
      }return true;
    }
    // Full shape assembled in world coordinates, then clipped. Local
    // occupancy and four-connected grounding keep unsupported leaf islands
    // from appearing when a canopy touches a neighbouring raster window.
    function shape(x,f,k,type,rx,height,build){
      const l=x-rx,r=x+rx+1,t=f-height-3,b=f+10,sw=r-l,sh=b-t,
        grid=new Uint8Array(sw*sh),tint=new Uint8Array(sw*sh);
      const rand=s=>hash(seed,k,0,s);
      function put(px,py,m,shade=0){
        if(px<l||px>=r||py<t||py>=b)return;
        const raw=base(px,py),ground=surface(px),buried=solid(raw);
        if(buried){
          if(m!==WOOD||!fertile(raw)||py<ground||py>ground+8)return;
        }else if(py>=ground)return; // never bridge cavities with root wood
        const i=px-l+(py-t)*sw;
        // Stems, trunks and branches take precedence over softer foliage.
        if(grid[i]===WOOD&&m===LEAF)return;
        grid[i]=m;tint[i]=buried?0:PASS|(shade&127);
      }
      function line(ax,ay,bx,by,m,thick=0,shade=0){
        const n=Math.max(Math.abs(bx-ax),Math.abs(by-ay),1);
        let prevX=ax,prevY=ay;
        for(let s=0;s<=n;s++){
          const u=s/n,px=Math.round(ax+(bx-ax)*u),py=Math.round(ay+(by-ay)*u);
          const rr=Math.max(0,Math.round(thick*(1-u)));
          if(px!==prevX&&py!==prevY)put(px,prevY,m,shade);
          for(let dy=-rr;dy<=rr;dy++)for(let dx=-rr;dx<=rr;dx++)
            if(Math.abs(dx)+Math.abs(dy)<=rr+1)put(px+dx,py+dy,m,shade);
          prevX=px;prevY=py;
        }
      }
      function lobe(cx,cy,ax,ay,shade,s){
        if(ax<1||ay<1)return;
        for(let dy=-ay;dy<=ay;dy++){
          const edge=Math.sqrt(Math.max(0,1-dy*dy/(ay*ay)))*ax;
          const leftEdge=Math.floor(edge*(.75+.27*hash(seed,k,dy,s)));
          const rightEdge=Math.floor(edge*(.78+.25*hash(seed,k,dy,s+101)));
          for(let dx=-leftEdge;dx<=rightEdge;dx++){
            // Broken but not randomly porous foliage margins.
            if(Math.abs(dx)>edge*.76&&hash(seed,k+dx,dy,s+7)<.09)continue;
            put(cx+dx,cy+dy,LEAF,shade);
          }
        }
      }
      // Optional additions are assembled in the same grid as their host, so
      // their actual support participates in the existing flood-fill.
      const forms={};
      const at=(px,py)=>px>=l&&px<r&&py>=t&&py<b?grid[px-l+(py-t)*sw]:0;
      function extra(px,py,m,col,name){
        if(!expanded||at(px,py)||py>=surface(px)||solid(base(px,py)))return false;
        put(px,py,m,col);
        if(at(px,py)){forms[name]=(forms[name]||0)+1;return true;}
        return false;
      }
      build({put,line,lobe,rand,at,extra});
      const visited=new Uint8Array(grid.length),queue=new Int32Array(grid.length);
      let head=0,tail=0;
      function add(i){if(i>=0&&i<grid.length&&grid[i]&&!visited[i]){visited[i]=1;queue[tail++]=i;}}
      for(let i=0;i<grid.length;i++)if(grid[i]){
        const px=l+i%sw,py=t+Math.floor(i/sw);
        if(solid(base(px,py))||solid(base(px,py+1))||solid(base(px-1,py))||solid(base(px+1,py)))add(i);
      }
      while(head<tail){const i=queue[head++],u=i%sw;
        if(u>0)add(i-1);if(u+1<sw)add(i+1);if(i>=sw)add(i-sw);if(i+sw<grid.length)add(i+sw);
      }
      let a=r,z=l,tt=b,bb=t,cells=0,wood=0,leaf=0;
      for(let i=0;i<grid.length;i++)if(visited[i]){
        const px=l+i%sw,py=t+Math.floor(i/sw);
        a=Math.min(a,px);z=Math.max(z,px+1);tt=Math.min(tt,py);bb=Math.max(bb,py+1);
        cells++;if(grid[i]===WOOD)wood++;else leaf++;
      }
      if(!cells)return null;
      const d={x,f,type,left:a,right:z,top:tt,bottom:bb,height:f-tt,cells,wood,leaf};
      if(expanded&&Object.keys(forms).length)d.forms=forms;
      if(!approved(d))return null;
      return {d,emit(){
        if(!intersects(a,z,tt,bb))return;
        for(let py=Math.max(tt,top);py<Math.min(bb,bottom);py++)for(let px=Math.max(a,left);px<Math.min(z,right);px++){
          const i=px-l+(py-t)*sw;
          if(visited[i])paint(px,py,grid[i],tint[i]);
        }
        descs.push(d);
      }};
    }
    const trees=[];
    // Jittered tree sites in coherent woodland stands. Broad environmental
    // fields determine the grove boundary, not a different lottery per stem.
    for(let k=Math.floor((left-halo)/37);k<=Math.floor((right+halo)/37);k++){
      const x=k*37+18+Math.round((hash(seed,k,0,301)-.5)*13);
      const f=surface(x),z=zAt(x),c=climate(x),patch=noise(seed,x,205,303),r=hash(seed,k,0,307);
      let probability=z==='forest'?.94:z==='boreal'?.84:z==='wetland'?.55:z==='grassland'?.17:0;
      // Woodland gaps, wet hollows, and open ridges remain coherent patches.
      if(patch<.22)probability*=.16;
      else if(patch<.35)probability*=.52;
      if(z==='forest'&&c.moisture!==undefined&&c.moisture<.18)probability*=.55;
      if(r>probability||!support(x,3,6,4,true))continue;
      const conifer=z==='boreal'||(z==='forest'&&c.temperature<.48&&hash(seed,k,0,309)<.38);
      if(z==='wetland'&&patch<.45)continue;
      const trunk=28+Math.floor(hash(seed,k,0,311)*45),crownTop=conifer?12:9;
      const radius=conifer?16:22,lean=Math.round((hash(seed,k,0,313)-.5)*8);
      const p=shape(x,f,k,conifer?'conifer':'broadleaf',radius+3,trunk+crownTop+5,({put,line,lobe,rand,at,extra})=>{
        const tipX=x+lean,tipY=f-trunk;
        const stemX=y=>x+Math.round(lean*clamp((f-y)/trunk,0,1)**2);
        if(conifer){
          // Spruce/fir silhouette: tiers of tapering branch whorls around a
          // central stem, separations between whorls and exposed lower trunk.
          const run=Math.floor(trunk*.65);
          for(let j=0;j<5;j++){
            const cy=tipY+Math.round(j*run/5)+4,half=3+Math.round(j*2.45+rand(330+j)*2),center=tipX-Math.round(lean*j/6);
            for(const side of [-1,1]){
              const bx=center+side*(half-1),by=cy+Math.round(rand(345+j+side)*3);
              line(stemX(cy-2),cy-2,bx,by,WOOD,0);
              lobe(center+side*Math.max(1,Math.floor(half*.55)),cy+1,Math.max(3,Math.floor(half*.57)),3+Math.floor(j/2),1,350+j*2+side);
            }
            lobe(center,cy-2,Math.max(2,Math.floor(half*.46)),4,1,366+j);
          }
          lobe(tipX,tipY-1,2,6,1,371);
        }else{
          // A broadleaf crown grows outward on visible structural forks,
          // with asymmetric clusters rather than a single round balloon.
          const rr=9+Math.floor(rand(381)*5),ry=7+Math.floor(rand(382)*4);
          const fork=f-Math.floor(trunk*.55);
          const lobes=[
            [tipX-1,tipY-4,rr,ry+2],[tipX-9,tipY+4,rr-2,ry],
            [tipX+9,tipY+3,rr-1,ry-1],[tipX+3,tipY+8,Math.max(4,rr-4),ry-2]
          ];
          for(let i=0;i<lobes.length;i++){
            const [bx,by,ax,ay]=lobes[i],cx=bx+Math.round((rand(480+i)-.5)*6),cy=by+Math.round((rand(490+i)-.5)*6);const fy=fork-(i%2)*5;line(stemX(fy),fy,cx,cy,WOOD,trunk>55?2:1);
            lobe(cx,cy,ax,ay,0,390+i);

          }
        }
        // Taper and flare establish mature trees at the actual forest floor.
        let previous=x;
        for(let j=-1;j<=trunk;j++){
          const xx=stemX(f-j),baseHalf=trunk>=58?3:2,half=j<5?baseHalf:j<trunk*.52?baseHalf-1:j<trunk*.83?1:0;
          if(xx!==previous)put(previous,f-j,WOOD);
          for(let dx=-half;dx<=half;dx++)put(xx+dx,f-j,WOOD);
          previous=xx;
        }
        for(const side of [-1,1]){
          line(x+side,f,x+side*5,f+3,WOOD,1);
          line(x+side*2,f+1,x+side*3,f+6,WOOD,0);
        }
        // Moisture-loving moss on shaded lower trunk, with genuine leaf
        // cells attached to the wood rather than an image pasted on a tree.
        if(z==='wetland'||c.moisture>.55){
          const side=rand(415)>.5?1:-1;
          for(let j=1;j<Math.min(9,trunk/4);j++)if(rand(420+j)>.27){
            put(x+side*(j<3?3:2),f-j,LEAF,1);
            put(x+side*2,f-j,LEAF,1);
          }
        }
        // On damp old trees, moss drapes beneath genuine branches; lichen
        // sits on the exposed bark and ferns emerge from the limb itself.
        if(expanded&&(z==='wetland'||c.moisture>.58)){
          let mounts=0;
          for(let j=10;j<trunk-4&&mounts<3;j+=4){
            const y=f-j,side=rand(1840+j)>.5?1:-1;
            if(rand(1850+j)>.52)continue;
            let bx=stemX(y);
            for(let dx=1;dx<=radius;dx++){
              const xx=stemX(y)+side*dx;
              if(!at(xx,y))break;
              if(at(xx,y)===WOOD)bx=xx;
            }
            if(bx===stemX(y)||at(bx,y)!==WOOD)continue;
            if(!at(bx,y+1)){
              let attached=false;
              const length=3+Math.floor(rand(1860+j)*7);
              for(let i=1;i<=length;i++){
                if(!extra(bx,y+i,LEAF,i>length*.7?11:1,'hanging-moss'))break;
                attached=true;
                if(i<length&&rand(1870+j+i)>.5)extra(bx+side,y+i,LEAF,1,'hanging-moss');
              }
              if(attached)mounts++;
            }
            if(!at(bx,y-1)&&rand(1880+j)<.7){
              for(let i=1;i<=4;i++){
                if(!extra(bx,y-i,LEAF,6,'epiphytic-fern'))break;
                const dx=i>2?2:1;
                for(let v=1;v<=dx;v++)extra(bx+side*v,y-i,LEAF,6,'epiphytic-fern');
                if(i%2===0)extra(bx-side,y-i,LEAF,6,'epiphytic-fern');
              }
            }
          }
          for(let j=7;j<Math.min(24,trunk);j+=3){
            const y=f-j,side=rand(1890+j)>.5?1:-1;
            let xx=stemX(y);
            for(let k=0;k<4&&at(xx,y)===WOOD;k++)xx+=side;
            if(at(xx-side,y)===WOOD&&rand(1900+j)<.6)extra(xx,y,LEAF,11,'bark-lichen');
          }
        }
      });
      if(p)trees.push(p);
    }
    const shade=x=>trees.some(p=>x>=p.d.left-3&&x<p.d.right+3);
    // Organic litter: a thin physically present horizon, not an isolated
    // pixel overlay. It follows forest cover, exposed native soil, and slope.
    for(let x=left;x<right;x++){
      const z=zAt(x),f=surface(x);
      if((z!=='forest'&&z!=='boreal'&&z!=='wetland')||f>=bottom||f+3<=top)continue;
      const patch=noise(seed,x,156,511);
      if(!shade(x)&&patch<.36)continue;
      if(!approved({x,f,type:'organic-floor',left:x-1,right:x+2,top:f,bottom:f+3}))continue;
      const thick=1+(patch>.65?1:0);
      for(let d=0;d<thick;d++){
        const m=base(x,f+d);
        if((m===1||m===14||m===13)&&(f+d)>=top&&(f+d)<bottom)paint(x,f+d,HUMUS,0);
      }
    }
    // Fallen wood with moss colonization. A log follows a modest slope and
    // every woody bottom cell is actually supported by the native substrate.
    for(let k=Math.floor((left-halo)/95);k<=Math.floor((right+halo)/95);k++){
      const x=k*95+47+Math.round((hash(seed,k,0,601)-.5)*24),z=zAt(x),f=surface(x);
      if(!['forest','boreal','wetland'].includes(z)||hash(seed,k,0,602)>(expanded?.76:.50)||(!expanded&&!shade(x)))continue;
      const half=expanded?5+Math.floor(hash(seed,k,0,603)*5):7+Math.floor(hash(seed,k,0,603)*7);
      if(trees.some(p=>Math.abs(x-p.d.x)<half+5)||!support(x,half,1,4,false))continue;
      const p=shape(x,f,k,'fallen-log',half+2,expanded?25:12,({put,rand,at,extra})=>{
        for(let dx=-half;dx<=half;dx++){
          const y=surface(x+dx);
          const end=Math.abs(dx)>=half-1;
          put(x+dx,y-1,WOOD);if(!end)put(x+dx,y-2,WOOD);
          if(!end&&rand(610+dx)>.35)put(x+dx,y-3,LEAF,1);
        }
        // Nurse logs are actual woody habitat, not a new ground sprite.
        if(expanded&&z!=='boreal'&&climate(x).moisture>.53&&rand(1910)<.9){
          const sx=x+Math.round((rand(1911)-.5)*half),yy=surface(sx)-2;
          if(at(sx,yy)===WOOD){
            let by=yy-1;
            while(at(sx,by)&&by>yy-4)by--;
            const H=7+Math.floor(rand(1912)*5);
            for(let i=0;i<H;i++){
              if(!extra(sx,by-i,WOOD,0,'nurse-log-sapling'))break;
            }
            for(let dy=0;dy<5;dy++){
              const y=by-H+1+dy,rad=1+Math.floor(dy*.6);
              for(let dx=-rad;dx<=rad;dx++)extra(sx+dx,y,LEAF,0,'nurse-log-sapling');
            }
          }
        }
      });if(p)p.emit();
    }
    // Understory clusters distinguish open meadow, shaded forest, dry
    // scrub and tundra mats. None are detached sprites or huge "trees".
    for(let k=Math.floor((left-halo)/9);k<=Math.floor((right+halo)/9);k++){
      const x=k*9+4+Math.round((hash(seed,k,0,701)-.5)*4),f=surface(x),z=zAt(x);
      const shaded=shade(x),pocket=noise(seed,x,60,703),r=hash(seed,k,0,705);
      if(trees.some(p=>Math.abs(x-p.d.x)<=5))continue;
      let probability=z==='desert'?.12:z==='tundra'?.37:shaded?.84:z==='grassland'?.78:z==='wetland'?.88:.64;
      // Moist woodland supports more continuous understorey, while dry
      // woodland openings and tundra keep the original sparse coverage.
      if(expanded&&z==='forest'&&climate(x).moisture>.53)probability=Math.min(.98,probability+.23);
      if(r>probability*(pocket<.22?.55:1)||!support(x,1,1,2,false))continue;
      let type=(z==='desert'?'scrub':z==='tundra'?'tundra-mat':shaded?(hash(seed,k,0,707)<.57?'fern':'moss-mat'):z==='forest'||z==='boreal'?(hash(seed,k,0,707)<.14?'sapling':'shrub'):'meadow');
      // Wet taiga microhabitats are not simply the generic forest floor.
      if(expanded){
        const c=climate(x),v=hash(seed,k,0,1940),stone=base(x,f)===2;
        if(stone&&z!=='desert'&&v<.56)type=c.moisture>.5&&v<.24?'rock-crevice-fern':'rock-lichen';
        else if(z==='boreal'&&c.moisture>.64&&v<.72)type=v<.37?'sphagnum':'cottongrass';
        else if(z==='boreal'&&c.moisture<.48&&v<.6)type='reindeer-lichen';
        else if(z==='boreal'&&v<.21)type='berry-dwarf-shrub';
        else if(z==='forest'&&type==='shrub'&&c.moisture>.53&&v<.87)type='salal-thicket';
      }
      const sapling=type==='sapling';
      const thicket=type==='salal-thicket';
      const p=shape(x,f,k,type,sapling?10:thicket?11:7,sapling?30:thicket?22:14,({put,line,lobe,rand})=>{
        if(thicket){
          // Salal/vine maple-like leafy shrub layer (roughly 1–2m);
          // lower branching arcs are visible between irregular leaf lobes.
          const H=11+Math.floor(rand(2040)*7);
          line(x,f,x,f-H+1,WOOD,1);
          for(const side of [-1,1]){
            const dx=side*(4+Math.floor(rand(2041+side)*3));
            line(x,f-3,x+dx,f-H+4,WOOD,0);
            lobe(x+dx,f-H+3,4,3,1,2050+side);
            line(x,f-4,x+side*4,f-H+8,WOOD,0);
            lobe(x+side*4,f-H+8,4,3,1,2060+side);
          }
          lobe(x,f-H+1,5,4,0,2070);
        }else if(type==='rock-lichen'||type==='reindeer-lichen'||type==='sphagnum'){
          const rad=type==='sphagnum'?3+Math.floor(rand(1950)*3):2+Math.floor(rand(1950)*3);
          for(let dx=-rad;dx<=rad;dx++){
            const y=surface(x+dx);
            if(!solid(base(x+dx,y))||(type==='rock-lichen'&&base(x+dx,y)!==2))continue;
            const col=type==='rock-lichen'?(rand(1951)<.5?11:13):type==='reindeer-lichen'?11:2;
            put(x+dx,y-1,LEAF,col);
            if(type==='sphagnum'&&Math.abs(dx)<rad&&rand(1960+dx)>.25)put(x+dx,y-2,LEAF,col);
            if(type==='reindeer-lichen'&&dx%2===0){
              put(x+dx,y-2,LEAF,col);
              if(rand(1970+dx)>.3){put(x+dx,y-3,LEAF,col);put(x+dx+1,y-3,LEAF,col);}
            }
          }
        }else if(type==='cottongrass'){
          for(let dx=-3;dx<=3;dx+=3){
            const xx=x+dx,y=surface(xx),H=4+Math.floor(rand(1980+dx)*4);
            line(xx,y-1,xx+Math.sign(dx),y-H,LEAF,0,2);
            lobe(xx+Math.sign(dx),y-H-1,1,1,12,1990+dx);
          }
        }else if(type==='berry-dwarf-shrub'){
          line(x,f-1,x,f-5,WOOD,0);
          for(const side of [-1,1]){
            line(x,f-3,x+side*3,f-4,WOOD,0);
            lobe(x+side*3,f-4,2,1,1,2010+side);
            put(x+side*3,f-5,LEAF,4);
          }
          lobe(x,f-6,2,1,1,2020);put(x,f-7,LEAF,4);
        }else if(type==='rock-crevice-fern'){
          // Low cliff/rock plants root on a real exposed surface; do
          // not grow cliff plants into buried stone or an unsupported void.
          const H=2+Math.floor(rand(2030)*3);
          line(x,f-1,x,f-H,LEAF,0,6);
          for(const side of [-1,1]){
            line(x,f-1,x+side*2,f-H+1,LEAF,0,6);
            put(x+side*2,f-H,LEAF,12);
          }
        }else if(type==='fern'){
          const H=5+Math.floor(rand(711)*4);line(x,f-1,x,f-H,LEAF,0,1);
          for(const side of [-1,1]){
            let oldX=x,oldY=f-1;
            for(let j=1;j<=5;j++){
              const xx=x+side*j,yy=f-1-Math.round(H*Math.sin(j*.23));
              line(oldX,oldY,xx,yy,LEAF,0,1);
              put(xx,yy-1,LEAF,1);if(j%2)put(xx,yy+1,LEAF,1);
              oldX=xx;oldY=yy;
            }
          }
        }else if(type==='moss-mat'||type==='tundra-mat'){
          const radius=3+Math.floor(rand(715)*3);
          for(let dx=-radius;dx<=radius;dx++){
            const y=surface(x+dx);
            if(!solid(base(x+dx,y)))continue;
            put(x+dx,y-1,LEAF,type==='tundra-mat'?2:1);
            if(Math.abs(dx)<radius-1&&rand(720+dx)>.52)put(x+dx,y-2,LEAF,type==='tundra-mat'?2:1);
          }
        }else if(sapling){
          const H=13+Math.floor(rand(731)*8);
          line(x,f,x,f-H,WOOD,1);line(x,f+1,x-2,f+3,WOOD,0);line(x,f+1,x+2,f+3,WOOD,0);
          lobe(x,f-H+2,5,5,0,733);lobe(x-4,f-H+5,4,3,0,734);lobe(x+4,f-H+4,4,4,0,735);
        }else if(type==='shrub'||type==='scrub'){
          const H=type==='scrub'?3+Math.floor(rand(741)*3):5+Math.floor(rand(741)*5);
          line(x,f,x,f-H+1,WOOD,0);
          for(const side of [-1,1]){line(x,f-2,x+side*3,f-H+2,WOOD,0);lobe(x+side*3,f-H+2,3,2,type==='scrub'?7:1,743+side);}
          lobe(x,f-H+1,3,2,type==='scrub'?7:1,746);
        }else{
          for(let dx=-3;dx<=3;dx+=2){
            const y=surface(x+dx),H=3+Math.floor(rand(751+dx)*4);
            line(x+dx,y-1,x+dx+(dx===0?0:Math.sign(dx)),y-H,LEAF,0,2);
            if(rand(761+dx)>.78){
              put(x+dx+(dx===0?0:Math.sign(dx)),y-H-1,LEAF,9);
              put(x+dx+(dx===0?0:Math.sign(dx))-1,y-H,LEAF,3);
            }
          }
        }
      });if(p)p.emit();
    }
    // Canopy/wood final draw guarantees that lower foliage cannot erase a
    // structural trunk where two independently accepted plants overlap.
    for(const p of trees)p.emit();
    return descs;
  }
  return Object.freeze({apply,zoneName});
});
