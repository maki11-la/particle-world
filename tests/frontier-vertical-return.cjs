const assert=require('node:assert/strict');
const Expedition=require('../expedition.js');
const {harness}=require('./harness.cjs');
const saveKey='particle-world-expedition-v1';

async function check(cleared){
 const h=await harness(),{page}=h;
 const run=s=>page.evaluate(s=>window.__test.run(s),s);
 const fixture=Expedition.fresh();
 const status=(id,hp=[])=>({id,hp,wall:[],drops:[]});
 fixture.checkpoint={room:'frontier8',hp:100,archiveOpen:true,rooms:[status('frontier8')]};
 if(cleared)fixture.checkpoint.rooms.push(status('hall',[0,0]),status('workshop',[0,0,0]));
 assert.ok(Expedition.readSave(JSON.stringify(fixture)));
 try{
  await page.setViewportSize({width:390,height:844});
  await page.addInitScript(({fixture,saveKey})=>{
   Math.random=()=>.4;window.requestAnimationFrame=()=>0;
   if(!localStorage.getItem(saveKey))localStorage.setItem(saveKey,JSON.stringify(fixture));
  },{fixture,saveKey});
  await page.goto(h.url+'/?scene=adventure');
  await run('window.returnCheck=()=>({x:p.x-expRoomBase(),center:p.x+p.w/2-expRoomBase(),foot:p.y+p.h,grounded:grounded(),overlap:rectOccupied(p.x,p.y),room:adventure.room,kind:shownContext?.kind,label:shownContext?.label,clear:expAllClear(),result:battle.result,runs:profile.runs,shards:profile.shards,exit:expRoom().extract,markSolid:solidAt(expRoomBase()+expRoom().extract,104)})');
  const state=()=>run('window.returnCheck()');
  const tick=n=>run(`Array.from({length:${n}},()=>{sim();return returnCheck()})`);
  async function walkUntil(target){
   await page.keyboard.down('KeyD');
   try{for(let i=0;i<120;i++){
    const s=(await tick(3)).at(-1);
    if(s.x>=target)return s;
    assert.equal(s.overlap,false);
    assert.equal(s.result,'');
   }}finally{await page.keyboard.up('KeyD')}
   assert.fail('right walk stalled at '+JSON.stringify(await state()));
  }
  const terrace=await walkUntil(239);assert.equal(terrace.foot,82);
  const east=await walkUntil(297);
  const at=(await tick(30)).at(-1);
  assert.equal(at.exit,303);
  assert.ok(at.center>=298&&at.center<309&&at.foot===112&&at.grounded,JSON.stringify({east,at}));
  assert.equal(at.markSolid,false);
  assert.equal(at.kind,'exit');
  assert.equal(at.clear,cleared);
  assert.equal(at.label,cleared?'帰還する':'先に旅客ホール・保守工房の警備を停止');
  await page.keyboard.press('KeyE');
  const result=await state();
  assert.equal(result.result,cleared?'win':'');
  assert.equal(result.runs,at.runs+(cleared?1:0));
  assert.equal(result.shards,at.shards+(cleared?10:0));
  if(cleared)assert.match(await page.locator('#objective').textContent(),/遠征成功/);
  console.log('PASS terrace to eastern marker and optional return', {cleared,terrace:[terrace.x,terrace.foot],at:[at.center,at.foot],label:at.label,result:result.result,shards:result.shards-at.shards});
 }finally{await h.close()}
}
(async()=>{await check(false);await check(true)})().catch(e=>{console.error(e);process.exitCode=1});
