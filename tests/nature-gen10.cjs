const assert=require('node:assert/strict'),C=require('../world-city'),E=require('../world-ecology'),W=require('../world-stream');
function gen(seed,x,y,w,h,g){const m=new Uint8Array(w*h),t=new Uint8Array(w*h);C.fillTerrain(seed,x,y,w,h,E,m,w,0,g);const sites=(g===10?C.wild:C.nature).landscape(seed,x,y,w,h,E,(wx,wy,mat,tint=0)=>{const i=wx-x+(wy-y)*w;m[i]=mat;t[i]=tint});return {m,t,sites,x,y,w,h}}
let count=0,extra=0,water=0,changed=0;const species=new Set();
for(const [seed,x,y] of [[42,-1240,0],[42,-3500,0],[42,-4500,0],[42,-6000,0],[42,-21500,0],[42,-2200,184],[42,-1200,325],[999,-5000,400],[1,-7000,0],[456,3000,40],[456,-12000,0]]){
 const old=gen(seed,x,y,650,250,9),A=gen(seed,x,y,650,250,10),B=gen(seed,x+310,y+30,400,160,10);
 for(const site of old.sites.filter(s=>s.pool&&s.kind==='water'&&!s.buried&&!s.marsh))assert.deepEqual(A.sites.find(s=>s.id===site.id),site,'canonical freshwater preserved');
 for(let i=0;i<A.m.length;i++){if(A.m[i]!==old.m[i]||A.t[i]!==old.t[i])changed++;if((A.t[i]&128)&&!(old.t[i]&128))extra++;if(A.t[i]&128)species.add(A.t[i]&127)}
 for(let yy=0;yy<160;yy++)for(let xx=0;xx<340;xx++){let i=(xx+310)+(yy+30)*650,j=xx+yy*400;assert.equal(A.m[i],B.m[j],`material seam ${seed}/${x+310+xx},${y+30+yy}`);assert.equal(A.t[i],B.t[j],`tint seam ${seed}/${x+310+xx},${y+30+yy}`);count++;}
 for(const site of A.sites.filter(s=>s.pool&&s.kind==='water'&&Array.isArray(s.bed))){W.waterPoolPoints(site,(wx,wy)=>{const ix=Math.floor(wx)-A.x,iy=Math.floor(wy)-A.y;if(ix>=0&&ix<A.w&&iy>=0&&iy<A.h){const i=ix+iy*A.w;assert.equal(A.m[i],0,'flora and seep changes must not occupy water lattice');water++;}});}
}
assert.ok(extra>100&&changed>extra&&water>500);console.log('PASS expanded gen10 deterministic vegetation / identical water regions and capacity',{count,extra,changed,water,species:[...species]});
