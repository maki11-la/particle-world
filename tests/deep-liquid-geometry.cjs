'use strict';
const assert=require('node:assert/strict'),C=require('../world-city'),E=require('../world-ecology'),W=require('../world-stream');
function raster(seed,left,top,w,h,g=15){
 const a=new Uint8Array(w*h),t=new Uint8Array(w*h);C.fillTerrain(seed,left,top,w,h,E,a,w,0,g);
 const sites=(g===15?C.reservoirs:C.lush).landscape(seed,left,top,w,h,E,(x,y,m,q=0)=>{a[x-left+(y-top)*w]=m;t[x-left+(y-top)*w]=q});
 const at=(x,y)=>x-left+(y-top)*w,solid=(x,y)=>a[at(x,y)]&&!(t[at(x,y)]&128),contains=(x,y)=>x>=left&&x<left+w&&y>=top&&y<top+h;
 return{a,t,sites,left,top,w,h,at,solid,contains};
}
const seeds=[2654435769,42,123,456,999];const depths={water:[],lava:[],acid:[]};let seams=0,oldStock=0,newStock=0,existing=0,springs=0,deepened=0;
for(const seed of seeds){
 const [x]=C.reservoirs.start(seed),L=x-800,top=0,w=1600,h=1100;
 const old=raster(seed,L,top,w,h,14),next=raster(seed,L,top,w,h);
 const fullyInside=p=>p.deepLake&&p.leftBank>=L+32&&p.rightBank<L+w-32&&p.roof>=top&&p.f+p.depth+8<top+h;
 const pools=next.sites.filter(fullyInside),acids=pools.filter(p=>p.kind==='acid');
 assert.ok(acids.length,'an actual underground acid lake occurs within 800 cells of start');
 for(const p of old.sites.filter(fullyInside)){
  const q=next.sites.find(v=>v.deepLake&&v.id===p.id&&v.kind===p.kind);
  assert.ok(q,'existing water/magma lake retained');assert.equal(q.leftBank,p.leftBank);assert.equal(q.rightBank,p.rightBank);assert.equal(q.f,p.f);
  assert.ok(q.depth>=p.depth&&q.stock>=p.stock);oldStock+=p.stock;newStock+=q.stock;existing++;
  if(q.depth>p.depth)deepened++;
 }
 for(const p of pools){
  assert.equal(W.waterPoolPoints(p),p.stock);
  W.waterPoolPoints(p,(x,y)=>assert.equal(next.a[next.at(Math.floor(x),Math.floor(y))],0,`native liquid cavity ${seed} ${p.id}`));
  for(let i=0;i<p.bed.length;i++){
   assert.ok(next.solid(p.leftBank+i,p.bed[i]),'physical bed');
   if(p.kind==='acid')assert.equal(next.a[next.at(p.leftBank+i,p.bed[i])],13,'acid-resistant native bed lining');
  }
  for(let y=p.f-18;y<p.f;y++)assert.ok(!next.solid(p.x,y),'free cave headroom');
  depths[p.kind].push(p.depth);
 }
 // Two chunks straddling both waterline and new lake floor must preserve
 // cell materials, flora, mineral tints and canonical basin bed/stock.
 for(const kind of ['water','lava','acid']){
  const p=pools.filter(p=>p.kind===kind).sort((a,b)=>b.depth-a.depth)[0];
  assert.ok(p&&p.depth>=35,'at least one player-deep reservoir of each type');
  for(const [dx,dy] of [[-90,-35],[0,Math.max(5,p.depth-23)]]){
   const l=p.x+dx,t=p.f+dy,q=raster(seed,l,t,155,96);
   const site=q.sites.find(s=>s.id===p.id&&s.kind===p.kind);
   if(p.f+p.depth>=t&&p.f<t+96&&p.leftBank<l+155&&p.rightBank>=l){
    assert.ok(site);assert.deepEqual(site.bed,p.bed);assert.equal(site.stock,p.stock);
   }
   for(let i=0;i<q.a.length;i++){const x=l+i%155,y=t+Math.floor(i/155);if(!next.contains(x,y))continue;const j=next.at(x,y);
    assert.equal(q.a[i],next.a[j],`material seam ${seed} ${kind} ${x},${y}`);assert.equal(q.t[i],next.t[j],`tint seam ${seed} ${kind} ${x},${y}`);seams++;
   }
  }
 }
 for(const s of next.sites.filter(s=>s.spring&&next.contains(s.x,s.y-1)&&next.contains(s.x,s.y+13))){
  assert.equal(s.kind,'water');assert.equal(s.pool,false);assert.ok(s.stock>0&&s.stock<=384&&s.buried&&s.passive);
  assert.ok(next.solid(s.x,s.y-1),'native rock ceiling');
  for(let y=s.y;y<s.y+14;y++)assert.equal(next.a[next.at(s.x,y)],0,'clear spring fall');
  springs++;
 }
 console.log('reservoirs',seed,{water:pools.filter(p=>p.kind==='water').length,lava:pools.filter(p=>p.kind==='lava').length,acid:acids.map(p=>[p.x,p.f,p.depth,p.stock]),springs:next.sites.filter(s=>s.spring).length});
}
// Geometric reachability from the normal spawn, not a fabricated lab
// fixture or guaranteed jump sequence. Use the player's full collision box.
{
 const seed=seeds[0],[sx,sy]=C.reservoirs.start(seed),L=sx-900,w=1800,h=950,r=raster(seed,L,0,w,h),stride=w+1;
 const sum=new Uint32Array((w+1)*(h+1));
 for(let y=0;y<h;y++){let row=0;for(let x=0;x<w;x++){const i=x+y*w;row+=r.a[i]&&!(r.t[i]&128)?1:0;sum[x+1+(y+1)*stride]=row+sum[x+1+y*stride];}}
 const clear=(x,y)=>x>=0&&x+7<w&&y>=0&&y+16<h&&sum[x+7+(y+16)*stride]-sum[x+(y+16)*stride]-sum[x+7+y*stride]+sum[x+y*stride]===0;
 assert.ok(clear(sx-L,sy),'spawn fits');
 const q=new Int32Array(w*h),seen=new Uint8Array(w*h);let read=0,end=1;q[0]=sx-L+sy*w;seen[q[0]]=1;
 while(read<end){const k=q[read++],x=k%w,y=Math.floor(k/w);for(const [dx,dy] of [[0,1],[1,0],[-1,0],[0,-1]]){const nx=x+dx,ny=y+dy,i=nx+ny*w;if(clear(nx,ny)&&!seen[i]){seen[i]=1;q[end++]=i;}}}
 for(const kind of ['water','lava','acid']){
  const p=r.sites.filter(p=>p.deepLake&&p.kind===kind&&Math.abs(p.x-sx)<800&&p.f<700).find(p=>{
   for(let x=p.leftBank-16;x<p.rightBank+16;x++)for(let y=p.f-45;y<p.f-16;y++)if(seen[x-L+y*w])return true;return false;
  });
  assert.ok(p,'ordinary spawn connected geometric route to '+kind);
  console.log('PASS ordinary spawn connected geometric route to',kind,p.x,p.f);
 }
}
assert.ok(deepened>=existing*.60&&newStock>=oldStock&&newStock<=oldStock*1.8,'most old basins deeper, bounded liquid growth');
assert.ok(springs>10);
console.log('PASS actual deep reservoirs and springs with native beds, complete stock, all original broad lakes, canonical windows',{existing,deepened,oldStock,newStock,seams,springs,depths:Object.fromEntries(Object.entries(depths).map(([k,a])=>[k,[Math.min(...a),Math.round(a.reduce((s,x)=>s+x,0)/a.length),Math.max(...a)]]))});
