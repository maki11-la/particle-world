const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
const m=require('../expedition.js');
const profile=m.fresh(),part={side:1,kind:'floor',material:'wood'};
const read=()=>m.readSave(JSON.stringify(profile));
profile.world.parts=[part];
assert.equal(read(),null);
profile.world.home={room:'frontier0',x:92,y:96};
assert.deepEqual(read(),profile);
for(const parts of [[part,part],[{...part,side:2}],[{...part,kind:'bad'}],[{...part,material:'bad'}]]){
 profile.world.parts=parts;
 assert.equal(read(),null);
}
delete profile.world.parts;
assert.deepEqual(read().world.parts,[]);
(async()=>{
 const h=await harness(),page=h.page;
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 const open=()=>page.locator('#packOpen').click();
 const button=name=>page.getByRole('button',{name,exact:true});
 try{
  await page.setViewportSize({width:390,height:844});
  await page.goto(h.url+'/?scene=adventure&terrain=classic');
  await run(`gamePaused=true;
   for(const e of enemies)defeatEnemy(e);expeditionStep();
   for(let x=65;x<125;x++){for(let y=65;y<112;y++)put(x,y,0);for(let y=112;y<H;y++)put(x,y,2,0);}rebuild();p.x=92;p.y=96;if(!placeHome())throw Error("generated test site unavailable");`);
  assert.equal(await run("changePart(1,'floor','wood',false)"),false);
  await run("profile.world.materials={wood:4,metal:4};heat.set(101+111*W,1)");
  assert.equal(await run("changePart(1,'floor','wood',false)"),false);
  await run("heat.clear()");
  await open();
  assert.equal(await button('天井を設置（木材 1）').isDisabled(),true);
  await button('床を設置（木材 1）').click();
  await button('柱を設置（木材 2）').click();
  await page.getByLabel('建材',{exact:true}).selectOption('metal');
  await button('壁を設置（金属 4）').click();
  await page.getByLabel('建材',{exact:true}).selectOption('wood');
  await button('天井を設置（木材 1）').click();
  assert.deepEqual(await run('profile.world.materials'),{wood:0,metal:0});
  assert.equal(await run("changePart(1,'floor','wood',false)"),false);
  await page.reload();
  const pieces=`profile.world.parts.map(part=>[part.kind,!!intactBody(part)])`;
  const expected=['floor','post','wall','roof'].map(k=>[k,true]);
  assert.deepEqual(await run('gamePaused=true;'+pieces),expected);
  assert.deepEqual(await run('travelHome();for(let n=0;n<55;n++)sim();'+pieces),expected);
  assert.equal(await run("changePart(1,'post','wood',true)"),true);
  assert.equal(await run("changePart(1,'post','wood',true)"),false);
  assert.equal(await run("changePart(1,'wall','metal',true)"),true);
  assert.deepEqual(await run('profile.world.materials'),{wood:2,metal:4});
  assert.equal(await run("for(let n=0;n<90;n++)sim();persistProfile();a[105+92*W]"),0);
  // Falling roof breaks the floor as well. Neither is refundable,
  // and their physical rubble persists across a reload.
  assert.deepEqual(await run(pieces),[]);
  assert.equal(await run("groups.filter(b=>b.construction).reduce((n,b)=>n+b.cells.length,0)"),20);
  assert.ok(await run("groups.filter(b=>b.construction?.kind==='floor').length>1"));
  assert.equal(await run("changePart(1,'roof','wood',true)"),false);
  await page.reload();
  assert.deepEqual(await run('gamePaused=true;'+pieces),[]);
  assert.equal(await run("travelHome();changePart(1,'floor','wood',false)"),false,'persistent rubble blocks rebuilding');
  // Explicitly clear the old bay, rather than relying on a reload to remove matter.
  assert.equal(await run("for(let y=90;y<112;y++)for(let x=101;x<111;x++)if(a[x+y*W])put(x,y,0);rebuild();changePart(1,'floor','wood',false)"),true);
  assert.deepEqual(await run("put(105,111,0);rebuild();persistProfile();profile.world.parts"),[]);
  assert.deepEqual(await run("expeditionInit();[a[105+111*W],profile.world.materials]"),[0,{wood:1,metal:4}]);
  assert.equal(await run(`for(const e of enemies)defeatEnemy(e);expeditionStep();
   p.x=92;p.y=96;for(let x=101;x<111;x++)if(a[x+111*W])put(x,111,0);rebuild();changePart(1,'floor','wood',false)`),true);
  assert.deepEqual(await run("p.x=88;[placeHome(),profile.world.parts,profile.world.materials.wood,a[105+111*W]]"),[true,[],1,0]);
  assert.deepEqual(await run("p.x=99;[placeHome(),changePart(-1,'floor','wood',false),a[87+111*W]]"),[true,true,4]);
  console.log('PASS construction: mobile placement, mixed materials, reload, support loss, refund once and damage');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
