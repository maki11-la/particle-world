'use strict';
const A=require('node:assert/strict'),{harness}=require('./harness.cjs'),M=require('../expedition.js');
const old=Boolean(process.env.SOURCE_REV);
function seed(){
 const profile=M.fresh(),id='campaign-burst-regression';
 profile.inventory=[{id,base:'powerFist',rarity:0,level:1,affixes:[]}];
 profile.equipped.weapon=id;
 profile.world.seed=10;
 profile.checkpoint={room:'frontier0',hp:100,rooms:[{id:'frontier0',hp:[32],wall:[],drops:[]}]};
 A.ok(M.readSave(JSON.stringify(profile)));return profile;
}
(async()=>{
 const h=await harness(), rows=[];
 try{
  for(const scenario of process.env.PW_ONLY?process.env.PW_ONLY.split(','):old?['lab']:['lab','campaign','wall','single','reverse','edge','recovery-right','recovery-left']){
   const manual=scenario.startsWith('recovery-'),left=scenario==='recovery-left';
   const page=await h.browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1,hasTouch:true,isMobile:true});
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.addInitScript(manual=>{
    if(manual)requestAnimationFrame=()=>1;
    Math.random=()=>.4;
    window.pointerTrace=[];for(const type of ['pointerdown','pointerup'])addEventListener(type,e=>{
     const button=e.target.closest?.('button');
     if(button?.dataset.key)pointerTrace.push([type,button.dataset.key,e.pointerType,e.isTrusted]);
    },true);
   },manual);
   const code=source=>page.evaluate(source=>window.__test.run(source),source);
   if(scenario==='campaign'||manual){
    await page.goto(h.url+'/blanked-room');
    await page.evaluate(profile=>localStorage.setItem('particle-world-expedition-v2-seed-10',JSON.stringify(profile)),seed());
    await page.goto(h.url+'/?scene=adventure&seed=10');
    A.equal(await code('playLab'),false);
    await code(`(()=>{
      for(let x=69;x<147;x++){for(let y=83;y<112;y++)put(x,y,0);for(let y=112;y<H;y++)put(x,y,2,0);}rebuild();
      p.x=${left?132:76};p.y=96;p.dir=${left?-1:1};vy=xrem=yrem=recoil=0;
      const e=enemies.find(x=>x.hp>0);e.x=${left?108:96};e.y=93;e.hp=e.max=64;e.state='recover';e.timer=100;
      snapExpeditionView();
    })()`);
   }else{
    await page.goto(h.url+'/?scene=play-lab');
    await page.getByText('実験・区画・武器を選ぶ',{exact:true}).tap();
    if(!old){
     await page.locator('#playLabPreset').selectOption('burst-chain');await page.getByRole('button',{name:'実験を開く'}).tap();
     A.equal(await page.locator('#playLabWeapon').inputValue(),'powerFist');
    }else{
     await page.locator('#playLabWeapon').selectOption('powerFist');
     await code(`for(let x=69;x<147;x++){for(let y=83;y<112;y++)put(x,y,0);for(let y=112;y<H;y++)put(x,y,2,0);}rebuild();p.x=76;p.y=96;p.dir=1;labEnemy('guard',101,102);const e=enemies.at(-1);if(e){e.state='recover';e.timer=240;}`);
    }
    if(scenario==='edge')await code(`(()=>{
     const e=enemies.at(-1);e.x=94;
     for(let x=93;x<103;x++)for(let y=112;y<121;y++)put(x,y,0);
     rebuild();
    })()`);
   }
   const ready=await code(`({weapon:effectiveTool()?.special,actor:enemies.find(e=>e.hp>0)?.spawnId,tick,x:p.x,ground:grounded(),pos:enemies.map(e=>[e.x,e.y]),hp:battle.hp})`);
   A.ok(ready.actor&&ready.ground&&ready.weapon==='fist',JSON.stringify(ready));
   await code(`(()=>{
    window.chainTrace={frames:[],hits:[]};
    const hit=hitEnemy,original=sim;
    hitEnemy=(s,e,q)=>{
     const oldHP=e.hp,r=hit(s,e,q);
     if(r)chainTrace.hits.push({tick,id:e.spawnId,x:p.x,enemyX:e.x,oldHP,hp:e.hp,contact:[q.x,q.y],hand:[posePoint(s,{lx:0,ly:0},s.pose,s.origin).x,posePoint(s,{lx:0,ly:0},s.pose,s.origin).y-p.y],
      sweepAngle:s.pose.angle,activeAge:[s.age,s.duration],poseReady:s.motion?['wind','drive','end'].map(k=>posePoint(s,{lx:0,ly:0},s.motion[k],s.origin).y-s.origin.y):null,
      followup:s.burstStrike===e,legacy:!!s.burstLegacy});
     return r;
    };
    sim=()=>{
     original();
     const t=chainTrace.frames;
     t.push({tick,x:p.x,y:p.y,ground:grounded(),active:!!activeSwing,chain:adventure.burstChain?{queued:adventure.burstChain.queued,started:adventure.burstChain.started}:null,
      stockLock:!!adventure.burstFollow,phase:typeof burstArmPosePhase==='function'?burstArmPosePhase()?.phase:null,enemy:enemies.find(e=>e.hp>0)?.x});
     if(t.length>180)t.shift();
    };
   })()`);
   const hit=page.locator('#hitButton');
   await hit.scrollIntoViewIfNeeded();
   const r=await hit.boundingBox();
   A.ok(r&&r.x>=0&&r.y>=0&&r.x+r.width<=390&&r.y+r.height<=844,'real existing attack button visible');
   const session=await page.context().newCDPSession(page);
   const tap=async()=>{
    const rect=await hit.boundingBox();
    await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:rect.x+rect.width/2,y:rect.y+rect.height/2,id:1}]});await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});};
   if(manual){
    const advance=()=>code('sim();chainTrace.hits.length');
    await page.keyboard.press('KeyF');
    for(let i=0;i<20;i++)if(await advance())break;
    A.ok(await code('activeSwing&&chainTrace.hits.length===1'),'real first actor contact while swing has yet to finish');
    await page.keyboard.press('KeyF');
    const queued=await code('({x:p.x,tick,queued:adventure.burstChain?.queued,started:adventure.burstChain?.started})');
    A.ok(queued.queued&&queued.started===null,'second press queues during the first swing');
    await code('for(let i=0;i<85;i++)sim()');
    const t=await code('chainTrace');
    const hits=t.hits.filter(h=>h.id===ready.actor);
    console.log(JSON.stringify({scenario,ready,queued,hits,frames:t.frames}));
    A.equal(hits.length,2,'queued press executes two real contacts total');
    A.ok(hits[1].followup&&hits[1].hp>0&&(left?-1:1)*(hits[1].x-hits[0].x)>=8);
    A.ok(!t.frames.at(-1).chain);
    A.deepEqual(errors,[]);
    await page.close();
    continue;
   }
   if(scenario==='lab'&&process.env.PW_READ_TICKS)await page.waitForFunction(
    end=>chainTrace.frames.at(-1)?.tick>=end,ready.tick+Number(process.env.PW_READ_TICKS));
   await tap();
   await page.waitForFunction(()=>chainTrace.hits.length>0,undefined,{timeout:5500});
   const first=await code('chainTrace.hits[0]');
   if(scenario==='wall')await code(`(()=>{
    // A real wall now stands between the player and the struck enemy.
    // Neither actor is moved; this is the only intervening fixture edit.
    for(let x=88;x<94;x++)for(let y=72;y<112;y++)put(x,y,6,0);
    rebuild();
   })()`);
   // A short human-readable beat preserves a mid-recovery attempt in the
   // no-mock native RAF run when the input lands soon enough.
   if(scenario==='reverse')await page.keyboard.down('KeyA');
   if(!old&&['lab','campaign','single'].includes(scenario))A.equal(await hit.getAttribute('data-burst-prompt'),'追撃');
   if(scenario!=='single')await tap();
   const request=await code('chainTrace.frames.at(-1)');
   const movedButton=await hit.boundingBox();
   A.deepEqual([movedButton.width,movedButton.height],[r.width,r.height],'rapid chase prompt never resizes the existing button');
   if(scenario==='reverse')await page.keyboard.up('KeyA');
   await page.waitForFunction(end=>chainTrace.frames.at(-1)?.tick>=end,request.tick+55,{timeout:5500});
   const trace=await code('chainTrace'),pointers=await page.evaluate(()=>pointerTrace);
   A.deepEqual(errors,[]);A.ok(pointers.every(p=>p[2]==='touch'&&p[3]));
   const same=trace.hits.filter(x=>x.id===first.id);
   const row={scenario,ready,request,hits:trace.hits,frames:trace.frames,pointers};
   rows.push(row);
   console.log(JSON.stringify(row));
   if(old)continue;
   if(['lab','campaign'].includes(scenario)){
    A.equal(same.length,2,'two physical hits on the same surviving target');
    A.ok(same[1].followup&&same[1].tick>same[0].tick&&same[1].hp>0);
    A.ok(same[1].poseReady[0]-same[1].poseReady[1]>8&&same[1].poseReady[1]>same[1].poseReady[2],
     'actual visible/collision grip takes the low-to-high path');
    A.ok(Math.abs(same[0].poseReady[0]-same[1].poseReady[0])>=5,'finisher sweep is not the first stroke again');
    A.ok(trace.frames.some(f=>f.phase==='pursuit'&&f.ground));
    A.ok(same[1].x-same[0].x>=8,'player body travels; no stationary extra damage');
    A.ok(!trace.frames.at(-1).chain,'the finisher did not re-arm itself');
   }else{
    A.ok(!same.some(hit=>hit.followup),'no synthetic hit for the requested contrast');
    if(scenario==='wall')A.ok(trace.frames.every(f=>f.x+7<=88));
    if(scenario==='single')A.ok(Math.max(...trace.frames.map(f=>f.x))-same[0].x<=4,'plain first hit does not auto-lunge');
   }
   await page.close();
  }
 }finally{await h.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
