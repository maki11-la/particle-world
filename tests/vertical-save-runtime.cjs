'use strict';
const assert=require('node:assert/strict');
const M=require('../expedition.js');
const {harness}=require('./harness.cjs');
const primary='particle-world-expedition-v1';
const oldHeight=132,step=M.map.width,start8=15*step;
const oldSite={room:'workshop',x:126,y:96};
function historical(width){
 const p=M.fresh(),regionCount=width/step,cell=(x,y)=>x+y*width;
 delete p.world.frontierSeed;
 for(const key of ['clock','ecology'])p.world[key].regions=p.world[key].regions.slice(0,regionCount);
 for(const r of M.map.allRooms.slice(regionCount))delete p.world.polity.owners[r.id];
 p.world.home=oldSite;
 p.world.parts=[{side:1,kind:'floor',material:'wood'}];
 p.world.storage=[{id:'warehouse',base:'charm',rarity:0,level:1,affixes:[]}];
 p.inventory=[{id:'hammer',base:'boostHammer',rarity:0,level:1,affixes:[]}];
 p.equipped.weapon='hammer';p.shards=78;p.world.materials.wood=11;
 p.world.terrain={version:1,width,height:oldHeight,
  fixed:[[cell(410,112),1,0],[cell(width-1,130),2,0]],loose:[[cell(160,103),1,3]],
  bodies:[{runs:[[cell(101,110),2,4],[cell(101,111),2,4]],feet:[cell(101,111),cell(102,111)]}],
  damage:[[cell(width-3,130),1.125]],
  bonds:[[cell(width-3,130),cell(width-2,130),.55],[cell(5,130),cell(5,131),.35]]
 };
 p.checkpoint={room:'workshop',hp:53,rooms:[{id:'hall',hp:[0,0],wall:[],drops:[]},{id:'workshop',hp:[0,0,0],wall:[],drops:[]}]};
 assert.ok(M.readSave(JSON.stringify(p)));
 return p;
}
(async()=>{
 const h=await harness();
 try{
  for(const oldWidth of [2170,4650]){
   const before=historical(oldWidth),page=await h.browser.newPage(),errors=[];
   page.on('pageerror',err=>errors.push(err.message));
   try{
    await page.addInitScript(({before,primary})=>{
     window.requestAnimationFrame=()=>0;Math.random=()=>.4;
     if(!localStorage.getItem(primary))localStorage.setItem(primary,JSON.stringify(before));
    },{before,primary});
    await page.goto(h.url+'/?scene=adventure');
    const run=code=>page.evaluate(code=>window.__test.run(code),code);
    const saved=async()=>{
     const result=await run('({saved:persistProfile(),raw:localStorage.getItem(saveKey)})');
     assert.equal(result.saved,true);
     const p=M.readSave(result.raw);assert.ok(p,'game wrote a save the reader rejects');
     assert.deepEqual(p.inventory,before.inventory);
     assert.deepEqual(p.equipped,before.equipped);
     assert.equal(p.shards,before.shards);
     return p;
    };
    const original=async()=>{
     const live=await run(`(()=>{
      const base=Expedition.allBases(profile.world).find(b=>b.home.room==='workshop'),part=intactBody(base.parts[0]);
      return {W,H,floor:Array.from(part.cells,i=>a[i]),scars:[gridBond(${oldWidth-3}+130*W,${oldWidth-2}+130*W),gridBond(5+130*W,5+131*W)],
       damage:cellDamage(${oldWidth-3}+130*W),old:[get(410,112),get(${oldWidth-1},130),get(0,131),get(160,103)],recovery:recoveryMessage};
     })()`);
     assert.deepEqual([live.W,live.H],[4960,164]);
     assert.deepEqual(live.floor,Array(10).fill(4));
     assert.deepEqual(live.scars,[.55,.35]);assert.equal(live.damage,1.125);
     assert.deepEqual(live.old,[0,0,0,3]);assert.equal(live.recovery,'');
    };
    await original();
    const migrated=await saved();
    assert.deepEqual([migrated.world.terrain.width,migrated.world.terrain.height],[4960,164]);
    assert.equal(migrated.checkpoint.hp,53);
    assert.deepEqual(migrated.world.home,oldSite);
    assert.deepEqual(migrated.world.storage,before.world.storage);

    // The setup selects exact feet for the persistence test, not a claim
    // that the player travelled there. Build commands are the production
    // actions with regular permission, grounding, inventory and collision.
    const setup=(x,y)=>run(`expEnter('frontier8');p.x=${start8}+ ${x};p.y=${y};p.on=true;vy=xrem=yrem=0;refreshExpeditionContext()`);
    await setup(95,132);
    const deep=await run(`(()=>{
     const info=homeOptions(),base=expRoomBase(),x=base+105,y=152,raw=localStorage.getItem(saveKey);
     const attempted=[placeHome(),createOutpost()],unchanged=raw===localStorage.getItem(saveKey);
     return {place:info.place,create:info.create,safe:safeHomeSite(info.site),workAllowed:info.workAllowed,clear:info.clear,
      floor:grounded(),attempted,unchanged,stone:get(x,y)};
    })()`);
    assert.deepEqual(deep,{place:false,create:false,safe:true,workAllowed:true,clear:true,floor:true,attempted:[false,false],unchanged:true,stone:2});
    await run('put(expRoomBase()+105,152,0)');
    await setup(239,66);
    const built=await run(`(()=>{
     const ok=createOutpost(),reason=buildOptions(1,'floor','wood')?.reason,placed=changePart(1,'floor','wood',false);
     return {ok,reason,placed};
    })()`);
    assert.deepEqual(built,{ok:true,reason:'',placed:true});
    const exported=await saved();
    assert.equal(exported.world.home.room,'frontier8');
    assert.deepEqual(exported.world.outposts[0].home,oldSite);
    assert.deepEqual(exported.world.outposts[0].storage,before.world.storage);
    assert.equal(exported.world.parts.length,1);
    await page.reload();
    await original();
    assert.deepEqual(await run(`[adventure.room,get(${start8}+105,152),get(${start8}+106,152),Array.from(intactBody(profile.world.parts[0]).cells,i=>a[i])]`),
     ['frontier8',0,2,Array(10).fill(4)]);
    assert.ok((await saved()).world.terrain.fixed.some(([i,n,m])=>i<=start8+105+152*4960&&i+n>start8+105+152*4960&&m===0));
    assert.deepEqual(errors,[]);
   }finally{await page.close()}
  }
  console.log('PASS vertical runtime save: both legacy widths, deep terrain mutation survives reload, safe hill build persists, original base stays, deep flag refused');
 }finally{await h.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
