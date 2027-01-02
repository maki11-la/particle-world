'use strict';
const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 try{
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;Math.random=()=>.4;});
  async function trial(stream,wall=false){
   await page.goto(h.url);await page.evaluate(()=>localStorage.clear());
   await page.goto(h.url+'/?scene=adventure&seed=456&terrain=breach');
   await page.waitForFunction(()=>window.__test?.run('!!adventure'));
   const setup=await run(`(()=>{
    if(${stream}&&!adventure.stream)streamStart(2200,30);
    if(!${stream}&&adventure.stream)streamReturn(adventure.stream,80,70);
    profile.inventory.push({id:'flame-test',base:'flamethrower',rarity:0,level:1,affixes:[]});Expedition.equip(profile,'flame-test');applyEquipment(false);
    if(adventure.stream)adventure.stream.ecoSites=[];
    enemies=[];p.x=Math.floor(W/2)-50;p.y=50;p.dir=1;vy=xrem=yrem=0;
    const k=enemyKinds.scout,ex=p.x+29,ey=p.y+p.h-k.h,fy=p.y+p.h;
    for(let x=p.x-14;x<p.x+80;x++)for(let y=p.y-18;y<fy+4;y++)put(x,y,y>=fy?2:0,0);
    if(${wall})for(let x=p.x+19;x<p.x+24;x++)for(let y=p.y-18;y<fy;y++)put(x,y,2,0);
    rebuild();
    let e;
    if(adventure.stream){
     const s=adventure.stream,id='-2400,200',site={id,x:-2400,f:200,kind:'water'};
     const rec=ecoState(site);Object.assign(rec,{x:s.x+ex,y:s.y+ey,hp:15,enemyKind:'scout'});
     ecoEnemy(site,rec);e=enemies.find(q=>q.ecoId===id);
    }else {
     e={...k,id:++enemySeq,kind:'scout',regionId:adventure.room,owner:'security',hp:15,max:k.hp,x:ex,y:ey,vx:0,vy:0,remX:0,remY:0,state:'stun',dir:-1,timer:0,stun:200,flash:0,death:0};enemies.push(e);
    }
    if(!e)throw Error('actor fixture spawn blocked');
    e.state='stun';e.stun=200;setFlameAngle(0);window.flameFixture=e;
    return {hp:e.hp,grounded:grounded(),tool:effectiveTool().special,stream:!!adventure.stream,xy:[p.x,p.y,e.x,e.y],muzzle:posePoint({dir:p.dir},effectiveTool().muzzle,flamePose(),grip())};
   })()`);
   await page.keyboard.down('f');
   let hit;
   try{hit=await run(`(()=>{let maxHeat=0,ignited=false,packets=0;for(let i=0;i<42;i++){sim();const e=window.flameFixture;maxHeat=Math.max(maxHeat,e.flameHeat||0);ignited||=e.burnUntil>tick;packets=Math.max(packets,adventure.flamePackets?.length||0)}let e=window.flameFixture;return {hp:e.hp,maxHeat,ignited,packets,held:adventure.flameF,cleared:battle.cleared,loot:adventure.drops.length,x:e.x,y:e.y,tick}})()`);}
   finally{await page.keyboard.up('f')}
   console.log({stream,wall,setup,hit});
   assert.equal(setup.tool,'flame');assert.ok(setup.grounded);assert.ok(hit.held);
   if(wall){assert.equal(hit.hp,setup.hp);assert.equal(hit.maxHeat,0);assert.equal(hit.ignited,false);}
   else {assert.ok(hit.ignited,'native flame packets must ignite direct target');assert.equal(hit.hp,0,'native flame contact must reduce NPC HP to zero');assert.equal(hit.cleared,1);assert.equal(hit.loot,1);}
   return hit;
  }
  await trial(false);
  await trial(true);
  await trial(true,true);
  assert.deepEqual(errors,[]);console.log('PASS expedition and continuous world native flame contact/occlusion');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exit(1)});
