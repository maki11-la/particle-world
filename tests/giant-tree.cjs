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
  return {count:xs.length,seam,trunk:s.floraTint[i]&128,wood:cellMaterial(i),groups:groups.length}})()`);
 assert.deepEqual(forest,{count:8,seam:0,trunk:128,wood:4,groups:0});
 // Climb with the game's own movement, from the ordinary start.
 const climb=await run(search(-330));
 assert.ok(climb.height>=200,'the crown is reachable '+JSON.stringify({...climb,path:climb.path.length}));
 await run(`for(let i=0;i<120;i++){enemies=[];sim()}`);
 assert.deepEqual(await run('[grounded(),groups.length]'),[true,0],'the footing holds');
 await run('persistProfile()');await open();
 assert.equal(await run('WorldCity.bedrock.giantTrees.xs.length'),8);
 assert.deepEqual(errors,[]);console.log('PASS giant tree forest',JSON.stringify({...climb,path:climb.path.length}));
}finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
