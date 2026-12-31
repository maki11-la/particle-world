// How the current world breaks: plants are cut, ground crumbles, rock sheds
// chunks, trees fall as one trunk, foliage gives way, grains fly, the player
// has weight, and a piece stays a piece when it leaves the streamed window.
const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');

(async()=>{
 const h=await harness(),{page}=h,errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const run=s=>page.evaluate(s=>window.__test.run(s),s);
 const blow=async ticks=>{await page.keyboard.press('KeyF');await run(`(()=>{for(let t=0;t<${ticks};t++){enemies=[];sim()}})()`)};
 const open=async()=>{
  await page.goto(h.url+'/?scene=adventure&seed=42');
  await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'));
 };
 // A flat stone floor under open sky, with fx,fy the centre of the floor line.
 const stage=body=>run(`(()=>{const s=adventure.stream;streamLoad(s,-1036,107);enemies=[];s.ecoSites=[];const fx=300,fy=90;
  for(let x=fx-110;x<fx+120;x++)for(let y=fy-85;y<fy+20;y++)put(x,y,y>=fy?2:0);
  p.x=fx-10;p.y=fy-p.h;p.dir=1;vy=xrem=yrem=0;
  ${body}
  dirty=true;rebuild();adventure.waterDrops=[];
  window.count=m=>{let n=0;for(let i=0;i<N;i++)if(a[i]===m)n++;return n};})()`);
 try{
  await page.addInitScript(()=>{requestAnimationFrame=()=>0;Math.random=()=>.4});

  // Separate trees, because the world is saved between page loads. From either side a blow opens a wedge in the trunk that a chip never fills,
  // the next one deepens it, and nothing is added or lost through the fall.
  for(const [l,r,d] of [[-2169,-2164,1],[-4455,-4453,-1]]){
   await open();
   await run(`(()=>{const s=adventure.stream,x=${d<0?r+9:l-19};streamLoad(s,x,89);enemies=[];s.ecoSites=[];p.x=x-s.x;p.y=89-s.y;while(rectOccupied(p.x,p.y))p.y--;p.dir=${d};vy=xrem=yrem=0;for(let i=0;i<20;i++){enemies=[];sim()}
    window.live=()=>{let n=0;for(let i=0;i<N;i++)if(a[i]===4||a[i]===5)n++;return n};window.big=()=>groups.slice().sort((a,b)=>b.cells.length-a.cells.length)[0];
    window.gap=()=>{const q=adventure.chops?.[0];if(!q)return 0;let n=0;for(let v=q.y-6;v<=q.y+4;v++)for(let u=q.l;u<=q.r;u++)if(!a[u-adventure.stream.x+(v-adventure.stream.y)*W])n++;return n}})()`);
   const whole=await run('live()');await blow(44);const first=await run('gap()');
   assert(first>=4,'the first blow opens a visible notch: '+first);
   let deeper=first,n=1;while(n<6&&!(await run('big()?.cells.length>300'))){await blow(44);n++;deeper=Math.max(deeper,await run('gap()'))}
   assert(n>=2&&n<6&&(n===2||deeper>first),'later blows deepen it: '+[n,first,deeper]);
   await run('(()=>{for(let t=0;t<150;t++){enemies=[];sim()}})()');
   assert.equal(await run('live()'),whole,'no grain appears or vanishes in the fall');
   assert(await run('big().rigid.ref.every(c=>Number.isFinite(c.grain))'),'the trunk keeps its own grain');
  }

  // Plants: one blow cuts; stubble stays rooted; no crack lines are drawn.
  await open();
  await stage(`for(let x=fx;x<fx+12;x+=2)for(let y=fy-22;y<fy;y++){put(x,y,5);setFloraTag(x+y*W,130)}window.T=0;`);
  const grass=await run('count(5)');await blow(50);
  const cut=await run(`(()=>{let root=0;for(let x=300;x<312;x+=2)if(a[x+89*W]===5&&owner[x+89*W]===0)root++;
   return {total:count(5),root,tiny:groups.filter(b=>b.flora&&b.cells.length<3).length,whole:groups.filter(b=>b.flora&&b.cells.length>=5).length}})()`);
  assert.equal(cut.total,grass,'cut grass is conserved');
  assert(cut.root>=5,'stubble stays rooted: '+JSON.stringify(cut));
  assert(cut.whole>=2&&cut.tiny<=2,'stalks fall whole: '+JSON.stringify(cut));
  assert.equal(await run('(()=>{let n=0;const old=g.stroke;g.stroke=function(){n++};drawBondCracks();g.stroke=old;return n})()'),0,'no crack lines');

  // Ground: loose grains only, never rigid blocks.
  for(const m of ['1','3','MUD','SNOW']){
   await open();await stage(`for(let x=fx;x<fx+14;x++)for(let y=fy-24;y<fy;y++)put(x,y,${m});`);
   const before=await run(`count(${m})`);for(let k=0;k<3;k++)await blow(50);
   const r=await run(`({total:count(${m}),block:groups.filter(b=>b.materials[0]===${m}&&b.cells.length>4).length,moved:(()=>{let n=0;for(let x=300;x<314;x++)for(let y=66;y<90;y++)if(a[x+y*W]!==${m}||owner[x+y*W]===-1)n++;return n})()})`);
   assert.equal(r.total,before,m+' is conserved');assert.equal(r.block,0,m+' has no rigid chunk');assert(r.moved>=12,m+' gives way: '+r.moved);
  }

  // Rock sheds a connected chunk on the first blow.
  await open();await stage(`for(let x=fx;x<fx+10;x++)for(let y=fy-24;y<fy;y++)put(x,y,2);`);
  const rock=await run('count(2)');await blow(50);
  const chunk=await run('({total:count(2),big:Math.max(0,...groups.filter(b=>b.materials[0]===2).map(b=>b.cells.length))})');
  assert.equal(chunk.total,rock,'rock is conserved');assert(chunk.big>=5,'rock sheds a chunk: '+chunk.big);

  // A heap of grains is blown away by a blow.
  await open();await stage(`for(let y=fy-22;y<fy;y++)for(let x=fx+16-(y-fy+22);x<=fx+16+(y-fy+22);x++)put(x,y,2,-1);`);
  await run('(()=>{for(let i=0;i<10;i++){enemies=[];sim()}})()');const heap=await run('count(2)');
  await page.keyboard.press('KeyF');
  const flying=await run('(()=>{let n=0;for(let t=0;t<40;t++){enemies=[];sim();n=Math.max(n,kicks.size)}return n})()');
  assert(flying>=40,'grains fly: '+flying);assert(await run('(()=>{let n=0;for(let x=0;x<W;x++)for(let y=0;y<90;y++)if(a[x+y*W]===2&&(y<66||x>340))n++;return n})()')>=8,'grains leave the heap');assert.equal(await run('count(2)'),heap,'grains are conserved');

  // A balanced beam tips under the player's weight and stays level without it.
  for(const rider of [false,true]){
   await open();await stage(`for(let x=fx+12;x<fx+18;x++)for(let y=fy-40;y<fy;y++)put(x,y,2);
    dirty=true;rebuild();const id=groups.reduce((m,b)=>Math.max(m,b.id),0)+1;
    for(let x=fx-20;x<fx+50;x++)for(let y=fy-47;y<fy-40;y++)put(x,y,4,id);dirty=true;rebuild();
    groups.slice().sort((a,b)=>b.cells.length-a.cells.length)[0].debris=true;
    p.x=${rider?'fx+34':'fx-90'};p.y=${rider?'fy-47':'fy'}-p.h;`);
   const tilt=await run(`(()=>{for(let t=0;t<60;t++){enemies=[];sim()}return Math.abs(groups.slice().sort((a,b)=>b.cells.length-a.cells.length)[0].rigid?.angle||0)})()`);
   assert(rider?tilt>.1:tilt<.01,(rider?'rider tips the beam: ':'beam stays level: ')+tilt);
  }

  // A tree: several blows, then the whole trunk leans over as one body.
  await open();
  await run(`(()=>{const s=adventure.stream;streamLoad(s,-3620,89);enemies=[];s.ecoSites=[];p.x=-3620-s.x;p.y=89-s.y;while(rectOccupied(p.x,p.y))p.y--;p.dir=1;vy=xrem=yrem=0;for(let i=0;i<10;i++){enemies=[];sim()}
   window.live=()=>{let n=0;for(let i=0;i<N;i++)if(a[i]===4||a[i]===5)n++;return n};window.big=()=>groups.slice().sort((a,b)=>b.cells.length-a.cells.length)[0]})()`);
  const tree=await run('live()');await blow(44);
  assert(!(await run('big()?.cells.length>300')),'one blow does not fell the tree');
  let hits=1;while(hits<6&&!(await run('big()?.cells.length>300')))await blow(44),hits++;
  assert(hits>=2&&hits<6,'felled after a few blows: '+hits);
  const size=await run('big().cells.length');
  await run('(()=>{for(let t=0;t<16;t++){enemies=[];sim()}})()');
  assert.equal(await run('big().cells.length'),size,'the trunk does not break in the air');

  // Leaving the window mid-fall keeps the trunk a solid piece.
  const away=await run(`(()=>{const s=adventure.stream,y=s.y+p.y,go=x=>{streamRecord(s);streamLoad(s,x,y);enemies=[]};go(-620);go(-3620);let loose=0;for(let i=0;i<N;i++)if(owner[i]===-1&&(a[i]===4||a[i]===5))loose++;return {big:big()?.cells.length,loose}})()`);
  assert.equal(away.big,size,'the trunk comes back whole');assert(away.loose<20,'no heap of grains: '+away.loose);
  assert(await run('(()=>{persistProfile();return !!Expedition.readSave(localStorage.getItem(saveKey))})()'),'the save stays valid');
  await run('(()=>{for(let t=0;t<200;t++){enemies=[];sim()}})()');
  assert.equal(await run('live()'),tree,'the felled tree is conserved');

  // Foliage is squeezed aside: timber reaches the ground, every leaf is kept.
  const squeeze=await run(`(()=>{const ref=[];for(let x=-6;x<=6;x++)ref.push({x,y:0,rx:x,ry:0,m:4,bid:ref.length});for(let y=1;y<=5;y++)for(let x=-6;x<=6;x++)ref.push({x,y,rx:x,ry:y,m:5,bid:ref.length});
   const out=ParticlePhysics.rasterPose({ref,softLeaves:true},100,49,0,(x,y)=>y>=52,null,W,inside);
   return {n:out?.length,own:new Set(out.map(c=>c.x+c.y*W)).size,low:Math.max(...out.map(c=>c.y)),wide:out.filter(c=>Math.abs(c.x-100)>6).length,timber:out.filter(c=>c.m===4).every(c=>c.y===49)}})()`);
  assert.deepEqual([squeeze.n,squeeze.own,squeeze.low,squeeze.timber],[78,78,51,true],JSON.stringify(squeeze));
  assert(squeeze.wide>=20,'leaves spread sideways: '+squeeze.wide);
  assert.deepEqual(errors,[]);
  console.log('break families: ok');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
