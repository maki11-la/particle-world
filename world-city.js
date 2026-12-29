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
const GIANT_TREES=Object.freeze({xs:Object.freeze([-330,-495,-740,-1020,-1275,-1490,-1750,-2060]),reach:230});
const TREE_W=460,TREE_TOP=380,TREE_DEPTH=40,TREE_H=TREE_TOP+TREE_DEPTH;
const treeCache=new Map();
// Plant tints. 14 and 15 are the one-way footings the actor can land on.
const TINT=Object.freeze({green:1,yellow:2,pink:3,red:4,brown:5,teal:6,ochre:7,purple:8,gold:9,white:12,orange:13,
  stoneLedge:15,darkWood:16,stone:17,darkStone:18,autumn:19,deep:20,lime:21,blossom:22,vine:23,edge:24,glow:25});
// Boughs: [x, height, direction as a share of a half turn, length, radius].
const CROWNS=Object.freeze({
  broad:[[-4,58,.92,82,9],[1,86,.72,90,11],[3,96,.49,94,12],[3,92,.26,92,11],[5,68,.07,80,8]],
  tall:[[-3,80,.78,64,8],[1,112,.64,70,9],[2,128,.50,108,12],[2,110,.36,70,9],[3,88,.20,58,7]],
  low:[[-5,46,.97,96,10],[0,70,.82,78,9],[2,80,.56,82,11],[2,72,.34,70,9],[5,52,.04,98,10]],
  twin:[[-8,40,.63,130,13],[8,46,.36,124,13],[-4,62,.93,66,7],[5,70,.10,70,7]]});
// Each tree of the forest has its own silhouette, foliage and fruit.
const TREE_KINDS=Object.freeze([
  {crown:'broad',leaves:[TINT.green,TINT.yellow,TINT.deep],clump:[19,12],fruit:TINT.brown,fruits:14,vines:10},
  {crown:'low',leaves:[TINT.pink,TINT.blossom,TINT.white],clump:[21,11],fruit:TINT.red,fruits:6,vines:6},
  {crown:'tall',leaves:[TINT.lime,TINT.green,TINT.yellow],clump:[16,13],fruit:TINT.lime,fruits:0,vines:44,drape:64},
  {crown:'twin',leaves:[TINT.autumn,TINT.orange,TINT.gold],clump:[25,9],fruit:TINT.gold,fruits:10,vines:8},
  {crown:'broad',leaves:[TINT.green,TINT.deep,TINT.green],clump:[20,13],fruit:TINT.red,fruits:40,vines:12},
  {crown:'tall',leaves:[TINT.teal,TINT.deep,TINT.teal],clump:[18,12],fruit:TINT.purple,fruits:24,vines:30,drape:44},
  {crown:'low',leaves:[TINT.ochre,TINT.red,TINT.autumn],clump:[22,10],fruit:TINT.brown,fruits:12,vines:8},
  {crown:'twin',leaves:[TINT.deep,TINT.green,TINT.lime],clump:[18,13],fruit:TINT.gold,fruits:28,vines:20}]);
// Grid codes: 1-63 plant with tint code-1, 64 passable wood, 65 solid wood,
// 66 solid earth.
function buildGiantTree(seed,index){
  let state=(Math.imul(seed,31)+Math.imul(index+1,1234567))>>>0;
  const rnd=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
  const noise=(x,y)=>{let n=Math.imul(x*374761393+y*668265263^seed,0x85ebca6b);return ((n^(n>>>13))>>>0)%1000/1000};
  const kind=TREE_KINDS[index%TREE_KINDS.length],size=[1,.9,1.06,.94][(index+(index>>2))&3];
  const grid=new Uint8Array(TREE_W*TREE_H),wood=[],clumps=[],steps=[],shelves=[];
  const set=(x,up,v)=>{const gx=x+TREE_W/2,gy=TREE_TOP-up;if(gx>=0&&gx<TREE_W&&gy>=0&&gy<TREE_H)grid[gx+gy*TREE_W]=v};
  const plant=(x,up,tint)=>set(x,up,tint+1),leafFooting=(x,up,tint)=>set(x,up,128+tint+1);
  const petals=[TINT.white,TINT.gold,TINT.blossom,TINT.purple,TINT.red];
  const deco=(x,up)=>{
    const roll=noise(x*3+1,up*5+2);
    if(roll<.10)for(let d=1;d<=1+(roll*100&3);d++)plant(x+(d>2?1:0),up+d,TINT.lime);
    else if(roll>.975){
      const tone=petals[Math.floor(noise(x,up)*petals.length)];
      for(let d=1;d<=3;d++)plant(x,up+d,TINT.vine);
      for(const [dx,dy] of [[0,4],[-1,4],[1,4],[0,5],[0,3]])plant(x+dx,up+dy,dx||dy!==4?tone:TINT.gold);
    }
  };
  function limb(a,c,b,r0,r1){
    const n=Math.ceil(Math.hypot(c[0]-a[0],c[1]-a[1])+Math.hypot(b[0]-c[0],b[1]-c[1]));
    const at=q=>[(1-q)*(1-q)*a[0]+2*q*(1-q)*c[0]+q*q*b[0],(1-q)*(1-q)*a[1]+2*q*(1-q)*c[1]+q*q*b[1]];
    let last=a[1];
    for(let i=0;i<=n;i++){
      const q=i/n,[x,y]=at(q),r=r0+(r1-r0)*q,[nx,ny]=at(Math.min(1,q+.02)),[px,py]=at(Math.max(0,q-.02));
      wood.push([x,y,r]);
      if(Math.abs(ny-py)<=Math.abs(nx-px)*1.1&&r>=1.8&&Math.abs(x)>24){steps.push([x,y,r]);last=y}
      // Shelf fungi keep a steep bough climbable without flattening its shape.
      else if(r>=2.4&&y>40&&y-last>=17){shelves.push([Math.round(x),Math.round(y),shelves.length&1?1:-1]);last=y}
    }
    return at;
  }
  function branch(x,y,angle,length,r,depth){
    const bend=(rnd()-.5)*.7,ex=x+Math.cos(angle+bend*.4)*length,ey=y+Math.sin(angle+bend*.4)*length;
    const at=limb([x,y],[x+Math.cos(angle-bend)*length*.55,y+Math.sin(angle-bend)*length*.55],[ex,ey],r,Math.max(.6,r*.5));
    if(depth<=0){clumps.push([ex,ey+4,kind.clump[0]-4+rnd()*9,kind.clump[1]-3+rnd()*6]);return}
    const forks=[[.55+rnd()*.15,(rnd()<.5?1:-1)*(.6+rnd()*.5)],[1,.35+rnd()*.35],[1,-.35-rnd()*.35]];
    for(const [q,turn] of forks){
      const [bx,by]=at(q),next=Math.max(-.15,Math.min(Math.PI+.15,angle+turn));
      branch(bx,by,next,length*(.56+rnd()*.14),Math.max(1,r*(q<1?.42:.5)),depth-1);
    }
  }
  const lean=Math.round((rnd()-.5)*18),P=Math.PI,k=v=>v*size,flip=index%2?-1:1;
  limb([0,0],[-lean,k(50)],[lean*.4,k(96)],21*size,13*size);
  for(const [x,y,turn,length,r] of CROWNS[kind.crown])
    branch(flip*x,k(y),(flip>0?turn:1-turn)*P+(rnd()-.5)*.18,k(length),k(r),2);
  const [first,second,third]=kind.leaves;
  const beside=(x,up)=>up<104*size&&Math.abs(x-lean*.2*up/96)<(21-8*up/96)*size+11;
  for(const [cx,cy,rx,ry] of clumps){
    const main=rnd()<.6?first:rnd()<.6?second:third;
    for(let dy=-Math.floor(ry);dy<=ry;dy++){
      const half=rx*Math.sqrt(1-(dy/ry)*(dy/ry));
      for(let dx=-Math.floor(half);dx<=half;dx++){
        const x=Math.round(cx+dx),y=Math.round(cy+dy),shade=noise(x>>2,y>>2)-dy/ry*.45;
        // Separate little leaves at the rim, clustered shades inside.
        const rim=Math.abs(dx)>half-4||Math.abs(dy)>ry-2;
        if(!beside(x,y)&&(!rim||noise(x>>1,y>>1)<.5))plant(x,y,shade>.72?third:shade<.18?second:noise(x,y)<.07?TINT.lime:main);
      }
    }
  }
  const stamp=(x,y,r,v,low=-99)=>{const R=Math.ceil(r);for(let dx=-R;dx<=R;dx++)for(let dy=-R;dy<=R;dy++)
    if(dy>=low&&dx*dx+dy*dy<=r*r+.8)set(Math.round(x)+dx,Math.round(y)+dy,v)};
  for(const [x,y,r] of wood)stamp(x,y,r,64);
  // Vines hang from the foliage, with leaves along them.
  const vine=(x,up,length)=>{
    const phase=rnd()*7;
    for(let d=0;d<length&&up-d>30;d++){
      const vx=Math.round(x+Math.sin(d/9+phase)*2.2);
      plant(vx,up-d,TINT.vine);
      if(d%5===2){const s=d%10===2?1:-1;plant(vx+s,up-d,TINT.green);plant(vx+s*2,up-d,TINT.green);plant(vx+s*2,up-d-1,TINT.lime);plant(vx+s,up-d-1,TINT.green)}
    }
  };
  for(let i=0;i<kind.vines;i++){
    const [cx,cy,rx,ry]=clumps[Math.floor(rnd()*clumps.length)];
    vine(cx+(rnd()-.5)*rx*1.6,Math.round(cy-ry*.6),14+rnd()*(kind.drape||30));
  }
  // Fruit in pairs below the leaves.
  const fruit=(x,up,tint)=>{
    for(let d=1;d<=3;d++)plant(x,up+d,TINT.darkWood);
    for(let dx=-3;dx<=3;dx++)for(let dy=-3;dy<=3;dy++)if(dx*dx+dy*dy<=10)plant(x+dx,up-3+dy,dx*dx+dy*dy>6&&dy<0?TINT.darkWood:tint);
    plant(x-1,up-2,TINT.white);
  };
  for(let i=0;i<kind.fruits;i++){
    const [cx,cy,rx,ry]=clumps[Math.floor(rnd()*clumps.length)];
    fruit(Math.round(cx+(rnd()-.5)*rx*1.5),Math.round(cy-ry+1+rnd()*5),kind.fruit);
  }
  // One-way footings are parts of the tree itself. The tops of the broad,
  // gentler boughs keep their bark, with a few tufts of moss.
  for(const [x,y,r] of steps){
    const gx=Math.round(x),gy=Math.round(y+r);
    set(gx,gy,67);set(gx,gy-1,67);
    deco(gx,gy);
  }
  // Leafy side shoots grow where the bark would be too high to reach.
  const shoot=(x,up,side,length)=>{
    // A forked stem leaves the bark and lifts gently into its leaf tuft.
    for(let d=0;d<=length;d++){
      const q=d/length,surface=up-Math.round(3*(1-q)*(1-q)),thick=d<length*.3?5:d<length*.65?4:3;
      for(let t=1;t<thick;t++)set(x+side*d,surface-t,t<2?67:64);
      set(x+side*d,surface,67);if(d>12)deco(x+side*d,surface);
      if(d>length*.5){const rise=Math.round((d-length*.5)*.6);set(x+side*d,surface+rise,64);set(x+side*d,surface+rise-1,64);
        if(d%6===0)for(let dx=-4;dx<=4;dx++)for(let dy=-2;dy<=2;dy++)if(dx*dx+dy*dy*4<=17&&!beside(x+side*d+dx,surface+rise+dy))plant(x+side*d+dx,surface+rise+dy,kind.leaves[(d+dy)%3]);}
    }
    const cx=x+side*length,tone=kind.leaves[Math.floor(rnd()*3)];
    for(let dy=-6;dy<=5;dy++){
      const half=11*Math.sqrt(1-(dy/6.5)*(dy/6.5));
      for(let dx=-Math.floor(half);dx<=half;dx++){
        const xx=cx+dx,y=up+dy,shade=noise(xx>>2,y>>2)-dy/6*.45;
        if(Math.abs(dx)>half-3&&noise(xx>>1,y>>1)>.5)continue;
        const tint=shade>.72?kind.leaves[2]:shade<.18?kind.leaves[1]:tone;
        if(!beside(xx,y)&&(dy<0||noise(xx,y)<.35))plant(xx,y,tint);
      }
    }
  };
  for(const [x,y,side] of shelves)shoot(x,y,side,26);
  for(const [side,up,out] of [[1,24,36],[-1,42,34],[1,62,32],[-1,82,30],[1,102,28]])
    shoot(side*flip*10+Math.round(lean*.2*up/96),Math.round(up*size),side*flip,out-4);
  // Paper lanterns hang on cords below the broad boughs.
  const hang=steps.filter(v=>v[1]>55&&Math.abs(v[0])>40);
  for(let i=0;i<7&&hang.length;i++){
    const [bx,by,r]=hang[Math.floor(rnd()*hang.length)],x=Math.round(bx),top=Math.round(by-r),cord=7+Math.floor(rnd()*14);
    for(let d=0;d<=cord;d++)plant(x,top-d,TINT.darkWood);
    for(let dy=0;dy<11;dy++){
      const half=dy===0||dy===10?2:dy===1||dy===9?3:4;
      for(let dx=-half;dx<=half;dx++)plant(x+dx,top-cord-dy,dy===0||dy===10?TINT.darkWood:Math.abs(dx)===half||dx===0?TINT.orange:Math.abs(dy-5)<3?TINT.glow:TINT.gold);
    }
    for(let d=11;d<15;d++)plant(x,top-cord-d,TINT.red);
  }
  // Nests with eggs rest on two of the boughs.
  for(let i=0;i<2&&hang.length;i++){
    const [bx,by,r]=hang[Math.floor(rnd()*hang.length)],x=Math.round(bx),up=Math.round(by+r);
    for(let dy=1;dy<=4;dy++)for(let dx=-7;dx<=7;dx++)if(Math.abs(dx)>=7-dy*1.6||dy<3)plant(x+dx,up+dy,(dx+dy)%3?TINT.brown:TINT.darkWood);
    for(const ex of [-3,1,4])for(const [dx,dy] of [[0,3],[1,3],[0,4],[1,4],[0,5]])plant(x+ex+dx-1,up+dy,TINT.white);
  }
  // Toadstools cluster at the foot; flowers spread between the roots.
  for(const [x,h,rad] of [[-34,8,6],[-27,5,4],[31,11,7],[41,6,4]]){
    for(let d=1;d<=h;d++)for(let dx=-1;dx<=1;dx++)plant(x+dx,d,TINT.white);
    for(let dy=0;dy<=rad*.7;dy++)for(let dx=-rad;dx<=rad;dx++)if(dx*dx/(rad*rad)+dy*dy/(rad*rad*.5)<=1)
      plant(x+dx,h+dy,dy>0&&noise(x+dx>>1,h+dy>>1)<.22?TINT.white:index%3===1?TINT.purple:index%3===2?TINT.orange:TINT.red);
  }
  for(let x=-64;x<=64;x++){
    const roll=noise(x*7,index);
    if(Math.abs(x)<22)continue;
    for(let d=1;d<=1+Math.floor(roll*4);d++)plant(x,d,roll<.5?TINT.green:TINT.lime);
    if(roll>.82){const tone=petals[Math.floor(noise(x,index+3)*petals.length)],up=2+Math.floor(roll*4);
      for(const [dx,dy] of [[0,0],[-1,0],[1,0],[0,1],[0,-1]])plant(x+dx,up+dy,dx||dy?tone:TINT.gold);}
  }
  // The ground is riddled with caves, so each tree holds its own earth.
  for(let d=1;d<=34;d++){
    const half=Math.round(52*Math.sqrt(1-(d/36)*(d/36))+noise(d,index)*5);
    for(let dx=-half;dx<=half;dx++)set(dx,-d,66);
  }
  for(const [dx,out] of [[-18,-46],[-8,-22],[6,16],[17,44]]){
    const at=limb([dx,10],[dx+out*.45,3],[dx+out,-18],6,1);
    for(let i=0;i<=60;i++){const [x,y]=at(i/60);stamp(x,y,6-5*i/60,y<0?65:64)}
  }
  return grid;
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
      for(let x=0;x<bw;x++)for(let up=1;up<=bh;up++)put(r.x+dx+x,WorldStream.naturalSurface(seed,r.x+dx+x)-up,5,up===bh||x===0?TINT.stone:TINT.darkStone,false);
    for(const side of [-1,1]){
      const cx=r.x+side*r.half,broken=r.height+10-Math.floor(noise(cx,1)*22);
      for(let dx=-6;dx<=6;dx++){
        const edge=Math.floor(noise(cx+dx,2)*6);
        for(let up=-30;up<=Math.max(broken-edge,r.floors*32+2);up++)
          if(up<=0)put(cx+dx,f-up,2,0,true);else put(cx+dx,f-up,5,brick(cx+dx,up),false);
      }
      // Carved cap and a vine trailing from it.
      for(let dx=-9;dx<=9;dx++)for(let t=0;t<5;t++)put(cx+dx,f-r.floors*32-3-t,5,t?TINT.stone:TINT.darkStone,false);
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
      for(let dy=0;dy<4;dy++)for(let dx=-4;dx<=4;dx++)put(px+dx,f-cap-dy+3,5,TINT.darkWood,false);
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
function giantTree(seed,left,top,w,h,write,sites){
  const T=GIANT_TREES;
  const pool=(x,y)=>sites.some(p=>p.pool&&x>=p.leftBank&&x<=p.rightBank&&y>=p.f);
  T.xs.forEach((cx,index)=>{
    if(left>=cx+TREE_W/2||left+w<=cx-TREE_W/2)return;
    const f=WorldStream.naturalSurface(seed,cx),y0=f-TREE_TOP;
    if(top>=y0+TREE_H||top+h<=y0)return;
    const key=seed+':'+index;
    let grid=treeCache.get(key);
    if(!grid){grid=buildGiantTree(seed,index);treeCache.set(key,grid);if(treeCache.size>T.xs.length)treeCache.delete(treeCache.keys().next().value)}
    const x0=cx-TREE_W/2;
    for(let y=Math.max(top,y0);y<Math.min(top+h,y0+TREE_H);y++)for(let x=Math.max(left,x0);x<Math.min(left+w,x0+TREE_W);x++){
      const v=grid[x-x0+(y-y0)*TREE_W];
      // Earth and buried roots stop at open pools: they may not fill a lake.
      if(!v||pool(x,y))continue;
      if(v>128)write(x,y,5,192|(v-129));
      else if(v<64)write(x,y,5,128|(v-1));
      else write(x,y,v===66?1:4,v===67?192:v===64?128:0);
    }
  });
  ruins(seed,left,top,w,h,write,pool);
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
      for(let k=-3;k<=3;k++){plant(x+mx+k,logY+up,k%2?TINT.red:TINT.white);if(Math.abs(k)<3)plant(x+mx+k,logY+up-1,TINT.red);}}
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
// nothing to cut, nothing to collapse. Only earth, stone, mud and buried roots
// are written into the world. Code: material<<8 | 128 | footing 64 | tint.
const SCENERY=Object.freeze({left:-2300,top:-320,width:2320,height:560});
let sceneryCache=null;
function scenery(seed,eco){
  if(sceneryCache?.seed===seed)return sceneryCache;
  const {left,top,width,height}=SCENERY,cells=new Uint16Array(width*height),sites=[];
  const write=(x,y,m,q=0)=>{const i=x-left+(y-top)*width;if(x<left||x>=left+width||y<top||y>=top+height)return;cells[i]=q&128?m<<8|q:0};
  swamp(seed,left,top,width,height,eco,write,sites);giantTree(seed,left,top,width,height,write,sites);
  return sceneryCache={seed,left,top,width,height,cells};
}
const bedrock=Object.freeze({...reservoirs,giantTrees:GIANT_TREES,swamp:SWAMP,scenery,landscape:(seed,left,top,w,h,eco,write,home)=>{
  const sites=wallLandscape(seed,left,top,w,h,eco,write,home,true,16);
  const solid=(x,y,m,q=0)=>{if(!(q&128))write(x,y,m,q)};
  if(!home){swamp(seed,left,top,w,h,eco,solid,sites);giantTree(seed,left,top,w,h,solid,sites);}
  return sites;
}});
 return Object.freeze({SCALE,envelope,isMirrored:mirrored,plans,grade,roadAt,fillTerrain,landscape,furniture,services,serviceStock,anchorFloors,start,walls,breach,biomes,lakes,nature,wild,mega,living,deep,lush,reservoirs,bedrock});
});
