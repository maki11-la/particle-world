const assert=require('node:assert/strict'),{harness}=require('./harness.cjs'),search=require('./support-climb-search.js');
(async()=>{const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));try{
 await page.addInitScript(()=>requestAnimationFrame=()=>0);
 const run=s=>page.evaluate(s=>window.__test.run(s),s);
 const open=async()=>{await page.goto(h.url+'/?scene=adventure');await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'))};
 await open();
 // The forest is a pure function of the seed: any window yields the same cells.
 const forest=await run(`(()=>{const xs=WorldCity.bedrock.giantTrees.xs,seed=profile.world.seed;
  const raster=(l,t,w,h)=>{const o=new Uint16Array(w*h);WorldCity.bedrock.landscape(seed,l,t,w,h,WorldEcology,(x,y,m,q=0)=>{const i=x-l+(y-t)*w;if(i>=0&&i<w*h)o[i]=m|q<<8});return o};
  const a=raster(-900,-200,600,320),b=raster(-700,-120,200,160);let seam=0;for(let y=0;y<160;y++)for(let x=0;x<200;x++)if(a[x+200+(y+80)*600]!==b[x+y*200])seam++;
  const s=adventure.stream;for(let i=0;i<20;i++){enemies=[];sim()}
  const f=WorldStream.naturalSurface(seed,xs[0]),i=xs[0]-s.x+(f-30-s.y)*W;
  return {count:xs.length,seam,trunk:sceneryAt(xs[0]-s.x,f-30-s.y)>>8,solid:cellMaterial(i),groups:groups.length}})()`);
 assert.deepEqual(forest,{count:8,seam:0,trunk:4,solid:0,groups:0});
 // One-way footings: jump up through the first shelf fungus and land on it.
 const ledge=await run(`(()=>{const s=adventure.stream,seed=profile.world.seed,x=-304,f=WorldStream.naturalSurface(seed,-330);
  const calm=()=>{enemies=[];battle.hp=battle.max;sim()};
  let top=0;for(let y=f-40;y<f-12;y++)if(ledgeAt(x-s.x,y-s.y)){top=y;break}
  p.x=x-s.x-3;p.y=f-4-p.h-s.y;vy=0;for(let i=0;i<60;i++)calm();
  const start=s.y+p.y+p.h;expeditionJump();let passed=false,highest=start;
  for(let i=0;i<90;i++){calm();const feet=s.y+p.y+p.h;highest=Math.min(highest,feet);if(vy<0&&s.y+p.y<top&&feet>top)passed=true}
  let face=false;for(let dx=0;dx<p.w;dx++)face||=ledgeAt(p.x+dx,p.y+p.h);
  return {top,start,highest,feet:s.y+p.y+p.h,on:grounded(),face}})()`);
 assert.ok(ledge.top&&ledge.start>ledge.top&&ledge.highest<ledge.top,'jumps through from below '+JSON.stringify(ledge));
 assert.ok(ledge.on&&ledge.face&&ledge.feet<ledge.start,'lands on a top face '+JSON.stringify(ledge));
 const drop=await page.evaluate(()=>window.__test.run(`(()=>{const s=adventure.stream,from=s.y+p.y+p.h;
  for(const type of ['keydown','keyup'])window.dispatchEvent(new KeyboardEvent(type,{code:'ArrowDown',bubbles:true}));
  for(let i=0;i<30;i++){enemies=[];battle.hp=battle.max;sim()}return {from,to:s.y+p.y+p.h}})()`));
 assert.ok(drop.to>drop.from+4,'down input drops through the footing '+JSON.stringify(drop));
 // Sliding a held movement arrow downwards does the same on touch screens.
 const slide=await page.evaluate(()=>window.__test.run(`(()=>{const s=adventure.stream;let hit=false;
  for(let i=0;i<4&&!hit;i++){expeditionJump();for(let k=0;k<60;k++){enemies=[];battle.hp=battle.max;sim();if(k>8&&grounded()){hit=true;break}}}
  let real=false,ledge=false;for(let x=p.x;x<p.x+p.w;x++){real||=actorSolidAt(x,p.y+p.h);ledge||=ledgeAt(x,p.y+p.h)}
  const b=document.querySelector('[data-key="left"]'),at=(type,y)=>b.dispatchEvent(new PointerEvent(type,{pointerId:71,button:0,clientX:20,clientY:y,bubbles:true}));
  at('pointerdown',500);at('pointermove',540);const armed=onDropWindow();at('pointerup',540);return {onLedge:ledge&&!real,armed}})()`));
 assert.equal(slide.armed,slide.onLedge,'sliding down drops only from a footing '+JSON.stringify(slide));
 // Foliage kinds, hanging vines, fruit and ruins are all part of the raster.
 const variety=await run(`(()=>{const seed=profile.world.seed,tints=new Set();
  for(const code of WorldCity.bedrock.scenery(seed,WorldEcology).cells){if(!code)continue;const m=code>>8,q=code&255;
   if(q&64)tints.add(m===4?'wood':q%64!==15?'leaf':'stone');if(m===5)tints.add(q&63)}
  return [3,4,8,9,15,17,19,23,'wood','stone'].filter(t=>!tints.has(t))})()`);
 assert.deepEqual(variety,[],'blossom, fruit, ruins, footings and vines');
 // The trees are scenery: swinging at them drops nothing and stays light.
 const smash=await run(`(()=>{const s=adventure.stream;streamRecord(s);streamLoad(s,-330-Math.floor(W/2),0);p.x=-318-s.x;p.y=WorldStream.naturalSurface(profile.world.seed,-318)-p.h-6-s.y;vy=0;
  const calm=()=>{enemies=[];battle.hp=battle.max;sim()};for(let i=0;i<90;i++)calm();let most=0;
  for(let a=0;a<6;a++){p.dir=a&1?1:-1;expeditionQuickAttack();for(let i=0;i<50;i++){calm();most=Math.max(most,groups.reduce((n,g)=>n+g.cells.length,0))}}
  return {most}})()`);
 assert.ok(smash.most<200,'hitting a giant tree does not bring it down '+JSON.stringify(smash));
 await open();
 // Climb with the game's own movement, from the ordinary start.
 const climb=await run(search(-330));
 assert.ok(climb.height>=200,'the crown is reachable '+JSON.stringify({...climb,path:climb.path.length}));
 await run(`for(let i=0;i<120;i++){enemies=[];sim()}`);
 assert.deepEqual(await run('[grounded(),groups.length]'),[true,0],'the footing holds');
 await run('persistProfile()');await open();
 assert.equal(await run('WorldCity.bedrock.giantTrees.xs.length'),8);
 assert.deepEqual(errors,[]);console.log('PASS giant tree forest',JSON.stringify({...climb,path:climb.path.length}));
}finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
