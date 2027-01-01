'use strict';
const A=require('node:assert/strict');
const {harness}=require('./harness.cjs');
const M=require('../expedition.js');
const key='particle-world-expedition-v2-seed-10';
function seed(weapon,enemy=false){
 const s=M.fresh(),id='audit-'+weapon;
 s.inventory=[{id,base:weapon,rarity:0,level:1,affixes:[]}];s.equipped.weapon=id;
 s.world.seed=10;s.checkpoint={room:'frontier0',hp:100,rooms:[{id:'frontier0',hp:enemy?[32]:[0],drops:[],wall:[]}]};
 A.ok(M.readSave(JSON.stringify(s)));return s;
}
(async()=>{
 const h=await harness(),page=h.page,out={},errors=[];page.on('pageerror',e=>errors.push(e.message));
 const js=code=>page.evaluate(c=>window.__test.run(c),code);
 const press=code=>page.keyboard.press(code);
 const step=n=>js(`Array.from({length:${n}},()=>{sim();return observeWeapon()})`);
 const find=(rows,fn)=>rows.find(fn);
 const obs=()=>js('observeWeapon()');
 async function set(weapon,{test='none',air=false,dir=1,enemy=false}={}){
  await page.goto(h.url+'/__stock_fixture__');
  await page.evaluate(([k,v])=>{localStorage.clear();localStorage.setItem(k,JSON.stringify(v));},[key,seed(weapon,enemy)]);
  await page.goto(h.url+'/?scene=adventure&terrain=classic&seed=10');
  return js(`(()=>{
   for(let x=21;x<=282;x++){for(let y=64;y<112;y++)if(a[x+y*W])put(x,y,0);for(let y=112;y<H;y++)put(x,y,2,0);}
   p.x=112;p.y=${air?79:96};p.dir=${dir};vy=xrem=yrem=recoil=0;cam=40;snapExpeditionView();
   const mode=${JSON.stringify(test)},sign=p.dir,tx=n=>p.x+n*sign;
   const id=groups.reduce((n,b)=>Math.max(n,b.id),0)+1;
   let watch=-1;
   function column(x,y0,y1,m,id){for(let i=0;i<4;i++)for(let j=y0;j<y1;j++)put(x+i,j,m,id);}
   if(mode==='fixed')column(tx(48),77,112,6,0);
   if(mode==='floatingFixed')column(tx(48),77,108,6,0);
   if(mode==='moveAnchor')column(tx(45),88,112,6,id);
   if(mode==='grab')column(tx(31),101,111,6,id);
   if(mode==='flame')column(tx(28),91,112,4,0);
   if(mode==='shot')column(tx(51),70,112,6,0);
   rebuild();
   if(mode==='moveAnchor'||mode==='grab'||mode==='floatingFixed')watch=owner[tx(mode==='grab'?31:mode==='floatingFixed'?48:45)+(mode==='grab'?104:100)*W];
   if(${enemy}){const e=enemies[0];e.x=140;e.y=112-e.h;e.dir=-1;e.hp=e.max=140;e.state='recover';e.timer=9999;}
   window.trace={swing:[],dispatch:[],hit:[]};
   const oldSwing=swing,oldDispatch=dispatchProjectile,oldImpact=projectileImpact;
   swing=function(charge){const before=activeSwing;const r=oldSwing(charge);if(activeSwing&&activeSwing!==before)trace.swing.push({tick,charge:activeSwing.charge,kind:activeSwing.v?.kind,profile:activeSwing.profile});return r;};
   dispatchProjectile=function(spec,o,t,dx,dy){trace.dispatch.push({tick,name:spec.name??'blade',impact:spec.impact,dx,dy});return oldDispatch(spec,o,t,dx,dy);};
   projectileImpact=function(spec,x,y,dx,dy,e){trace.hit.push({tick,x,y,impact:spec.impact,actor:e?.spawnId??null});return oldImpact(spec,x,y,dx,dy,e);};
   window.observeWeapon=()=>{
    const t=adventure.tether,held=adventure.grab,b=watch>0?groups.find(q=>q.id===watch):null,enemy=enemies.find(e=>e.hp>0);
    const watchY=[108,109,110,111].map(y=>a[tx(48)+y*W]);
    return {tick,x:p.x,y:p.y,dir:p.dir,ground:grounded(),recoil:Number(recoil.toFixed(3)),
     swing:!!activeSwing,directedBoost:!!activeSwing?.directedBoost,boost:!!activeSwing?.boost,
     sword:activeSwing?.chainSword?{phase:activeSwing.chainSword.phase,spread:activeSwing.chainSword.frame.spread,
      parts:activeSwing.chainSword.frame.parts.length}:null,
     target:t?{x:t.x,y:t.y,fixed:t.fixed,bodyId:t.bodyId,enemy:t.enemy?.spawnId??null}:null,
     held:held?(held.bodyId||held.enemy?.spawnId):null,thrown:adventure.thrown?.bodyId??null,
     body:b?{id:b.id,x:bodyCenter(b).x,y:bodyCenter(b).y,vx:b.rigid?.vx??b.vx,vy:b.rigid?.vy??b.vy}:null,
     enemy:enemy?{x:enemy.x,hp:enemy.hp,vx:enemy.vx}:null,
     packets:adventure.flamePackets?.length??0,burn:burning.size,hot:heat.size,water:flameAir.size,watchY};
   };
   return observeWeapon();
  })()`);
 }
 try{
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>1;Math.random=()=>.4});
  const boost={};
  for(const [name,opts,input] of [
   ['G_ground',{},'KeyG'],['G_air',{air:true},'KeyG'],['G_left_air',{air:true,dir:-1},'KeyG'],['F_air',{air:true},'KeyF']
  ]){
   const base=await set('boostHammer',opts);
   await press(input);const begins=await obs(),steps=await step(9),last=steps.at(-1);
   A.ok(begins.swing&&begins.directedBoost,name+' starts the current aimed hammer swing');
   boost[name]={grounded:base.ground,initial:begins.recoil,dx:last.x-base.x,groundAtFirst:steps[0].ground,boost:begins.boost};
   if(opts.air)A.ok(steps.every(r=>r.recoil===0)&&last.x===base.x,name+' cannot propel the player without contact');
  }
  // The old G-key free impulse was replaced by contact-dependent recoil.
  // tests/boost-hammer-aim.cjs verifies actual swept contact and bounded reaction.
  A.deepEqual(Object.values(boost).map(x=>x.initial),[0,0,0,0]);
  A.deepEqual(Object.values(boost).map(x=>x.boost),[true,true,true,false]);
  A.deepEqual(Object.values(boost).map(x=>x.groundAtFirst),[true,false,false,false]);
  out.boost=boost;

  const g0=await set('gravityGun',{test:'grab'});A.ok(g0.body);
  await press('KeyG');const held=await obs();A.equal(held.held,g0.body.id);
  const carried=(await step(24)).at(-1);
  console.log('gravity probe',JSON.stringify({from:g0.body,carried:carried.body,held:carried.held}));
  A.ok(carried.body.x<g0.body.x-5);
  await press('KeyG');const threw=await obs();A.equal(threw.thrown,g0.body.id);A.equal(threw.held,null);
  A.ok(threw.body.vx>4);
  const after=(await step(16)).at(-1);
  console.log('gravity release probe',JSON.stringify({threw:threw.body,after:after.body}));
  A.ok(after.body.x>carried.body.x+5);A.equal(after.x,g0.x);
  out.gravity={self:after.x-g0.x,bodyX:[g0.body.x,carried.body.x,after.body.x],throwVx:threw.body.vx};
  for(const mode of ['fixed']){
   const plain=await set('harpoon',{test:mode});
   await press('KeyG');await step(23);const locked=await obs();
   A.ok(locked.target?.fixed);
   const anchored=await js('Array.from({length:4},(_,i)=>a[160+(108+i)*W])');
   A.deepEqual(anchored,[6,6,6,6]);
   await page.keyboard.down('KeyA');await step(1);await page.keyboard.up('KeyA');
   const flipped=await obs();A.equal(flipped.dir,-1);
   await press('KeyG');const start=await obs(),moved=(await step(9)).at(-1);
   A.ok(start.recoil>5&&moved.x>flipped.x+13&&moved.dir===-1&&moved.target===null);
   (out.anchor??={})[mode]={target:locked.target,groundBelow:anchored,launchDx:locked.x-plain.x,pullDx:moved.x-flipped.x,facing:moved.dir};
  }
  const detached=await set('harpoon',{test:'floatingFixed'});
  await press('KeyG');await step(23);const free=await obs();
  A.ok(free.target&&!free.target.fixed&&free.target.bodyId);
  await press('KeyG');const looseReel=await obs();
  A.equal(looseReel.recoil,0);
  out.anchor.detached={mode:free.target,body:free.body,selfPullRecoil:looseReel.recoil};
  const h0=await set('harpoon',{test:'moveAnchor'});
  await press('KeyG');await step(23);const latch=await obs();
  A.ok(latch.target&&!latch.target.fixed&&latch.target.bodyId===h0.body.id);
  await press('KeyG');const reeled=await obs();A.ok(reeled.body.vx<-3&&reeled.recoil===0);
  const reeledEnd=(await step(8)).at(-1);
  A.ok(reeledEnd.body.x<latch.body.x-8);A.equal(reeledEnd.x,latch.x);
  out.anchor.movable={self:reeledEnd.x-latch.x,bodyX:[latch.body.x,reeledEnd.body.x],pullVx:reeled.body.vx};
  await set('harpoon',{test:'fixed'});
  await press('KeyG');await step(23);A.ok((await obs()).target?.fixed);
  await js('let t=adventure.tether;put(t.x,t.y,0)');await step(1);
  A.equal((await obs()).target,null);
  out.anchor.contactRemovedClears=true;

  const fire={};
  for(const w of ['blade','shotgun','powerFist']){
   const start=await set(w,{test:'shot'});
   await press('KeyF');const close=await obs();A.ok(close.swing);await step(35);
   const startShot=await obs();await press('KeyG');
   const frames=await step(22),tr=await js('trace');
   A.ok(tr.hit.length&&tr.dispatch.length);
   fire[w]={melee:tr.swing[0],shotTypes:tr.dispatch.map(v=>v.impact),shotHits:tr.hit.map(r=>[r.x,r.y]),
    recoil:Math.min(...frames.map(r=>r.recoil)),shotDx:frames.at(-1).x-startShot.x};
  }
  A.deepEqual(fire.blade.shotTypes,['bullet']);A.deepEqual(fire.shotgun.shotTypes,Array(5).fill('bullet'));A.deepEqual(fire.powerFist.shotTypes,['burst']);
  A.ok(fire.shotgun.shotDx<fire.blade.shotDx&&fire.powerFist.shotDx<fire.shotgun.shotDx);
  out.firearms=fire;
  const arm=await set('powerFist',{enemy:true});
  await press('KeyG');const flight=await step(22);
  const clipped=find(flight,r=>r.enemy.hp<arm.enemy.hp&&r.enemy.vx>2);
  A.ok(clipped,'burst projectile still damages and launches the enemy: '+JSON.stringify({enemy:flight.map(r=>r.enemy),trace:await js('trace')}));
  out.armImpact={knockX:clipped.enemy.vx};

  const chain={};
  for(const key of ['KeyF','KeyG']){
   await set('chainBlade');await press(key);const hinged=await step(55);
   A.equal((await js('trace.swing')).length,0,key+' routes directly to the linked sword, not ordinary straight swings');
   A.ok(hinged.some(x=>x.sword?.parts===5&&x.sword.spread>.65)&&!hinged.at(-1).sword);
   chain[key]=[...new Set(hinged.flatMap(x=>x.sword?.phase??[]))];
  }
  A.deepEqual(chain.KeyF,chain.KeyG,'G is a compatible alias of the ordinary linked strike');
  out.chain=chain;

  const flame={};
  for(const source of ['KeyF','KeyG']){
   await set('flamethrower',{test:'flame'});await page.keyboard.down(source);
   const keys=await step(55);await page.keyboard.up(source);
   A.ok(keys.some(x=>x.burn>0));A.ok(keys.every(x=>!x.swing));
   A.deepEqual(await js('trace.swing'),[]);
   flame[source]={ignitesAt:keys.find(x=>x.burn>0).tick,peakHeat:Math.max(...keys.map(x=>x.hot)),
    peakGas:Math.max(...keys.map(x=>x.water))};
  }
  A.deepEqual(flame.KeyF,flame.KeyG);out.flame=flame;
  A.deepEqual(errors,[]);
  console.log(JSON.stringify(out,null,2));console.log('PASS real stock inputs for all eight equipment weapons.');
 }finally{await h.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
