/* Particle World · Coordinate geometry only. No built-in world placement. */
(function(root){
 'use strict';

 const int=Number.isSafeInteger;
 const idPattern=/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/;
 const validId=id=>typeof id==='string'&&idPattern.test(id);
 const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);

 // Existing solver scratch uses signed Int32 indices and Number pair keys
 // min(i,j)*N+max(i,j). This is the latter's exactness ceiling, not a
 // sensible allocation size. The layout module never allocates a grid.
 const MAX_SOLVER_CELLS=Math.floor(Math.sqrt(Number.MAX_SAFE_INTEGER+1));

 // Interpret old packed coordinates only. They are not plane placement,
 // compass order, current zone membership, or an authorization to move it.
 const LEGACY_GRID=Object.freeze({roomWidth:310,height:132,groundY:112,minRooms:3});
 const LEGACY_REGION_IDS=Object.freeze(['hall','workshop','archive','factory','lab','ruin','trial']);
 const LEGACY_ANCHORS=Object.freeze(LEGACY_REGION_IDS.map((regionId,slot)=>Object.freeze({
  regionId,slot,packedX:slot*LEGACY_GRID.roomWidth
 })));

 function decodeLegacyCell(index,width,height){
  const {roomWidth,minRooms}=LEGACY_GRID;
  if(!int(index)||!int(width)||height!==LEGACY_GRID.height||width%roomWidth!==0||
     width<minRooms*roomWidth||width>LEGACY_REGION_IDS.length*roomWidth||
     index<0||index>=width*height)return null;
  const packedX=index%width,anchor=LEGACY_ANCHORS[Math.floor(packedX/roomWidth)];
  return {regionId:anchor.regionId,x:packedX-anchor.packedX,y:Math.floor(index/width)};
 }

 function readBounds(raw,label){
  if(!record(raw))throw new TypeError(label+' needs bounds');
  const {x0,y0,x1,y1}=raw;
  if(![x0,y0,x1,y1].every(int))throw new TypeError(label+' needs integer bounds');
  if(x0>=x1||y0>=y1||!int(x1-x0)||!int(y1-y0))throw new RangeError(label+' has invalid bounds');
  return Object.freeze({x0:x0||0,y0:y0||0,x1:x1||0,y1:y1||0});
 }
 const contains=(b,x,y)=>x>=b.x0&&x<b.x1&&y>=b.y0&&y<b.y1;
 const encloses=(a,b)=>a.x0<=b.x0&&a.y0<=b.y0&&a.x1>=b.x1&&a.y1>=b.y1;
 const overlaps=(a,b)=>a.x0<b.x1&&b.x0<a.x1&&a.y0<b.y1&&b.y0<a.y1;
 const pointLike=p=>record(p)&&validId(p.planeId)&&int(p.x)&&int(p.y);
 const point=(planeId,x,y)=>({planeId,x:x||0,y:y||0});

 // A region can contain disjoint boxes on a plane. Bounds are half-open
 // and are classification only, never collision edges. The independent
 // anchor says where the original local (0,0) is in world space.
 function createLayout(spec){
  if(!record(spec)||!Array.isArray(spec.planes)||!spec.planes.length||!Array.isArray(spec.regions))
   throw new TypeError('A layout needs planes and regions');
  const planeById=new Map(),regionById=new Map(),boxesByPlane=new Map();
  const planes=Array.from(spec.planes,raw=>{
   if(!record(raw)||!validId(raw.id)||planeById.has(raw.id))throw new TypeError('Invalid or duplicate plane ID');
   const p=Object.freeze({id:raw.id,bounds:readBounds(raw.bounds,'Plane '+raw.id)});
   planeById.set(p.id,p);boxesByPlane.set(p.id,[]);
   return p;
  });
  const regions=Array.from(spec.regions,raw=>{
   if(!record(raw)||!validId(raw.id)||regionById.has(raw.id))throw new TypeError('Invalid or duplicate region ID');
   const plane=planeById.get(raw.planeId);
   if(!plane)throw new RangeError('Unknown plane for region '+raw.id);
   if(!record(raw.anchor)||!int(raw.anchor.x)||!int(raw.anchor.y)||!Array.isArray(raw.bounds)||!raw.bounds.length)
    throw new TypeError('Region '+raw.id+' needs an integer anchor and bounds');
   const anchor=Object.freeze({x:raw.anchor.x||0,y:raw.anchor.y||0});
   if(!contains(plane.bounds,anchor.x,anchor.y))throw new RangeError('Anchor outside plane for region '+raw.id);
   const boxes=boxesByPlane.get(plane.id);
   const bounds=Array.from(raw.bounds,rawBounds=>{
    const b=readBounds(rawBounds,'Region '+raw.id);
    if(!encloses(plane.bounds,b))throw new RangeError('Region '+raw.id+' outside its plane');
    if(boxes.some(other=>overlaps(b,other.bounds)))throw new RangeError('Overlapping region bounds in '+plane.id);
    boxes.push({id:raw.id,bounds:b});
    return b;
   });
   const r=Object.freeze({id:raw.id,planeId:plane.id,anchor,bounds:Object.freeze(bounds)});
   regionById.set(r.id,r);
   return r;
  });

  function containsPoint(p){
   if(!pointLike(p))return false;
   const plane=planeById.get(p.planeId);
   return !!plane&&contains(plane.bounds,p.x,p.y);
  }
  function regionAt(p){
   if(!containsPoint(p))return null;
   return boxesByPlane.get(p.planeId).find(b=>contains(b.bounds,p.x,p.y))?.id??null;
  }
  function toWorld(regionId,x,y){
   const r=regionById.get(regionId);
   if(!r||!int(x)||!int(y))return null;
   const p=point(r.planeId,r.anchor.x+x,r.anchor.y+y);
   return containsPoint(p)?p:null;
  }
  function toLocal(regionId,p){
   const r=regionById.get(regionId);
   if(!r||r.planeId!==p?.planeId||!containsPoint(p))return null;
   return {x:p.x-r.anchor.x||0,y:p.y-r.anchor.y||0};
  }

  function createWindow(planeId,rawBounds){
   const plane=planeById.get(planeId);
   if(!plane)throw new RangeError('Unknown solver window plane');
   const bounds=readBounds(rawBounds,'Solver window');
   if(!encloses(plane.bounds,bounds))throw new RangeError('Solver window outside plane');
   const width=bounds.x1-bounds.x0,height=bounds.y1-bounds.y0;
   const size=width*height;
   if(!int(size)||size>MAX_SOLVER_CELLS)throw new RangeError('Solver window exceeds safe index capacity');
   function indexOf(p){
    if(p?.planeId!==planeId||!pointLike(p)||!contains(bounds,p.x,p.y))return null;
    return (p.y-bounds.y0)*width+(p.x-bounds.x0);
   }
   function pointOf(i){
    if(!int(i)||i<0||i>=size)return null;
    return point(planeId,bounds.x0+i%width,bounds.y0+Math.floor(i/width));
   }
   return Object.freeze({planeId,bounds,width,height,size,indexOf,pointOf});
  }

  return Object.freeze({
   planes:Object.freeze(planes),regions:Object.freeze(regions),
   containsPoint,regionAt,toWorld,toLocal,createWindow
  });
 }

 const api=Object.freeze({LEGACY_GRID,LEGACY_REGION_IDS,LEGACY_ANCHORS,MAX_SOLVER_CELLS,decodeLegacyCell,createLayout});
 if(typeof module!=='undefined')module.exports=api;else root.ParticleWorldLayout=api;
})(typeof window==='undefined'?globalThis:window);
