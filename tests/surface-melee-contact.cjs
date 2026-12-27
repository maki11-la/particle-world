const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;Math.random=()=>.4});
  await page.goto(h.url+'/?scene=adventure&terrain=classic&seed=456');
  await page.waitForFunction(()=>window.__test?.run('!!adventure'));
  const run=s=>page.evaluate(s=>window.__test.run(s),s);
  await run(`(()=>{
   enemies=[];p.x=77;p.y=96;p.dir=1;vy=xrem=yrem=recoil=0;
   for(let x=45;x<180;x++)for(let y=45;y<112;y++)put(x,y,0,0);
   for(let x=100;x<136;x++)for(let y=60;y<112;y++)put(x,y,2,0);
   for(let x=45;x<180;x++)for(let y=112;y<H;y++)put(x,y,2,0);
   rebuild();window.contactTrace=[];
   const original=applySweptContact;
   applySweptContact=(s,contacts,floor)=>{
    if(!floor)contactTrace.push(contacts.filter(q=>q.x>=100&&q.x<136&&q.y>=60&&q.y<112).map(q=>({x:q.x,y:q.y,buried:!neighborIndices(q.i).some(j=>!cellMaterial(j)||cellOwner(j)===-1),occluded:q.fromX===undefined?!weaponContactLineClear(q.rootX??s.origin.x,q.rootY??s.origin.y,q.x,q.y):solidAt(q.fromX,q.fromY)})));
    return original(s,contacts,floor);
   };
   return 0;
  })()`);
  const direct=await run(`(()=>{
   function sweep(ax,bx){const root=ax,dir=bx>ax?1:-1,s={pixels:[{lx:0,ly:0}],profile:'edge',dir,pose:{angle:0,reach:0,hx:(bx-root)*dir},origin:{x:root,y:90}};collectSweptTerrain(s,{angle:0,reach:0,hx:0},s.origin,1);return [...s.sweptTerrain.values()].map(q=>[q.x,q.y]);}
   return {left:sweep(96,140),right:sweep(140,95),buried:sweep(118,130)};
  })()`);
  console.log('sampled sweep',direct);
  await page.keyboard.press('KeyF');
  const real=await run(`(()=>{for(let n=0;n<45;n++)sim();const hits=contactTrace.flat();let remaining=0,holes=0,initial=36*52;for(let x=100;x<136;x++)for(let y=60;y<112;y++){let i=x+y*W;if(cellMaterial(i)===2)remaining++;else if(x>100&&x<135&&y>60&&y<111&&neighborIndices(i).every(j=>cellMaterial(j)===2))holes++}return{total:hits.length,buried:hits.filter(q=>q.buried).length,occluded:hits.filter(q=>q.occluded).length,remaining,initial,holes,sample:hits.slice(0,8)};})()`);
  console.log('real swing',real);
  assert.deepEqual(direct.left,[[100,90]],'left approach contacts first exposed face only');
  assert.deepEqual(direct.right,[[135,90]],'right approach contacts first exposed face only');
  assert.deepEqual(direct.buried,[],'no direct strike from inside solid terrain');
  assert.ok(real.total>0,'actual weapon still touches the wall');
  assert.equal(real.buried,0,'no direct energy seeds inside material');
  assert.equal(real.occluded,0,'no direct energy behind an unbroken barrier');
  assert.deepEqual(errors,[]);console.log('PASS surface-only melee contacts');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exit(1)});
