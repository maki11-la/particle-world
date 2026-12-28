'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const root=process.env.RAMSTAFF_REFERENCE||path.resolve(__dirname,'..');
const M=require(path.join(root,'elen-motion.js'));
const {harness}=require(path.join(root,'tests/harness.cjs'));
const reference=!!process.env.RAMSTAFF_REFERENCE;
// Normal projection, grip and leg poses remain as authored. The striking
// extension is only on the forward frames, so the rear wind-up does not
// gain additional reach into a wall or change the idle/run sprite.
for(let i=0;i<M.frames.length;i++){
 const [pivot,x,y,u,v]=M.frames[i],pose=M.pose(i),unit=16/88;
 const stretched=!reference&&(i===6||i===7);
 assert.ok(Math.abs(pose.scaleX*M.tool.length-Math.hypot(u-x,v-y)*unit*(stretched?1.55:1))<1e-7);
 assert.ok(Math.abs(pose.hx-((x-pivot)*unit-3.5))<1e-7);
 assert.ok(Math.abs(pose.hy-((y-96)*unit+8))<1e-7);
}

(async()=>{
 const h=await harness(),{page}=h,errors=[];
 try{
  await page.addInitScript(()=>{requestAnimationFrame=()=>0;Math.random=()=>.4});
  await page.setViewportSize({width:844,height:390});
  await page.goto(h.url+'/?scene=adventure&seed=42');
  await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'));
  // Reference and current both use real gameplay, and the same chosen weapon.
  await page.locator('#packOpen').click();await page.locator('#starterWeaponChoice').selectOption('ramStaff');await page.locator('#panelClose').click();
  page.on('pageerror',e=>errors.push(e.message));
  const run=s=>page.evaluate(s=>window.__test.run(s),s);
  await page.waitForFunction(()=>ElenMotion.load().naturalWidth>0);
  await run(`(()=>{window.origContact=applySweptContact;window.contacts=[];applySweptContact=(s,cs,floor)=>{
    if(!floor)contacts.push(...cs.map(q=>({x:q.x,y:q.y,exposed:weaponTerrainFace(q.i),clear:q.rootX===undefined?!actorSolidAt(q.fromX,q.fromY):weaponContactLineClear(q.rootX,q.rootY,q.x,q.y)})));
    return origContact(s,cs,floor);
   };return 0})()`);
  const setup=(dir,target,wall,near=false)=>run(`(()=>{cancelPlayerAttack();enemies=[];adventure.stream.ecoSites=[];p.x=(W/2|0);p.y=65;p.dir=${dir};vy=xrem=yrem=recoil=0;playerStun=0;dash=0;cool=0;battle.result='';battle.hp=battle.max;adventure.parryUntil=0;adventure.fireUntil=0;adventure.phase='fight';
    const center=p.x+p.w/2,nearX=Math.round(center-(${dir})*10),wallX=Math.round(center+${dir}*${wall||0});
    for(let x=p.x-60;x<p.x+60;x++){for(let y=30;y<81;y++)put(x,y,0,0);for(let y=81;y<100;y++)put(x,y,2,0)}
    if(${!!wall})for(let d=0;d<4;d++)for(let y=42;y<81;y++)put(wallX+d*${dir},y,6,0);
    if(${near})for(let d=0;d<3;d++)for(let y=42;y<81;y++)put(nearX+d*${-dir},y,6,0);
    rebuild();snapExpeditionView();contacts.length=0;
    const e=${target===null?'null':`({id:++enemySeq,kind:'scout',...enemyKinds.scout,x:Math.round(center+${dir}*${target})-(${dir}<0?3:0),y:66,w:3,h:14,hp:100,max:100,vx:0,vy:0,remX:0,remY:0,dir:${-dir},state:'recover',timer:240,stun:0,flash:0,death:0})`};
    if(e)enemies.push(e);return {center,wallX,ground:grounded(),tool:heldTool};
   })()`);
  const probe=async(dir,target,wall,near=false,charge=false)=>{
   const ready=await setup(dir,target,wall,near);
   if(charge){
    await page.keyboard.down('KeyF');await run('for(let i=0;i<86;i++)sim()');
    assert.ok(await run('chargeTicks>=20&&!activeSwing'),'hold enters charge after ordinary strike');
    await run(`(()=>{const e=enemies[0];e.hp=100;e.x=Math.round(p.x+p.w/2+${dir}*${target})-(${dir}<0?3:0);e.y=p.y+1;e.vx=e.vy=e.remX=e.remY=0;e.state='recover';e.timer=240;contacts.length=0})()`);
    await page.keyboard.up('KeyF');
   }
   else await page.keyboard.press('KeyF');
   const result=await run(`(()=>{let firstHit=-1,ended=false,blocked=false,maxAge=0,prepDamage=0,overlap=0,frames=0,peak=0,charge=0;
     for(let i=0;i<90;i++){
      const before=activeSwing,wasPrep=before&&before.prepAge<before.prep;sim();draw();
      const s=activeSwing;
      if(s){frames++;charge=Math.max(charge,s.charge);maxAge=Math.max(maxAge,s.age);blocked||=!!s.wallBlocked;
       if(!s.recover&&s.prepAge>=s.prep)for(const c of s.pixels){const q=posePoint(s,c,s.pose,s.origin);peak=Math.max(peak,(q.x-(p.x+p.w/2))*s.dir);if(actorSolidAt(Math.round(q.x),Math.round(q.y)))overlap++;}
       if(wasPrep&&(enemies[0]?.hp??100)<100)prepDamage++;
      }
      if((enemies[0]?.hp??100)<100&&firstHit===-1)firstHit=i;
      if(!s&&frames){ended=true;break;}
     }
     return{hp:enemies[0]?.hp??null,firstHit,prepDamage,ended,blocked,maxAge,overlap,frames,peak,charge,contacts:contacts.slice(),actorClear:!rectOccupied(p.x,p.y)};
    })()`);
   console.log({dir,target,wall,near,charge,ready,...result,contacts:result.contacts.slice(0,5),n:result.contacts.length});
   assert.ok(ready.ground&&ready.tool===23);
   assert.ok(result.ended&&result.actorClear);
   assert.equal(result.prepDamage,0);assert.equal(result.overlap,0);
   assert.ok(result.contacts.every(q=>q.exposed&&q.clear));
   return result;
  };
  for(const dir of [1,-1]){
   const near=await probe(dir,13,null);
   const extra=await probe(dir,20,null);
   const miss=await probe(dir,25,null);
   const wall=await probe(dir,24,20);
   const cramped=await probe(dir,19,12,true);
   const charged=await probe(dir,20,null,false,true);
   assert.ok(near.hp<100);
   assert.equal(extra.hp<100,!reference,'additional reach hits only on the revised visible geometry');
   assert.ok(charged.charge>1.05,'long F input releases a charged strike');
   assert.equal(charged.hp<100,!reference,'charged strike uses the same visible geometry');
   assert.equal(miss.hp,100,'no remote hit');
   assert.equal(wall.hp,100,'never damages target behind intact wall');
   assert.ok(cramped.ended,'cramped attack recovers');
   if(!reference)assert.ok(wall.contacts.length&&wall.blocked,'extended rod reaches new wall and recoils');
  }
  assert.deepEqual(errors,[]);
  console.log('PASS ram staff normal mirrored reach, out-of-range, exposed wall contact, occlusion and cramped recovery');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
