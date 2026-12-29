// Best-first search with the game's own movement: proves which height is reachable.
module.exports=(tx)=>`(()=>{const step=()=>{enemies=[];battle.hp=battle.max;sim()};
 for(let i=0;i<40;i++)step();
 const abs=()=>[adventure.stream.x+p.x,adventure.stream.y+p.y],ground=WorldStream.naturalSurface(profile.world.seed,${tx});
 const place=s=>{p.x=s.x-adventure.stream.x;p.y=s.y-adventure.stream.y;vy=0;yrem=0;p.on=true;adventure.airJump=false;keys.left=keys.right=false};
 const act=(dir,jump,delay,limit)=>{let t=0;if(jump)expeditionJump();for(;t<limit;t++){
   const moving=t>=delay&&dir;keys.left=moving&&dir<0;keys.right=moving&&dir>0;
   if(jump&&!adventure.airJump&&vy>-.6&&!grounded())expeditionJump();step();
   if(jump&&t>3&&grounded())break;if(!jump&&!grounded()&&t>30)break}
  keys.left=keys.right=false;for(let k=0;k<60&&!grounded();k++)step();return grounded()};
 const start={x:abs()[0],y:abs()[1],path:[]},open=[start],seen=new Set();let best=start,n=0;
 const t0=performance.now();
 while(open.length&&n<500&&performance.now()-t0<150000){
  open.sort((a,b)=>(a.y+Math.abs(a.x-(${tx}))*.3)-(b.y+Math.abs(b.x-(${tx}))*.3));const s=open.shift();n++;
  if(ground-(s.y+p.h)>=430){best=s;break}
  for(const [dir,jump,delay] of [[-1,0,0],[1,0,0],[0,1,0],[-1,1,0],[1,1,0],[-1,1,8],[1,1,8],[-1,1,16],[1,1,16]]){
   place(s);if(!act(dir,jump,delay,jump?90:10))continue;
   const [x,y]=abs(),key=Math.round(x/7)+','+Math.round(y/6);
   if(seen.has(key)||Math.abs(x-(${tx}))>260)continue;seen.add(key);
   const q={x,y,path:[...s.path,[dir,jump,delay]]};open.push(q);if(y<best.y)best=q;
  }
 }
 place(best);for(let i=0;i<20;i++)step();draw();
 return {height:Math.round(ground-(abs()[1]+p.h)),expanded:n,seconds:Math.round((performance.now()-t0)/1000),path:best.path}})()`;
