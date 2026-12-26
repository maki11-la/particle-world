const W=require('../world-stream'),E=require('../world-ecology');
const assert=require('node:assert/strict');function raster(seed,left,top,w,h){const a=new Uint8Array(w*h);W.fillNaturalTerrain(seed,left,top,w,h,E,a,w,0);W.landscapeNatural(seed,left,top,w,h,E,(x,y,m)=>a[(y-top)*w+x-left]=m);return a}
let total=0,misses=0,detailTotal=0,detailMisses=0;for(const seed of [0,1,42,456,123,777,0xffffffff,2,3,4,5,6,7,8,9,10]){const left=-500,top=40,w=4000,h=720,a=raster(seed,left,top,w,h),S=w+1,I=new Int32Array(S*(h+1));for(let y=0;y<h;y++){let sum=0;for(let x=0;x<w;x++){sum+=a[y*w+x]!==0;I[(y+1)*S+x+1]=I[y*S+x+1]+sum}}const clear=(x,y)=>x>=0&&y>=0&&x+7<=w&&y+16<=h&&I[(y+16)*S+x+7]-I[y*S+x+7]-I[(y+16)*S+x]+I[y*S+x]===0;let seen=new Uint8Array(w*h),q=new Int32Array(w*h),n=0,i=0;for(let x=0;x<w-7;x++)if(clear(x,0)){seen[x]=1;q[n++]=x}while(i<n){const k=q[i++],x=k%w,y=Math.floor(k/w);for(const [dx,dy] of [[-1,0],[1,0],[0,-1],[0,1]]){const u=x+dx,v=y+dy,j=u+v*w;if(clear(u,v)&&!seen[j]){seen[j]=1;q[n++]=j}}}const nodes=W.naturalPlan(seed,left,top,w,h).nodes.filter(n=>n.c>=6&&n.c<=9&&n.l<=3);let reachable=0,miss=[];for(const p of nodes){let ok=false;for(let y=p.y-top-10;y<=p.y-top+5;y++)for(let x=p.x-left-10;x<=p.x-left+5;x++)if(seen[y*w+x])ok=true;if(ok)reachable++;else miss.push(p.id)}const fine=W.detailPlan(seed,left,top,w,h).nodes.filter(n=>n.x>=1500&&n.x<2450&&n.y>=220&&n.y<600);let fineMiss=0;for(const p of fine){let ok=false;for(let y=p.y-top-10;y<=p.y-top+5;y++)for(let x=p.x-left-10;x<=p.x-left+5;x++)if(seen[y*w+x])ok=true;if(!ok)fineMiss++;}detailTotal+=fine.length;detailMisses+=fineMiss;console.log(seed,reachable+'/'+nodes.length,miss.join(' '),'detail',fine.length-fineMiss+'/'+fine.length);total+=nodes.length;misses+=miss.length;}console.log('Total',total,'misses',misses);assert.equal(misses,0,'7x16 clearance to generated cave nodes (not actual gravity traversal)');console.log('Detail total',detailTotal,'misses',detailMisses);assert.ok(detailTotal>200);assert.equal(detailMisses,0,'7x16 clearance to detailed caves');

// Coincident world coordinates must be identical regardless of chunk/window origin.
let checked=0;
for(const seed of [0,456,42,777,0xffffffff])for(const [x,y] of [[-1000,-100],[-300,60],[0,120],[1100,100],[1550,320],[2500,450],[-10000,3000],[10000,4000]]){
 const w=550,h=220,a=raster(seed,x,y,w,h);
 for(const [dx,dy] of [[155,32],[-155,-32],[310,0],[0,80],[-220,120]]){
  const u=x+dx,v=y+dy,b=raster(seed,u,v,w,h);
  for(let gy=Math.max(y,v);gy<Math.min(y+h,v+h);gy++)for(let gx=Math.max(x,u);gx<Math.min(x+w,u+w);gx++){
   assert.equal(a[(gy-y)*w+gx-x],b[(gy-v)*w+gx-u]);checked++;
  }
 }
}
const a=raster(456,1488,80,550,300),b=raster(456,2088,80,550,300),c=raster(42,1488,80,550,300);
assert.ok(a.reduce((n,v,i)=>n+(v!==b[i]),0)>a.length*.15,'no period-600 repeated terrain');
assert.ok(a.reduce((n,v,i)=>n+(v!==c[i]),0)>a.length*.15,'seeds vary terrain');
console.log('PASS natural terrain overlap cells',checked);
