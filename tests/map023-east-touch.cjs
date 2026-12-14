const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
const Expedition=require('../expedition.js');

const seed=Expedition.fresh(),key='particle-world-expedition-v1';
const home={room:'archive',x:250,y:96},part={side:1,kind:'floor',material:'wood'};
const keepsake={id:'east-touch-old-home-item',base:'charm',rarity:0,level:1,affixes:[]};
const oldDefense={wear:2,stopped:true};
Object.assign(seed.world,{routeVariant:0,home,parts:[part],storage:[keepsake],serviceRoute:{id:'outage',restored:false}});
const empty=(id,hp,more={})=>({id,hp,wall:[],drops:[],...more});
seed.checkpoint={room:'factory',hp:97,rooms:[empty('hall',[0,0]),empty('workshop',[0,0,0]),empty('factory',[0]),
 empty('lab',[0],{labDefense:oldDefense}),empty('ruin',[0])]};
assert.ok(Expedition.readSave(JSON.stringify(seed)));

function cross(path,source,target){
 const i=path.findIndex(s=>s.room===target),a=path[i-1],b=path[i];
 assert.ok(i>0&&a.room===source&&a.plane===b.plane&&a.plane==='station-surface',JSON.stringify(path.map(s=>[s.room,s.x,s.y])));
 assert.ok(!a.on&&!b.on&&a.vy>0&&b.vy>a.vy&&b.y>=a.y,JSON.stringify([a,b]));
 assert.ok(Math.abs(b.x-a.x)<=4&&b.y-a.y<=5&&Math.abs(b.view-a.view)<34,JSON.stringify([a,b]));
 assert.deepEqual(b.sources,a.sources,'a physical edge does not release, rebind or cancel the held finger');
 return [a,b];
}

(async()=>{
 const h=await harness(),errors=[];
 try{
  for(const [width,height] of [[320,740],[390,844]]){
   const browser=await h.browser.newContext({isMobile:true,hasTouch:true,deviceScaleFactor:1,
    viewport:{width,height},screen:{width,height}});
   try{
    const page=await browser.newPage(),cdp=await browser.newCDPSession(page);
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(({key,seed})=>{
     Math.random=()=>.4;requestAnimationFrame=frame=>{window.eastTouchFrame=frame;return 1};
     if(!sessionStorage.getItem('east-touch-initial-fixture')){
      if(localStorage.getItem(key)!==null)throw Error('expected a fresh browser profile');
      sessionStorage.setItem('east-touch-initial-fixture','1');
      localStorage.setItem(key,JSON.stringify(seed));
     }
    },{key,seed});
    await page.goto(h.url+'/?scene=adventure');
    const run=code=>page.evaluate(code=>window.__test.run(code),code);
    const row=page.locator('.expeditionTouchRow'),ctx=page.locator('#journeyAction');
    const send=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
    const release=()=>send('touchEnd');
    const point=async(el,id=1)=>{
     await el.scrollIntoViewIfNeeded();
     return el.evaluate((node,id)=>{
      const r=node.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2,hit=document.elementFromPoint(x,y);
      if(!node.contains(hit))throw Error('touch target was obscured');
      return {id,x,y};
     },id);
    };
    const tap=async el=>{await send('touchStart',await point(el));await release()};
    const move=async side=>{
     const finger=await point(row.locator('[data-key="'+side+'"]'));
     await send('touchStart',finger);return finger;
    };
    const idle=async()=>assert.deepEqual(await run('[controlSources.size,contextSources.size,!!keys.left,!!keys.right,!!keys.jump,!!keys.hit]'),[0,0,false,false,false,false]);
    async function geometry(){
     await row.evaluate(el=>el.scrollIntoView({block:'center'}));
     const keys=await row.evaluate(el=>[...el.querySelectorAll('button[data-key]')].filter(b=>!b.hidden).map(b=>{
      const r=b.getBoundingClientRect(),hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
      return [b.dataset.key,b.contains(hit)&&r.left>=0&&r.right<=innerWidth&&r.height>=40];
     }));
     assert.deepEqual(keys,[['left',true],['right',true],['hit',true],['context',true]]);
    }
    const install=()=>run(`window.eastTouchState=()=>({room:adventure.room,plane:expeditionRegions.get(adventure.room).plane.id,
     x:p.x,y:p.y,foot:p.y+p.h,on:grounded(),vy,view:expViewPixel,inside:rectOccupied(p.x,p.y),
     action:shownContext?.kind,door:shownContext?.door?.to,sources:[...controlSources].sort()});`);
    await install();await geometry();
    await run(`window.eastUses=[];window.eastWrites=[];const interact=expeditionInteract,save=writeSave;
     expeditionInteract=(...args)=>{eastUses.push([args[0]?.kind,args[0]?.door?.to]);return interact(...args)};
     writeSave=s=>{eastWrites.push(s.checkpoint?.room);return save(s)};
     // Only the test's starting pose is staged. Every subsequent move,
     // jump, landing, seam, course correction and legacy doorway is input.
     p.x=1185;p.y=96;p.dir=1;vy=xrem=yrem=0;snapExpeditionView();refreshExpeditionContext();`);
    const state=()=>run('eastTouchState()');
    const frames=(n,stop='false')=>run(`(()=>{
     const out=[],old=performance.now;let t=0;performance.now=()=>t+=.05;
     try{for(let i=0;i<${n};i++){eastTouchFrame(last+17);const s=eastTouchState();out.push(s);if(${stop})break;}return out;}
     finally{performance.now=old;}
    })()`);
    const last=async n=>(await frames(n)).at(-1);
    const safe=path=>assert.ok(path.every(p=>!p.inside&&p.plane==='station-surface'),JSON.stringify(path.filter(p=>p.inside)));
    const walk=async(side,n,stop)=>{await move(side);try{const path=await frames(n,stop);safe(path);return path;}finally{await release()}};
    const save=()=>run('Expedition.readSave(localStorage.getItem(saveKey))');
    const assets=()=>run('[profile.world.home,profile.world.parts,profile.world.storage,Array.from(intactBody(profile.world.parts[0]).cells,i=>a[i]),profile.world.serviceRoute]');
    const original=await assets();
    const start=await save();
    const doubleJump=async(a=10,b=6)=>{
     assert.equal((await state()).action,'jump','the same contextual button offers a world jump, not a door');
     await tap(ctx);const first=await last(a);
     assert.ok(!first.on&&first.vy<0);
     await tap(ctx);const second=await last(b);
     assert.ok(second.foot<first.foot&&await run('adventure.airJump'));
     return second;
    };
    async function travel(goal,foot=null){
     let s=await state();const room=s.room,side=s.x<goal?'right':'left';
     const done=()=>side==='right'?s.x>=goal-1:s.x<=goal+1;
     let finger,stalls=0;
     if(!done()){
      finger=await move(side);
      try{
       for(let i=0;i<175&&!done();i++){
        const prev=s;s=await last(1);safe([s]);assert.equal(s.room,room);
        stalls=s.x===prev.x?stalls+1:0;
        if(stalls>=3&&s.on){
         assert.ok(s.action==='jump'||s.action==='ledge','a floor obstacle should be traversable with the visible context: '+JSON.stringify(s));
         const jump=await point(ctx,2);
         await send('touchStart',finger,jump);await last(1);await release();finger=await move(side);
         stalls=0;
        }
       }
      }finally{await release();}
     }
     assert.ok(done()&&Math.abs(s.x-goal)<=4,JSON.stringify({goal,s}));
     s=await last(44);safe([s]);assert.equal(s.room,room);
     if(foot!==null)assert.ok(s.on&&s.foot===foot,JSON.stringify({goal,foot,s}));
     return s;
    }
    assert.deepEqual(await run("expeditionPlane().regions.map(r=>r.id)"),['factory','lab','ruin']);
    assert.deepEqual([(await state()).x,(await state()).foot],[1185,112]);
    await doubleJump();await walk('right',16);
    const factoryRoof=await last(39);
    assert.deepEqual([factoryRoof.room,factoryRoof.x,factoryRoof.foot,factoryRoof.on],['factory',1217,76,true]);
    await tap(ctx);await frames(22);
    const east1=cross(await walk('right',24),'factory','lab');
    assert.equal((await last(35)).room,'lab');await idle();
    // Approach the Lab's taller observation deck before jumping. Moving
    // under its overhang first would head-block an ordinary one-stage hop.
    const belowDeck=await travel(1374,112);
    assert.ok(belowDeck.x<1379&&belowDeck.action==='jump');
    await doubleJump(10,6);await walk('right',31);
    const launch=await travel(1496,112);

    // Lab floor → Ruin, still falling: the held touch survives the real
    // region switch. The only cancellation here is intentional rotation.
    await doubleJump(15,5);await move('right');
    const intoRuin=await frames(70,"s.room==='ruin'&&s.x>=1557&&s.foot<76&&s.vy>0");
    safe(intoRuin);
    const east2=cross(intoRuin,'lab','ruin'),over=intoRuin.at(-1);
    assert.ok(over.room==='ruin'&&over.x>=1557&&over.foot<76&&over.sources.length===1,JSON.stringify(over));
    await cdp.send('Emulation.setDeviceMetricsOverride',{width:height,height:width,deviceScaleFactor:1,mobile:true,
     screenWidth:height,screenHeight:width,screenOrientation:{type:'landscapePrimary',angle:90}});
    await page.waitForFunction(([w,h])=>innerWidth===w&&innerHeight===h&&window.__test.run('controlSources.size')===0,
     [height,width],{timeout:5000,polling:20});
    await idle();await release();await idle();await geometry();
    const ruinRoof=await last(36);
    assert.deepEqual([ruinRoof.room,ruinRoof.x,ruinRoof.foot,ruinRoof.on],['ruin',over.x,76,true]);
    assert.deepEqual(await run('eastUses'),[],'falling and rotating did not trigger an old doorway');

    const courtyard=await travel(1604,106);
    await doubleJump(15,5);
    const westPath=await walk('left',70,"s.room==='lab'&&s.on&&s.foot===76");
    const west=cross(westPath,'ruin','lab');
    assert.ok(westPath.at(-1).on&&westPath.at(-1).foot===76);
    await idle();
    assert.deepEqual(await run('eastWrites'),['lab','ruin','lab']);
    assert.deepEqual(await run('eastUses'),[]);

    // The distinct original retreat is still available on the lower floor.
    await travel(1496,112);await travel(1511,112);
    assert.deepEqual([(await state()).action,(await state()).door],['door','ruin']);
    await tap(ctx);assert.deepEqual([(await state()).room,(await state()).x],['ruin',1578]);
    assert.deepEqual([(await state()).action,(await state()).door],['door','lab']);
    await tap(ctx);assert.deepEqual([(await state()).room,(await state()).x],['lab',1511]);
    assert.deepEqual(await run('eastUses'),[['door','ruin'],['door','lab']]);
    assert.deepEqual(await run('eastWrites'),['lab','ruin','lab','ruin','lab']);
    await idle();
    assert.deepEqual(await assets(),original);
    const checkpoint=await save();
    assert.deepEqual([checkpoint.checkpoint.room,checkpoint.inventory,checkpoint.xp,checkpoint.shards],
     ['lab',start.inventory,start.xp,start.shards]);
    assert.deepEqual(checkpoint.checkpoint.rooms.find(r=>r.id==='lab').labDefense,oldDefense);
    await page.reload();await install();await idle();
    assert.deepEqual([(await state()).room,(await state()).x],['lab',1266]);
    assert.deepEqual(await assets(),original);
    console.log(width+'px EAST TOUCH',JSON.stringify({factoryRoof:factoryRoof.x,launch:launch.x,courtyard:courtyard.x,
     lab:east1.map(s=>[s.x,s.y]),ruin:east2.map(s=>[s.x,s.y]),west:west.map(s=>[s.x,s.y]),retreat:['ruin:1578','lab:1511']}));
   }finally{await browser.close()}
  }
  assert.deepEqual(errors,[]);
  console.log('PASS MAP-023 exact east roof: true 320/390 touch, Factory→Lab→Ruin and Ruin→Lab, rotation release, preserved explicit retreat and isolated legacy save');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
