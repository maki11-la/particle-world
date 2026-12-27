'use strict';
const assert=require('node:assert/strict'),F=require('../natural-forest'),crypto=require('node:crypto');
const seed=42,surface=x=>110+Math.round(Math.sin(x/28)*3+Math.sin(x/67)*3);
const read=(x,y)=>y<surface(x)?0:y<surface(x)+15?(Math.sin(x/165)>.88?2:1):2;
const eco={climate:(_s,x)=>({temperature:.42,moisture:.60+Math.sin(x/89)*.28})};
function raster(left,top,w,h,z,expanded,allow=()=>true,r=read){
 const m=new Uint8Array(w*h),t=new Uint8Array(w*h),writes=[];
 const d=F.apply({seed,left,top,w,h,zone:()=>({name:z}),eco,surface,read:r,expanded,allow,paint(x,y,k,q){
  assert(x>=left&&x<left+w&&y>=top&&y<top+h);
  const i=x-left+(y-top)*w;m[i]=k;t[i]=q;
  if(k===4||k===5){
   if(y<surface(x))assert(q&128);
   else{assert(k===4&&q===0&&r(x,y));}
  }
 }});
 return {m,t,d,w,h,left,top};
}
function counts(d){const c={};for(const v of d){c[v.type]=(c[v.type]||0)+1;for(const [name,n] of Object.entries(v.forms||{}))c[name]=(c[name]||0)+n;}return c;}
const countM=r=>r.m.filter(v=>v===4||v===5).length;
const hashes=r=>crypto.createHash('sha256').update(r.m).update(r.t).digest('hex');
const z='forest',old=raster(-1800,-10,3600,160,z,false),implicit=raster(-1800,-10,3600,160,z,undefined),full=raster(-1800,-10,3600,160,z,true);
assert.equal(hashes(old),hashes(implicit),'explicit false = default');
assert(hashes(full)!==hashes(old),'actual vegetation changes');
const c=counts(full.d);console.log('expanded forest types',c);
assert(c['hanging-moss']>10&&c['epiphytic-fern']>10&&c['nurse-log-sapling']>10&&c['bark-lichen']>10);
assert(c['rock-lichen']>0&&c['rock-crevice-fern']>0);
assert(countM(full)>=countM(old)*1.05&&countM(full)<=countM(old)*1.12,'denser mixed woodland, bounded plant cells');
assert(c['salal-thicket']>=20&&full.d.filter(v=>v.type==='salal-thicket').every(v=>v.height>=10&&v.height<=22),'layered midstorey shrubs at human scale');
assert(full.d.filter(v=>v.forms).every(v=>Object.values(v.forms).reduce((a,b)=>a+b,0)<=160),'bounded extra cells per host');
const boreal=raster(-1800,-10,3600,160,'boreal',true),bc=counts(boreal.d);
console.log('expanded boreal types',bc);
for(const f of ['sphagnum','cottongrass','reindeer-lichen','berry-dwarf-shrub'])assert(bc[f]>0,f);
let matched=0;
for(const [l,w] of [[-1777,310],[-1299,520],[-311,412],[47,260],[903,193],[1450,310]]){
 const r=raster(l,-6,w,154,z,true);
 for(let y=r.top;y<r.top+r.h;y++)for(let x=l;x<l+w;x++){
  const i=x-l+(y-r.top)*w,j=x-full.left+(y-full.top)*full.w;
  assert.equal(r.m[i],full.m[j],'material seam '+x+','+y);assert.equal(r.t[i],full.t[j],'tint seam '+x+','+y);matched++;
 }
}
// Every final above-ground plant cell has an orthogonal path to native
// ground (or a window edge if its supporting tree was clipped).
const {m,w,h,left,top}=full,seen=new Uint8Array(m.length),q=[];
for(let i=0;i<m.length;i++)if(m[i]===4||m[i]===5){
 const x=left+i%w,y=top+Math.floor(i/w);
 if(y>=surface(x)||read(x,y+1)||read(x-1,y)||read(x+1,y)||x===left||x===left+w-1||y===top||y===top+h-1){seen[i]=1;q.push(i);}
}
for(let j=0;j<q.length;j++){const i=q[j],x=i%w;for(const n of [x?i-1:-1,x<w-1?i+1:-1,i-w,i+w])if(n>=0&&n<m.length&&!seen[n]&&(m[n]===4||m[n]===5)){seen[n]=1;q.push(n);}}
for(let i=0;i<m.length;i++)if(m[i]===4||m[i]===5)assert(seen[i],'unsupported plant '+i);
const blocked=raster(-400,-10,800,160,z,true,d=>d.right<=-100||d.left>=100);
for(let i=0;i<blocked.m.length;i++){const x=blocked.left+i%blocked.w;if(x>=-100&&x<100)assert.equal(blocked.m[i],0);}
const hollow=raster(-400,-10,800,160,z,true,()=>true,(x,y)=>y>=surface(x)&&y<surface(x)+12?0:read(x,y));
assert.equal(countM(hollow),0);
console.log('PASS expanded forms, grounded connection, protected zones, cell cap, seam parity', {old:hashes(old),new:hashes(full),oldCells:countM(old),expandedCells:countM(full),matched});
