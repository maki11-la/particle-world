/* Local, fixed-step physics for Particle World's fictional sprite. */
(function(root,factory){
 const physics=factory();
 if(typeof module==='object'&&module.exports)module.exports=physics;else root.ChainSwordPhysics=physics;
})(globalThis,()=>{
 'use strict';
 const lengths=Object.freeze([3,4,3,4,3]),gapCap=5.4,substeps=8,h=1/substeps;
 const clamp=(x,a,b)=>Math.min(b,Math.max(a,x)),lerp=(a,b,t)=>a+(b-a)*t;
 const delta=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
 const mix=(a,b,t)=>({x:lerp(a.x,b.x,t),y:lerp(a.y,b.y,t),angle:a.angle+delta(b.angle,a.angle)*t});
 const offset=(p,d,a,dir)=>({x:p.x+dir*d*Math.cos(a),y:p.y+d*Math.sin(a)});
 function geometry(pin,angles,gap,dir,size=1,cap=gapCap){
  let at=offset(pin,7*size,pin.angle,dir);
  return {hand:{x:pin.x,y:pin.y},heading:pin.angle,spread:gap/cap,parts:lengths.map((len,i)=>{
   const start=at,angle=angles[i],end=offset(start,len*size,angle,dir);at=offset(end,gap,angle,dir);
   return {start,end,pose:{angle,reach:0,...(size===1?{}:{scaleX:size,scaleY:size})}};
  })};
 }
 function create(pin,dir,size=1){
  const cap=gapCap*size,angles=lengths.map(()=>pin.angle),frame=geometry(pin,angles,0,dir,size,cap);
  return {dir,size,gapCap:cap,pin:{...pin},drive:{...pin},angles,gap:0,frame,omega:angles.map(()=>0),pivotVel:angles.map(()=>[0,0]),contact:null,contacts:0,moving:0};
 }
 function configure(state,pin,angles,gap,probe){
  // A conservative bound for a point on every rigid link (including its
  // raster width), so even a rotation with nearly equal end points is sampled.
  let dist=Math.hypot(pin.x-state.pin.x,pin.y-state.pin.y)+7*state.size*Math.abs(delta(pin.angle,state.pin.angle)),max=dist;
  for(let i=0;i<lengths.length;i++){
   const turn=Math.abs(delta(angles[i],state.angles[i]));
   max=Math.max(max,dist+(lengths[i]+2)*state.size*turn);
   dist+=(lengths[i]*state.size+Math.max(gap,state.gap))*turn+Math.abs(gap-state.gap);
   max=Math.max(max,dist);
  }
  const checks=Math.max(1,Math.ceil(max/.48));
  if(checks>12)return {contact:{budget:true}};
  const path=[];
  for(let i=1;i<=checks;i++){
   const t=i/checks,mid=geometry(mix(state.pin,pin,t),angles.map((a,k)=>state.angles[k]+t*delta(a,state.angles[k])),
    lerp(state.gap,gap,t),state.dir,state.size,state.gapCap),obstacle=probe(mid);
   if(obstacle)return {contact:obstacle,safe:path.at(-1)};
   path.push(mid);
   if(i===checks)return {frame:mid,path};
  }
 }
 function predict(s,pin,gap,mode){
  const angles=[],vel=[];
  let at=offset(pin,7*s.size,pin.angle,s.dir),parent=pin.angle;
  for(let i=0;i<lengths.length;i++){
   const a=s.angles[i],old=s.frame.parts[i].start;
   const vx=(at.x-old.x)*s.dir/h,vy=(at.y-old.y)/h;
   const ax=clamp((vx-s.pivotVel[i][0])/h,-4,4),ay=clamp((vy-s.pivotVel[i][1])/h,-4,4);
   const lock=mode==='locked'||i===0,closing=mode==='reel';
   // Gravity and acceleration of the preceding hinge exert torque on a
   // rigid section; inertia keeps an already-moving section moving.
   const inertia=(ax*Math.sin(a)+(.045-ay)*Math.cos(a))*.27/(lengths[i]*s.size);
   // Once nearly closed, the reel's mechanical guide aligns every
   // section to the handle without assigning it a keyframed angle.
   const tension=(closing?1.1:.34)*delta(closing&&gap<1?pin.angle:parent,a);
   const w=clamp((s.omega[i]+clamp(inertia+tension,-1.1,1.1)*h)*Math.pow(closing?.37:.52,h),-.7,.7);
   const angle=lock?parent:a+w*h;
   angles.push(angle);vel.push([vx,vy]);parent=angle;at=offset(at,lengths[i]*s.size+gap,angle,s.dir);
  }
  return {angles,vel};
 }
 function step(state,drive,mode,probe,onAccepted=()=>{},onContact=()=>{}){
  const oldDrive=state.drive;state.drive={...drive};state.contact=null;state.moving=0;
  for(let j=1;j<=substeps;j++){
   const pin=mix(oldDrive,drive,j/substeps);
   // Powered spool gives the joints slack or draws them shut. The state
   // decides how it turns within that slack; no per-joint angle timeline.
   const gap=clamp(state.gap+(mode==='free'?1.04:mode==='reel'?-1.22:0)*h*state.size,0,state.gapCap);
   let intended=pin,nextGap=gap,next=predict(state,pin,gap,mode);
   let result=configure(state,pin,next.angles,gap,probe),contact=result.contact;
   if(contact){
    state.contact=contact;state.contacts++;
    const i=clamp(contact.segment??0,0,lengths.length-1);
    if(onContact(contact,result.safe||state.frame,geometry(pin,next.angles,gap,state.dir,state.size,state.gapCap))===true)return result.safe||state.frame;
    // Resolve at the obstructed link by rotating its free end away along
    // the available local side; only then back off the grip/reel step.
    let found=false;
    for(const portion of [.55,.18,0]){
     intended=mix(state.pin,pin,portion);nextGap=lerp(state.gap,gap,mode==='free'?portion:Math.max(.42,portion));
     const middle=predict(state,intended,nextGap,mode);
     const k=Math.max(1,i);
     for(const deflect of (mode==='locked'?[0]:[0,-.045,.045,-.10,.10])){
      const angles=middle.angles.map((a,index)=>index>=k?a+deflect:a);
      const attempt=configure(state,intended,angles,nextGap,probe);
      if(!attempt.frame)continue;
      if(!portion&&!deflect&&Math.abs(nextGap-state.gap)<1e-6&&angles.every((a,n)=>Math.abs(delta(a,state.angles[n]))<1e-6))continue;
      next={angles,vel:middle.vel};result=attempt;found=true;break;
     }
     if(found)break;
    }
    // Transfer the contact impulse into the adjacent hinge and damp the
    // blocked body; subsequent substeps integrate from the changed state.
    if(!found){
     state.omega[i]*=-.24;
     if(i)state.omega[i-1]*=.54;
     state.pivotVel=state.pivotVel.map(v=>v.map(n=>n*.56));continue;
    }
   }
   const prev=state.frame;
   state.pivotVel=result.frame.parts.map((part,k)=>[(part.start.x-prev.parts[k].start.x)*state.dir/h,(part.start.y-prev.parts[k].start.y)/h]);
   state.omega=next.angles.map((a,i)=>{
    const w=clamp(delta(a,state.angles[i])/h,-.7,.7);
    return contact?(i===contact.segment?w*.48:i===contact.segment-1?w*.54:w):w;
   });
   state.angles=next.angles;state.pin=intended;state.gap=nextGap;state.frame=result.frame;state.moving++;
   let from=prev;for(const to of result.path){if(onAccepted(from,to)===true)return to;from=to;}
  }
  return state.frame;
 }
 function separate(state,probe){
  const contact=probe(state.frame);
  if(!contact)return true;
  const i=clamp(contact.segment??0,0,lengths.length-1);
  // Terrain may move into the last accepted pose between ticks. Project
  // out locally as a non-striking correction instead of cutting through
  // the obstruction or restoring an earlier animation pose.
  for(const radius of [.12,.28,.54,.85]){
   for(const shrink of [0,radius*.5,radius]){
    const gap=Math.max(0,state.gap-shrink);
    for(const [du,dv] of [[0,0],[-1,0],[0,-1],[0,1]]){
     const pin={x:state.pin.x+du*radius*state.dir,y:state.pin.y+dv*radius,angle:state.pin.angle};
     for(const k of [Math.max(1,i-1),Math.max(1,i)]){
      for(const turn of [0,-radius*.24,radius*.24]){
       const angles=state.angles.map((a,j)=>j>=k?a+turn:a),frame=geometry(pin,angles,gap,state.dir,state.size,state.gapCap);
       if(probe(frame))continue;
       state.pin=pin;state.gap=gap;state.angles=angles;state.frame=frame;
       state.pivotVel=state.pivotVel.map(()=>[0,0]);
       state.omega=state.omega.map((w,j)=>j===i?-w*.24:w*.52);
       state.contact=contact;state.contacts++;
       return true;
      }
     }
    }
   }
  }
  state.contact=contact;return false;
 }
 function seat(state,drive,probe){
  if(state.gap>1e-6||Math.hypot(state.pin.x-drive.x,state.pin.y-drive.y)>.35||
    state.angles.some(a=>Math.abs(delta(a,drive.angle))>.085))return false;
  const angles=lengths.map(()=>drive.angle),result=configure(state,drive,angles,0,probe);
  if(!result.frame)return false;
  Object.assign(state,create(drive,state.dir,state.size));return true;
 }
 // Only the grappling spool has longer cables. The free swing retains
 // the original gap cap, torque and collision solver.
 const tractionGapCap=18,tractionCastGap=15;
 const minReach=size=>24*size,maxReach=(size,cap=gapCap)=>(24+4*cap)*size;
 const castReach=size=>maxReach(size,tractionCastGap);
 function straight(pin,dir,size,reach,cap=gapCap){
  if(reach<minReach(size)-1e-6||reach>maxReach(size,cap)+1e-6)return null;
  return geometry(pin,lengths.map(()=>pin.angle),clamp((reach-minReach(size))/4,0,cap*size),dir,size,cap*size);
 }
 // The last metal section remains seated at the actual contact. The
 // other four sections and cables pivot around its proximal joint.
 function attached(pin,dir,size,joint,worldAngle,guide=false,cap=tractionGapCap){
  const endAngle=Math.atan2(Math.sin(worldAngle),dir*Math.cos(worldAngle));
  let target=joint,gap;
  if(guide){
   // At shallow approach angles the fourth section can hit the anchor
   // face. Align it with the seated fifth section instead, then solve
   // the three preceding cables' common gap (monotone, bounded).
   const point=g=>offset(joint,-(4*size+g),endAngle,dir);
   const residual=g=>{const q=point(g);return Math.hypot(q.x-pin.x,q.y-pin.y)-17*size-3*g;};
   let lo=0,hi=cap*size;if(residual(lo)<-1e-6||residual(hi)>1e-6)return null;
   for(let i=0;i<24;i++){const mid=(lo+hi)/2;if(residual(mid)>0)lo=mid;else hi=mid;}
   gap=(lo+hi)/2;target=point(gap);
  }else{
   const span=Math.hypot(joint.x-pin.x,joint.y-pin.y),base=21*size;
   if(span<base-1e-6||span>base+4*cap*size+1e-6)return null;
   gap=clamp((span-base)/4,0,cap*size);
  }
  const angle=Math.atan2(target.y-pin.y,dir*(target.x-pin.x));
  const grip={...pin,angle},angles=lengths.map((_,i)=>i>=(guide?3:4)?endAngle:angle);
  return geometry(grip,angles,gap,dir,size,cap*size);
 }
 // Slack has no tension. Fold equal-length pairs of rigid links to
 // reach a nearby joint without shortening metal or releasing the latch.
 function folded(pin,dir,size,joint,worldAngle,side){
  const span=Math.hypot(joint.x-pin.x,joint.y-pin.y);
  if(span<3*size||span>21*size+1e-6)return null;
  const angle=Math.atan2(joint.y-pin.y,dir*(joint.x-pin.x));
  const turn=Math.acos(clamp((span-7*size)/(14*size),-1,1))*side;
  const endAngle=Math.atan2(Math.sin(worldAngle),dir*Math.cos(worldAngle));
  return geometry({...pin,angle},[angle+turn,angle+turn,angle-turn,angle-turn,endAngle],0,dir,size,tractionGapCap*size);
 }
 function attachedPrefix(pin,dir,size,joint,suffix,index,side=1){
  const span=Math.hypot(joint.x-pin.x,joint.y-pin.y),base=(7+lengths.slice(0,index).reduce((a,b)=>a+b,0))*size;
  const angle=Math.atan2(joint.y-pin.y,dir*(joint.x-pin.x)),cap=tractionGapCap*size;
  if(span<.01||span>base+(index+1)*cap)return null;
  let heading=angle,prefixAngle=angle,gap=Math.max(0,(span-base)/(index+1));
  if(span<base){
   const hilt=7*size,metal=base-hilt;
   if(!metal||span<Math.abs(hilt-metal))return null;
   heading=angle+side*Math.acos(clamp((span*span+hilt*hilt-metal*metal)/(2*span*hilt),-1,1));
   const tip=offset(pin,hilt,heading,dir);
   prefixAngle=Math.atan2(joint.y-tip.y,dir*(joint.x-tip.x));
  }
  let at=offset(offset(pin,7*size,heading,dir),gap,prefixAngle,dir);
  const parts=lengths.slice(0,index).map(len=>{
   const start=at,end=offset(start,len*size,prefixAngle,dir);at=offset(end,gap,prefixAngle,dir);
   return {start,end,pose:{angle:prefixAngle,reach:0,scaleX:size,scaleY:size}};
  });
  return {hand:{x:pin.x,y:pin.y},heading,spread:gap/cap,parts:parts.concat(suffix)};
 }
 function cast(pin,dir,size,from,to,probe,cap=gapCap,onAccepted=()=>false){
  let safe=null,blocked=null;
  const count=Math.max(1,Math.ceil(Math.abs(to-from)/.4));
  for(let i=0;i<=count;i++){
   const frame=straight(pin,dir,size,lerp(from,to,i/count),cap);
   if(!frame)break;
   blocked=probe(frame);if(blocked)break;
   const before=safe;safe=frame;if(onAccepted(before,frame))break;
  }
  return {safe,blocked};
 }
 // Reel part of the cable, then brake and hold at a safe distance. The
 // compact blade must not be reeled through the player or the anchor.
 function holdLength(reach,size){
  return Math.min(reach,Math.max(minReach(size)+4*size,reach*.70));
 }
 function tension(distance,length,radialSpeed){
  return distance<length?0:clamp((distance-length)*.28+radialSpeed*.30,0,1.8);
 }
 function loadShares(weight){
  const player=Number.isFinite(weight)?clamp(weight/(weight+36),0,1):1;
  return {player,body:1-player};
 }
 return {create,step,separate,seat,lengths,gapCap,tractionGapCap,castReach,minReach,maxReach,straight,attached,folded,attachedPrefix,cast,holdLength,tension,loadShares};
});
