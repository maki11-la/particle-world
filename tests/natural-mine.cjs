'use strict';
const assert=require('node:assert/strict'),M=require('../natural-mine'),W=require('../world-stream'),E=require('../world-ecology');
const halo=M.MAX_READ_HALO;
function sample(seed,left,top,w,h,sites){
 const L=left-halo,T=top-halo,Q=w+halo*2,H=h+halo*2,a=new Uint8Array(Q*H);
 W.fillNaturalTerrain(seed,L,T,Q,H,E,a,Q,0,14);
 const read=(x,y)=>x>=L&&x<L+Q&&y>=T&&y<T+H?a[x-L+(y-T)*Q]:-1;
 const edits=new Map();
 const nodes=W.naturalPlan(seed,L,T,Q,H).nodes;
 const features=M.apply({seed,left,top,w,h,eco:E,nodes,read,sites,
  paint:(x,y,m,t)=>{assert.equal(t,0);assert(x>=left&&x<left+w&&y>=top&&y<top+h);edits.set(x+','+y,m);}});
 const final=(x,y)=>edits.get(x+','+y)??read(x,y);
 return {features,edits,read,final};
}
let mines=0,ruins=0,matched=0,carved=0,wood=0,iron=0,lime=0,fixture=null;
for(const seed of [42,456,999,2654435769]){
 const left=-3200,top=190,w=3000,h=950;
 const sites=W.landscapeNatural(seed,left-halo,top-halo,w+2*halo,h+2*halo,E,()=>{},undefined,14);
 const full=sample(seed,left,top,w,h,sites);
 console.log('seed',seed,'sites',full.features.map(v=>[v.kind,v.x,v.y,v.excavated,v.structuralCells]));
 for(const f of full.features){
  if(f.kind==='mine'){mines++;if(!fixture)fixture={seed,x:f.x,y:f.y};}
  else ruins++;
  carved+=f.excavated;
  assert(f.excavated>=20&&f.structuralCells>=12);
  if(f.left<left+10||f.right>=left+w-10||f.top<top||f.bottom>=top+h)continue;
  // The chamber center connects to native air at the mouth and permits
  // an actual moving player envelope (7 x 16 cells) along its drift.
  const dir=Math.sign(f.face[0]-f.entrance[0]);
  assert.equal(full.read(...f.entrance),0,'mouth adjoins existing natural cave');
  for(let u=0;u<f.floorY.length-6;u++){
   // Slide a 7x16 body over the seam. Its feet use the highest floor
   // cell in that footprint, and a ruined pier may rise 5 cells.
   const floor=Math.min(...f.floorY.slice(u,u+7))-6;
   const x=f.entrance[0]+dir*u;
   for(let k=0;k<7;k++)for(let j=1;j<=16;j++)
    assert.equal(full.final(x+k*dir,floor-j),0,'continuous 7x16 gap at '+x+','+floor);
  }
 }
 for(const [key,m] of full.edits){
  const [x,y]=key.split(',').map(Number);
  if(m===4)wood++;else if(m===6)iron++;else if(m===15)lime++;
  // The preservation check uses all actual runtime fluid bed columns,
  // not just distances to their centers.
  for(const p of sites)if(p.pool&&p.bed&&x>=p.leftBank&&x<=p.rightBank)
   assert(!(y>=p.f&&y<=p.bed[x-p.leftBank]),'edits never intersect liquid or floor');
 }
 for(const [l,t,ww,hh] of [[left+230,top+91,340,240],[left+960,top+170,590,290],[left+1700,top+380,600,320],[left+2370,top+550,430,350]]){
  const sub=sample(seed,l,t,ww,hh,sites);
  const expected=[...full.edits].filter(([k])=>{const[x,y]=k.split(',').map(Number);return x>=l&&x<l+ww&&y>=t&&y<t+hh});
  assert.deepEqual([...sub.edits].sort(),expected.sort(),'clipped windows generate identical mine/ruin cells');
  matched+=ww*hh;
 }
}
assert(mines>=4&&ruins>=2&&wood>100&&iron>100&&lime>100&&matched>1e6);
console.log('PASS real drift mine and cave ruin geometry, native passage, liquid exclusion, absolute seams',{mines,ruins,carved,wood,iron,lime,matched,fixture});
