const assert=require('node:assert/strict');
const W=require('../world-stream'),E=require('../world-ecology'),C=require('../world-city');
// Verify complete trees on the edges of a paved district. The city may
// omit a plant, but must never leave half a crown or a severed root system.
let kept=0,excluded=0,checked=0;
for(const seed of [0,1,42,123,456,777,991,0xffffffff,0x9e3779b9]){
 const left=1050,top=-40,w=3400,h=220;
 const natural=new Uint8Array(w*h),urban=new Uint8Array(w*h),filtered=new Uint8Array(w*h),plants=[];
 const cell=(x,y)=>x-left+(y-top)*w;
 W.fillNaturalTerrain(seed,left,top,w,h,E,natural,w,0,4);
 let current=null;
 W.landscapeNatural(seed,left,top,w,h,E,(x,y,m)=>{natural[cell(x,y)]=m;if(current)current.cells.push([x,y,m]);},undefined,4,p=>{current={...p,cells:[]};plants.push(current);return true;});
 C.fillTerrain(seed,left,top,w,h,E,urban,w,0);
 C.landscape(seed,left,top,w,h,E,(x,y,m)=>{urban[cell(x,y)]=m;});
 const ps=C.plans(seed,left-70,left+w+70);
 const conflict=p=>ps.some(d=>{
  for(let x=p.left;x<p.right;x++)if(C.roadAt(d,x))return true;
  return d.buildings.some(b=>p.right>b.x-16&&p.left<b.x+b.w+16);
 });
 W.fillNaturalTerrain(seed,left,top,w,h,E,filtered,w,0,4);
 W.landscapeNatural(seed,left,top,w,h,E,(x,y,m)=>{filtered[cell(x,y)]=m;},undefined,4,p=>!conflict(p));
 for(const p of plants){
  if(p.type!=='tree'||p.left<left||p.right>left+w||p.top<top||p.bottom>top+h)continue;
  const leaves=p.cells.filter(c=>c[2]===5);
  if(conflict(p)){
   // A nearby allowed tree can legitimately overlap a few leaf cells.
   // Test every exclusive upper crown cell, far above any street planter.
   const exclusive=leaves.filter(([x,y])=>y<p.f-25&&filtered[cell(x,y)]!==5);
   assert.ok(exclusive.length>0);
   for(const [x,y] of exclusive)assert.notEqual(urban[cell(x,y)],5,'urban area must omit exclusive crown cells '+seed+' '+p.x);
   excluded++;
  }else{
   for(const [x,y] of p.cells)assert.equal(urban[cell(x,y)],filtered[cell(x,y)],'unobstructed tree stays intact '+seed+' '+p.x);
   kept++;
  }
  checked+=leaves.length;
 }
}
assert.ok(kept>5&&excluded>5&&checked>1000);
console.log('PASS city preserves entire allowed trees and suppresses conflicting trees',{kept,excluded,checked});
