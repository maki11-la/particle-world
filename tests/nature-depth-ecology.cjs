'use strict';
const assert=require('node:assert/strict'),E=require('../world-ecology'),N=require('../natural-regions'),W=require('../world-stream'),C=require('../world-city');
const depths=[[35,80],[80,180],[180,340],[340,650]];
const counts=depths.map(()=>new Array(17).fill(0)),old=depths.map(()=>new Array(17).fill(0));
for(const seed of [42,123,999])for(let x=-14000;x<14000;x+=47){
 const s=W.naturalSurface(seed,x),f=E.depthStrataColumn(seed,x,s),g=E.biomeStrataColumn(seed,x,s);
 depths.forEach(([lo,hi],i)=>{for(let d=lo;d<hi;d+=4){counts[i][f(s+d)]++;old[i][g(s+d)]++;}});
}
const pct=(a,ids)=>ids.reduce((s,i)=>s+a[i],0)/a.reduce((s,n)=>s+n,0);
assert(pct(counts[0],[1,3,12,13])>.15);
assert(pct(counts[2],[1,3,12,13])<pct(counts[0],[1,3,12,13])*.4);
assert.equal(pct(counts[3],[1,3,12,13]),0);
assert(pct(counts[3],[2,6,15])===1);assert(pct(counts[3],[15])>.12&&pct(counts[3],[15])<.55);assert(pct(counts[3],[6])>.02);
const cl={organic:.6,moisture:.7,geothermal:.4},entrances=[{x:0,y:93}];
assert(N.caveLife(0,130,100,cl,entrances).green);
assert(!N.caveLife(250,130,100,cl,entrances).green);
assert(N.caveLife(250,130,100,cl,entrances).roots);
assert(!N.caveLife(250,190,100,cl,entrances).roots);
assert.equal(N.caveLife(0,500,100,cl,entrances).fungi,0);
assert(N.caveLife(0,500,100,cl,entrances,true).fungi>0);
const start=performance.now(),w=1600,h=550,x=-5500,y=80;
const run=g=>{const m=new Uint8Array(w*h),tag=new Uint8Array(w*h);C.fillTerrain(42,x,y,w,h,E,m,w,0,g);(g===10?C.wild:C.nature).landscape(42,x,y,w,h,E,(wx,wy,mat,t=0)=>{const i=wx-x+(wy-y)*w;m[i]=mat;tag[i]=t;});return{m,tag};};
const t0=performance.now();run(9);const t1=performance.now();const A=run(10);const t2=performance.now();let deepGreen=0,deepFungi=0;
for(let i=0;i<A.m.length;i++){
 const t=A.tag[i];if(!(t&128))continue;
 const wx=x+i%w,wy=y+Math.floor(i/w),d=wy-W.naturalSurface(42,wx);
 if(d>100&&A.m[i]===5&&(t&127)===0)deepGreen++;
 if(d>100&&A.m[i]===5&&(t&127)===12)deepFungi++;
}
assert.equal(deepGreen,0);
console.log('PASS depth material progression / cave ecology',{distribution:counts.map(a=>({loose:pct(a,[1,3,12,13]),limestone:pct(a,[15]),ore:pct(a,[6])})),oldDeepLoose:pct(old[3],[1,3,12,13]),deepGreen,deepFungi,pcGenerationMs:[t1-t0,t2-t1]});
