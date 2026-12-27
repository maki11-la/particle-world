const E=require('../world-ecology'),W=require('../world-stream'),C=require('../world-city');const assert=require('node:assert/strict'); const E0={...E,depthStrataColumn:(seed,x,surface)=>E.depthStrataColumn(seed,x,surface,false)};
const w=1200,h=550,seed=42,x=-5200,y=140;
function array(eco,landscape){const a=new Uint8Array(w*h),t=new Uint8Array(w*h);C.fillTerrain(seed,x,y,w,h,eco,a,w,0,10);let sites=[];if(landscape)sites=C.wild.landscape(seed,x,y,w,h,eco,(xx,yy,m,tint=0)=>{const i=xx-x+(yy-y)*w;a[i]=m;t[i]=tint;});return {a,t,sites}}
const old=array(E0,false),now=array(E,false);
let changed=0,edgesBefore=0,edgesAfter=0,short=0,long=0;
function diffEdges(arr){let n=0;for(let i=0;i<arr.length;i++){const v=arr[i];if(v===0)continue;if(i%w&&arr[i-1]!==0&&arr[i-1]!==v)n++;if(i>=w&&arr[i-w]!==0&&arr[i-w]!==v)n++;}return n}
for(let a=0;a<w;a++){let run=0;for(let j=0;j<h;j++){const i=a+j*w,m=old.a[i],n=now.a[i];assert.equal(!m,!n,'cave opening changed');if(m!==n){changed++;run++}else if(run){if(run<=3)short+=run;else long+=run;run=0}}}
edgesBefore=diffEdges(old.a);edgesAfter=diffEdges(now.a);
const A=array(E0,true),B=array(E,true);assert.deepEqual(A.sites,B.sites);
let water=0;for(const site of A.sites.filter(s=>s.kind==='water'&&s.pool&&Array.isArray(s.bed)))W.waterPoolPoints(site,(xx,yy)=>{const a=Math.floor(xx)-x,b=Math.floor(yy)-y;if(a>=0&&b>=0&&a<w&&b<h){assert.equal(A.a[a+b*w],B.a[a+b*w],'liquid cell changed');water++}});
assert(water>0);

const stats=[[],[]];for(let i=0;i<8;i++){for(const k of [i%2,1-i%2]){const t=performance.now();array(k?E:E0,true);stats[k].push(performance.now()-t);}}
function med(a){return a.sort((a,b)=>a-b)[Math.floor(a.length/2)]}
console.log({changed,share:changed/(w*h),edgesBefore,edgesAfter,short,long,ms:stats.map(med),siteCount:A.sites.length,water});
assert(changed>1000&&changed<w*h*.07&&short>long&&edgesAfter>edgesBefore*1.10);
