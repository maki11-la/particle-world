'use strict';
const A=require('node:assert/strict'),{harness}=require('./harness.cjs'),M=require('../expedition.js');
(async()=>{
 const h=await harness();
 try{
  const page=h.page,errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>1;Math.random=()=>.4});
  const profile=M.fresh(),id='burst-regression';
  profile.inventory=[{id,base:'powerFist',rarity:0,level:1,affixes:[]}];profile.equipped.weapon=id;profile.world.seed=10;
  profile.checkpoint={room:'frontier0',hp:100,rooms:[{id:'frontier0',hp:[32],wall:[],drops:[]}]};
  await page.goto(h.url+'/blanked-room');
  await page.evaluate(profile=>localStorage.setItem('particle-world-expedition-v2-seed-10',JSON.stringify(profile)),profile);
  await page.goto(h.url+'/?scene=adventure&terrain=classic&seed=10');
  const run=source=>page.evaluate(source=>window.__test.run(source),source);
  await run("for(let x=50;x<155;x++){for(let y=70;y<112;y++)put(x,y,0);for(let y=112;y<H;y++)put(x,y,2,0);}rebuild();p.x=76;p.y=96;p.dir=1;vy=xrem=yrem=recoil=0;const e=enemies[0];e.x=96;e.y=93;e.hp=e.max=100;e.state='recover';e.timer=200;window.hits=0;const old=hitEnemy;hitEnemy=(s,e,q)=>{const r=old(s,e,q);if(r)hits++;return r}");
  const sample=()=>run("({x:p.x,hp:enemies[0].hp,vx:enemies[0].vx,hits,prompt:document.getElementById('hitButton').hasAttribute('data-burst-prompt')})");
  A.equal(await run("effectiveTool().special"),'fist');
  await page.keyboard.press('KeyF');
  for(let i=0;i<20;i++){await run('sim()');if((await sample()).hits)break}
  const first=await sample();A.equal(first.hits,1);A.ok(first.hp<100&&first.vx>2,JSON.stringify(first));A.equal(first.prompt,false);
  await page.keyboard.press('KeyF');
  await run('for(let i=0;i<70;i++)sim()');
  const after=await sample();A.equal(after.hits,1,'no automatic distant follow-up');A.ok(Math.abs(after.x-first.x)<9,JSON.stringify({first,after}));A.equal(after.prompt,false);
  A.deepEqual(errors,[]);
  console.log('PASS Burst Arm ordinary hit, knockback and no automatic pursuit',JSON.stringify({first,after}));
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
