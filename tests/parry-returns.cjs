'use strict';
const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
const {weaponVariants}=require('../expedition.js');

(async()=>{
 const h=await harness(),errors=[];
 const page=await h.browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>1});
  await page.goto(h.url+'/?scene=adventure');
  const results={};
  for(const base of ['blade',...weaponVariants.map(w=>w.key)]){
   // Standard equip path plus a single, imminent, high-HP opponent.
   const label=await run(`(()=>{
    expeditionInit();profile.inventory=[{id:'return-test',base:'${base}',level:1,rarity:0,affixes:[]}];
    profile.equipped.weapon='return-test';applyEquipment();
    p.x=73;p.y=96;p.dir=1;playerInv=playerStun=0;
    const e=enemies[0];enemies=[e];
    Object.assign(e,{x:84,y:112-e.h,hp:200,max:200,state:'wind',timer:2,attackDir:-1,dir:-1,vx:0,vy:0,remX:0,remY:0});
    refreshExpeditionContext();return shownContext.kind;
   })()`);
   assert.equal(label,'defense');
   if(base==='gravityGun')await page.locator('#journeyAction').tap();
   else await page.keyboard.press('e');
   const result=await run(`(()=>{
    const e=enemies[0],hp=battle.hp,x=e.x,y=e.y,px=p.x;
    const step=n=>{for(let i=0;i<n;i++){tick++;combatStep();drawFighter();}};
    step(2);
    const protectedHP=battle.hp===hp,delay=adventure.parryReady-tick,hit=e.hp<200&&counterActive();
    const ground=e.impactWall,follow=adventure.burstFollow?.enemy===e&&adventure.burstFollow.waiting;
    step(2);const contact=displayedPose().pose;
    step(4);const recoil=displayedPose().pose;
    const dx=e.x-x,dy=e.y-y;
    step(8);
    return {hit,protectedHP,delay,ground,follow:!!follow,dx,dy,still:p.x===px,
      reset:!counterActive()&&canExpeditionParry(),pose:[contact.angle,recoil.angle,recoil.lean],
      projectiles:gameRockets.length+pendingRocketContacts.length};
   })()`);
   assert.ok(result.hit&&result.protectedHP&&result.delay===14&&result.reset&&result.still,base+JSON.stringify(result));
   assert.equal(result.projectiles,0);
   assert.equal(result.follow,base==='powerFist');
   if(base==='powerFist'){
    await page.keyboard.press('f');
    assert.ok(await run('activeSwing && adventure.burstFollow && !adventure.burstFollow.waiting'),'the next attack opts into pursuit');
   }
   results[base]=result;
  }
  const returns=Object.values(results);
  assert.equal(new Set(returns.map(r=>r.pose.join(','))).size,returns.length,'different contact and follow-through poses');
  assert.ok(results.boostHammer.ground,'actual floor collision');
  assert.ok(results.harpoon.dx<0,'draw back to close range');
  assert.ok(results.gravityGun.dy<results.chainBlade.dy&&results.chainBlade.dy<results.blade.dy,'lift versus rising slash');
  assert.ok(results.shotgun.dx>results.blade.dx&&results.shotgun.dy>results.blade.dy,'low, horizontal push');
  // Same hammer return, mirrored with a broken floor: no canned slam hit.
  await run(`(()=>{
   expeditionInit();profile.inventory=[{id:'floor-test',base:'boostHammer',level:1,rarity:0,affixes:[]}];
   profile.equipped.weapon='floor-test';applyEquipment();
   p.x=95;p.y=96;p.dir=-1;playerInv=playerStun=0;
   for(let x=62;x<94;x++)for(let y=112;y<128;y++)put(x,y,0);
   const e=enemies[0];enemies=[e];
   Object.assign(e,{x:84,y:112-e.h,hp:200,max:200,state:'wind',timer:1,attackDir:1,dir:1,vx:0,vy:0,remX:0,remY:0});
   refreshExpeditionContext();
  })()`);
  await page.locator('#journeyAction').tap();
  const pit=await run(`(()=>{
   tick++;combatStep();const e=enemies[0];p.dir=1;
   const pose=displayedPose();
   return [counterActive(),e.x<84,e.y+e.h>112,!e.impactWall,pose.dir===-1,pose.o.x<p.x];
  })()`);
  assert.ok(pit.every(Boolean),'mirror, slip into the hole and keep the same guard side: '+pit);
  assert.deepEqual(errors,[]);
  console.log('PASS: E/touch automatic returns, distinct recoil, floor contact, lift, pull and optional chase',Object.fromEntries(Object.entries(results).map(([key,r])=>[key,[r.dx,r.dy]])));
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
