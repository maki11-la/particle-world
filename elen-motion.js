// Local pixel coordinates: foot pivot, grip, visible rod tip. The pivot
// follows the simulated player, so the lunge never teleports through terrain.
(function(root){
'use strict';
const frames=[
 [71,82,42,108,22],[70,46,47,26,39],[71,44,46,5,45],[68,30,32,4,11],
 [84,69,49,29,47],[89,120,52,122,52],[97,143,52,173,58],[101,148,51,185,51],
 [110,138,46,157,40],[112,128,45,128,45],[113,91,30,70,20],[123,92,35,62,32],
 [137,111,43,76,49],[134,111,54,80,69],
 [96,100,46,118,28],[96,92,50,92,30],[96,99,60,112,41],[96,111,57,133,48],
 // free movement: the staff is a separate layer
 [96,88,56,118,37],[96,88,57,51,64],[96,90,60,52,64],[96,90,62,53,62],
 [96,77,56,40,52],[96,118,38,151,20],[96,122,46,159,36],[96,99,59,137,53],
 [96,70,56,34,49],[96,68,65,34,59],[96,70,53,36,62],[96,68,56,35,66]
];
const prep=20, duration=6, recover=21, rebound=23, length=15;
const forward=[3,4,4,5,6,7,7];
// Denser longitudinal samples cover the extended strike without gaps.
// The enlarged head is a visible striking shape; during preparation and
// rest its extra rows collapse to the original center line.
const pixels=[];
for(let lx=0;lx<=length;lx++){
 const head=lx>=length-3,color=head?'#ffad47':'#cbd6e0';
 pixels.push({lx,ly:0,material:6,head:true,color});
 if(head)for(const ly of [-.85,.85])pixels.push({lx,ly,material:6,head:true,color});
}
const tool={kind:'baton',name:'羊角の鉄棍',special:'baton',action:'強打',profile:'blunt',
 length,radius:length,weight:38,power:7,cooldown:20,duration,actorPower:18,pixels};
// A full running stride is 72 realized world cells (two steps). At the
// normal 2-cell/tick run this is 36 ticks: 3.33 steps/s, rather than
// 6 steps/s in the first slower candidate (15 in the original).
// The contact intervals are shorter than the flight interval, based on
// the visible supporting boots moving rearward. Using equal intervals
// over this longer stride increases apparent foot slide; holding flight
// too long makes the character look frozen in midair.
const runCycle=72;
const runSpans=[7,6,7,16,7,6,7,16];
function createGait(){return {moving:false,distance:0,dir:0,still:0};}
function resetGait(g){g.moving=false;g.distance=0;g.dir=0;g.still=0;}
function stepGait(g,delta,dir,onGround,dashing,blocked){
 if(!onGround||!dir||(delta&&Math.sign(delta)!==dir)){
  resetGait(g);return;
 }
 if(!delta){
  // Fractional walk speed can yield a zero-displacement tick. Keep its
  // pose without advancing the cycle, but release immediately at walls.
  if(blocked||g.dir!==dir||++g.still>2)resetGait(g);
  return;
 }
 if(!g.moving||g.dir!==dir){
  g.moving=true;g.dir=dir;g.distance=runSpans[0]; // first passing pose, not a split leap
 }else g.distance=(g.distance+Math.abs(delta)/(dashing?1.2:1))%runCycle;
 g.still=0;
}
function runSample(distance){
 let phase=((distance%runCycle)+runCycle)%runCycle;
 for(let k=0;k<runSpans.length;k++){
  const span=runSpans[k];
  if(phase<span){
   const t=phase/span;
   // Tiny visual root corrections keep contact nearer the supporting foot
   // within each frame. They never alter the collider or combat sweep.
   return {i:19+k,x:k%4===3?-1.3+2*t:.7-2*t,
    y:k%4===3?-.35*Math.sin(Math.PI*t):0};
  }
  phase-=span;
 }
 return {i:19,x:0,y:0};
}
function frame(s,move){
 if(!s){
  if(move.counter)return 7;
  if(move.slide)return 16;
  if(move.low)return 27;
  if(move.cling)return 28;
  if(move.air)return move.rising?28:29;
  if(move.guard)return 14;
  if(move.moving)return runSample(move.distance).i;
  return 0;
 }
 if(s.recover){
  const n=s.recoverTotal-s.recover;
  if(s.wallBlocked)return n<4?14:n<11?15:n<18?16:17;
  return n<2?8:n<4?9:n<7?10:n<10?11:n<16?12:13;
 }
 if(s.prepAge<s.prep){
  const n=s.prepAge/s.prep;
  return n<.1?0:n<.3?1:n<.55?2:3;
 }
 return forward[Math.min(duration,s.age)];
}
// World grid size per art pixel. grip() is 3.5 cells ahead of body center.
const unit=16/88;
function pose(i){
 const [pivot,x,y,u,v]=frames[i],dx=u-x,dy=v-y;
 // Only the forward strike grows: keep the wind-up, resting grip,
 // leg cycle and recoil frames as authored. The extra reach/width is
 // drawn in paint() from this exact pose, not a hidden collision capsule.
 const striking=i===6||i===7,multiplier=striking?1.55:1;
 return {angle:Math.atan2(dy,dx),reach:0,hx:(x-pivot)*unit-3.5,hy:(y-96)*unit+8,
  scaleX:Math.hypot(dx,dy)*unit*multiplier/length,scaleY:striking?1:0};
}
let atlas;
const sheets={};
function sheet(name){
 if(!sheets[name]){sheets[name]=new Image();sheets[name].src='assets/elen/parkour/elen-'+name+'.png';}
 return sheets[name];
}
function load(){
 if(!atlas){atlas=new Image();atlas.src='assets/elen/ram-v1.png';sheet('wall-slide');sheet('slide-to-kick');sheet('wall-climb');}
 return atlas;
}
// The art pixel in each climb cell that belongs on the ledge corner: the
// gripping hands first, then the top surface under the knee and the feet.
const climbGrip=[[108,7],[112,17],[114,26],[88,58],[78,75],[79,87]];
// Wall sheets: six 192x96 cells authored against a wall on the right, without
// the staff. side is that wall for the whole sequence, because the kick art
// turns around by itself. x,y is the cell's corner in art pixels from the feet,
// x measured towards side.
function parkour(move){
 if(move.counter)return null;
 if(move.ledge){
  // across and up are the cells left to climb, so they also locate the corner
  // from the body while it moves; the art stays put on the ledge.
  const {side,up,across,pulled,half}=move.ledge;
  const i=pulled<3?0:pulled<8?1:up>0?2:across>4?3:across>2?4:5;
  const [gx,gy]=climbGrip[i];
  return {sheet:'wall-climb',i,side,x:(across-half)/unit-gx,y:-up/unit-gy};
 }
 if(move.kick){
  const {age,vy,side}=move.kick;
  const i=age<1?0:age<3?1:age<5?2:age<8?3:vy<-1?4:5;
  return {sheet:'slide-to-kick',i,side,x:i<4?-102:-96,y:-93};
 }
 if(move.wallSlide){
  const {age,side}=move.wallSlide;
  return {sheet:'wall-slide',i:age<9?Math.floor(age/3):3+Math.floor((age-9)/6)%3,side,x:-102,y:-93};
 }
 return null;
}
// Keep the small logical world canvas. Only this transparent sprite needs
// the 96-pixel art resolution. Account for object-fit:contain letterboxing.
let layer, surface, viewWidth=0, viewHeight=0, spriteSize=0;
function attach(game){
 const host=game.parentElement;
 if(host?.id!=='playfield'||typeof ResizeObserver==='undefined')return;
 layer=document.createElement('div');
 layer.style.cssText='position:absolute;inset:1px;pointer-events:none;overflow:hidden';
 layer.setAttribute('aria-hidden','true');
 const canvas=document.createElement('canvas');
 canvas.width=240;canvas.height=136;
 canvas.style.cssText='position:absolute;left:50%;top:50%;max-height:none;border:none;background:transparent;border-radius:0;pointer-events:none;image-rendering:pixelated';
 layer.append(canvas);game.after(layer);
 surface=canvas.getContext('2d');
 const resize=new ResizeObserver(([entry])=>{
  const {width,height}=entry.contentRect;
  viewWidth=width;viewHeight=height;
 });
 resize.observe(game);
}
function hide(){if(layer&&!layer.hidden)layer.hidden=true}
function paint(g,image,i,rod,fx){
 const [pivot,x,y]=frames[i];
 const sx=i%6*192,sy=Math.floor(i/6)*96;
 g.save();
 g.translate(-pivot,-96);
 g.imageSmoothingEnabled=false;
 g.drawImage(image,sx,sy,192,96,0,0,192,96);
 if(i!==9){
  g.save();
  g.translate(pivot+(rod.hx+3.5)/unit,96+(rod.hy-8)/unit);
  g.rotate(rod.angle);
  const w=rod.scaleX*length/unit;
  g.fillStyle='#211e2c';g.fillRect(0,-2,w+2,4);
  g.fillStyle='#c6d4e2';g.fillRect(0,-1,w,2);
  // The attack head grows along the same scaleY as the physical rows.
  // Its contrasting outline makes the additional contact area readable.
  const expanded=rod.scaleY||0;
  if(expanded>0){
   const headStart=w*(length-3)/length,halfHeight=2+4*expanded;
   g.fillStyle='#211e2c';g.fillRect(headStart-1,-halfHeight-1,w-headStart+3,2*halfHeight+2);
   g.fillStyle='#ffa543';g.fillRect(headStart,-halfHeight,w-headStart+1,2*halfHeight);
   g.fillStyle='#ffe5b8';g.fillRect(headStart,-1,w-headStart+1,2);
  }else{g.fillStyle='#ffa543';g.fillRect(Math.max(0,w-4),-2,5,4);}

  if(fx&&i===3){
   g.fillStyle='#fff7bd';g.fillRect(w-7,-.5,14,1);g.fillRect(w,-7,1,14);
  }
  g.restore();
  // The hand occludes the grip. The far arm stays behind the coat.
  if(i!==5)g.drawImage(image,sx+x-3,sy+y-3,6,6,x-3,y-3,6,6);
 }
 g.restore();
}
function draw(g,player,cam,s,move){
 const image=load();
 if(!image.naturalWidth)return false;
 const i=frame(s,move);
 const wall=!s&&parkour(move),art=wall&&sheet(wall.sheet),ready=!!art?.naturalWidth;
 const dir=ready?wall.side:s?.dir??player.dir;
 const render=ctx=>{
  if(!ready)return paint(ctx,image,i,rod,move.fx);
  ctx.imageSmoothingEnabled=false;
  ctx.drawImage(art,wall.i*192,0,192,96,wall.x,wall.y,192,96);
 };
 const run=!s&&i>=19&&i<=26?runSample(move.distance):null;
 const active=s&&!s.recover&&s.prepAge>=s.prep;
 const rod=active?s.pose:pose(i);
 const x=player.x+player.w/2-cam,y=player.y+player.h;
 if(!layer)attach(g.canvas);
 if(surface&&viewWidth>0&&viewHeight>0){
  const game=g.canvas,m=g.getTransform(),factor=Math.min(viewWidth/game.width,viewHeight/game.height);
  // Backing resolution is independent of logical world size and camera zoom.
  const size=unit*factor*Math.abs(m.a);
  if(size!==spriteSize){spriteSize=size;surface.canvas.style.width=240*size+'px';surface.canvas.style.height=136*size+'px';}
  const dx=(m.a*x+m.e-game.width/2)*factor,dy=(m.d*y+m.f-game.height/2)*factor;
  layer.hidden=false;
  layer.style.transform=game.style.transform;
  surface.canvas.style.transform='translate(-50%,-80.88235%) translate('+dx+'px,'+dy+'px)';
  surface.clearRect(0,0,240,136);
  surface.save();surface.globalAlpha=g.globalAlpha;
  surface.translate(120,110);surface.scale(dir,1);
  if(run)surface.translate(run.x/unit,run.y/unit);
  render(surface);
  surface.restore();
 }else{
  g.save();g.translate(x,y);g.scale(dir*unit,unit);
  if(run)g.translate(run.x/unit,run.y/unit);
  render(g);g.restore();
 }
 return true;
}
const api={tool,load,hide,parkour,frame,pose,draw,forward,prep,duration,recover,rebound,frames,runCycle,runSample,createGait,resetGait,stepGait};
if(typeof module!=='undefined')module.exports=api;
else root.ElenMotion=api;
})(globalThis);
