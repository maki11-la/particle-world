const assert=require('node:assert/strict'),{harness}=require('./harness.cjs'),search=require('./support-climb-search.js');
(async()=>{const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));try{
 await page.addInitScript(()=>requestAnimationFrame=()=>0);
 const run=s=>page.evaluate(s=>window.__test.run(s),s);
 const open=async()=>{await page.goto(h.url+'/?scene=adventure');await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'))};
 await open();
 // The painted tree is a pure function of the seed and drops no particles.
 const tree=await run(`(()=>{const T=WorldCity.bedrock.worldTree,seed=profile.world.seed,s=adventure.stream;
  for(let i=0;i<20;i++){enemies=[];sim()}
  const f=WorldStream.naturalSurface(seed,T.x),seen=new Set(),n=WorldCity.bedrock.sceneryChunkSize;
  let footings=0,high=0;
  for(let cx=Math.floor(T.left/n);cx<0;cx++)for(let cy=Math.floor((f-T.top-100)/n);cy<=Math.floor((f+40)/n);cy++){
   const cells=WorldCity.bedrock.sceneryChunk(seed,WorldEcology,cx,cy);
   for(let i=0;i<cells.length;i++){const code=cells[i];if(!code)continue;const m=code>>8,q=code&255;
    seen.add(m===4?'wood':q&64?'ruinFloor':q&63);if(q&64){footings++;high=Math.max(high,f-(cy*n+(i/n|0)))}}}
  streamRecord(s);streamLoad(s,T.x-Math.floor(W/2),f-1500);
  let bark=0;for(let x=0;x<W;x+=8)for(let y=0;y<H;y+=8)bark+=sceneryAt(x,y)>>8===4;
  return {width:T.right-T.left,tall:T.top,high,footings,bark,groups:groups.length,
   missing:[1,3,4,8,9,13,17,23,'wood','ruinFloor'].filter(k=>!seen.has(k))}})()`);
 assert.ok(tree.width>=3000&&tree.tall>=2400&&tree.high>=2000&&tree.footings>5000,'a town-sized tree with footings to the top '+JSON.stringify(tree));
 assert.ok(tree.bark>100&&tree.groups===0,'the trunk is painted high above ground '+JSON.stringify(tree));
 assert.deepEqual(tree.missing,[],'leaves, fruit, vines, ruins and footings');
 await open();
 // Climb the trunk shelves with the game's own movement.
 await run(`(()=>{const s=adventure.stream,f=WorldStream.naturalSurface(profile.world.seed,-1850);streamRecord(s);streamLoad(s,-1850-Math.floor(W/2),f-130);
  p.x=-2100-s.x;p.y=f-p.h-6-s.y;vy=0;for(let i=0;i<90;i++){enemies=[];battle.hp=battle.max;sim()}})()`);
 const climb=await run(search(-2100));
 assert.ok(climb.height>=420&&climb.path.length>=4,'the shelves lead up the trunk '+JSON.stringify({...climb,path:climb.path.length}));
 await run(`for(let i=0;i<120;i++){enemies=[];sim()}`);
 assert.deepEqual(await run('[grounded(),groups.length]'),[true,0],'the footing holds');
 // Holding down passes every footing on the way; releasing stops on the next.
 const drop=await run(`(()=>{const s=adventure.stream,calm=()=>{enemies=[];battle.hp=battle.max;sim()},from=s.y+p.y+p.h;
  const key=type=>window.dispatchEvent(new KeyboardEvent(type,{code:'ArrowDown',bubbles:true}));
  key('keydown');for(let i=0;i<90;i++)calm();const held=adventure.stream.y+p.y+p.h;key('keyup');for(let i=0;i<120;i++)calm();
  return {from,held,rest:adventure.stream.y+p.y+p.h,on:grounded(),down:onDropWindow()}})()`);
 assert.ok(drop.held>drop.from+150&&drop.on&&!drop.down,'hold to keep dropping '+JSON.stringify(drop));
 // The same by sliding a held movement arrow downwards on a touch screen.
 const slide=await run(`(()=>{const calm=()=>{enemies=[];battle.hp=battle.max;sim()};
  const b=document.querySelector('[data-key="left"]'),at=(type,y)=>b.dispatchEvent(new PointerEvent(type,{pointerId:71,button:0,clientX:20,clientY:y,bubbles:true}));
  at('pointerdown',500);at('pointermove',540);const held=onDropWindow();at('pointerup',540);for(let i=0;i<20;i++)calm();return {held,after:onDropWindow()}})()`);
 assert.deepEqual(slide,{held:true,after:false});
 // Walking follows a slanted bough through the forks where thicker wood swallows it.
 await open();
 const along=await run(`(()=>{const T=WorldCity.bedrock.worldTree,f=WorldStream.naturalSurface(profile.world.seed,T.x),calm=()=>{enemies=[];battle.hp=battle.max;sim()},out=[];
  for(const [u,v,dir] of [[500,1120,'left'],[1100,840,'right']]){
   const wx=T.x+u,wy=f-v;streamRecord(adventure.stream);streamLoad(adventure.stream,wx-Math.floor(W/2),wy-82);
   let best=null;for(let d=0;d<130&&!best;d++)for(const y of [wy-d,wy+d])if(ledgeAt(wx-adventure.stream.x,y-adventure.stream.y)&&ledgeAt(wx-adventure.stream.x+3,y-adventure.stream.y)){best=y;break}
   p.x=wx-adventure.stream.x-3;p.y=best-adventure.stream.y-p.h;vy=0;for(let i=0;i<20;i++)calm();
   const from=adventure.stream.y+p.y;keys[dir]=true;for(let i=0;i<220;i++)calm();keys[dir]=false;out.push(from-adventure.stream.y-p.y)}
  return out})()`);
 assert.ok(along[0]>150&&along[1]>200,'slanted boughs carry the walker up '+JSON.stringify(along));
 await open();
 // Swinging at the trunk brings nothing down.
 const smash=await run(`(()=>{const s=adventure.stream,f=WorldStream.naturalSurface(profile.world.seed,-1850);streamRecord(s);streamLoad(s,-1850-Math.floor(W/2),f-130);p.x=-1850-s.x;p.y=f-p.h-6-s.y;vy=0;
  const calm=()=>{enemies=[];battle.hp=battle.max;sim()};for(let i=0;i<90;i++)calm();let most=0;
  for(let a=0;a<6;a++){p.dir=a&1?1:-1;expeditionQuickAttack();for(let i=0;i<50;i++){calm();most=Math.max(most,groups.reduce((n,g)=>n+g.cells.length,0))}}
  return {most}})()`);
 assert.ok(smash.most<300,'hitting the giant tree does not bring it down '+JSON.stringify(smash));
 await run('persistProfile()');await open();
 assert.equal(await run('WorldCity.bedrock.worldTree.x'),-2100);
 assert.deepEqual(errors,[]);console.log('PASS world tree',JSON.stringify({...climb,path:climb.path.length}));
}finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
