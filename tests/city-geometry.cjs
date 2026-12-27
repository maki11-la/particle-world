const assert=require('node:assert/strict');
const City=require('../world-city'),World=require('../world-stream'),Eco=require('../world-ecology');
function raster(seed,left,top,w,h,natural=false){
 const a=new Uint8Array(w*h),set=(x,y,m)=>a[(y-top)*w+x-left]=m;
 if(natural)World.fillNaturalTerrain(seed,left,top,w,h,Eco,a,w,0,4);
 else City.fillTerrain(seed,left,top,w,h,Eco,a,w,0);
 // The city intentionally omits a whole plant that conflicts with a
 // paved or built parcel. Compare its unsupported terrain with the
 // natural baseline after that explicit vegetation-only exclusion.
 const ps=natural?City.plans(seed,left-70,left+w+70):[];
 const allow=plant=>!ps.some(d=>{
  for(let x=plant.left;x<plant.right;x++)if(City.roadAt(d,x))return true;
  return d.buildings.some(b=>plant.right>b.x-16&&plant.left<b.x+b.w+16);
 });
 const sites=natural?World.landscapeNatural(seed,left,top,w,h,Eco,set,undefined,4,allow):City.landscape(seed,left,top,w,h,Eco,set);
 return {a,sites,get:(x,y)=>a[(y-top)*w+x-left]};
}
let compared=0,buildings=0,sites=0,gateCells=0,supports=0,roadBearing=0,openRoad=0,stairs=0,furniture=0,porches=0,doors=0;
const scale=City.SCALE;
assert.equal(scale.humanH,16);assert.equal(scale.humanW,7);
assert.ok(scale.metresPerCell*scale.stairRiser<=.23&&scale.metresPerCell*scale.stairTread>=.28);
assert.ok(scale.doorH>=scale.humanH+3&&scale.doorW>=scale.humanW+2);
assert.ok(scale.deskH*scale.metresPerCell>=.7&&scale.deskH*scale.metresPerCell<=.85);
const seeds=[0,1,42,123,456,777,0xffffffff,0x9e3779b9];
for(const seed of seeds){
 const left=1150,top=-40,w=1530,h=280,r=raster(seed,left,top,w,h),native=raster(seed,left,top,w,h,true);
 const ids=new Set();
 for(const s of r.sites){
  assert.ok(!ids.has(s.id),'unique world site '+seed+' '+JSON.stringify(s));ids.add(s.id);
  if(s.enemyOnly){sites++;assert.ok(['scout','shield','gunner','guard'].includes(s.enemyKind));}
 }
 const raw=new Uint8Array(w*h);World.fillNaturalTerrain(seed,left,top,w,h,Eco,raw,w,0,3);
 const ps=City.plans(seed,left,left+w);
 assert.ok(ps.length>=2);
 for(const p of ps){
  assert.ok(p.buildings.length>=1,'usable district');
  let previous=p.start;
  for(let x=Math.max(left,p.start);x<Math.min(left+w,p.end);x++){
   const road=City.roadAt(p,x),surface=World.naturalSurface(seed,x);
   if(road){
    for(let y=road.base;y<road.base+4;y++)assert.ok(raw[(y-top)*w+x-left],'pavement sits on actual four-cell bearing ground');
    for(let y=road.f;y<=road.base;y++)assert.ok(r.get(x,y),'continuous actual cut/fill path to bearing ground');
    roadBearing++;
   }else if(!p.buildings.some(b=>x>=b.x-11&&x<b.x+b.w+11)){
    // The unsupported cut/fill must leave native terrain instead of a
    // wafer-thin cantilever at the designed road datum.
    for(let y=surface-5;y<surface+18;y++)assert.equal(r.get(x,y),native.get(x,y),'open/unsupported road preserves natural terrain');
    openRoad++;
   }
  }
  for(const b of p.buildings){
   buildings++;assert.ok(b.x>=previous&&b.x+b.w<p.end);
   previous=b.x+b.w; if(b.x-11<left||b.x+b.w+11>=left+w)continue;
   assert.ok(b.levels>=2&&b.floor>=75&&b.floor<=145);
   assert.equal(b.rise,{residence:28,office:32,workshop:36}[b.kind]);
   const {roof,landing,rise}=City.envelope(b),mirrored=City.isMirrored(seed,b);
   assert.ok(b.w-landing>=29);
   const gx=u=>mirrored?b.x+b.w-1-u:b.x+u;
   // Human-sized stairs and clear headroom must exist in the material raster.
   for(let j=0;j<rise/scale.stairRiser;j++){
    const sx=gx(3+j*scale.stairTread+1),sy=b.floor-(j+1)*scale.stairRiser;
    assert.ok(r.get(sx,sy),'real stair tread '+seed+' '+b.id+' '+j);
    for(let y=sy-scale.humanH;y<sy;y++)assert.equal(r.get(sx,y),0,'standing clearance on stair tread');
    stairs++;
   }
   // The ground entry is genuinely open, not a drawn door hiding a wall.
   for(let u=0;u<3;u++)for(let y=b.floor-scale.doorH-1;y<b.floor-1;y++)assert.equal(r.get(gx(u),y),0,'doorway clearance');
   // The opposite street entrance is an actual deep portal. Both
   // its supported header and ground threshold are material, while the
   // entire standing-height passage stays empty across the footprint.
   const groundDoorH=b.kind==='workshop'?24:scale.doorH;
   for(let u=b.w-5;u<b.w+5;u++)for(let y=b.floor-groundDoorH;y<b.floor-2;y++)assert.equal(r.get(gx(u),y),0,'street doorway physically clear '+JSON.stringify({seed,b,u,y,m:r.get(gx(u),y)}));
   for(let u=b.w-11;u<b.w+5;u++)assert.ok(r.get(gx(u),b.floor-groundDoorH-2),'porch header actual material');
   for(let u=b.w-6;u<b.w+5;u++)assert.ok(r.get(gx(u),b.floor-2),'porch threshold actual material');
   porches++;
   // Interior rooms have real breakable timber doors and real header
   // framing, not invisible blockers or a decorative background.
   for(let l=1;l<b.levels;l++)if(b.w-landing>=48&&(b.kind==='residence'||l===b.levels-1)){
    const y=b.floor-l*rise,part=landing+19;
    for(let u=part;u<part+6;u++)for(let yy=y-scale.doorH;yy<y;yy++)assert.equal(r.get(gx(u),yy),4,'real closed timber door');
    for(let u=part;u<part+6;u++)assert.ok(r.get(gx(u),y-rise+scale.slabH),'real partition header');
    for(let u=landing+10;u<landing+17;u++)for(let yy=y-scale.humanH;yy<y;yy++)assert.equal(r.get(gx(u),yy),0,'clear stair vestibule');
    doors++;
   }
   // Furniture descriptors occupy empty foreground space; only the
   // streaming runtime assigns their separate native rigid owners.
   for(const d of City.furniture(seed,b.x,b.x+b.w)){
    if(!d.id.startsWith(b.x+','+b.floor+','))continue;
    assert.ok(d.cells.length>12&&d.cells.length<=128);
    const maxY=Math.max(...d.cells.map(c=>c[1]));
    const positions=new Set(d.cells.map(c=>c[0]+','+c[1])),q=[d.cells[0]],reached=new Set([d.cells[0][0]+','+d.cells[0][1]]);
    for(let i=0;i<q.length;i++)for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
     const p=[q[i][0]+dx,q[i][1]+dy],k=p.join(',');if(positions.has(k)&&!reached.has(k)){q.push(p);reached.add(k);}
    }
    assert.equal(reached.size,d.cells.length,'all native object cells have a load-bearing path');
    for(const [x,y,m] of d.cells){assert.ok(m===4||m===6);assert.equal(r.get(x,y),0,'prop must not overlap terrain');}
    assert.ok(d.cells.some(([x,y])=>y===maxY&&r.get(x,y+1)),'rests on actual slab');
    furniture++;
   }
   assert.ok(p.gates.every(g=>g<=b.x-52||g>=b.x+b.w+52));
   // Connected stair, column, floors and spine are real solid cells. Trace
   // the constructed structure from the actual foundation-bearing cell.
   // At least 90% of the above-ground build fabric must touch its footing.
   const bx=b.x-11,bw=b.w+22,by=roof-12,bh=b.floor-by+7;
   const area=new Uint8Array(bw*bh);
   for(let y=0;y<bh;y++)for(let x=0;x<bw;x++)area[y*bw+x]=r.get(bx+x,by+y)||0;
   let q=[],seen=new Set();
   for(let x=0;x<bw;x++){let i=(bh-1)*bw+x;if(area[i]){q.push(i);seen.add(i)}}
   for(let i=0;i<q.length;i++){
    const v=q[i],x=v%bw,y=Math.floor(v/bw);
    for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
     let nx=x+dx,ny=y+dy,n=nx+ny*bw;
     if(nx>=0&&nx<bw&&ny>=0&&ny<bh&&area[n]&&!seen.has(n)){seen.add(n);q.push(n);}
    }
   }
   let above=0,connected=0,metal=0,stone=0;
   for(let i=0;i<bw*(b.floor-by);i++)if(area[i]){above++;if(seen.has(i))connected++;metal+=area[i]===6;stone+=area[i]===2}
   assert.ok(above>250&&metal>100&&stone>25,'real material shell');
   assert.ok(connected/above>=.90,'load path to foundation '+JSON.stringify({seed,b,connected,above}));
   supports++;
   for(let x=b.x;x<b.x+b.w;x++)assert.ok(r.get(x,b.floor),'grade/platform at parcel floor');
  }
  for(const g of p.gates){
   if(g<left+25||g>left+w-25)continue;
   for(let y=45;y<200;y++)for(let x=g-22;x<=g+22;x++){
    assert.equal(r.get(x,y),native.get(x,y),'cave entrance preserved');gateCells++;
   }
  }
 }
 for(const [x,y] of [[1240,0],[1395,40],[1550,-10],[1930,55],[2070,72]]){
  const a=raster(seed,x,y,440,155);
  for(let j=0;j<155;j++)for(let i=0;i<440;i++){
   if(x+i>=left+w||y+j>=top+h||y+j<top)continue;
   assert.equal(a.get(x+i,y+j),r.get(x+i,y+j),'world-coordinate overlap seed '+seed+' at '+(x+i)+','+(y+j));compared++;
  }
 }
 const [sx,sy]=City.start(seed);
 for(let x=sx;x<sx+7;x++)for(let y=sy;y<sy+16;y++)assert.equal(r.get(x,y),0,'safe city start '+seed+' '+x+','+y);
}
assert.ok(buildings>25&&sites>30&&compared>2e6&&gateCells>1e5&&roadBearing>3000&&openRoad>100);
console.log('PASS city parcels, actual loaded foundations, cave access, exact overlapping raster',{buildings,sites,supports,gateCells,compared,roadBearing,openRoad,stairs,furniture,porches,doors});
