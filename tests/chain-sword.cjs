'use strict';
const A=require('node:assert/strict'),{harness}=require('./harness.cjs'),M=require('../expedition.js');
const old=Boolean(process.env.SOURCE_REV);
function seed(){
 const p=M.fresh(),id='chain-sword-test';
 p.inventory=[{id,base:'chainBlade',rarity:0,level:1,affixes:[]}];
 p.equipped.weapon=id;
 p.world.seed=10;
 p.checkpoint={room:'frontier0',hp:100,rooms:[{id:'frontier0',hp:[32],wall:[],drops:[]}]};
 A.ok(M.readSave(JSON.stringify(p)));return p;
}
(async()=>{
 const h=await harness();
 try{
  const chosen=process.env.PW_ONLY?.split(',')??(old?['g','hold','tap']:['f','j','left','g','tap','hold','rapid','cover','floor','rear']);
  for(const mode of chosen){
   const manual=['f','g','j','left'].includes(mode);
   const page=await h.browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true});
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.addInitScript(manual=>{
    if(manual){requestAnimationFrame=()=>1;let clock=0;performance.now=()=>clock+=.05;}
    Math.random=()=>.4;window.touches=[];
    for(const type of ['pointerdown','pointerup'])addEventListener(type,e=>{
     if(e.target.closest?.('#hitButton'))touches.push({type,touch:e.pointerType,real:e.isTrusted,tick:window.readSword?.().tick});
    },true);
   },manual);
   const go=source=>page.evaluate(source=>__test.run(source),source);
   if(manual&&!old){
    await page.goto(h.url+'/seed-ordinary');
    await page.evaluate(p=>localStorage.setItem('particle-world-expedition-v2-seed-10',JSON.stringify(p)),seed());
    await page.goto(h.url+'/?scene=adventure&terrain=classic&seed=10');
    A.equal(await go('playLab'),false);
    const left=mode==='left';
    await go(`(()=>{
     for(let x=51;x<177;x++){for(let y=40;y<112;y++)put(x,y,0);for(let y=112;y<H;y++)put(x,y,2,0);}rebuild();
     p.x=${left?151:76};p.y=96;p.dir=${left?-1:1};vy=xrem=yrem=recoil=0;
     const e=enemies.find(e=>e.hp>0);e.x=${left?106:111};e.y=96;e.hp=105;e.max=105;e.state='recover';e.timer=240;
     snapExpeditionView();refreshExpeditionContext();
    })()`);
   }else{
    await page.goto(h.url+'/?scene=play-lab');
    await page.getByText('実験・区画・武器を選ぶ',{exact:true}).tap();
    if(!old){
     await page.locator('#playLabPreset').selectOption(mode==='cover'?'chain-sword-cover':'chain-sword');
     await page.getByRole('button',{name:'実験を開く'}).tap();
     A.equal(await page.locator('#playLabWeapon').inputValue(),'chainBlade');
    }else{
     await page.locator('#playLabWeapon').selectOption('chainBlade');
     await go(`(()=>{
       for(let x=55;x<164;x++){for(let y=40;y<112;y++)put(x,y,0);for(let y=112;y<H;y++)put(x,y,2,0);}rebuild();
       p.x=76;p.y=96;p.dir=1;labEnemy('guard',106,102);labEnemy('guard',128,102);
       for(const e of enemies){e.state='recover';e.timer=240;}
       snapExpeditionView();refreshExpeditionContext();
     })()`);
    }
   }
   if(mode==='rear')await go(`(()=>{
    // Solid behind the player obstructs the new lower, rear windup.
    for(let x=66;x<69;x++)for(let y=58;y<112;y++)put(x,y,6,0);
    rebuild();refreshExpeditionContext();
   })()`);
   if(mode==='floor')await go(`(()=>{
    // Real lower footing beside a stock-height foundation, no post-press scene writes.
    for(let x=63;x<101;x++){for(let y=112;y<120;y++)put(x,y,0);for(let y=120;y<H;y++)put(x,y,2,0);}
    for(let x=101;x<155;x++)for(let y=112;y<H;y++)put(x,y,2,0);
    rebuild();p.y=104;vy=xrem=yrem=recoil=0;snapExpeditionView();refreshExpeditionContext();
   })()`);
   await go(`(()=>{
    window.swordTrace={frames:[],hits:[],surfaces:[],swings:[],starts:[],final:null};
    const hit=hitEnemy,apply=applySweptContact,original=sim,normal=swing;
    const sample=(s,c)=>{
     const f=c.frame;
     const gaps=f.parts.slice(1).map((p,i)=>Math.hypot(p.start.x-f.parts[i].end.x,p.start.y-f.parts[i].end.y));
     let visibleMax=-Infinity,visibleMin=Infinity,throughFloor=false;
     for(const [i,part] of f.parts.entries())for(const pixel of c.sections[i].pixels){
      const q=posePoint(s,pixel,part.pose,part.start),x=Math.round(q.x),y=Math.round(q.y);
      visibleMax=Math.max(visibleMax,x);visibleMin=Math.min(visibleMin,x);// Test intact fixed foundation, not cells already excavated by the blade.
      throughFloor||=x>=101&&x<W&&y>=112&&y<H&&cellMaterial(x+y*W)===2&&cellOwner(x+y*W)===0;
     }
     return {anchored:!!c.anchor,anchorSegment:c.anchor?.segment,phase:f.phase,t:f.t,hand:[f.hand.x,f.hand.y],spread:f.spread,angles:f.parts.map(p=>p.pose.angle),
      starts:f.parts.map(p=>[p.start.x,p.start.y]),ends:f.parts.map(p=>[p.end.x,p.end.y]),gaps,visibleMax,visibleMin,throughFloor,blocked:c.block??null};
    };
    hitEnemy=(s,e,q)=>{
     const hp=e.hp,r=hit(s,e,q);
     if(r)swordTrace.hits.push({tick,id:e.spawnId,hp:e.hp,before:hp,phase:s.chainSword?.phase??'close',kick:s.v?.special==='chain-kick',
      segment:s.segmentIndex??null,actor:[e.x,e.y],hit:[q.x,q.y],player:[p.x,p.y]});
     return r;
    };
    applySweptContact=(s,q,fl)=>{
     const state=q.map(x=>[x.i,cellMaterial(x.i),cellDamage(x.i)]);
     apply(s,q,fl);
     if(s.chainSword)swordTrace.surfaces.push({tick,phase:s.chainSword.phase,color:state[0]?.[1],
      changed:state.some(([i,m,d])=>cellMaterial(i)!==m||Math.abs(cellDamage(i)-d)>1e-9)});
    };
    if(typeof startChainSword==='function'){
     const start=startChainSword;
     startChainSword=(...args)=>{
      const ok=start(...args);
      if(ok)swordTrace.starts.push(tick);
      return ok;
     };
    }
    swing=(...args)=>{const old=activeSwing,res=normal(...args);if(activeSwing&&activeSwing!==old)swordTrace.swings.push(tick);return res;};
    window.readSword=()=>{
     const q=displayedPose(),s=activeSwing,cs=s?.chainSword;
     return {tick,x:p.x,y:p.y,ground:grounded(),weapon:effectiveTool()?.special,hp:battle.hp,
      projectiles:gameRockets.length,tether:!!adventure.tether,
      alive:enemies.filter(x=>x.hp>0).map(e=>[e.spawnId,e.x,e.y,e.hp]),shape:cs?sample(s,cs):null};
    };
    sim=()=>{const start=activeSwing;original();
     if(start?.chainSword&&!activeSwing)swordTrace.final=sample(start,start.chainSword);
     swordTrace.frames.push(readSword());if(swordTrace.frames.length>240)swordTrace.frames.shift();
    };
   })()`);
   const ready=await go('readSword()');
   if(!old)A.ok(await go("typeof ChainSwordMotion?.sample==='function'"),'authored body motion asset loaded');
   A.ok(ready.alive.length&&ready.ground&&ready.weapon==='chain');
   if(manual){
    const key=mode==='g'?'KeyG':mode==='j'?'KeyJ':'KeyF';
    await page.keyboard.down(key);
    if(!old)A.ok(await go('readSword().shape'),'real keyboard attack has already begun before keyup or any simulation tick');
    await page.keyboard.up(key);
    await go('for(let i=0;i<85;i++)sim()');
   }else{
    const b=page.locator('#hitButton');await b.scrollIntoViewIfNeeded();
    const p=await b.boundingBox();
    A.ok(p.x>=0&&p.y>=0&&p.x+p.width<=390&&p.y+p.height<=844);
    const point={x:p.x+p.width/2,y:p.y+p.height/2};
    if(mode==='hold'){
     const cdp=await page.context().newCDPSession(page);
     await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...point,id:1}]});
     if(!old)A.equal(await go('readSword().shape'),null,'hold is not a strike until the gesture is classified on release');
     // Keep holding past a normal swing duration: no strike or repeat before release.
     await page.waitForFunction(()=>swordTrace.frames.at(-1)?.tick>=touches[0]?.tick+46,undefined,{timeout:9000});
     if(!old)A.equal(await go('swordTrace.starts.length'),0);
     await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    }else{
     const tap=()=>page.touchscreen.tap(point.x,point.y);
     await tap();
     if(mode==='rapid'){await tap();await tap();}
    }
    const now=await go('readSword().tick');
    await page.waitForFunction(end=>swordTrace.frames.at(-1)?.tick>=end,now+54,{timeout:9000});
   }
   const r={mode,ready,trace:await go('swordTrace'),touches:await page.evaluate(()=>touches),errors,
    idle:await go(`(()=>{const q=displayedPose(),h=posePoint(q.s,{lx:0,ly:0},q.pose,q.o);return {angle:q.pose.angle,hand:[h.x,h.y],x:p.x,y:p.y};})()`)};
   console.log(JSON.stringify(r));
   const {frames,hits,final,swings,surfaces,starts}=r.trace;
   A.deepEqual(errors,[]);
   if(!manual){
    A.equal(r.touches.length,mode==='rapid'?6:2);
    A.ok(r.touches.every(t=>t.real&&t.touch==='touch'),'all attack inputs come from actual trusted touch');
    if(!old&&mode!=='hold')A.ok(r.touches[1].tick-r.touches[0].tick<15,'a quick tap, shorter than the old charge threshold');
    if(!old&&mode==='rapid')A.ok(r.touches[4].tick-r.touches[0].tick<22,'extra real taps arrive before the first swing is done');
   }
   A.ok(frames.every(f=>!f.tether&&!f.projectiles),'not an anchor or projectile');
   if(old)continue;
   A.equal(swings.length,0,'no ordinary straight swipes are queued');
   A.equal(starts.length,1,'one completed physical swing, even during hold or rapid retaps');
   if(!manual)A.equal(starts[0],r.touches[1].tick,'the first release commits exactly one tap strike');
   const shape=frames.filter(f=>f.shape);
   A.ok(shape.length&&shape[0].shape.angles.length===5);
   const anchored=shape.filter(f=>f.shape.anchored);
   if(!anchored.length&&!['cover','floor','rear'].includes(mode)){
    A.ok(shape.length<=39,'open swing settles without extending the movement lock materially');
    A.ok(shape.some(f=>f.shape.gaps.every(v=>v>3)&&Math.max(...f.shape.angles)-Math.min(...f.shape.angles)>.3),'full five-piece deployment along a visibly curved chain');
   }
   A.ok(shape[0].shape.gaps.every(v=>v<1e-6),'the native first frame is straight and closed');
   for(const {shape:q} of shape){
    A.ok(q.gaps.every(g=>g>=0&&g<=(q.anchored?18:15)+1e-5),'links never exceed the swing deployment cap');
    for(const [i,len] of [3,4,3,4,3].entries())
     A.ok(Math.abs(Math.hypot(q.starts[i][0]-q.ends[i][0],q.starts[i][1]-q.ends[i][1])-len)<1e-6,'steel does not stretch or compress');
   }

   if(!anchored.length&&final){
    A.ok(final.gaps.every(v=>v<1e-6)&&final.angles.every(v=>Math.abs(v-final.angles[0])<1e-6),'unattached swing reassembles');
   }
   if(anchored.length){A.ok(hits.length||surfaces.length,'attachment follows actual contact');A.ok(anchored.every(f=>f.shape.anchorSegment>=3),'only outer two sections capture');}
   const cuts=hits.filter(h=>!h.kick),kicks=hits.filter(h=>h.kick);
   A.equal(new Set(cuts.map(h=>h.id)).size,cuts.length,'one owned cut per target, not one per segment');
   A.ok(kicks.length<=1&&kicks.every(k=>cuts.some(h=>h.id===k.id&&h.tick<k.tick)),'one follow-up kick only after a real cut');
   if(mode==='cover'){
    A.ok(shape.some(f=>f.shape.gaps.filter(g=>g>1).length>=2));
    A.ok(shape.some(f=>f.shape.blocked?.i!==undefined));
    A.ok(shape.every(f=>f.shape.visibleMax<=107),'no cutting segment leaks through the steel face');
    A.equal(hits.length,0);
    A.ok(surfaces.some(s=>s.color===6&&s.changed),'native collision on the steel face');
   }else if(mode==='rear'){
    A.ok(shape.some(f=>f.shape.blocked?.x<=68),'rear masonry physically interrupts the deep draw or uncoiling');
    A.ok(shape.every(f=>f.shape.visibleMin>=69),'the blade does not cross a wall behind the player');
   }else if(mode==='floor'){
    A.ok(shape.some(f=>f.shape.blocked?.y===112),'real foundation face at the high side stops the blade');
    A.ok(shape.every(f=>!f.shape.throughFloor),'no cutting pixels inside intact fixed foundation');
    A.ok(surfaces.some(s=>s.color===2),'real terrain contact received by the material solver');
   }else{

    A.ok(hits.length,'a physically swept blade makes a real hit');
    // Near and inner-link hits still deal damage without capturing.
    if(['tap','hold','rapid'].includes(mode)&&!anchored.length){
     const wind=shape.find(f=>f.shape.phase==='wind'&&f.shape.t===1).shape;
     const drive=shape.find(f=>f.shape.phase==='sweep'&&f.shape.t===1).shape;
     A.ok(wind.hand[0]<ready.x+.2&&wind.hand[1]>ready.y+9.6&&wind.angles[0]<-2,'hip-height grip and distinct backward hilt heading are real');
     A.ok(drive.hand[0]>ready.x+11&&drive.angles[0]>.1,'real hilt moves beyond the old forward grip and points down on its finish');
     A.ok(hits.some(h=>h.segment>0&&h.segment<4),'a middle link makes a real hit');
     A.ok(hits.length>=1,'a real target receives a cut');
     const joint=f=>f.shape.angles.slice(1).map((a,i)=>a-f.shape.angles[i]);
     A.ok(shape.some(f=>Math.max(...joint(f))-Math.min(...joint(f))>.18),'distinct hinged motion');

    }
    if(mode==='left')A.ok(hits.every(h=>h.hit[0]<ready.x));
   }
   await page.close();
  }
 }finally{await h.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
