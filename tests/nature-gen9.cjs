const assert=require('node:assert/strict'),C=require('../world-city'),E=require('../world-ecology'),W=require('../world-stream');
function gen(seed,x,y,w,h){const m=new Uint8Array(w*h),t=new Uint8Array(w*h);C.fillTerrain(seed,x,y,w,h,E,m,w,0,9);const sites=C.nature.landscape(seed,x,y,w,h,E,(wx,wy,mat,tint=0)=>{const i=wx-x+(wy-y)*w;m[i]=mat;t[i]=tint});return {m,t,sites,x,y,w,h}}
const materials=new Set();let count=0,marsh=0,water=0;
for(const [seed,x,y] of [[42,-1240,0],[42,-3500,0],[42,-4500,0],[42,-6000,0],[42,-21500,0],[42,-2200,184],[42,-1200,325],[999,-5000,400],[1,-7000,0],[456,3000,40]]){
 const A=gen(seed,x,y,650,250),B=gen(seed,x+310,y+30,400,160);for(const m of A.m)materials.add(m);
 for(let yy=0;yy<160;yy++)for(let xx=0;xx<340;xx++){let i=(xx+310)+(yy+30)*650,j=xx+yy*400;assert.equal(A.m[i],B.m[j],`material seam ${seed}/${x+310+xx},${y+30+yy}`);assert.equal(A.t[i],B.t[j],`tint seam ${seed}/${x+310+xx},${y+30+yy}`);count++;}
 for(const site of A.sites.filter(s=>s.marsh)){marsh++;assert.equal(site.kind,'water');assert.ok(site.stock>=45&&site.depth<=14);let free=0;W.waterPoolPoints(site,(wx,wy)=>{const ix=Math.floor(wx)-A.x,iy=Math.floor(wy)-A.y;if(ix>=0&&ix<A.w&&iy>=0&&iy<A.h){assert.equal(A.m[ix+iy*A.w],0,'marsh volume stays real free air');free++;}});water+=free;}
}
for(const m of [1,2,3,4,5,6,11,12,13,14,15,16])assert.ok(materials.has(m),'missing material '+m);
assert.ok(marsh>0&&water>45);console.log('PASS integrated nature gen9', {count,materials:[...materials],marsh,water});
