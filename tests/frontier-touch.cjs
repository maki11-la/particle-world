const assert = require('node:assert/strict');
const path = require('node:path');
const root = process.env.PW_ROOT ? path.resolve(process.env.PW_ROOT) : path.resolve(__dirname,'..');
const {harness} = require(path.join(root,'tests/harness.cjs'));
const E = require(path.join(root,'expedition.js'));
const key = 'particle-world-expedition-v1';
const seed = E.fresh();
seed.checkpoint={room:'trial',hp:100,archiveOpen:true,rooms:[{id:'trial',hp:[],wall:[],drops:[]},{id:'hall',hp:[0,0],wall:[],drops:[]},{id:'workshop',hp:[0,0,0],wall:[],drops:[]}]};
delete seed.world.frontierSeed;
for (const k of ['clock','ecology']) seed.world[k].regions=seed.world[k].regions.slice(0,7);
for (const r of E.frontierRooms) delete seed.world.polity.owners[r.id];
assert.ok(E.readSave(JSON.stringify(seed)), 'fixture must be readable');
(async()=>{
 const h=await harness();
 try{
  for(const width of [320,390]){
   const browser=await h.browser.newContext({hasTouch:true,isMobile:true,viewport:{width,height:width===320?740:844},deviceScaleFactor:1});
   try{
    const page=await browser.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const cdp=await browser.newCDPSession(page);
    await page.addInitScript(({key,seed})=>{
      Math.random=()=>.4;
      window.requestAnimationFrame=cb=>{window.frontierFrame=cb;return 1};
      if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(seed));
    },{key,seed});
    await page.goto(h.url+'/');
    const run=src=>page.evaluate(src=>window.__test.run(src),src);
    await run(`window.frontierPose=()=>({x:p.x,y:p.y,room:adventure.room,on:grounded(),action:shownContext?.kind,inside:rectOccupied(p.x,p.y),right:!!keys.right});`);
    const row=page.locator('.expeditionTouchRow');
    await row.evaluate(el=>el.scrollIntoView({block:'center'}));
    const touch=async(name,n)=>{
      const point=await row.locator('[data-key="'+name+'"]').evaluate(el=>{
       const r=el.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
       if(!el.contains(document.elementFromPoint(x,y)) || r.width<40 || r.height<40)throw Error('button not reachable: '+el.dataset.key);
       return {id:1,x,y};
      });
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
      try{return await frames(n,name)}finally{await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})}
    };
    const frames=async(n,name='idle')=>{
     const states=await run(`(()=>{const out=[];for(let i=0;i<${n};i++){frontierFrame(last+1000/60);out.push(frontierPose());}return out})()`);
     if(!n)return run('frontierPose()');
     for (const s of states){
      assert.ok(!s.inside,JSON.stringify(s));
      if(name==='right')assert.ok(s.right,'seam dropped held touch: '+JSON.stringify(s));
      if(!visits.includes(s.room)){visits.push(s.room); console.log(width,s.room,s.x,s.y)}
     }
     return states.at(-1);
    };
    let s=await run('frontierPose()'),visits=[s.room],stalls=0,jumps=0;
    assert.equal(s.room,'trial');
    for(let k=0;k<470&&s.room!=='frontier7';k++){
      const prev=s;
      s=await touch('right',8);
      stalls=prev.x===s.x?stalls+1:0;
      if(stalls>=2){
       await touch('left',14);s=await frames(25);
       if(s.on){
        await touch('context',0);await frames(10);
        await touch('context',0);s=await touch('right',36);
       }else{
        await touch('context',0);s=await touch('right',20);
       }
       jumps++;stalls=0;
       if(jumps>35)break;
      }
    }
    assert.deepEqual(visits,['trial',...E.frontierRooms.slice(0,8).map(r=>r.id)],JSON.stringify({width,s,visits,jumps}));
    assert.equal(s.room,'frontier7');
    assert.deepEqual(await run('[controlSources.size,contextSources.size,!!keys.left,!!keys.right,!!keys.jump,!!keys.hit]'),[0,0,false,false,false,false]);
    await page.reload();
    assert.equal(await run('adventure.room'),'frontier7');
    assert.deepEqual(errors,[]);
    console.log(width,'PASS touch to frontier7 + reload',JSON.stringify({jumps,x:s.x,visits}));
   }finally{await browser.close()}
  }
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
