// Overgrown rock hanging in a cave stays where it is: it must not come and go
// as the streamed window moves, nor fall whole because one grain was chipped.
const assert=require('node:assert/strict'),{harness}=require('./harness.cjs');
(async()=>{const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));try{
 await page.addInitScript(()=>{requestAnimationFrame=()=>0;if(!location.search.includes('keep'))localStorage.clear();Math.random=()=>.4});
 const run=s=>page.evaluate(s=>window.__test.run(s),s);
 await page.goto(h.url+'/?scene=adventure&seed=42');await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'));
 await run(`(()=>{const rock=m=>m&&m!==4&&m!==5;
  window.look=()=>{const s=adventure.stream,A=new Uint8Array(N);for(let i=0;i<N;i++)A[i]=rock(cellMaterial(i))?1:0;return {A,x:s.x,y:s.y}};
  window.differ=(q,r)=>{let n=0;for(let y=Math.max(q.y,r.y);y<Math.min(q.y,r.y)+H;y++)for(let x=Math.max(q.x,r.x);x<Math.min(q.x,r.x)+W;x++)if(q.A[x-q.x+(y-q.y)*W]!==r.A[x-r.x+(y-r.y)*W])n++;return n};
  window.stay=(x,y,n)=>{for(let t=0;t<n;t++){const s=adventure.stream;enemies=[];battle.hp=battle.max;p.x=x-s.x;p.y=y-s.y;vy=xrem=yrem=0;sim()}};0})()`);
 for(const [x,y] of [[-3875,243],[3562,404],[1705,216]]){
  const moved=await run(`(()=>{streamLoad(adventure.stream,${x},${y});let was=look(),worst=0,wins=new Set();for(const d of [0,-20,20,40,0]){stay(${x},${y}+d,3);const now=look();wins.add(now.y);worst=Math.max(worst,differ(was,now));was=now}return [wins.size,worst]})()`);
  assert(moved[0]>=3,'the window really moved '+moved);assert(moved[1]<60,'rock neither vanishes nor appears at '+[x,y]+': '+moved[1]);
 }
 // A generated island wholly inside the window, chipped and then cut in two.
 const island=await run(`(()=>{const s=adventure.stream;streamLoad(s,3562,404);stay(3562,404,3);const seen=new Uint8Array(N);let best=null;
  for(let i=0;i<N;i++){if(seen[i]||!cellMaterial(i))continue;const q=[i];seen[i]=1;let edge=false;for(let h=0;h<q.length;h++){const j=q[h],x=j%W,y=(j/W)|0;if(x<2||x>=W-2||y<2||y>=H-2)edge=true;for(const n of [j-W,x?j-1:-1,x<W-1?j+1:-1,j+W])if(n>=0&&n<N&&cellMaterial(n)&&!seen[n]){seen[n]=1;q.push(n)}}
   if(!edge&&q.length>400&&q.length<3500&&(!best||q.length>best.length))best=q}
  window.isle=best;return best?.length||0})()`);
 assert(island>400,'found a hanging island '+island);
 const left=()=>run('isle.filter(i=>cellMaterial(i)&&cellOwner(i)===0).length');
 await run('(()=>{const i=isle[0];setCellMaterial(i,0);dirty=true;rebuild();stay(3562,404,40)})()');
 assert(await left()>island*.95,'chipping a grain leaves the island up: '+await left()+' of '+island);
 const cut=await run(`(()=>{const xs=isle.map(i=>i%W).sort((a,b)=>a-b),at=xs[Math.floor(xs.length*.12)];window.piece=isle.filter(i=>i%W<at&&cellMaterial(i));for(const i of isle)if(i%W===at||i%W===at+1)setCellMaterial(i,0);dirty=true;rebuild();stay(3562,404,40);return [piece.length,piece.filter(i=>cellMaterial(i)&&cellOwner(i)===0).length]})()`);
 assert(cut[0]>20&&cut[1]<cut[0]*.5,'what is cut off the island falls: '+cut);
 assert(await left()>island*.7,'the rest of the island stays');
 // A save written where the rock used to be missing must not start walled in.
 const inside=await run(`(()=>{streamLoad(adventure.stream,1630,274);const s=adventure.stream;p.x=1625-s.x;while(!rectOccupied(p.x,p.y))p.y++;p.y+=6;persistProfile();return [rectOccupied(p.x,p.y),s.x+p.x,s.y+p.y]})()`);
 assert(inside[0],'the saved spot is inside rock');
 await page.goto(h.url+'/?scene=adventure&seed=42&keep');await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'));
 const out=await run('[rectOccupied(p.x,p.y),adventure.stream.x+p.x,adventure.stream.y+p.y]');
 assert(!out[0]&&Math.hypot(out[1]-inside[1],out[2]-inside[2])<60,'loading steps out to the nearest free spot '+[inside,out]);
 assert.deepEqual(errors,[]);console.log('cave rock stays: ok',island,cut);
}finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
