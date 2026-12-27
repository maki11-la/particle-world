'use strict';
const assert=require('node:assert/strict');
const V=require('../volcanic-surface.js');
const lava=9;
const drop=(x,y,vx=0,vy=0,m=lava)=>({x,y,vx,vy,m,t:1});
function pool(x0=0,y0=0,n=15,h=5){
  const ds=[];
  for(let j=0;j<h;j++)for(let i=0;i<n;i++)ds.push(drop(x0+i*1.13+(j%2?.565:0),y0+j*.98));
  return ds;
}
const ds=pool();
const water=drop(2,2,0,0,'water');
ds.push(water);
V.init(ds);
const p=ds[7],below=ds[22],edge=ds[0];
assert(p.skin>.75,'well supported exposed surface cools into dark skin');
assert.equal(below.skin,0,'interior stays molten');
assert(edge.skin<p.skin,'unsupported hot edge can show between crust plates');
assert.equal(water.skin,undefined,'only lava changes');
assert.equal(p.t,1,'thermal material state not overwritten');
assert.equal(ds.length,76,'no fabricated fluid or terrain');
assert(V.viscosityScale(p)>2&&V.viscosityScale(below)===1);
// Saved skin remains saved across a new init.
p.skin=.47; V.init(ds);
assert.equal(p.skin,.47);
// Common translation is not strain; after thermal updates, the skin reforms.
for(const d of ds)if(d.m===lava)d.vx=.28;
for(let i=0;i<10;i++)V.step(ds);
const settled=p.skin;
assert(settled>.7,'translation does not tear');
ds[8].vx=1.0; V.step(ds);
assert(p.skin<settled*.55,'extensional strain creates a hot local fissure');
// A new layer over a previously exposed drop buries/remelts its skin.
p.skin=.9; ds.push(drop(p.x,p.y-.98));
V.step(ds);
assert(p.skin<.5,'submerging skin remelts');
for(let i=0;i<10;i++)V.step(ds);
assert(p.skin<.01,'submerged skin eventually disappears');
// Two pools may share a horizontal coordinate, but neither is misclassified.
const stacked=[...pool(30,10),...pool(30,40)];
V.init(stacked);
assert(stacked[7].skin>.75&&stacked[75+7].skin>.75);
// A ceiling of real stone prevents a hidden roof-touching drop from cooling.
const roofed=pool(0,10);V.init(roofed,lava,(x,y)=>y<=9);
assert.equal(roofed[7].skin,0);
const solo=drop(4,2,.4,-.9);V.init([solo]);
assert.equal(solo.skin,0,'hot detached spatter is not a dark crust plate');
// Rendering is derived only from present drops; an empty gap remains empty.
const first=drop(2.5,4),second=drop(7.5,5);
first.skin=.8;second.skin=.2;
const cols=V.surfaceColumns([first,second,water],0,10);
assert.equal(cols.y[2],4);
assert(Math.abs(cols.skin[2]-.8)<1e-6);
assert.equal(cols.y[4],Infinity);assert.equal(cols.y[5],Infinity);
assert.equal(cols.y[7],5);
assert.equal(V.surfaceColumns(stacked,30,20,9,30,60).y[5],40);
// Invariance under crop origin and coordinate offset, with no material or
// velocity mutations from classification.
const shifted=pool(100,200);V.init(shifted);
const same=pool();V.init(same);
for(let i=0;i<same.length;i++)assert(Math.abs(same[i].skin-shifted[i].skin)<1e-12);
assert.deepEqual(shifted.map(({x,y,vx,vy,m,t})=>[vx,vy,m,t]),same.map(({x,y,vx,vy,m,t})=>[vx,vy,m,t]));
console.log('PASS real lava exposed crust, shear tearing, remelting, stacked reservoirs, roof occlusion, empty gaps, save/init, translation parity');
