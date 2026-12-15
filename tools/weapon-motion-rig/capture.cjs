'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process');
const {harness}=require('../../tests/harness.cjs');
const output=path.resolve(process.argv[2]||'../astra-weapon-motion-evidence');
(async()=>{
 const h=await harness(),p=await h.browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true}),errors=[];
 const run=code=>p.evaluate(code=>window.__test.run(code),code);
 p.on('pageerror',e=>errors.push(e.message));
 fs.mkdirSync(path.join(output,'game'),{recursive:true});
 try{
  await p.addInitScript(()=>{Math.random=()=>.4;window.requestAnimationFrame=()=>0;});
  await p.goto(h.url+'/?scene=adventure');
  await run(`
   expeditionInit();p.x=96;p.y=96;p.dir=1;playerInv=playerStun=0;cam=0;
   window.rigEnemy=enemies[0];enemies=[rigEnemy];
   Object.assign(rigEnemy,{x:p.x+18,y:112-rigEnemy.h,hp:200,max:200,
    state:'stun',timer:180,stun:180,attackDir:-1,dir:-1,vx:0,vy:0,remX:0,remY:0});
   refreshExpeditionContext();
   window.capturePose=()=>{
    const q=characterJoints(),s=activeSwing,local=u=>[u.x-96,112-u.y];
    const {hip,shoulder,head,hand,other,front,back,dir}=q;
    const ash=q.armShoulder||shoulder,rsh=q.rearShoulder||{x:shoulder.x-dir,y:shoulder.y+.3};
    const fh=q.frontHip||hip,bh=q.backHip||hip;
    const lead=(v)=>v&&posePoint(q.s,v,q.pose,q.o);
    const tip=q.v?.pixels?.reduce((a,b)=>a.lx>b.lx?a:b);
    const joints={
      pelvis:hip,chest:shoulder,head,
      shoulder_front:ash,elbow_front:q.elbow||joint(ash,hand,dir,1),hand_front:hand,
      shoulder_rear:rsh,elbow_rear:q.rearElbow||joint(rsh,other,dir,-1),hand_rear:other,
      hip_front:fh,knee_front:q.frontKnee||joint(fh,front,dir,-.8),ankle_front:front,toe_front:q.frontToe||{x:front.x+dir*1.3,y:front.y},
      hip_rear:bh,knee_rear:q.backKnee||joint(bh,back,dir,-.9),ankle_rear:back,toe_rear:q.backToe||{x:back.x+dir*1.2,y:back.y},
      tool_pivot:lead({lx:0,ly:0}),tool_tip:lead(tip)
    };
    const pos=Object.fromEntries(Object.entries(joints).map(([k,v])=>[k,local(v)]));
    const striking=!!s&&!s.recover&&(s.authored?GunbladeBodyMotion.striking(s):s.prepAge>=s.prep);
    // Bounds derive from the same simulation contact cells, not the visual joints.
    const cells=striking?s.pixels.filter(c=>c.head).map(c=>local(posePoint(s,c,s.pose,s.origin))):[];
    const bounds=cells.length?[Math.min(...cells.map(p=>p[0])),Math.min(...cells.map(p=>p[1])),
      Math.max(...cells.map(p=>p[0])),Math.max(...cells.map(p=>p[1]))]:null;
    return {tick,phase:!s?'idle':s.recover?'recovery':striking?'active':'wind',striking,hit:!!s?.hit,
      enemyHP:rigEnemy.hp,facing:q.dir,grounded:grounded(),actor:local({x:p.x,y:p.y+p.h}),joints:pos,
      bounds,enemy:[rigEnemy.x-96,112-rigEnemy.y-rigEnemy.h,rigEnemy.w,rigEnemy.h]};
   };
   window.advancePose=()=>{const old=performance.now;let t=0;performance.now=()=>++t*.05;
     try{sim();cam=0;draw();return capturePose()}finally{performance.now=old}};
  `);
  const samples=[{frame:1,...await run('cam=0;draw();capturePose()')}],selected=new Map([['idle',1]]);
  await p.locator('#game').screenshot({path:path.join(output,'game','idle.png')});
  await p.keyboard.press('KeyF');
  for(let f=2;f<=36;f++){
   const sample={frame:f,...await run('advancePose()')};samples.push(sample);
   const phase=sample.enemyHP<200&&!selected.has('contact')?'contact':sample.phase;
   if(phase!=='idle'&&!selected.has(phase)){
    selected.set(phase,f);await p.locator('#game').screenshot({path:path.join(output,'game',phase+'.png')});
   }
  }
  assert.ok(selected.has('wind')&&selected.has('active')&&selected.has('contact')&&selected.has('recovery'));
  assert.ok(samples.at(-1).enemyHP<200);
  assert.deepEqual(errors,[]);
  const data={schema:'pw-side-rig-v1',source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),
   provenance:'Current fictional game runtime; no external reference or new weapon behavior',fps:60,coordinate:'game cells, x right, y up',markers:Object.fromEntries(selected),samples};
  fs.writeFileSync(path.join(output,'game-capture.json'),JSON.stringify(data,null,2)+'\n');
  console.log('Capture',data.source,data.markers,'samples',samples.length);
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
