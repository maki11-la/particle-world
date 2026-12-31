/* A city is a set of parcels and graded streets in the same world-coordinate
 * particle plane. Every visible near wall, floor, stair and street is a
 * real material cell; near decorative backing is intentionally absent.
 * This module belongs to the separate generation-4 city save slot.
 */
(function(root,factory){
 const api=factory(typeof module==='object'&&module.exports?require('./world-stream'):root.WorldStream,typeof module==='object'&&module.exports?require('./natural-regions'):root.NaturalRegions,typeof module==='object'&&module.exports?require('./world-ecology'):root.WorldEcology);
 if(typeof module==='object'&&module.exports)module.exports=api;else root.WorldCity=api;
})(globalThis,function(WorldStream,NaturalRegions,WorldEcology){
 'use strict';
 const origin=1240,span=692,cache=new Map();
 // The simulation's unscaled player is 7 × 16 cells. Use 1.7 m for
 // that standing height (one cell ≈ 10.6 cm). All construction numbers
 // describe physical cells, not screen pixels or texture proportions.
 const SCALE=Object.freeze({humanW:7,humanH:16,metresPerCell:1.7/16,
  doorH:20,doorW:10,stairRiser:2,stairTread:3,deskH:7,benchH:9,
  terraceW:11,slabH:3,windowSill:8,windowH:12,windowW:11});
 const riseFor=kind=>kind==='residence'?28:kind==='office'?32:36;
 const stairLanding=rise=>3+rise/SCALE.stairRiser*SCALE.stairTread;
 function envelope(b){return {rise:b.rise,landing:stairLanding(b.rise),roof:b.floor-b.levels*b.rise};}
 function hash(seed,x,salt){
  let h=seed^Math.imul(x,0x9e3779b1)^salt;
  h=Math.imul(h^(h>>>16),0x7feb352d);h=Math.imul(h^(h>>>15),0x846ca68b);
  return ((h^(h>>>16))>>>0)/4294967296;
 }
 function district(seed,k){
  const key=seed+','+k;
  if(cache.has(key))return cache.get(key);
  const left=origin+k*span,right=left+span;
  let plan=null;
  if(k>=0){
   const native=x=>WorldStream.naturalSurface(seed,x);
   const terrain=[native(left+60),native(left+210),native(left+370),native(left+540)];
   // Build in comparatively accessible terrain, with the first district
   // guaranteed beside the original expedition so the city can be played.
   const relief=Math.max(...terrain)-Math.min(...terrain);
   if(k<=1||hash(seed,k,9871)>.48&&relief<=22){
    const start=left+(k===0?12:28+Math.floor(hash(seed,k,9877)*30));
    const end=right-24-Math.floor(hash(seed,k,9883)*36);
    const gates=WorldStream.naturalPlan(seed,start-180,30,end-start+360,280).entrances
      .filter(g=>g.x>start-100&&g.x<end+100).map(g=>g.x);
    // Keep open approaches to the natural cave mouths. The exclusions also
    // leave unbuilt green wedges between the street parcels.
    const excluded=x=>gates.some(g=>Math.abs(g-x)<45);
    const buildings=[];const roadLevel=Math.round([...terrain].sort((a,b)=>a-b).slice(1,3).reduce((a,b)=>a+b,0)/2);let cursor=start+18,i=0;
    // Use the very same cave raster, not an altitude proxy. A high road
    // over a ravine is not a valid embankment. Sample occupancy only;
    // actual geology is filled by the versioned full terrain pass.
    const sampleLeft=start-20,sampleWidth=end-start+40,sampleTop=55,sampleHeight=155;
    const rock=new Uint8Array(sampleWidth*sampleHeight);
    WorldStream.fillNaturalTerrain(seed,sampleLeft,sampleTop,sampleWidth,sampleHeight,{strataColumn:()=>()=>2},rock,sampleWidth,0,2);
    function support(x,f){
     const y=Math.max(f,native(x)),i=(y-sampleTop)*sampleWidth+x-sampleLeft;
     // Preserve existing cavern lids: cutting through one does not produce
     // a supported surface. Insist on a real connected soil/rock bearing layer.
     for(let j=0;j<4;j++)if(!rock[i+j*sampleWidth])return -1;
     return y;
    }
    while(cursor+82<end){
     const id=k*32+i++;
     const local=hash(seed,id,9901),kind=local<.3?'residence':local<.65?'workshop':'office',rise=riseFor(kind);
     // Keep a genuine occupied room beyond the stair landing: min 25
     // cells (about 2.65m), plus the exterior wall. Larger parcels have
     // more of the actual full-height office/workshop interior.
     const w=Math.max(stairLanding(rise)+29,72+Math.floor(hash(seed,id,9887)*46));
     const alley=36+Math.floor(hash(seed,id,9893)*20);
     if(cursor+w+12>=end)break;
     if(gates.some(g=>g>cursor-52&&g<cursor+w+52)){
      cursor+=22;continue;
     }
     const floor=roadLevel-2;
     // A parcel must bear on continuous natural ground, including the
     // two approaches to its entry and exterior balconies.
     let grounded=true;
     for(let x=cursor-6;x<cursor+w+7;x++)if(support(x,floor)<0){grounded=false;break;}
     if(!grounded){cursor+=22;continue;}
     // Each parcel has its own level pad, which blends into adjacent streets.
     // All floor-to-floor rises have an open stairwell or exterior ledge.
     const levels=kind==='workshop'?2:2+Math.floor(hash(seed,id,9917)*2);
     buildings.push({x:cursor,w,floor,levels,kind,rise,id,mat:kind==='residence'?4:2});
     cursor+=w+alley;
    }
    plan={start,end,gates,buildings,excluded,k,roadLevel};
    const grades=new Int16Array(end-start),supports=new Int16Array(end-start);
    grades.fill(-1);supports.fill(-1);
    for(let x=start;x<end;x++){
     if(excluded(x))continue;
     const f=proposedGrade(seed,plan,x),base=support(x,f);
     if(base>=0){grades[x-start]=f;supports[x-start]=base;}
    }
    // A road must join the untouched natural relief, not terminate above
    // a void. Near an unsupportable section, taper the *valid* road back
    // into its bearing surface. The protected open cave itself is never
    // filled or given a false bridge deck.
    const original=grades.slice(),distance=new Uint16Array(grades.length);
    let d=0;
    for(let i=0;i<original.length;i++){d=original[i]<0?0:d+1;distance[i]=d;}
    d=0;
    for(let i=original.length-1;i>=0;i--){d=original[i]<0?0:d+1;distance[i]=Math.min(distance[i],d);}
    for(let i=0;i<grades.length;i++){
     if(original[i]<0)continue;
     const x=start+i;
     if(buildings.some(b=>x>=b.x-5&&x<b.x+b.w+5))continue;
     if(distance[i]<=13){
      const f=blend(native(x),original[i],Math.max(0,(distance[i]-1)/13)),base=support(x,f);
      if(base>=0){grades[i]=f;supports[i]=base;}
      else{grades[i]=supports[i]=-1;}
     }
    }
    plan.grades=grades;plan.supports=supports;
   }
  }
  // Bounded memoization, never one entry for every explored city.
  if(cache.size>=32)cache.delete(cache.keys().next().value);
  cache.set(key,plan);return plan;
 }
 function plans(seed,left,right){
  const list=[];
  for(let k=Math.max(0,Math.floor((left-origin)/span));k<=Math.floor((right-1-origin)/span);k++){
   const p=district(seed,k);if(p&&p.start<right&&p.end>left)list.push(p);
  }
  return list;
 }
 const blend=(a,b,t)=>Math.round(a+(b-a)*t);
 function mirrored(seed,b){return hash(seed,b.id,9923)>.5}
 function proposedGrade(seed,p,x){
  const native=WorldStream.naturalSurface(seed,x);
  // A near-horizontal street datum and raised two-cell sidewalks. Grade
  // back toward natural terrain at district limits and protected cave mouths.
  const boundary=Math.min(x-p.start,p.end-x,...p.gates.map(g=>Math.abs(g-x)-45));
  const road=blend(native,p.roadLevel,Math.max(0,Math.min(1,boundary/28)));
  for(const b of p.buildings){
   if(x>=b.x-5&&x<b.x+b.w+5)return b.floor;
   if(x>=b.x-12&&x<b.x-5)return blend(road,b.floor,(x-b.x+12)/7);
   if(x>=b.x+b.w+5&&x<b.x+b.w+12)return blend(b.floor,road,(x-b.x-b.w-5)/7);
  }
  return road;
 }
 function roadAt(p,x){
  const i=x-p.start;
  if(i<0||i>=p.grades.length||p.grades[i]<0)return null;
  return {f:p.grades[i],base:p.supports[i]};
 }
 function grade(seed,p,x){return roadAt(p,x)?.f??WorldStream.naturalSurface(seed,x);}
 // Fictional game-service modules. Their compact cases and pipe segments
 // are real destructible cells attached to the wall, not an actual utility
 // engineering model. Each building gets its own independent game network.
 const serviceStock=Object.freeze({power:3,purifier:0,water:24,gas:3});
 function serviceGroup(seed,b){
  const mirror=mirrored(seed,b),gx=u=>mirror?b.x+b.w-1-u:b.x+u;
  const nodes=[];
  function node(kind,u,y,w,h,linkStart,linkEnd,fuel=false,innerPier=false){
   const cells=[],fuelCells=[],links=[],at=xx=>gx(innerPier?2*u+w-1-xx:xx);
   for(let yy=y;yy<y+h;yy++)for(let xx=u;xx<u+w;xx++)cells.push([at(xx),yy,xx===u?4:6]);
   // Visible short stylized conduits are ordinary cells on the wall,
   // and their middle sections belong to the same game-state device.
   for(let yy=linkStart;yy<linkEnd;yy++){const c=[at(u+w-1),yy,6];links.push(c);cells.push(c)}
   // A generic combustible game casing, using the existing wood material.
   // It has no special chemistry and can be extinguished by normal water.
   if(fuel)for(let yy=y;yy<y+h;yy++)for(let xx=u-2;xx<u;xx++)fuelCells.push([gx(xx),yy,4]);
   const id=b.x+','+b.floor+','+kind;
   nodes.push({id,kind,cells,fuelCells,links,stock:serviceStock[kind],x:Math.min(at(u),at(u+w-1)),y,w,h,face:at(u),dir:(mirror?1:-1)*(innerPier?-1:1)});
  }
  // The ground story opens onto the street. Its two cases attach to
  // the existing supported inner stair pier rather than the doorway.
  const pier=stairLanding(b.rise)+3;
  node('power',pier,b.floor-23,5,5,b.floor-18,b.floor-15,false,true);
  node('purifier',pier,b.floor-15,5,4,b.floor-11,b.floor-10,false,true);
  const f=b.floor-b.rise;
  node('water',b.w-11,f-22,6,3,f-25,f-22);
  node('gas',b.w-10,f-13,5,3,f-18,f-13,true);
  return {id:b.x+','+b.floor,b,nodes};
 }
 function services(seed,left,right){
  const out=[];
  for(const p of plans(seed,left,right))for(const b of p.buildings)
   if(b.x<right&&b.x+b.w>left)out.push(serviceGroup(seed,b));
  return out;
 }
 // Detached foreground furniture: all dimensions are real grid cells.
 // The clear band beyond the landing remains open on every floor.
 function furniture(seed,left,right){
  const out=[];
  for(const district of plans(seed,left,right))for(const b of district.buildings){
   const {rise,landing}=envelope(b),mirror=mirrored(seed,b);
   const gx=u=>mirror?b.x+b.w-1-u:b.x+u;
   function prop(level,kind,u,w,h){
    const y=b.floor-level*rise,cells=[];
    for(let yy=0;yy<h;yy++)for(let xx=0;xx<w;xx++){
     let m=0;
     if(kind==='desk')m=yy<2||xx===1||xx===w-2?4:0;
     if(kind==='crate')m=yy===0||yy===h-1||xx===0||xx===w-1||Math.abs(xx-yy)<=1||Math.abs(xx-(w-1-yy))<=1?4:0;
     if(kind==='barrel'){
      const edge=yy===0||yy===h-1?1:0;
      if(xx>=edge&&xx<w-edge)m=(yy===1||yy===h-2)&&(xx===edge||xx===w-edge-1)?6:4;
     }
     if(kind==='chair')m=xx===0&&yy<h-3||yy===h-4||yy===h-3||yy>h-3&&(xx===0||xx===w-1)?4:0;
     if(m)cells.push([gx(u+xx),y-h+yy,m]);
    }
    const id=b.x+','+b.floor+','+level+','+kind;
    if(cells.some(c=>c[0]>=left&&c[0]<right))out.push({id,kind,cells});
   }
   for(let level=0;level<b.levels;level++){
    const kind=level===0?'desk':level===1?(b.kind==='workshop'?'barrel':b.kind==='office'?'chair':'crate'):'barrel';
    const [w,h]=kind==='desk'?[b.kind==='workshop'?14:12,b.kind==='workshop'?9:7]:kind==='barrel'?[7,10]:kind==='chair'?[6,9]:[8,7];
    const u=b.w-7-w;
    if(u>=landing+10)prop(level,kind,u,w,h);
    if(level===0&&u-10>=landing+10)prop(level,'barrel',u-10,7,10);
   }
  }
  return out;
 }
 function fillTerrain(seed,left,top,w,h,eco,out,stride,offset,generation=4){
  // v4 has a coherent temperate urban geology; cave geometry is unchanged.
  WorldStream.fillNaturalTerrain(seed,left,top,w,h,eco,out,stride,offset,generation>=7?generation:4);
 }
 function landscape(seed,left,top,w,h,eco,write,home){
  if(home)return WorldStream.landscapeNatural(seed,left,top,w,h,eco,write,home,4);
  const right=left+w,bottom=top+h,ps=plans(seed,left-70,right+70);
  const paint=(x,y,m)=>{if(x>=left&&x<right&&y>=top&&y<bottom)write(x,y,m)};
  const rect=(x,y,w,h,m)=>{
   for(let yy=Math.max(y,top);yy<Math.min(y+h,bottom);yy++)
    for(let xx=Math.max(x,left);xx<Math.min(x+w,right);xx++)write(xx,yy,m);
  };
  const urban=(x,y)=>ps.some(p=>roadAt(p,x)&&y<=WorldStream.naturalSurface(seed,x)+12);
  // A natural tree is one physical organism. Refuse the entire plant
  // if any of its root/canopy envelope crosses a street or a building;
  // masking individual cells would leave unsupported half-trees.
  const allowPlant=plant=>!ps.some(p=>{
   for(let x=plant.left;x<plant.right;x++)if(roadAt(p,x))return true;
   return p.buildings.some(b=>plant.right>b.x-16&&plant.left<b.x+b.w+16);
  });
  // Retain subterranean cave sites without reusing replaced urban sites.
  const sites=WorldStream.landscapeNatural(seed,left,top,w,h,eco,(x,y,m)=>{
   if(!urban(x,y))write(x,y,m);
  },home,4,allowPlant).filter(s=>!urban(s.x,s.f));
  if(top>165)return sites;
  function actor(x,f,kind){
   if(x<left||x>=right||f<top||f>=bottom)return;
   sites.push({x,y:f-18,f,id:x+','+f,kind:'urban',enemyKind:kind,enemyOnly:true,ruin:false});
  }
  for(const p of ps){
   // Graded street. Only the shallow cut-and-fill and built fabric change;
   // the underlying cavern network remains the natural generator's.
   for(let x=Math.max(left,p.start);x<Math.min(right,p.end);x++){
    const road=roadAt(p,x);if(!road)continue;
    const {f,base}=road,native=WorldStream.naturalSurface(seed,x);
    for(let y=Math.max(top,Math.min(f,native)-16);y<Math.min(bottom,f);y++)paint(x,y,0);
    for(let y=Math.max(top,f);y<Math.min(bottom,Math.max(f+3,base+1));y++)
     paint(x,y,y<=f+1?2:1);
   }
   for(let j=1;j<p.buildings.length;j++){
    const a=p.buildings[j-1],b=p.buildings[j],lo=a.x+a.w,hi=b.x;
    const cx=Math.floor((lo+hi)/2);
    if(hi-lo<30||hi-lo>70||p.gates.some(v=>Math.abs(v-cx)<60)||Array.from({length:8},(_,i)=>cx-4+i).some(x=>!roadAt(p,x)))continue;
    const f=grade(seed,p,cx);
    // An approximately 85cm-wide, 40cm-high planter with a planted
    // low shrub, not a miniature tree on a pavement tile.
    for(const [px,hh] of [[cx-4,4],[cx+3,4]])rect(px,f-hh,1,hh,2);
    rect(cx-3,f-1,6,1,2);rect(cx-3,f-3,6,2,1);
    if(hash(seed,p.k*32+j,9931)>.5){rect(cx-1,f-7,2,4,4);rect(cx-3,f-10,6,4,5);rect(cx-2,f-12,4,2,5)}
   }
   for(const b of p.buildings){
    const {x,w,floor,levels,kind,mat}=b;
    if(x+w+18<left||x-18>=right)continue;
    const {rise,landing,roof}=envelope(b);
    if(floor+8<top||roof-14>=bottom)continue;
    // Clear the building's section; the room side is framed on both
    // faces. The first stair is an exterior stair, and a separate street
    // doorway reaches the ground room without passing through the stair.
    rect(x,roof-3,w,floor-roof+3,0);
    rect(x,floor,w,2,2);
    rect(x+1,floor+2,3,4,6);rect(x+w-4,floor+2,3,4,6);
    // Actual opposite-side wall, supported through the first slab and
    // the inner stair pier. The ground opening is a real doorway, not a
    // picture of one. The upper section provides a continuous wall.

    const mirror=mirrored(seed,b);
    const localRect=(u,y,width,height,m)=>rect(mirror?x+w-u-width:x+u,y,width,height,m);
    localRect(w-3,roof,3,floor-roof+5,6);
    // Load-bearing wall cladding with steel reinforcement. The upper
    // floors actually rest on this wall and the first stair landing pier.
    localRect(w-5,roof,2,floor-roof,kind==='residence'?4:2);
    localRect(w,roof,2,floor-roof,mat); // actual outer cladding
    const groundDoorH=kind==='workshop'?24:SCALE.doorH;
    localRect(w-5,floor-groundDoorH,7,groundDoorH-2,0);
    // Real deep entrance tunnel and street porch. Its canopy is tied
    // into the wall and first slab; the low thresholds rest on the road.
    // The outer return frames the opening without sealing the passage.
    localRect(w-11,floor-groundDoorH-3,16,3,mat);
    localRect(w-11,floor-groundDoorH-2,16,2,6);
    localRect(w+3,floor-groundDoorH-2,2,2,6);
    localRect(w-6,floor-2,11,2,2);

    // Window bays are actual recesses in the outer wall. The thin
    // remaining shutter is a real destructible material strip, joined
    // to the frame; breaking it opens the window through the wall.
    // Keep service-bearing sections intact on the ground and first story.
    for(let level=2;level<levels;level++){
     const y=floor-level*rise,windowTop=y-SCALE.windowSill-SCALE.windowH;
     localRect(w-5,windowTop,2,SCALE.windowH,0);
     localRect(w-3,windowTop,3,SCALE.windowH,kind==='residence'?4:6);
     localRect(w,windowTop,2,SCALE.windowH,0);
     localRect(w-6,windowTop-1,8,1,6);localRect(w-6,y-SCALE.windowSill,8,1,mat);
    }
    // Ground foundation and the actual stair/stringer are independent
    // material paths; no fictitious wall hanging over the stair entry.
    // Reinforced footing and foundation columns. The first-floor landing
    // is also supported by a continuous internal stair stringer, so the
    // open ground entrance doesn't leave a suspended disconnected frame.
    localRect(w-5,floor+2,5,6,2);
    localRect(0,floor-1,4,1,2); // low, physically anchored entry threshold
    localRect(landing,floor-rise,3,rise+6,6);
    localRect(landing-2,floor-rise+4,2,rise-4,mat);
    localRect(landing-2,floor+2,7,6,2);
    // A second footing below the exterior stair is real occupied
    // framing. Its top follows the underside, never the player's tread.
    const brace=landing-12,braceStep=Math.floor((brace-3)/SCALE.stairTread);
    const braceY=floor-(braceStep+1)*SCALE.stairRiser+1;
    localRect(brace,braceY,3,floor-braceY+4,kind==='residence'?4:2);
    localRect(brace-1,floor+2,5,4,2);
    // 21cm risers and 32cm treads (the old 3-cell / 32cm risers
    // were too high). A narrow diagonal stringer joins every step;
    // its thickness is 3 cells and the nosing overlaps 1 cell.
    const steps=rise/SCALE.stairRiser,run=SCALE.stairTread;
    for(let step=0;step<steps;step++){
     const y=floor-(step+1)*SCALE.stairRiser;
     localRect(step*run+3,y,run+1,3,6);
     localRect(step*run+3,y,run+1,1,kind==='residence'?4:2);
    }
    for(let level=1;level<=levels;level++){
     const y=floor-level*rise;
     localRect(landing,y,w-landing,2,level===levels?2:mat);
     localRect(landing,y+2,w-landing,1,6);
     // The actual room-side wall creates a recognizable enclosed room
     // rather than a scaffold platform. Each aperture is open through
     // the full wall thickness; the stair-side doorway remains passable.
     // Upper residential windows have a low step-able sill, whereas
     // office/workshop floors keep larger access bays for movement.
     if(level<levels){
      const ceiling=y-rise+SCALE.slabH,wallH=y-ceiling;
      const sill=kind==='residence'&&level>1?3:0;
      const openingH=Math.min(wallH-sill-3,kind==='workshop'?22:20);
      const wallW=kind==='residence'?7:9;
      localRect(landing,ceiling,wallW,wallH,mat);
      localRect(landing,ceiling,2,wallH,6);
      localRect(landing,y-sill-openingH,wallW,openingH,0);
      localRect(landing,y-sill-openingH-2,wallW,2,6); // lintel
      if(sill)localRect(landing,y-sill,wallW,sill,mat);
      // Real masonry/sheet framing projects into the doorway at the
      // header, while the full floor-width opening remains passable.
      localRect(landing-1,ceiling,wallW+2,2,mat);

     }
     // A real compartment behind the open stair vestibule. Residential
     // rooms share an aligned masonry/wood doorway on their occupied
     // storeys; office and workshop keep lower open bays and may have a
     // closed top-room partition. The actual timber door is breakable,
     // not decorative backing or the only path to the roof.
     if(level<levels&&w-landing>=48&&(kind==='residence'||level===levels-1)){
      const partition=landing+19,ceiling=y-rise+SCALE.slabH;
      localRect(partition,ceiling,6,y-ceiling,2);
      localRect(partition,ceiling,6,3,6);
      // A physical thinner timber panel spans the doorway only. The
      // header remains actual stone/iron, and the panel can be knocked clear.
      localRect(partition,y-SCALE.doorH,6,SCALE.doorH,4);
     }
     // A real outer terrace, connected to the continuous spine. Reaching
     // it from the street outside means jumping around its open edge.
     localRect(w,y,SCALE.terraceW,2,6);
     // Guard rail on the cutaway exterior, supported by the real balcony.
     // Leave a traversable route in the stair shaft, no hidden blockers.
     localRect(w+SCALE.terraceW-1,y-8,1,8,6);
     localRect(w+SCALE.terraceW-4,y-9,4,1,6);
     // The damaged stairwell remains open at upper levels for jumps.
     // Each ledge and beam touches the structural slab, not an invented
     // collision plane. The first-floor stringer ends at the slab.
     if(level>1){
      localRect(landing-5,y,5,2,6);
      // Severed upper stair: surviving two short treads cling to the
      // landing, with the rest missing. The vertical opening stays clear.
      localRect(landing-5,y+2,5,2,6);localRect(landing-8,y+3,4,3,2);
      localRect(Math.floor(w*.72),y+3,2,3,mat);
     }
     if(level===levels){
      localRect(landing,y-3,2,3,6);
      if(kind==='residence'){
       // A closed, hollow pitched roof section with overhanging eaves.
       // The attic is actual air; the roof skin is material, joined
       // to the slab at each eave. Its rise remains walkable.
       const lo=landing-3,hi=w+2,mid=(lo+hi)/2,half=(hi-lo)/2;
       for(let u=lo;u<=hi;u++){
        const height=Math.max(1,Math.ceil(10*(1-Math.abs(u-mid)/half)));
        localRect(u,y-height,1,Math.min(height,3),4);
       }
       localRect(lo,y-1,5,2,4);localRect(hi-4,y-1,5,2,4);
      }else if(kind==='workshop'){
       // Roof plant/housing rather than a copy of an apartment roof.
       localRect(w-22,y-7,14,7,6);localRect(w-18,y-10,6,3,7);
      }
     }
    }
    // Independent foreground furniture is spawned by the native streamed rigid-body registry.
    // The city service props are physically attached to the same wall.
    // They do not fill the entry or stair route, and retain their actual
    // material and owner when they or the entire building are detached.
    for(const n of serviceGroup(seed,b).nodes){
     for(const [xx,yy,m] of n.cells)paint(xx,yy,m);
     for(const [xx,yy,m] of n.fuelCells)paint(xx,yy,m);
    }
    // No decorative background collision. Two enemy posts at distinct
    // height/places use the pre-existing game encounter/save system.
    if(roadAt(p,x-12))actor(x-12,grade(seed,p,x-12),kind==='workshop'?'shield':'scout');
    actor(x+(mirror?6:w-22),floor-rise,kind==='office'?'gunner':'guard');
   }
  }
  sites.sort((a,b)=>a.x-b.x||a.f-b.f);
  return sites;
 }
 // No near decorative building/backing: the generated playable structures
 // are real material cells, and distant visual ambience is separate.
 // Per-resident-column classification for the physics anchor check.
 // Above a city's graded base, structural cells must find a continuous
 // connection to a genuine ground/footing cell; concrete/steel are not
 // magically terrain just because they contain a two-dimensional bond.
 // Only the real parcel footprint and its exterior terrace are covered;
 // the rest of the streamed geology keeps its existing anchoring rules.
 function anchorFloors(seed,left,width){
  const out=new Int16Array(width);out.fill(-32768);
  for(const district of plans(seed,left-SCALE.terraceW,left+width+SCALE.terraceW)){
   for(const b of district.buildings){
    const mirror=mirrored(seed,b);
    const x0=Math.max(left,b.x-(mirror?SCALE.terraceW:0)),x1=Math.min(left+width,b.x+b.w+(mirror?0:SCALE.terraceW));
    if(x0<x1)out.fill(b.floor,x0-left,x1-left);
   }
  }
  return out;
 }
 function start(seed){
  const p=district(seed,0);
  // In the city entry mode, start on an actual clear street at the first
  // parcel; the natural home can still be reached by moving left.
  const b=p?.buildings[0],x=b?b.x+(mirrored(seed,b)?b.w+6:-12):origin+8;
  let f=Infinity;for(let i=0;i<7;i++)f=Math.min(f,b?grade(seed,p,x+i):WorldStream.naturalSurface(seed,x+i));
  return [x,f-17];
 }
 // Separate, opt-in generation-5 playfield. Reuse only the supported
 // street grading and coherent geology. No building raster, no roof/room,
 // no building-only props or service graph. Each wall has a real footing.
 function wallDescriptors(seed,left,right,breach=false){
  const out=[];
  for(const d of plans(seed,left-12,right+12))for(const b of d.buildings){
   const points=[b.x+21];
   if(b.w>=94)points.push(b.x+b.w-22);
   for(let i=0;i<points.length;i++){
    const id=b.id*2+i,x=points[i],kind=i===0?'low':hash(seed,id,6173)>.48?'masonry':'timber';
    const w=breach?(kind==='masonry'?18:14):(kind==='low'?10:kind==='masonry'?8:6),h=breach?(kind==='masonry'?82:80):(kind==='low'?9:kind==='masonry'?18:15);
    if(x+w<=left||x>=right)continue;
    const base=roadAt(d,x);
    if(!base||Array.from({length:w},(_,j)=>roadAt(d,x+j)).some(r=>!r||r.f!==base.f))continue;
    out.push({id,x,w,h,floor:base.f,kind,mat:kind==='timber'||breach&&kind==='low'?4:2});
   }
  }
  return out;
 }
 function wallLandscape(seed,left,top,w,h,eco,write,home,breach=false,generation=4){
  if(home)return WorldStream.landscapeNatural(seed,left,top,w,h,eco,write,home,4);
  const right=left+w,bottom=top+h,halo=generation>=9?1000:generation===8?760:generation===7?320:70,ps=plans(seed,left-halo,right+halo);
  const paint=(x,y,m)=>{if(x>=left&&x<right&&y>=top&&y<bottom)write(x,y,m,0)};
  const roadCache=new Map(),surfaceCache=new Map();
  // Gen12 grades short aprons around real walls rather than paving all
  // of the district. The intervening terrain is natural again.
  const aprons=generation>=12?wallDescriptors(seed,left-halo,right+halo,breach):null;
  const onRoad=x=>{if(!roadCache.has(x))roadCache.set(x,(!aprons||aprons.some(v=>x>=v.x-14&&x<v.x+v.w+14))&&ps.some(p=>roadAt(p,x)));return roadCache.get(x);};
  const native=x=>{if(!surfaceCache.has(x))surfaceCache.set(x,WorldStream.naturalSurface(seed,x));return surfaceCache.get(x);};
  const urban=(x,y)=>onRoad(x)&&y<=native(x)+12;
  const allowPlant=plant=>{if(generation>=7&&plant.buried)return true;for(let x=plant.left;x<plant.right;x++)if(onRoad(x))return false;return true};
  const sites=WorldStream.landscapeNatural(seed,left,top,w,h,eco,(x,y,m,tint=0)=>{
   if(!urban(x,y))write(x,y,m,tint);
  },home,generation,allowPlant).filter(s=>!urban(s.x,s.f));
  if(top>165)return sites;
  for(const d of ps)for(let x=Math.max(left,d.start);x<Math.min(right,d.end);x++){
   const r=roadAt(d,x);if(!r||generation>=12&&!onRoad(x))continue;
   const {f,base}=r,native=WorldStream.naturalSurface(seed,x);
   for(let y=Math.max(top,Math.min(f,native)-16);y<Math.min(bottom,f);y++)paint(x,y,0);
   for(let y=Math.max(top,f);y<Math.min(bottom,Math.max(f+3,base+1));y++)paint(x,y,y<=f+1?2:1);
  }
  const nearby=wallDescriptors(seed,left-16,right+16,breach);
  for(const v of nearby){
   for(let x=v.x;x<v.x+v.w;x++)for(let y=v.floor-v.h;y<v.floor;y++){
    // A board or masonry slab uses its genuine native material; iron
    // ties on timber edges are material cells too, never drawn overlays.
    let m=v.kind==='timber'&&(x===v.x||x===v.x+v.w-1)&&(y===v.floor-2||y===v.floor-v.h+2)?6:v.mat;
    if(breach){
     const depth=v.floor-y,u=x-v.x;
     // A real recessed construction joint, not a hidden health gate.
     // The thick stacked upper wall carries through a shorter timber
     // web. If severed, the ordinary connection solver releases the
     // upper material, and its weight can fragment subsequent joints.
     if(depth>=11&&depth<=23){m=u<5?4:0;}
     else if(depth>23&&depth%(v.kind==='masonry'?12:20)<=1){
      const center=Math.floor(v.w/2),span=v.kind==='masonry'?1:2;
      m=u<center-span||u>=center+span?0:v.kind==='masonry'?4:m;
     }
    }
    paint(x,y,m);
   }
   // Two buried footing rows are bonded to the real road substrate.
   for(let x=v.x;x<v.x+v.w;x++)for(let y=v.floor;y<v.floor+2;y++)paint(x,y,2);
  }
  // Independent game encounters in the open lots. No actors materialize
  // on a roof, inside a nonexistent room, or in a wall.
  for(const d of ps)for(const b of d.buildings){
   const x=b.x+Math.floor(b.w/2),r=roadAt(d,x);
   if(!r||generation>=12&&!onRoad(x)||x<left||x>=right||r.f<top||r.f>=bottom)continue;
   if(nearby.some(v=>v.x<x+16&&v.x+v.w>x-8))continue;
   sites.push({x,y:r.f-18,f:r.f,id:x+','+r.f,kind:'urban',enemyKind:b.kind==='workshop'?'shield':'scout',enemyOnly:true,ruin:false});
  }
  sites.sort((a,b)=>a.x-b.x||a.f-b.f);
  return sites;
 }
 function wallAnchorFloors(seed,left,width,breach=false){
  const out=new Int16Array(width);out.fill(-32768);
  for(const v of wallDescriptors(seed,left,left+width,breach))out.fill(v.floor,Math.max(0,v.x-left),Math.min(width,v.x+v.w-left));
  return out;
 }
 // Render classification only: coordinate cutoff between actual
 // constructed paving/wall cells and native subsurface. Generated once
 // per horizontal resident window, never a per-frame world scan.
 function biomeTextureFloors(seed,left,width,nativeAprons=false){
  const out=new Int16Array(width);
  for(let i=0;i<width;i++)out[i]=WorldStream.naturalSurface(seed,left+i);
  const aprons=nativeAprons?wallDescriptors(seed,left-14,left+width+14,true):null;
  for(const d of plans(seed,left,left+width))for(let x=Math.max(d.start,left);x<Math.min(d.end,left+width);x++){
   const r=roadAt(d,x);if(r&&(!aprons||aprons.some(v=>x>=v.x-14&&x<v.x+v.w+14)))out[x-left]=Math.max(out[x-left],r.f+2);
  }
  for(const v of wallDescriptors(seed,left,left+width,true))
   for(let x=Math.max(left,v.x);x<Math.min(left+width,v.x+v.w);x++)out[x-left]=Math.max(out[x-left],v.floor+2);
  return out;
 }
 function wallStart(seed,breach=false){
  const p=district(seed,0),first=wallDescriptors(seed,origin,origin+span,breach)[0];
  if(!first)return start(seed);
  const x=first.x-23;
  let f=Infinity;for(let i=0;i<SCALE.humanW;i++)f=Math.min(f,grade(seed,p,x+i));
  return [x,f-17];
 }
 // New generation keeps the first experimental save reproducible.
 const breach=Object.freeze({plans,fillTerrain,landscape:(seed,left,top,w,h,eco,write,home)=>wallLandscape(seed,left,top,w,h,eco,write,home,true),anchorFloors:(seed,left,width)=>wallAnchorFloors(seed,left,width,true),start:seed=>wallStart(seed,true),descriptors:(seed,left,right)=>wallDescriptors(seed,left,right,true)});
 const biomes=Object.freeze({...breach,textureFloors:biomeTextureFloors,landscape:(seed,left,top,w,h,eco,write,home)=>wallLandscape(seed,left,top,w,h,eco,write,home,true,7)});
 const lakes=Object.freeze({...biomes,landscape:(seed,left,top,w,h,eco,write,home)=>wallLandscape(seed,left,top,w,h,eco,write,home,true,8)});
 const nature=Object.freeze({...lakes,landscape:(seed,left,top,w,h,eco,write,home)=>wallLandscape(seed,left,top,w,h,eco,write,home,true,9)});
 const wild=Object.freeze({...nature,landscape:(seed,left,top,w,h,eco,write,home)=>wallLandscape(seed,left,top,w,h,eco,write,home,true,10)});
 const mega=Object.freeze({...wild,start:seed=>seed===42?[3840,97]:wallStart(seed,true),landscape:(seed,left,top,w,h,eco,write,home)=>wallLandscape(seed,left,top,w,h,eco,write,home,true,11)});
 // Start the new adventure at a real, safe natural clearing. The same
 // deterministic world is used by every subsequent chunk; no showroom
 // seed, artificial forest patch or separate map is introduced.
 function livingStart(seed){
  const fallback=wallStart(seed,true),base=fallback[0],eco=WorldEcology;
  const candidates=[];
  for(let d=0;d<=4608;d+=64)for(const x of d?[base+d,base-d]:[base]){
   if(x>=-180&&x<1420)continue;
   const zone=NaturalRegions.zone(seed,x,eco).name;
   if(!['forest','boreal','wetland','grassland'].includes(zone))continue;
   const ps=plans(seed,x-25,x+26);
   if(ps.some(p=>Array.from({length:51},(_,i)=>x-25+i).some(u=>roadAt(p,u))))continue;
   candidates.push(x);
  }
  let best=null;
  for(const x of candidates.slice(0,20)){
   const f=WorldStream.naturalSurface(seed,x),left=x-132,top=f-115,w=264,h=160;
   const a=new Uint8Array(w*h),tint=new Uint8Array(w*h);
   fillTerrain(seed,left,top,w,h,eco,a,w,0,12);
   const sites=wallLandscape(seed,left,top,w,h,eco,(wx,wy,m,t=0)=>{const i=wx-left+(wy-top)*w;a[i]=m;tint[i]=t;},undefined,true,12);
   const solid=(u,v)=>{const i=u-left+(v-top)*w;return a[i]&&!(tint[i]&128)};
   if(sites.some(q=>q.pool&&!q.buried&&x+22>=q.leftBank&&x-18<=q.rightBank))continue;
   const floors=[];
   for(let wx=x;wx<x+SCALE.humanW;wx++){
    let y=f-24;while(y<f+25&&!solid(wx,y))y++;
    if(y===f+25||!solid(wx,y+1)||!solid(wx,y+2))break;
    floors.push(y);
   }
   if(floors.length!==SCALE.humanW||Math.max(...floors)-Math.min(...floors)>3)continue;
   const floor=Math.min(...floors),gy=floor-SCALE.humanH;
   let clear=true;for(let wx=x;wx<x+SCALE.humanW;wx++)for(let y=gy;y<floor;y++)if(solid(wx,y))clear=false;
   if(!clear)continue;
   let leaves=0;
   for(let y=Math.max(top,gy-60);y<Math.min(top+h,gy+72);y++)for(let wx=left;wx<left+w;wx++){const i=wx-left+(y-top)*w;if(a[i]===5&&(tint[i]&128))leaves++;}
   if(!best||leaves>best.leaves)best={pos:[x,gy],leaves};
   if(leaves>=160)return [x,gy];
  }
  return best&&best.leaves>0?best.pos:fallback;
 }
 const living=Object.freeze({...mega,start:livingStart,textureFloors:(seed,left,width)=>biomeTextureFloors(seed,left,width,true),landscape:(seed,left,top,w,h,eco,write,home)=>wallLandscape(seed,left,top,w,h,eco,write,home,true,12)});
 const deep=Object.freeze({...living,landscape:(seed,left,top,w,h,eco,write,home)=>wallLandscape(seed,left,top,w,h,eco,write,home,true,13)});
 const walls=Object.freeze({plans,fillTerrain,landscape:(seed,left,top,w,h,eco,write,home)=>wallLandscape(seed,left,top,w,h,eco,write,home,false),anchorFloors:wallAnchorFloors,start:wallStart,descriptors:wallDescriptors});
 const lush=Object.freeze({...deep,landscape:(seed,left,top,w,h,eco,write,home)=>wallLandscape(seed,left,top,w,h,eco,write,home,true,14)});
 const reservoirs=Object.freeze({...lush,landscape:(seed,left,top,w,h,eco,write,home)=>wallLandscape(seed,left,top,w,h,eco,write,home,true,15)});
 // One climbable landmark tree west of the start. It is a pure function of the
// seed, so chunk loading, prefetch and reloads always rebuild the same cells.
// Trunk and leaves are native plant cells (walk in front of them); branches and
// roots are solid wood that the player stands on.
// A forest of giant broadleaf trees west of the start. Every tree is a pure
// function of the seed and its index, so chunk loading, prefetch and reloads
// rebuild the same cells. Trunk, leaves, thin and steep wood are native plant
// cells (walk in front of them); the upper side of the broad, gentler boughs is
// solid wood to stand on.
// One world tree the size of a town: about 300 m wide and 240 m tall for a
// 150 cm (16 cell) actor. x is the trunk's foot, heights are cells above it.
const WORLD_TREE=Object.freeze({x:-2100,base:235,neck:145,trunk:600,top:2600,left:-3900,right:-300});
const TINT=Object.freeze({green:1,yellow:2,pink:3,red:4,brown:5,teal:6,ochre:7,purple:8,gold:9,white:12,orange:13,
  stoneLedge:15,darkWood:16,stone:17,darkStone:18,autumn:19,deep:20,lime:21,blossom:22,vine:23,edge:24,glow:25});
// Boughs: [x, height, direction as a share of a half turn, length, radius].
// The whole tree is a short list of shapes; cells are painted per chunk.
let worldTreeCache=null;
function worldTreeShapes(seed){
  if(worldTreeCache?.seed===seed)return worldTreeCache;
  let state=(Math.imul(seed,31)+1234567)>>>0;
  const rnd=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
  const T=WORLD_TREE,half=up=>T.neck+(T.base-T.neck)*Math.pow(Math.max(0,1-up/T.trunk),2.2);
  const limbs=[],leaves=[],shelves=[],lanterns=[],vines=[],fruits=[];
  const tones=[[TINT.deep,TINT.green,TINT.lime],[TINT.green,TINT.leaf||TINT.green,TINT.deep],[TINT.deep,TINT.teal,TINT.green],[TINT.green,TINT.lime,TINT.deep]];
  const limb=(a,c,b,r0,r1,walk=true)=>{
    const n=Math.max(2,Math.ceil((Math.hypot(c[0]-a[0],c[1]-a[1])+Math.hypot(b[0]-c[0],b[1]-c[1]))/26));
    const at=q=>[(1-q)*(1-q)*a[0]+2*q*(1-q)*c[0]+q*q*b[0],(1-q)*(1-q)*a[1]+2*q*(1-q)*c[1]+q*q*b[1]];
    let from=a;
    for(let i=1;i<=n;i++){const to=at(i/n);limbs.push({ax:from[0],ay:from[1],bx:to[0],by:to[1],ra:r0+(r1-r0)*(i-1)/n,rb:r0+(r1-r0)*i/n,walk});from=to}
    return at;
  };
  const clump=(x,up,rx,ry)=>{
    const tone=tones[Math.floor(rnd()*tones.length)];leaves.push({x,up,rx,ry,tone});
    if(rnd()<.55)vines.push({x:x+(rnd()-.5)*rx*1.4,up:up-ry*.7,length:50+rnd()*190,phase:rnd()*7});
    for(let i=0;i<3;i++)if(rnd()<.3)fruits.push({x:Math.round(x+(rnd()-.5)*rx*1.6),up:Math.round(up-ry-2+rnd()*9),tint:[TINT.gold,TINT.red,TINT.purple][Math.floor(rnd()*3)]});
  };
  // The crown grows by space colonisation: branch tips reach for points
  // scattered through the whole crown, so it fills evenly and no central pole
  // runs through it. The short trunk splays into five great limbs.
  const stem=up=>Math.sin(up/260)*18+up*up/24000;
  const nodes=[],STEP=28,CELL=90;
  // Great limbs leave the short trunk at uneven heights and angles, crooked:
  // [start height, mid x, mid y, end x, end y, girth].
  for(const [start,mx,my,ex,ey,R] of [[430,-620,700,-1400,940,92],[560,560,640,1330,860,80],
    [600,-520,1180,-930,1650,100],[520,330,1140,880,1700,94],[590,-190,1350,60,2180,112],[560,180,900,420,1330,60]]){
    const sx=stem(start),n=Math.ceil((Math.hypot(mx-sx,my-start)+Math.hypot(ex-mx,ey-my))/STEP);
    let parent=-1,jx=0,jy=0;
    for(let i=0;i<=n;i++){
      const q=i/n;jx=jx*.82+(rnd()-.5)*34;jy=jy*.82+(rnd()-.5)*30;
      nodes.push({x:(1-q)*(1-q)*sx+2*q*(1-q)*mx+q*q*ex+jx*Math.min(1,q*5),y:(1-q)*(1-q)*start+2*q*(1-q)*my+q*q*ey+jy*Math.min(1,q*5),
        parent,children:0,limb:R+(14-R)*Math.pow(q,.8)});
      if(parent>=0)nodes[parent].children++;parent=nodes.length-1;
    }
  }
  // The crown is a few billowing masses of unequal size: [x, y, rx, ry].
  const lobes=[[-1350,1040,470,320],[-930,1640,580,420],[30,2150,640,400],[800,1810,560,400],[1330,1020,460,330],
    [-440,1420,450,330],[420,1360,500,340],[1140,1450,330,250],[-1500,1500,290,210],[-360,1900,420,300]];
  const points=[],total=lobes.reduce((n,l)=>n+l[2]*l[3],0);
  for(const [cx,cy,rx,ry] of lobes){let left=Math.round(3800*rx*ry/total);
    while(left){const x=rnd()*2-1,y=rnd()*2-1;if(x*x+y*y<=1){points.push({x:cx+x*rx,y:cy+y*ry});left--}}}
  const grid=new Map(),cell=(x,y)=>Math.floor(x/CELL)+','+Math.floor(y/CELL);
  const file=i=>{const key=cell(nodes[i].x,nodes[i].y);if(!grid.has(key))grid.set(key,[]);grid.get(key).push(i)};
  nodes.forEach((_,i)=>file(i));
  let open=points;
  for(let round=0;round<200&&open.length;round++){
    const pull=new Map(),rest=[];
    for(const q of open){
      let best=-1,near=270*270;
      const cx=Math.floor(q.x/CELL),cy=Math.floor(q.y/CELL);
      for(let gx=cx-3;gx<=cx+3;gx++)for(let gy=cy-3;gy<=cy+3;gy++)for(const i of grid.get(gx+','+gy)||[]){
        const d=(nodes[i].x-q.x)**2+(nodes[i].y-q.y)**2;if(d<near){near=d;best=i}}
      if(near<40*40)continue;
      rest.push(q);if(best<0)continue;
      const n=nodes[best],d=Math.sqrt(near),v=pull.get(best)||[0,0];
      v[0]+=(q.x-n.x)/d;v[1]+=(q.y-n.y)/d;pull.set(best,v);
    }
    open=rest;let grew=false;
    for(const [i,[px,py]] of pull){
      const n=nodes[i];if(n.children>=3)continue;
      // A slight lift and wobble keeps boughs from running ruler straight.
      const vx=px+(rnd()-.5)*.9,vy=py+.08+(rnd()-.5)*.9,l=Math.hypot(vx,vy)||1;
      const x=n.x+vx/l*STEP,y=n.y+vy/l*STEP;
      if((grid.get(cell(x,y))||[]).some(j=>(nodes[j].x-x)**2+(nodes[j].y-y)**2<100))continue;
      nodes.push({x,y,parent:i,children:0});n.children++;file(nodes.length-1);grew=true;
    }
    if(!grew)break;
  }
  // Girth follows the load: a limb is as thick as all the twigs it carries.
  const area=nodes.map(()=>0);
  for(let i=nodes.length-1;i>=0;i--){if(!area[i])area[i]=1;const up=nodes[i].parent;if(up>=0)area[up]+=area[i]}
  const girth=i=>Math.max(nodes[i].limb||0,Math.min(48,2+Math.pow(area[i],.5)*1.35));
  for(let i=0;i<nodes.length;i++){
    const n=nodes[i];if(n.parent<0)continue;
    const m=nodes[n.parent];
    limbs.push({ax:m.x,ay:m.y,bx:n.x,by:n.y,ra:girth(n.parent)*.5+girth(i)*.5,rb:girth(i),walk:true});
  }
  // Every slender stretch throws side twigs, and each end carries a tuft.
  const twig=(x,y,angle,length,r)=>{const ex=x+Math.cos(angle)*length,ey=y+Math.sin(angle)*length*.85+8;
    limbs.push({ax:x,ay:y,bx:ex,by:ey,ra:r,rb:2,walk:true});return [ex,ey]};
  for(let i=0;i<nodes.length;i++){
    const n=nodes[i];if(n.parent<0||n.y<T.trunk+80)continue;
    const m=nodes[n.parent],along=Math.atan2(n.y-m.y,n.x-m.x);
    if(!n.children)clump(n.x,n.y+8,40+rnd()*34,26+rnd()*20);
    if(area[i]<40&&rnd()<.42){
      const [x,y]=twig(n.x,n.y,along+(rnd()<.5?1:-1)*(.7+rnd()*.9),34+rnd()*52,3.5);
      const [fx,fy]=twig(x,y,along+(rnd()-.5)*2.4,20+rnd()*30,2.5);
      clump(x,y+5,22+rnd()*18,14+rnd()*10);if(rnd()<.5)clump(fx,fy+5,20+rnd()*16,13+rnd()*9);
    }
  }
  // Roots spread over the ground like hills.
  for(const [from,to,r] of [[-150,-560,44],[-70,-300,36],[80,330,38],[160,600,46]])
    limb([from*.7,150],[from*1.6,26],[to,-14],r,7,false);
  // Shelves of bark climb the face of the trunk, so the crown can be reached.
  for(let up=26,i=0;up<T.trunk+60;up+=34,i++){
    const at=[-56,-22,20,54,18,-24][i%6],len=26+rnd()*14;
    const middle=Math.round(stem(up)),w=half(up);
    shelves.push({x:middle+at,up,half:Math.round(len)});
    // More leafy footings toward both edges of the trunk, some jutting past it.
    for(const side of [-1,1])if(rnd()<.85){
      const x=middle+Math.round(side*Math.max(104,w*(.55+rnd()*.55)));
      shelves.push({x,up:up+(side>0?11:23)+Math.floor(rnd()*7),half:20+Math.floor(rnd()*20)});
    }
  }
  for(let i=0;i<limbs.length;i+=3){const m=limbs[i];
    if(m.walk&&m.rb>8&&Math.abs(m.bx)>260&&Math.abs(m.bx-m.ax)>Math.abs(m.by-m.ay)&&rnd()<.34)lanterns.push({x:Math.round(m.bx),up:Math.round(m.by-m.rb),cord:12+Math.floor(rnd()*44)})}
  return worldTreeCache={seed,half,stem,limbs,leaves,shelves,lanterns,vines,fruits};
}
function worldTree(seed,left,top,w,h,write){
  const T=WORLD_TREE;
  if(left>=T.right+100||left+w<=T.left-100)return;
  const f=WorldStream.naturalSurface(seed,T.x),tree=worldTreeShapes(seed);
  // Tree-local window: u to the right of the trunk, v upward.
  const u0=left-T.x,v1=f-top,u1=u0+w-1,v0=v1-h+1;
  if(v1<-80||v0>T.top+160)return;
  const noise=(x,y)=>{let n=Math.imul(x*374761393+y*668265263^seed,0x85ebca6b);return ((n^(n>>>13))>>>0)%1000/1000};
  const out=new Uint16Array(w*h),set=(u,v,code)=>{const x=u-u0,y=v1-v;if(x>=0&&x<w&&y>=0&&y<h)out[x+y*w]=code};
  const stand=(u,v,tint)=>{set(u,v,5<<8|192|tint);set(u,v-1,5<<8|192|tint)};
  const leaf=(u,v,tint)=>set(u,v,5<<8|128|tint),wood=4<<8|128,footing=4<<8|192;
  const misses=(a,b,c,d)=>a>u1||c<u0||b>v1||d<v0;
  for(const c of tree.leaves){
    if(misses(c.x-c.rx-6,c.up-c.ry-6,c.x+c.rx+6,c.up+c.ry+6))continue;
    const deck=Math.round(c.up+c.ry*.25);
    for(let v=Math.max(v0,Math.ceil(c.up-c.ry-5));v<=Math.min(v1,c.up+c.ry+5);v++)for(let u=Math.max(u0,Math.ceil(c.x-c.rx-5));u<=Math.min(u1,c.x+c.rx+5);u++){
      const dx=(u-c.x)/c.rx,dy=(v-c.up)/c.ry,d=dx*dx+dy*dy+(noise(u>>3,v>>3)-.5)*.34+(noise(u>>1,v>>1)-.5)*.1;
      if(d>1)continue;
      const shade=noise(u>>2,v>>2)-dy*.42+(noise(u>>4,v>>4)-.5)*.5;
      // A packed cushion of leaves to stand on, thinning out above it.
      if((v===deck||v===deck-1)&&Math.abs(u-c.x)<c.rx*.85){set(u,v,5<<8|192|(noise(u>>1,v)>.55?c.tone[2]:noise(u>>2,v)>.3?c.tone[1]:TINT.lime));continue}
      if(v>deck&&noise(u>>1,v>>1)>.45)continue;
      leaf(u,v,shade>.75?c.tone[2]:shade<.22?c.tone[0]:c.tone[1]);
    }
  }
  // Wood, with two extra rows above so bough tops are found across chunks.
  const solid=new Uint8Array(w*(h+2)),mark=(u,v)=>{const x=u-u0,y=v1+2-v;if(x>=0&&x<w&&y>=0&&y<h+2)solid[x+y*w]=1};
  const capsule=m=>{
    const R=Math.max(m.ra,m.rb)+1,lo=Math.max(v0,Math.floor(Math.min(m.ay,m.by)-R)),hi=Math.min(v1+2,Math.ceil(Math.max(m.ay,m.by)+R));
    const from=Math.max(u0,Math.floor(Math.min(m.ax,m.bx)-R)),to=Math.min(u1,Math.ceil(Math.max(m.ax,m.bx)+R));
    const dx=m.bx-m.ax,dy=m.by-m.ay,len=dx*dx+dy*dy||1;
    const inside=(u,v)=>{const q=Math.max(0,Math.min(1,((u-m.ax)*dx+(v-m.ay)*dy)/len)),r=m.ra+(m.rb-m.ra)*q,ex=u-m.ax-dx*q,ey=v-m.ay-dy*q;return ex*ex+ey*ey<=r*r};
    for(let v=lo;v<=hi;v++)for(let u=from;u<=to;u++)if(inside(u,v)){
      mark(u,v);
      // Each limb keeps its own walking line, even where a thicker one
      // swallows it; otherwise a slope ends in mid-air at every fork.
      const x=u-u0,y=v1+2-v;if(m.walk&&x>=0&&x<w&&y>=0&&y<h+2&&!inside(u,v+2))tread[x+y*w]=1;
    }
  };
  const tread=new Uint8Array(w*(h+2));
  for(const m of tree.limbs)capsule(m);
  const boughs=solid.slice();
  // One stout, gnarled trunk with buttresses flaring into the ground.
  for(let v=Math.max(v0,-20);v<=Math.min(v1+2,T.trunk);v++){
    const whole=tree.half(v)*(v>T.trunk-110?1-(v-T.trunk+110)/300:1),flare=v<170?(170-v)*(170-v)/190:0,middle=tree.stem(v);
    // Ease between samples: a fresh value every 16 rows would cut the bark into ledges.
    const knot=side=>{const row=v>>4,q=(v&15)/16,e=q*q*(3-2*q);return (noise(row,side)*(1-e)+noise(row+1,side)*e-.5)*26};
    const lo=middle-whole-flare-knot(3),hi=middle+whole+flare+knot(8);
    for(let u=Math.max(u0,Math.ceil(lo));u<=Math.min(u1,hi);u++)mark(u,v);
  }
  for(let y=2;y<h+2;y++)for(let x=0;x<w;x++)if(solid[x+y*w]){
    const u=u0+x,v=v1+2-y,top=boughs[x+y*w]&&(v>T.trunk||Math.abs(u)>tree.half(v)+3)&&(tread[x+y*w]||!solid[x+(y-1)*w]||!solid[x+(y-2)*w]);
    set(u,v,top?footing:wood);
  }
  // The trunk is lived in and grown over. Items sit on a jittered grid so no
  // stretch of bark is left bare; shelves are painted over them afterwards.
  const oval=(u,v,rx,ry,paint)=>{for(let dy=-ry-1;dy<=ry+1;dy++)for(let dx=-rx-1;dx<=rx+1;dx++){const d=dx*dx/(rx*rx)+dy*dy/(ry*ry);if(d<=1.12)paint(u+dx,v+dy,d,dx,dy)}};
  for(let row=0,up=62;up<T.trunk-60;row++,up+=50){
    const w=tree.half(up)-22,columns=Math.max(1,Math.round(w*2/82));
    for(let col=0;col<columns;col++){
      const u=Math.round(-w+(col+.5)*w*2/columns+(noise(row,col+31)-.5)*34),v=up+Math.round((noise(col,row+57)-.5)*30);
      if(misses(u-40,v-130,u+40,v+40))continue;
      const kind=Math.floor(noise(row*7+3,col*13+5)*6);
      if(kind===0){
        // A round window with a warm light, a wooden frame and a flower box.
        const r=9+Math.floor(noise(u,v)*6);
        oval(u,v,r+4,r+4,(x,y,d)=>leaf(x,y,d>.62?TINT.darkWood:TINT.glow));
        for(let d=-r;d<=r;d++){leaf(u+d,v,TINT.darkWood);leaf(u,v+d,TINT.darkWood)}
        for(let dx=-r-3;dx<=r+3;dx++){for(let d=0;d<4;d++)leaf(u+dx,v-r-5-d,10);
          stand(u+dx,v-r-5,10);if(noise(u+dx,v)>.45)leaf(u+dx,v-r-4,noise(u+dx>>1,v)>.5?TINT.red:TINT.lime)}
      }else if(kind===1){
        // An arched door under a shingled awning.
        for(let dy=-22;dy<=14;dy++)for(let dx=-11;dx<=11;dx++){
          if(dy>3&&dx*dx+(dy-3)*(dy-3)>121)continue;
          leaf(u+dx,v+dy,Math.abs(dx)>8||dy>3&&dx*dx+(dy-3)*(dy-3)>64?TINT.stone:dx%5===0?TINT.darkWood:TINT.teal);
        }
        oval(u,v+4,4,4,(x,y,d)=>leaf(x,y,d>.6?TINT.darkWood:TINT.glow));leaf(u+5,v-8,TINT.gold);leaf(u+6,v-8,TINT.gold);
        for(let t=0;t<9;t++)for(let dx=-19+t;dx<=19-t;dx++)leaf(u+dx,v+17+t,(dx+t*3)%7===0||t===0?TINT.darkWood:TINT.red);
        for(let dx=-19;dx<=19;dx++)stand(u+dx,v+17+Math.min(8,19-Math.abs(dx)),TINT.red);
        for(let d=0;d<=8;d++)leaf(u-16,v+16-d,TINT.darkWood);
        oval(u-16,v+3,4,5,(x,y,d)=>leaf(x,y,d>.55?TINT.orange:TINT.glow));
      }else if(kind===2){
        // A deep hollow ringed by swollen bark.
        const rx=13+Math.floor(noise(u,v)*12),ry=18+Math.floor(noise(v,u)*16);
        oval(u,v,rx,ry,(x,y,d)=>set(x,y,d>.8?4<<8|128:5<<8|128|(d>.56?10:TINT.darkWood)));
        if(noise(u,v+1)>.4)for(const side of [-1,1]){leaf(u+side*4,v-4,TINT.glow);leaf(u+side*4+1,v-4,TINT.glow)}
        for(let dx=-rx+3;dx<=rx-3;dx++)stand(u+dx,v-Math.round(ry*Math.sqrt(1-dx*dx/(rx*rx)))+2,10);
        for(let dx=-rx;dx<=rx;dx+=3)for(let d=0;d<3+noise(u+dx,v)*9;d++)leaf(u+dx,v-ry+3-d,d%3?TINT.vine:TINT.green);
      }else if(kind===3){
        // Bracket mushrooms in a stepped cluster.
        for(const [dx,dy,r] of [[0,0,15],[12,-17,9],[-13,13,8]]){
          const cap=noise(u,v)>.5?TINT.orange:TINT.pink;
          for(let y=0;y<=r*.6;y++){const half=Math.round(r*Math.sqrt(1-(y/(r*.62))**2));
            for(let x=-half;x<=half;x++)leaf(u+dx+x,v+dy+y,y<2?TINT.white:noise(u+x>>1,v+y>>1)<.16?TINT.white:cap)}
          for(let x=-r+2;x<=r-2;x++)stand(u+dx+x,v+dy+Math.floor(r*.62*Math.sqrt(1-(x/r)**2)),cap);
          for(let x=-r+3;x<=r-3;x+=3)for(let y=1;y<4;y++)leaf(u+dx+x,v+dy-y,TINT.white);
        }
      }else if(kind===4){
        // Moss with small flowers, trailing downwards.
        oval(u,v,26,17,(x,y,d)=>{if(d+(noise(x>>2,y>>2)-.5)*.9<.8)leaf(x,y,noise(x>>1,y>>1)>.62?TINT.lime:noise(x>>3,y>>3)>.5?TINT.green:TINT.deep)});
        for(let dx=-20;dx<=20;dx++)stand(u+dx,v+3,noise(u+dx>>1,v)>.5?TINT.lime:TINT.green);
        for(let dx=-22;dx<=22;dx+=4){const length=noise(u+dx,v)*34;for(let d=0;d<length;d++)leaf(u+dx+(d>>3&1),v-13-d,TINT.vine)}
        for(let i=0;i<7;i++){const x=u+Math.round((noise(i,u)-.5)*38),y=v+Math.round((noise(i,v)-.5)*22),tone=[TINT.white,TINT.blossom,TINT.gold,TINT.purple][(i+row)%4];
          for(const [a,b] of [[-1,0],[1,0],[0,1],[0,-1]])leaf(x+a,y+b,tone);leaf(x,y,TINT.gold)}
      }else{
        // A burl with growth rings, and a long ivy strand beside it.
        oval(u,v,15,13,(x,y,d)=>set(x,y,Math.floor(Math.sqrt(d)*7)&1?4<<8|128:5<<8|128|TINT.darkWood));
        for(let dx=-11;dx<=11;dx++)stand(u+dx,v+Math.floor(13*Math.sqrt(1-dx*dx/225)),TINT.darkWood);
        for(let d=0;d<120;d++){const x=u+22+Math.round(Math.sin(d/13+row)*6),y=v+28-d;
          leaf(x,y,TINT.vine);leaf(x+1,y,TINT.vine);
          if(d%7===0){const side=d%14?1:-1;for(const [a,b] of [[2,0],[3,0],[3,1],[4,1],[3,-1]])leaf(x+side*a,y+b,d%21?TINT.green:TINT.lime)}}
      }
    }
  }
  // Trunk shelves are bark knots overgrown with leaves and ivy. The two top
  // rows stay bare enough to read; everything else hangs from or frames them.
  const tuft=(u,v,rx,ry,low)=>{
    for(let dy=-ry;dy<=ry;dy++)for(let dx=-rx;dx<=rx;dx++){
      const d=dx*dx/(rx*rx)+dy*dy/(ry*ry)+(noise(u+dx>>1,v+dy>>1)-.5)*.7;
      if(d>1||v+dy>low)continue;
      const shade=noise(u+dx>>1,v+dy)-dy/ry*.35;
      leaf(u+dx,v+dy,shade>.72?TINT.lime:shade<.25?TINT.deep:TINT.green);
    }
  };
  for(const sh of tree.shelves){
    if(misses(sh.x-sh.half-14,sh.up-46,sh.x+sh.half+14,sh.up+8))continue;
    for(let dx=-sh.half;dx<=sh.half;dx++){
      set(sh.x+dx,sh.up,footing);set(sh.x+dx,sh.up-1,footing);
      const deep=3+Math.round((1-dx*dx/(sh.half*sh.half))*3+noise(sh.x+dx>>2,sh.up)*3);
      for(let d=2;d<deep;d++)leaf(sh.x+dx,sh.up-d,d<4?10:TINT.darkWood);
    }
    // Clumps of leaves bulge below and beyond both ends.
    for(let dx=-sh.half,i=0;dx<=sh.half;dx+=11,i++){
      const roll=noise(sh.x+dx,sh.up+i);
      tuft(sh.x+dx,sh.up-4-Math.floor(roll*4),5+Math.floor(roll*5),3+Math.floor(noise(sh.x+dx,i)*3),sh.up-2);
    }
    for(const side of [-1,1]){
      const roll=noise(sh.x+side*31,sh.up),big=noise(sh.up,sh.x+side*17);
      tuft(sh.x+side*(sh.half+Math.floor(roll*7)-1),sh.up-1-Math.floor(big*9),4+Math.floor(big*10),3+Math.floor(roll*8),sh.up+3);
      if(roll>.45)tuft(sh.x+side*(sh.half-7),sh.up-9-Math.floor(big*5),6,5,sh.up-2);
    }
    // Ivy trails of uneven length, a flower here and there.
    for(let dx=-sh.half+3,i=0;dx<sh.half;dx+=7,i++){
      const roll=noise(sh.x+dx,sh.up*3+i);
      if(roll<.3)continue;
      const length=8+Math.floor(noise(sh.x+dx+7,sh.up)*30);
      for(let d=5;d<5+length;d++){
        const u=sh.x+dx+Math.round(Math.sin(d/6+i)*1.6),v=sh.up-d;
        leaf(u,v,TINT.vine);
        if(d%5===0){const side=d%10?1:-1;leaf(u+side,v,TINT.green);leaf(u+side*2,v,TINT.lime);leaf(u+side,v-1,TINT.green)}
      }
    }
    for(const [dx,dy] of [[-.7,-3],[.35,-5],[.85,-2]]){
      const u=sh.x+Math.round(dx*sh.half),v=sh.up+dy,tone=[TINT.white,TINT.gold,TINT.blossom,TINT.purple][Math.floor(noise(u,v)*4)];
      for(const [x,y] of [[-1,0],[1,0],[0,1],[0,-1]])leaf(u+x,v+y,tone);
      leaf(u,v,TINT.gold);
    }
    // A sprig or two of grass pokes up without hiding the surface.
    for(let dx=-sh.half+2;dx<sh.half;dx+=5)if(noise(sh.x+dx,sh.up+9)>.6)for(let d=1;d<=2+(dx&1);d++)leaf(sh.x+dx,sh.up+d,TINT.lime);
  }
  for(const c of tree.vines){
    if(misses(c.x-6,c.up-c.length,c.x+6,c.up))continue;
    for(let d=0;d<c.length;d++){
      const v=Math.round(c.up)-d,u=Math.round(c.x+Math.sin(d/11+c.phase)*3);
      leaf(u,v,TINT.vine);
      if(d%6===2){const s=d%12===2?1:-1;leaf(u+s,v,TINT.green);leaf(u+s*2,v,TINT.lime);leaf(u+s*2,v-1,TINT.green)}
    }
  }
  for(const c of tree.fruits){
    if(misses(c.x-4,c.up-8,c.x+4,c.up+4))continue;
    for(let d=1;d<=4;d++)leaf(c.x,c.up+d-3,TINT.darkWood);
    for(let dx=-3;dx<=3;dx++)for(let dy=-3;dy<=3;dy++)if(dx*dx+dy*dy<=10)leaf(c.x+dx,c.up-4+dy,c.tint);
    leaf(c.x-1,c.up-3,TINT.white);
  }
  for(const c of tree.lanterns){
    if(misses(c.x-5,c.up-c.cord-16,c.x+5,c.up))continue;
    for(let d=0;d<=c.cord;d++)leaf(c.x,c.up-d,TINT.darkWood);
    for(let dy=0;dy<11;dy++){
      const half=dy===0||dy===10?2:dy===1||dy===9?3:4;
      for(let dx=-half;dx<=half;dx++)leaf(c.x+dx,c.up-c.cord-dy,dy===0||dy===10?TINT.darkWood:Math.abs(dx)===half||dx===0?TINT.orange:Math.abs(dy-5)<3?TINT.glow:TINT.gold);
    }
  }
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const code=out[x+y*w];if(code)write(left+x,top+y,code>>8,code&255)}
}
// Old stone ruins: climbable one-way floors between broken, vine-covered
// pillars. Pillars are scenery above ground and real stone below it.
const RUINS=Object.freeze([{x:-262,floors:2,half:30,height:66},{x:-1045,floors:4,half:36,height:128},
  {x:-1500,floors:3,half:44,height:96},{x:-2120,floors:5,half:30,height:160}]);
function ruins(seed,left,top,w,h,write,pool){
  const noise=(x,y)=>{let n=Math.imul(x*374761393+y*668265263^seed,0x85ebca6b);return ((n^(n>>>13))>>>0)%1000/1000};
  for(const r of RUINS){
    if(left>=r.x+r.half+8||left+w<=r.x-r.half-8)continue;
    const f=WorldStream.naturalSurface(seed,r.x);
    const put=(x,y,m,tint,solid)=>{if(x>=left&&x<left+w&&y>=top&&y<top+h&&!pool(x,y))write(x,y,m,solid?0:128|tint)};
    const brick=(x,up)=>up%8===0||(x+(up>>3&1)*6)%12===0?TINT.darkStone:noise(x>>2,up>>2)<.14?TINT.vine:TINT.stone;
    // Back wall of weathered blocks, broken along the top, with arched openings.
    const tall=r.floors*30;
    for(let dx=-r.half-6;dx<=r.half+6;dx++){
      const x=r.x+dx,edge=tall-8-Math.floor(noise((x>>3),7)*26)+(Math.abs(dx)>r.half-8?18:0);
      for(let up=1;up<=edge;up++){
        const ax=((dx+r.half+200)%26)-13,ay=(up%30)-12;
        const opening=Math.abs(ax)<=6&&(ay>=-10&&ay<=4||ay>4&&ax*ax+(ay-4)*(ay-4)<=36);
        if(opening||noise(x>>2,up>>2)<.07)continue;
        const seam=up%6===0||(x+(up/6&1)*5)%11===0;
        put(x,f-up,5,noise(x>>3,up>>3)<.2?TINT.deep:seam?TINT.darkWood:TINT.darkStone,false);
      }
    }
    // Fallen blocks lie at the foot.
    for(const [dx,bw,bh] of [[-r.half-22,9,6],[r.half+14,12,4],[r.half+28,6,3]])
      for(let x=0;x<bw;x++)for(let up=1;up<=bh;up++)put(r.x+dx+x,WorldStream.naturalSurface(seed,r.x+dx+x)-up,5,(up>=bh-1?64:0)|(up===bh||x===0?TINT.stone:TINT.darkStone),false);
    for(const side of [-1,1]){
      const cx=r.x+side*r.half,broken=r.height+10-Math.floor(noise(cx,1)*22);
      for(let dx=-6;dx<=6;dx++){
        const edge=Math.floor(noise(cx+dx,2)*6);
        for(let up=-30;up<=Math.max(broken-edge,r.floors*32+2);up++)
          if(up<=0)put(cx+dx,f-up,2,0,true);else put(cx+dx,f-up,5,brick(cx+dx,up),false);
      }
      // Carved cap and a vine trailing from it.
      for(let dx=-9;dx<=9;dx++)for(let t=0;t<5;t++)put(cx+dx,f-r.floors*32-3-t,5,(t>2?64:0)|(t?TINT.stone:TINT.darkStone),false);
      for(let d=0;d<40;d++){const x=cx-side*(5+Math.round(Math.sin(d/6)*2));put(x,f-r.floors*32+d,5,TINT.vine,false);if(d%6===3)put(x-side,f-r.floors*32+d,5,TINT.green,false)}
    }
    // Torn banners, burning braziers and a ram watching from the top.
    for(const side of [-1,1]){
      const cx=r.x+side*(r.half-13),hangUp=r.floors*30-3;
      for(let dy=0;dy<24;dy++)for(let dx=-5;dx<=5;dx++){
        if(dy>18&&Math.abs(dx)<(dy-18))continue;
        put(cx+dx,f-hangUp+dy,5,Math.abs(dx)===5||dy===2?TINT.gold:Math.abs(dx)+Math.abs(dy-10)<4?TINT.glow:TINT.red,false);
      }
      const px=r.x+side*r.half,cap=r.floors*32+8;
      for(let dy=0;dy<4;dy++)for(let dx=-4;dx<=4;dx++)put(px+dx,f-cap-dy+3,5,(dy>1?64:0)|TINT.darkWood,false);
      if(side<0)for(let dy=0;dy<13;dy++){const half=Math.round((1-Math.abs(dy-4)/10)*5);
        for(let dx=-half;dx<=half;dx++)put(px+dx,f-cap-4-dy,5,dy>8?TINT.red:Math.abs(dx)<2&&dy<7?TINT.glow:dy<9?TINT.gold:TINT.orange,false);}
      else{
        for(let dy=0;dy<9;dy++)for(let dx=-5;dx<=5;dx++)if(dy<6||Math.abs(dx)<4)put(px+dx,f-cap-4-dy,5,TINT.stone,false);
        for(const s of [-1,1])for(const [dx,dy] of [[4,8],[5,9],[6,9],[7,8],[7,7],[7,6],[6,5],[5,6]])
          for(let t=0;t<2;t++)put(px+s*dx,f-cap-4-dy-t,5,TINT.white,false);
        for(const s of [-2,2])put(px+s,f-cap-10,5,TINT.glow,false);
      }
    }
    for(let level=1;level<=r.floors;level++){
      const up=level*30,gap=level%2?-1:1;
      for(let dx=-r.half;dx<=r.half;dx++){
        // Each floor has one collapsed end; moss drips from its edge.
        if(dx*gap>r.half*.55&&level<r.floors)continue;
        const x=r.x+dx;
        put(x,f-up,5,64|TINT.stone,false);put(x,f-up+1,5,64|TINT.stoneLedge,false);
        put(x,f-up+2,5,TINT.darkStone,false);
        if(noise(x,level)<.2)for(let d=3;d<3+Math.floor(noise(x,level+9)*7);d++)put(x,f-up+d,5,TINT.vine,false);
      }
    }
  }
}
// A shallow swamp beside the start: real water over a mud bed, waist deep for
// the actor, with reeds, lily pads and mossy stumps to hop across.
const SWAMP=Object.freeze({left:-196,right:-122,depth:11});
let swampCache=null;
function swampPool(seed,E){
  if(swampCache?.seed===seed)return swampCache.pool;
  const {left,right,depth}=SWAMP;let f=0;
  for(let x=left;x<=right;x++)f=Math.max(f,WorldStream.naturalSurface(seed,x));
  const bed=[];
  for(let x=left;x<=right;x++){
    const shore=Math.min(1,Math.min(x-left,right-x)/22);
    bed.push(Math.max(WorldStream.naturalSurface(seed,x),Math.round(f+depth*shore)));
  }
  // Only real ground may hold the water: no swamp where a cave lies close
  // under the bed (the mud must not become an artificial lid).
  const width=right-left+1,top=Math.min(...bed),height=Math.max(...bed)-top+17,rock=new Uint8Array(width*height);
  fillTerrain(seed,left,top,width,height,E,rock,width,0,16);
  for(let i=0;i<width;i++)for(let d=0;d<16;d++)if(!rock[i+(bed[i]-top+d)*width]){swampCache={seed,pool:null};return null}
  const x=(left+right)>>1,pool={x,y:f-1,f,id:x+','+f,kind:'water',pool:true,marsh:true,passive:true,buried:false,
    leftBank:left,rightBank:right,extent:(right-left)/2+5,span:(right-left)/2-2,bed,depth:Math.max(...bed)-f,
    capacity:bed.reduce((n,y)=>n+Math.max(0,y-f),0)};
  pool.stock=WorldStream.waterPoolPoints(pool);
  swampCache={seed,pool};return pool;
}
function swamp(seed,left,top,w,h,E,write,sites){
  const {left:l,right:r}=SWAMP;
  if(left>=r+24||left+w<=l-24)return;
  const pool=swampPool(seed,E);if(!pool)return;
  const f=pool.f;
  if(pool.rightBank>=left-90&&pool.leftBank<left+w+90&&f+pool.depth>=top&&f<top+h+60)sites.push(pool);
  const noise=(x,y)=>{let n=Math.imul(x*374761393+y*668265263^seed,0x85ebca6b);return ((n^(n>>>13))>>>0)%1000/1000};
  const put=(x,y,m,tag=0)=>{if(x>=left&&x<left+w&&y>=top&&y<top+h)write(x,y,m,tag)};
  // Nothing is drawn below the waterline, so every drop keeps its own cell.
  const wet=(x,y)=>x>=l&&x<=r&&y>=f&&y<pool.bed[x-l];
  const plant=(x,y,tint,m=5)=>{if(!wet(x,y))put(x,y,m,128|tint)},footing=(x,y,tint,m=5)=>{if(!wet(x,y))put(x,y,m,192|tint)};
  const bedAt=x=>pool.bed[x-l]??WorldStream.naturalSurface(seed,x);
  for(let x=l-10;x<=r+10;x++){
    const bed=bedAt(x);
    for(let y=WorldStream.naturalSurface(seed,x)-44;y<bed;y++)put(x,y,0);
    // Mud over packed earth keeps the water out of the caves below.
    for(let d=0;d<18;d++)put(x,bed+d,d<4?13:1);
  }
  // Reeds and cattails crowd the shallows.
  for(let x=l+3;x<=r-3;x+=2){
    const edge=Math.min(x-l,r-x),roll=noise(x,5);
    if(edge>16&&roll>.12)continue;
    const height=Math.round((edge>16?14:8)+noise(x,6)*14),base=bedAt(x);
    for(let d=1;d<=height+(base-f);d++){
      const lean=Math.round(d*d*(noise(x,7)-.5)/220);
      plant(x+lean,base-d,d%5<2?TINT.lime:TINT.vine);
      if(roll<.3&&d>height+(base-f)-7)for(const dx of [-1,0,1])plant(x+lean+dx,base-d,d===height+(base-f)?TINT.ochre:TINT.brown);
    }
  }
  // Lily pads rest on the water; some are in flower.
  for(const [dx,half] of [[12,5],[24,4],[55,6],[66,4]]){
    const x=l+dx,y=f-1;
    for(let k=-half;k<=half;k++){footing(x+k,y,TINT.green);if(Math.abs(k)<half-2)plant(x+k,y+1,TINT.green);}
    if(dx%12===0)for(const [px,py] of [[0,-1],[-1,-1],[1,-1],[-2,-2],[2,-2],[0,-2],[-1,-3],[1,-3],[0,-4]])
      plant(x+px,y+py,py===-2&&!px?TINT.gold:Math.abs(px)>1?TINT.pink:TINT.blossom);
  }
  // Two mossy stumps carry a fallen log across the middle.
  const logY=f-12;
  for(const dx of [32,46]){
    const x=l+dx;
    for(let y=logY;y<bedAt(x);y++)for(let k=-4;k<=4;k++)plant(x+k,y,(k+(y>>2))%4?TINT.brown:TINT.darkWood);
    for(const [mx,up] of [[-6,3],[6,8]]){for(let d=0;d<=3;d++)plant(x+mx+(mx<0?1:-1)*(d>1?0:1),logY+up+d,TINT.white);
      for(let k=-3;k<=3;k++){footing(x+mx+k,logY+up,k%2?TINT.red:TINT.white);if(Math.abs(k)<3)footing(x+mx+k,logY+up-1,TINT.red);}}
  }
  for(let x=l+27;x<=l+51;x++){
    footing(x,logY-3,TINT.brown);
    for(let d=0;d<3;d++)plant(x,logY-2+d,d===2?TINT.darkWood:(x%9<2?TINT.darkWood:TINT.brown));
    if(noise(x,11)<.12)for(let d=1;d<3+noise(x,12)*6;d++)plant(x,logY+d,TINT.vine);
  }
  // A frog watches from the log, with two bright eyes.
  const fx=l+40,fy=logY-4;
  for(let dy=0;dy<5;dy++)for(let dx=-4;dx<=4;dx++)if(dx*dx/18+(dy-1)*(dy-1)/9<=1)plant(fx+dx,fy-dy,dy===0?TINT.yellow:TINT.green);
  for(const side of [-2,2]){plant(fx+side,fy-4,TINT.white);plant(fx+side,fy-5,TINT.white);plant(fx+side+(side<0?1:-1),fy-4,TINT.darkWood);}
}
// Trunks, leaves, ruins and pond plants are painted scenery, not particles:
// nothing to cut, nothing to collapse. Painted in small chunks, only where
// looked at. Code: material<<8 | 128 | footing 64 | tint.
const CHUNK=128,sceneryChunks=new Map();
function sceneryChunk(seed,eco,cx,cy){
  const key=seed+':'+cx+','+cy;let cells=sceneryChunks.get(key);
  if(!cells){
    cells=new Uint16Array(CHUNK*CHUNK);const left=cx*CHUNK,top=cy*CHUNK,sites=[];
    const write=(x,y,m,q=0)=>{const i=x-left+(y-top)*CHUNK;if(x>=left&&x<left+CHUNK&&y>=top&&y<top+CHUNK&&q&128)cells[i]=m<<8|q};
    // Later layers paint over earlier ones: tree, then ruins, then the pond.
    worldTree(seed,left,top,CHUNK,CHUNK,write);ruins(seed,left,top,CHUNK,CHUNK,write,()=>false);
    swamp(seed,left,top,CHUNK,CHUNK,eco,write,sites);
    sceneryChunks.set(key,cells);if(sceneryChunks.size>200)sceneryChunks.delete(sceneryChunks.keys().next().value);
  }
  return cells;
}
const bedrock=Object.freeze({...reservoirs,worldTree:WORLD_TREE,swamp:SWAMP,sceneryChunk,sceneryChunkSize:CHUNK,landscape:(seed,left,top,w,h,eco,write,home)=>{
  const sites=wallLandscape(seed,left,top,w,h,eco,write,home,true,16);
  const solid=(x,y,m,q=0)=>{if(!(q&128))write(x,y,m,q)};
  if(!home){
    swamp(seed,left,top,w,h,eco,solid,sites);
    ruins(seed,left,top,w,h,solid,(x,y)=>sites.some(p=>p.pool&&x>=p.leftBank&&x<=p.rightBank&&y>=p.f));
  }
  return sites;
}});
 return Object.freeze({SCALE,envelope,isMirrored:mirrored,plans,grade,roadAt,fillTerrain,landscape,furniture,services,serviceStock,anchorFloors,start,walls,breach,biomes,lakes,nature,wild,mega,living,deep,lush,reservoirs,bedrock});
});
