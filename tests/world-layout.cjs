'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const M=require('../expedition.js');
const L=require('../world-layout.js');
const {createLayout,MAX_SOLVER_CELLS}=L;
const box=(x0,y0,x1,y1)=>({x0,y0,x1,y1});
const xy=(planeId,x,y)=>({planeId,x,y});
const part=(id,planeId,x,y,...bounds)=>({id,planeId,anchor:{x,y},bounds});
const atlas={
 planes:[{id:'surface',bounds:box(-20,-16,32,32)},{id:'rear',bounds:box(-20,-16,32,32)}],
 regions:[
  part('west','surface',-20,-16,box(-20,-16,0,32)),
  part('upper','surface',0,-10,box(0,-16,12,0),box(16,-16,32,0)),
  part('below','surface',0,0,box(0,0,32,32)),
  part('rear-zone','rear',-10,-8,box(-20,-16,32,32))
 ]
};
const layout=createLayout(atlas);
assert.deepEqual(layout.regions.map(r=>r.id),['west','upper','below','rear-zone']);
const at=(x,y,planeId='surface')=>layout.regionAt(xy(planeId,x,y));
assert.equal(at(-20,31),'west');
assert.equal(at(-1,-1),'west');
assert.equal(at(0,-1),'upper');
assert.equal(at(0,0),'below','the same X can be in vertically distinct regions in one plane');
assert.equal(at(12,-1),null,'new geography is allowed to leave neutral space');
assert.equal(at(16,-1),'upper','one region may contain disjoint rectangles');
assert.equal(at(0,0,'rear'),'rear-zone','same signed XY on another plane is separate');
for(const [x,y] of [[-21,0],[32,0],[0,-17],[0,32],[.5,0],[Number.MAX_SAFE_INTEGER+1,0]])assert.equal(at(x,y),null);
assert.equal(layout.regionAt({x:0,y:0}),null);
assert.equal(layout.regionAt(xy('not-declared',0,0)),null);
assert.equal(layout.containsPoint(xy('surface',12,-1)),true);
assert.equal(layout.containsPoint(xy('surface',32,-1)),false);
assert.deepEqual(layout.toWorld('upper',0,9),xy('surface',0,-1));
assert.deepEqual(layout.toWorld('upper',0,10),xy('surface',0,0),'local translation does not wall off region metadata');
assert.deepEqual(layout.toLocal('upper',xy('surface',0,0)),{x:0,y:10});
assert.deepEqual(layout.toLocal('upper',xy('surface',-20,31)),{x:-20,y:41});
assert.equal(layout.toLocal('upper',xy('rear',0,0)),null);
assert.equal(layout.toWorld('upper',32,0),null);
assert.equal(layout.toWorld('unknown',0,0),null);
assert.equal(layout.toWorld('upper',1/2,0),null);
assert.equal(layout.toWorld('upper',0,Number.MAX_SAFE_INTEGER),null);

const win=layout.createWindow('surface',box(-4,-5,9,4));
assert.deepEqual([win.width,win.height,win.size],[13,9,117]);
assert.equal(win.indexOf(xy('surface',-4,-5)),0);
assert.equal(win.indexOf(xy('surface',8,3)),116);
assert.equal(win.indexOf(xy('surface',9,-5)),null,'end-of-row coordinate cannot alias the following row');
assert.equal(win.indexOf(xy('surface',-5,-4)),null,'left overflow cannot alias the previous row');
assert.equal(win.indexOf(xy('surface',-4,4)),null);
assert.equal(win.indexOf(xy('rear',-4,-5)),null);
assert.equal(win.indexOf({x:-4,y:-5}),null);
for(let i=0;i<win.size;i++){
 const p=win.pointOf(i);
 assert.equal(win.indexOf(p),i);
 assert.deepEqual(p,xy('surface',-4+i%13,-5+Math.floor(i/13)));
}
for(const i of [-1,117,NaN,Infinity,.5,'1',null])assert.equal(win.pointOf(i),null);
const shifted=layout.createWindow('surface',box(-2,-3,6,3)),stable=xy('surface',0,0);
assert.notEqual(win.indexOf(stable),shifted.indexOf(stable),'solver indices are not persistent addresses');
assert.deepEqual(shifted.pointOf(shifted.indexOf(stable)),stable);
assert.throws(()=>layout.createWindow('rear',box(-21,0,32,10)),/outside plane/);
assert.throws(()=>layout.createWindow('unknown',box(0,0,1,1)),/Unknown/);
assert.throws(()=>layout.createWindow('rear',box(0,0,0,1)),/invalid bounds/);

const numeric=Number.MAX_SAFE_INTEGER;
const huge=createLayout({planes:[
 {id:'line',bounds:box(0,0,MAX_SOLVER_CELLS+1,1)},
 {id:'edge',bounds:box(-numeric,numeric-12,-numeric+12,numeric)}
],regions:[part('end','edge',-numeric+4,numeric-4,box(-numeric,numeric-12,-numeric+12,numeric))]});
const capped=huge.createWindow('line',box(0,0,MAX_SOLVER_CELLS,1));
assert.equal(capped.indexOf(xy('line',MAX_SOLVER_CELLS-1,0)),MAX_SOLVER_CELLS-1);
assert.throws(()=>huge.createWindow('line',box(0,0,MAX_SOLVER_CELLS+1,1)),/safe index capacity/);
assert.ok(BigInt(MAX_SOLVER_CELLS)**2n-1n<=BigInt(numeric));
assert.ok(BigInt(MAX_SOLVER_CELLS+1)**2n-1n>BigInt(numeric));
const edge=huge.createWindow('edge',huge.planes[1].bounds);
const far=huge.toWorld('end',-4,3);
assert.deepEqual(far,xy('edge',-numeric,numeric-1));
assert.deepEqual(huge.toLocal('end',far),{x:-4,y:3});
assert.deepEqual(edge.pointOf(edge.indexOf(far)),far);

function rejected(edit,message){
 const bad=structuredClone(atlas);edit(bad);assert.throws(()=>createLayout(bad),message);
}
assert.throws(()=>createLayout(null),/planes and regions/);
assert.throws(()=>createLayout({planes:[],regions:[]}),/planes and regions/);
assert.throws(()=>createLayout({planes:new Array(1),regions:[]}),/plane ID/);
rejected(d=>d.planes.push(structuredClone(d.planes[0])),/duplicate plane/);
rejected(d=>d.regions.push(structuredClone(d.regions[0])),/duplicate region/);
rejected(d=>{d.regions[0].planeId='unknown'},/Unknown plane/);
rejected(d=>{d.regions[0].anchor.x=-21},/Anchor outside plane/);
rejected(d=>{d.regions[0].anchor.x=-19.5},/integer anchor/);
rejected(d=>{d.planes[0].bounds.x0=-numeric;d.planes[0].bounds.x1=numeric},/invalid bounds/);
rejected(d=>{d.planes[0].bounds.x1=-20},/invalid bounds/);
rejected(d=>{d.regions[0].bounds[0].x1=1},/Overlapping/);
rejected(d=>{d.regions[1].bounds.push(box(10,-1,20,0))},/Overlapping/);
rejected(d=>{d.regions[0].bounds[0].x0=-21},/outside its plane/);
rejected(d=>{d.regions[0].bounds[0].y1=Infinity},/integer bounds/);
rejected(d=>{d.regions[0].bounds=new Array(1)},/needs bounds/);
rejected(d=>{d.regions[0].bounds=[]},/needs an integer anchor and bounds/);
const neutral=createLayout({planes:[{id:'neutral',bounds:box(0,0,1,1)}],regions:[]});
assert.equal(neutral.regionAt(xy('neutral',0,0)),null);
assert.equal(neutral.createWindow('neutral',box(0,0,1,1)).indexOf(xy('neutral',0,0)),0);
const copy=createLayout(atlas);
atlas.regions[0].bounds[0].x1=-9;atlas.regions[0].anchor.y=123;atlas.planes[0].bounds.x0=5;
assert.equal(copy.regionAt(xy('surface',-1,1)),'west','caller mutation is not layout mutation');
assert.deepEqual(copy.toWorld('west',0,0),xy('surface',-20,-16));
assert.throws(()=>{copy.regions[0].bounds[0].x0=4},TypeError);
assert.throws(()=>{copy.planes[0].id='corrupt'},TypeError);

// Geometry companion to the disposable native solver proof: explicit test
// placements for three synthetic regions, never a production default.
// The browser proof walked both seams and fell when real support was removed.
const proof=createLayout({planes:[{id:'fixture',bounds:box(0,-112,930,20)}],
 regions:[
  part('westFixture','fixture',0,-112,box(0,-112,310,20)),
  part('centerFixture','fixture',310,-112,box(310,-112,620,20)),
  part('eastFixture','fixture',620,-112,box(620,-112,930,20))
 ]});
const terrain=proof.createWindow('fixture',proof.planes[0].bounds);
for(const [left,right,x] of [['westFixture','centerFixture',310],['centerFixture','eastFixture',620]]){
 const before=xy('fixture',x-1,-70),after=xy('fixture',x,-70);
 assert.deepEqual([proof.regionAt(before),proof.regionAt(after)],[left,right]);
 assert.equal(terrain.indexOf(after)-terrain.indexOf(before),1);
 assert.equal(terrain.indexOf(xy('fixture',x,18))-terrain.indexOf(xy('fixture',x,17)),930);
}
assert.deepEqual(proof.toWorld('westFixture',28,112),xy('fixture',28,0));
assert.deepEqual(proof.toWorld('eastFixture',96,68),xy('fixture',716,-44));

const sandbox={window:{}};
vm.runInNewContext(fs.readFileSync(require.resolve('../world-layout.js'),'utf8'),sandbox);
assert.equal(typeof sandbox.window.ParticleWorldLayout.createLayout,'function');
assert.deepEqual(Object.keys(sandbox.window),['ParticleWorldLayout'],'script tag exports only its standalone API');
console.log('PASS MAP-017 pure layout: explicit signed planes/regions, finite storage roundtrip, immutable validation, three-region geometry and browser export');
