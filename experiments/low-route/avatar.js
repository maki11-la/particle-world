// ART-002 isolated preview: pure projection of original Blender poses.
// No change to collision, movement, game timing, controls, save or equipment.
function mountLowRouteAvatar(clip,test){
 const stockFighter=drawFighter,stockStep=expeditionStep;
 let hadLow=false,enteredAt=-Infinity,leftAt=-Infinity,startTravel=0,lastPaint=null;
 const floor=()=>p.y+p.h,slide=()=>adventure?.lineSlide;
 function posture(){
  const full=slide()?.full??16;
  return {full,low:p.h<full,blocked:!lineBodyClear(p.x,floor(),full)};
 }
 expeditionStep=()=>{
  stockStep();
  const low=!!slide()&&p.h===lineCrouchHeight;
  if(low&&!hadLow){enteredAt=tick;leftAt=-Infinity;startTravel=traveled;}
  else if(hadLow&&!low)leftAt=tick;
  hadLow=low;
 };
 const poseAt=frame=>clip.frames[frame-11];
 function plan(){
  const {full,low,blocked}=posture(),age=tick-enteredAt,exitAge=tick-leftAt;
  if(!adventure||gamePaused||battle.result||!grounded()||vy<0||keys.jump||!((!!keys.left)!==(!!keys.right))||
     !!keys.hit||!!keys.dash||dash||counterActive()||!!activeSwing||chargeTicks>=0||pendingCharge!==null||
     !!adventure.attackHold||adventure.aiming||adventure.fireUntil>tick||adventure.shotQueued||
     flameActive()||adventure.grab||adventure.tether||adventure.parryUntil>tick||playerStun||
     adventure.pendingLift||Math.abs(recoil)>.04)
   return {kind:'stock',why:'action/air/still',blocked,cap:p.h};
  if(low){
   if(!slide()||p.h!==lineCrouchHeight)return {kind:'stock',why:'not-committed',blocked,cap:p.h};
   // The live solid grid outranks the clip. If a beam is already here,
   // skip the entry keys. Never present later rise frames at low height.
   if(!blocked&&age>=0&&age<=1)return {kind:'enter',frame:12+age,blocked,cap:p.h};
   const phase=((Math.floor((traveled-startTravel)/2)%8)+8)%8;
   return {kind:'low',frame:14+phase,blocked,cap:p.h};
  }
  // No timer alone may lift this actor: stock must have actually restored
  // full height AND the full box must fit now, after any material updates.
  if(!blocked&&!slide()&&p.h===full&&exitAge>=0&&exitAge<=5)
   return {kind:'exit',frame:41+exitAge,blocked,cap:full};
  return {kind:'stock',why:blocked?'headroom':'outside',blocked,cap:p.h};
 }
 function courierPaint(info){
  const pts=poseAt(info.frame),foot=floor(),cx=p.x+p.w*.5;
  const upCap=info.cap-.15, headWidth=2.55, headExtent=1.38;
  // Coordinates are from exported Blender keys. Scale the entry silhouette
  // just enough to respect current p.h; retain the native planted baseline.
  // Shoes reach the foot line, not below it. No position is sent to p.
  const height=Math.min(1,(upCap-headExtent)/Math.max(1,pts[5]*10));
  const J={};
  for(let i=0;i<clip.joints.length;i++)
   J[clip.joints[i]]={x:cx+pts[2*i]*10*p.dir,y:foot-Math.max(0,pts[2*i+1]*10*height)};
  const bounds={top:foot-info.cap,bottom:foot,left:Math.floor(cx-8),right:Math.ceil(cx+8)};
  // Beyond the game hitbox (torso lean, knees/feet), respect actual live
  // particles too. One small path of open cells; campaign never runs this.
  const clear=new Path2D();let open=0;
  for(let y=bounds.top;y<bounds.bottom;y++)for(let x=bounds.left;x<bounds.right;x++){
   if(!solidAt(x,y)){clear.rect(x-cam,y,1,1);open++;}
  }
  g.save();
  g.fillStyle='rgba(0,0,0,.40)';
  g.beginPath();g.ellipse(cx-cam,foot,p.w*.75,1.4,0,0,Math.PI*2);g.fill();
  g.clip(clear);
  const shift=(j,dx,dy)=>({x:j.x+dx*p.dir,y:j.y+dy});
  const crest=J.head,hip=J.pelvis,chest=J.chest;
  const legs=(s,cloth,panel)=>{
   const knee=J['knee_'+s],ankle=J['ankle_'+s];
   limb(shift(hip,s==='l'?.15:-.2,.2),knee,cloth,1.92);
   limb(knee,ankle,panel,1.58);
   limb(shift(ankle,-.70,.46),shift(ankle,1.23,.46),'#233d4a',.93);
   limb(shift(ankle,-.28,.78),shift(ankle,1.12,.78),'#ea9e62',.32);
  };
  const arms=(s,cloth)=>{
   const shoulder=J['shoulder_'+s],elbow=J['elbow_'+s],wrist=J['wrist_'+s];
   limb(shoulder,elbow,cloth,1.30);
   limb(elbow,wrist,'#36545c',.89);
   limb(wrist,shift(wrist,.26,.09),'#ecc993',.62);
  };
  legs('r','#4b6464','#456564');arms('r','#51777b');
  legs('l','#adc4ad','#8aaea5');
  limb(shift(hip,-.78,-.2),shift(chest,-.90,.32),'#25434d',2.20);
  limb(hip,chest,'#427d79',2.35);
  limb(shift(hip,-.25,-.37),shift(chest,.25,.14),'#78bfb2',1.12);
  limb(chest,crest,'#3b555d',1.04);
  g.fillStyle='#70b7ad';g.fillRect(crest.x-cam-headWidth/2,crest.y-headExtent,headWidth,2.35);
  g.fillStyle='#c4d3bf';g.fillRect(crest.x-cam-1.05,crest.y-1.32,2.12,.50);
  g.fillStyle='#1b333a';g.fillRect(crest.x-cam+.55*p.dir-.78,crest.y-.39,1.56,.73);
  g.fillStyle='#e9ab65';g.fillRect(crest.x-cam+.98*p.dir-.36,crest.y-.43,.72,.48);
  arms('l','#9bc8ba');g.restore();
  return {...info,top:bounds.top,bottom:bounds.bottom,head:crest.y-headExtent,
   open,scaleY:height};
 }
 drawFighter=()=>{
  const info=plan();
  if(info.kind==='stock'){lastPaint=info;stockFighter();return;}
  lastPaint=courierPaint(info);
 };
 if(test){
  const result=info=>({...info,foot:floor(),h:p.h,ground:grounded(),slide:!!slide(),
   screenX:p.x+p.w*.5-expViewPixel,source:clip.sourceSha256,room:adventure.room});
  lowRouteProbe.avatarPlan=()=>result(plan());
  lowRouteProbe.avatarFrame=()=>{drawWithCamera(1,0);return result(lastPaint);};
 }
}
