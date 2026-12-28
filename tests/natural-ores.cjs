'use strict';
const assert=require('node:assert/strict');
const E=require('../world-ecology'),W=require('../world-stream'),M=require('../natural-materials');
const ids=[19,20,21,22],{HEMATITE,COPPER_ORE,COAL,GOLD_ORE}=M.ids;
assert.deepEqual([HEMATITE,COPPER_ORE,COAL,GOLD_ORE],ids);
assert.equal(M.burnProducts[COAL],M.ids.ASH);
assert.ok(M.solids[COAL].burnTicks>0&&M.solids[COAL].mass<M.solids[HEMATITE].mass);
assert.ok(M.solids[GOLD_ORE].hard>M.solids[COPPER_ORE].hard);
for(const m of ids)for(const key of ['mass','resistance','hard','tough','compression','bending','heatFlow','heatSoftening','expansion','fractureSpeed','friction'])
 assert.ok(Number.isFinite(M.solids[m][key]),key);
const make=(seed,left,top,width,height,eco)=>{let a=new Uint8Array(width*height);W.fillNaturalTerrain(seed,left,top,width,height,eco,a,width,0,14);return a};
const oe={...E,depthStrataColumn:E.oreStrataColumn};
let overlap=0;
for(const seed of [42,456,2654435769,123,999]){
 const L=-1200,T=120,width=2400,height=610;
 const old=make(seed,L,T,width,height,E),next=make(seed,L,T,width,height,oe);
 const stock=Object.fromEntries(ids.map(m=>[m,0])),exposed={...stock},oldIron=old.filter(m=>m===6).length;
 for(let i=0;i<next.length;i++){
   const a=old[i],b=next[i];
   assert.equal(!a,!b,'void topology preserved');
   if(a!==b)assert.ok([2,6,15].includes(a)&&ids.includes(b),'only solid host material substituted');
   if(ids.includes(b)){
     stock[b]++;
     const x=i%width,y=Math.floor(i/width);
     if((x>0&&!next[i-1])||(x<width-1&&!next[i+1])||(y>0&&!next[i-width])||(y<height-1&&!next[i+width]))exposed[b]++;
   }
 }
 assert.equal(stock[HEMATITE],oldIron);
 for(const m of ids){assert.ok(stock[m]>100,'mineral '+m+' absent in seed '+seed);assert.ok(exposed[m]>0,'no exposed mineral '+m);}
 const X=-316,Y=295,w=203,h=240,tile=make(seed,X,Y,w,h,oe);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  assert.equal(tile[x+y*w],next[X-L+x+(Y-T+y)*width]);overlap++;
 }
 console.log('ore seed',seed,{stock,exposed,oldIron});
}
console.log('PASS deterministic genuine mineral strata without carving change',overlap,'overlap cells');
