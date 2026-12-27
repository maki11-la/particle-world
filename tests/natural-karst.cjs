'use strict';
const assert=require('node:assert/strict'),K=require('../natural-karst'),W=require('../world-stream'),E=require('../world-ecology');
function native(seed,left,top,w,h){
 const a=new Uint8Array(w*h);
 W.fillNaturalTerrain(seed,left,top,w,h,E,a,w,0,8);
 return (x,y)=>x>=left&&x<left+w&&y>=top&&y<top+h?a[x-left+(y-top)*w]:-1;
}
function run(seed,left,top,w,h,sites){
 const p=K.MAX_READ_HALO;
 const read=native(seed,left-p,top-p,w+2*p,h+2*p),added=new Map();
 const nodes=W.naturalPlan(seed,left,top,w,h).nodes;
 const detail=W.detailPlan(seed,left,top,w,h).nodes;
 const out=K.apply({seed,left,top,w,h,eco:E,nodes:[...nodes,...detail],read,sites,
  paint:(x,y,m,tint)=>{assert.equal(tint,0);assert(x>=left&&x<left+w&&y>=top&&y<top+h);added.set(x+','+y,m)}});
 return {added,read,out,nodes:[...nodes,...detail]};
}
let transformed=0,formations=0,rooted=0,matched=0,gravel=0,rimstone=0,fixture=null;
for(const seed of [42,999]){
 const l=-4200,t=180,w=3600,h=540;
 // Real site metadata from the production generator, deliberately using
 // the same canonical surrounding metadata for clipped windows.
 const sites=W.landscapeNatural(seed,l-260,t-180,w+520,h+360,E,()=>{},undefined,8);
 const full=run(seed,l,t,w,h,sites);
 const feature=full.out.chambers[0];if(feature&&!fixture)fixture={seed,x:feature.x,y:feature.y};
 transformed+=full.out.rock;gravel+=full.out.gravel;formations+=full.out.formations.length;rimstone+=full.out.rimstone;
 for(const [key,m] of full.added){
  const [x,y]=key.split(',').map(Number),old=full.read(x,y);
  assert(m===K.LIMESTONE||m===K.GRAVEL);
  // New protrusions are only limestone and have a real vertical root,
  // directly through their own contiguous column, not an isolated decal.
  if(old===0){
   assert.equal(m,K.LIMESTONE);rooted++;
   let attached=false;
   for(const d of [-1,1])for(let i=1;i<=17;i++){
    if(full.read(x,y+i*d)>0){attached=true;break}
    if(full.added.get(x+','+(y+i*d))!==K.LIMESTONE)break;
   }
   assert(attached,'new rock attached to native roof or floor '+key);
   for(const s of sites)if(s.kind==='water'&&s.pool&&s.buried)
    assert(!(x>=s.leftBank&&x<=s.rightBank&&y>=s.f&&y<s.bed[x-s.leftBank]),'no fluid displaced');
  }else{
   assert(old!==6&&old!==11&&old>0,'ore and ice retained');
  }
 }
 // A 24-cell central passage, or the entire original air span if narrower,
 // remains at all columns carrying a new formation at a native chamber.
 for(const f of full.out.formations){
  const n=full.nodes.find(n=>n.id===f.node);if(!n)continue;
  const x=f.x; if(x<l||x>=l+w)continue;
  for(let y=n.y-11;y<=n.y+12;y++)if(y>=t&&y<t+h&&full.read(x,y)===0)
   assert(!full.added.has(x+','+y),'clear center retained');
 }
 // Real-world coordinate clipping must give identical deposits.
 for(const [x,y,ww,hh] of [[l+980,t+60,410,238],[l+1210,t+190,620,190],[l+2700,t+120,500,300]]){
  const sub=run(seed,x,y,ww,hh,sites);
  const expected=new Map([...full.added].filter(([key])=>{const [a,b]=key.split(',').map(Number);return a>=x&&a<x+ww&&b>=y&&b<y+hh}));
  assert.deepEqual([...sub.added].sort(),[...expected].sort(),'absolute-world clipped seam');
  matched+=ww*hh;
 }
}
// Explicit dry, cold, volcanic candidates cannot produce dripstone.
const demo={id:'demo',x:-2000,y:300,rx:42,ry:35};
const fake=(temperature,moisture,geothermal=0)=>({climate:()=>({temperature,moisture,geothermal})});
for(const eco of [fake(.5,.1),fake(.2,.9),fake(.8,.9,.8)]){
 const r=K.apply({seed:42,left:-2050,top:250,w:100,h:100,eco,nodes:[demo],read:()=>2,paint:()=>assert.fail('dry/cold/hot cave did not generate')});
 assert.equal(r.rock,0);
}
assert(transformed>10000&&formations>=10&&rooted>100&&gravel>100&&matched>500000);
console.log('PASS native karst limestone, rooted dripstones, 24-cell clearance, dry/hot exclusion, seams', {transformed,formations,rooted,gravel,rimstone,matched,fixture});
