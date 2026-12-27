const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;Math.random=()=>.4});
  const run=s=>page.evaluate(s=>window.__test.run(s),s);
  const boot=async()=>{await page.goto(h.url+'/?scene=adventure&seed=456&terrain=materials');await page.waitForFunction(()=>window.__test?.run('!!adventure'));};
  await boot();
  const before=await run(`(()=>{const x=1535,f=WorldStream.naturalSurface(456,x),cells=[];
    WorldStream.landscapeNatural(456,x-30,-40,60,200,WorldEcology,(wx,wy,m)=>{if(m===4||m===5)cells.push([wx,wy,m])},undefined,3,p=>p.type==='tree'&&p.x===x);
    streamStart(x-17,f-17);const s=adventure.stream;
    const idx=(wx,wy)=>wx-s.x+(wy-s.y)*W;
    const initial=cells.filter(([wx,wy,m])=>get(wx-s.x,wy-s.y)===m);
    // Rebuild actual topology and allow gravity to act before attacking.
    rebuild();
    const times=[];let loose=0;
    for(let t=0;t<180;t++){
      const now=performance.now();sim();times.push(performance.now()-now);
      if(t%20===0)for(const [wx,wy] of initial)if(cellOwner(idx(wx,wy))!==0)loose++;
    }
    const fixed=initial.filter(([wx,wy,m])=>get(wx-s.x,wy-s.y)===m&&cellOwner(idx(wx,wy))===0).length;
    times.sort((a,b)=>a-b);
    return {generation:s.generation,initial,fixed,loose,grounded:grounded(),position:[s.x+p.x,s.y+p.y],idle:{p95:times[171],max:times.at(-1)}};
  })()`);
  assert.equal(before.generation,3);
  assert.ok(before.initial.length>500,'full mature tree in gameplay');
  assert.equal(before.loose,0,'undisturbed plant stays connected even after topology rebuild and gravity');
  assert.equal(before.fixed,before.initial.length);
  assert.ok(before.grounded);
  await page.keyboard.press('KeyF');
  const after=await run(`(()=>{const s=adventure.stream,source=${JSON.stringify(before.initial)},times=[];let detached=0;
    for(let t=0;t<80;t++){
      const now=performance.now();sim();times.push(performance.now()-now);
      if(t%4===0)for(const b of groups)if(b.cells.some(i=>cellMaterial(i)===4||cellMaterial(i)===5))detached=Math.max(detached,b.cells.length);
    }
    times.sort((a,b)=>a-b);
    const removed=source.filter(([wx,wy])=>get(wx-s.x,wy-s.y)===0).map(c=>c.slice(0,2));
    persistProfile();
    return {detached,removed:removed.length,target:removed.find(([x,y])=>y<80),valid:!!Expedition.readSave(localStorage.getItem(saveKey)),timing:{p95:times[75],max:times.at(-1)}};
  })()`);
  assert.ok(after.detached>100,'real attack detaches a wood/leaf rigid component');
  assert.ok(after.removed>100&&after.target,'canopy moves from its generated position');
  assert.ok(after.valid);
  await boot();
  const restored=await run(`(()=>{const s=adventure.stream,[wx,wy]=${JSON.stringify(after.target)};return {generation:s.generation,material:get(wx-s.x,wy-s.y),warn:saveWarning}})()`);
  assert.deepEqual(restored,{generation:3,material:0,warn:false});
  assert.deepEqual(errors,[]);
  console.log('PASS real planted tree stays grounded, actual F strike detaches wood+leaf body, generated canopy edit persists on reload',{initial:before.initial.length,fixed:before.fixed,loose:before.loose,idle:before.idle,attack:after,restored});
 }finally{await h.close();}
})().catch(e=>{console.error(e);process.exit(1)});
