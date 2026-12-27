const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const {performance}=require('node:perf_hooks');
const W=require('../world-stream'),E=require('../world-ecology');
function raster(seed,left,top,w,h,generation=3,accept=()=>true){
  const raw=new Uint8Array(w*h);
  W.fillNaturalTerrain(seed,left,top,w,h,E,raw,w,0,generation);
  const a=raw.slice(),plants=[];
  let current=null;
  const set=(x,y,m)=>{
    assert.ok(x>=left&&x<left+w&&y>=top&&y<top+h,'plant write clipped to requested window');
    a[(y-top)*w+x-left]=m;
    if(current)current.cells.set(x+','+y,m);
  };
  W.landscapeNatural(seed,left,top,w,h,E,set,undefined,generation,p=>{
    if(!accept(p)){current=null;return false;}
    current={...p,cells:new Map()};plants.push(current);return true;
  });
  return {a,raw,plants,get:(x,y)=>raw[(y-top)*w+x-left]||0};
}
const seeds=[0,1,42,123,456,777,0xffffffff],counts={},types=new Map();
let overlap=0,grounded=0,giants=0,minTree=Infinity,maxTree=0,plantCells=0;
let baseTimes=[],newTimes=[];
for(const seed of seeds)for(const side of [-1,1]){
  const left=side===1?1240:-5240,top=-50,w=4000,h=230;
  const start=performance.now(),r=raster(seed,left,top,w,h);
  newTimes.push(performance.now()-start);
  const raw=(x,y)=>x>=left&&x<left+w&&y>=top&&y<top+h?r.get(x,y):0;
  for(const p of r.plants){
    if(p.left<left+1||p.right>left+w-1||p.top<top+1||p.bottom>top+h-1)continue;
    counts[p.type]=(counts[p.type]||0)+1;
    const cells=p.cells;
    assert.ok(cells.size>0,'accepted plant actually written');
    plantCells+=cells.size;
    const roots=[],seen=new Set(),q=[];
    for(const [key,m] of cells){
      const [x,y]=key.split(',').map(Number);
      assert.ok(m===4||m===5,'real wood/leaf cells');
      if(raw(x,y)){
        assert.equal(m,4,'only root wood replaces existing material');
        assert.ok(raw(x,y)===1||raw(x,y)===3,'roots only replace real soil or sand');
        roots.push(key);
      }
      for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
        if(!cells.has((x+dx)+','+(y+dy))&&raw(x+dx,y+dy)){
          seen.add(key);q.push([x,y]);break;
        }
      }
    }
    assert.ok(seen.size,'plant attached to actual terrain');
    for(let i=0;i<q.length;i++){
      const [x,y]=q[i];
      for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
        const key=(x+dx)+','+(y+dy);
        if(cells.has(key)&&!seen.has(key)){seen.add(key);q.push([x+dx,y+dy]);}
      }
    }
    assert.equal(seen.size,cells.size,'all leaf/wood cells have continuous attachment: '+JSON.stringify({seed,x:p.x,type:p.type,unattached:cells.size-seen.size}));
    grounded++;
    if(p.type==='tree'){
      const H=p.f-p.top;
      assert.ok(H>=40&&H<=115,'mature tree human scale');
      assert.ok(p.right-p.left>=22,'mature leafy canopy');
      assert.ok(roots.length>=12,'deep actual roots');
      const wood=[...cells.values()].filter(m=>m===4).length;
      assert.ok(wood>50&&cells.size-wood>200,'real stem/branches and leafy canopy');
      minTree=Math.min(minTree,H);maxTree=Math.max(maxTree,H);if(H>80)giants++;
      const c=E.climate(seed,p.x,p.f);
      assert.ok(c.temperature>=.33&&c.moisture>=.48&&c.organic>=.39);
      assert.equal(raw(p.x,p.f),1,'mature rooted in suitable soil');
    }else if(p.type==='shrub')assert.ok(p.f-p.top>=5&&p.f-p.top<=14,'low woody plant scale');
    else assert.ok(p.f-p.top<=7,'short grassy plant scale');
    types.set(seed+','+p.x,p.type);
  }
  // A whole-plant veto forbids all vegetation pixels, not just clipped
  // branches. Non-vegetation landscape geometry remains intact.
  const noPlants=raster(seed,left,top,w,h,3,()=>false);
  assert.ok(noPlants.a.some((m,i)=>m!==r.a[i]),'new plants painted in this exterior');
  assert.equal(noPlants.plants.length,0);
}
assert.ok(counts.tree>=60&&counts.shrub>=100&&counts.grass>=300&&giants>1);
for(const seed of seeds)for(const [x,y] of [[-3600,-40],[1250,-20],[1580,35],[2450,70]]){
  const a=raster(seed,x,y,550,220);
  for(const [dx,dy] of [[155,32],[-155,-32],[310,0],[0,80],[-220,120]]){
    const u=x+dx,v=y+dy,b=raster(seed,u,v,550,220);
    for(let gy=Math.max(y,v);gy<Math.min(y+220,v+220);gy++)for(let gx=Math.max(x,u);gx<Math.min(x+550,u+550);gx++){
      assert.equal(a.a[(gy-y)*550+gx-x],b.a[(gy-v)*550+gx-u],'new vegetation seams must match');overlap++;
    }
  }
}
for(const [seed,left,top,w,h,hash] of [
  [42,1240,-40,620,214,'20ec1cd1dba7cc52440b732625d664d26a61b61837dedebbc694a1252de87441'],
  [456,-1900,0,620,180,'17fb50b944343c56f406abf1a91a177a574eb36a3738f22765bd93759386016f'],
  [777,1800,100,620,220,'5e8ff23d97dbed133b7ba3e62b1b6079ec19d26aea7476803eff32bfb6fd0618']
]){
  const r=raster(seed,left,top,w,h,2);
  assert.equal(crypto.createHash('sha256').update(r.a).digest('hex'),hash,'published generation 2 unchanged');
}
// PC generation, not FPS. Same seeds/area and direct write callback.
function measure(generation){
  const times=[];
  for(let seed=200;seed<224;seed++){
    const left=1240,top=-20,w=1240,h=164,a=new Uint8Array(w*h),t=performance.now();
    W.fillNaturalTerrain(seed,left,top,w,h,E,a,w,0,generation);
    W.landscapeNatural(seed,left,top,w,h,E,(x,y,m)=>a[(y-top)*w+x-left]=m,undefined,generation);
    times.push(performance.now()-t);
  }
  times.sort((a,b)=>a-b);
  return {median:times[12],p95:times[22]};
}
console.log('PASS natural plant scale, terrain attachment, whole-plant veto, exact overlap and old generation hashes',{counts,grounded,plantCells,minTree,maxTree,giants,overlap,pcGen2:measure(2),pcGen3:measure(3)});
