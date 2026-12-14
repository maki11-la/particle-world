const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');

(async()=>{
 const h=await harness(),page=h.page,errors=[];
 const run=code=>page.evaluate(source=>window.__test.run(source),code);
 const state=()=>run('JSON.stringify({materials:profile.world.materials,inventory:profile.inventory,catalog:profile.gearCatalog,equipped:profile.equipped,home:profile.world.home,checkpoint:profile.checkpoint,terrain:profile.world.terrain,x:p.x,y:p.y,dir:p.dir,raw:localStorage.getItem(saveKey)})');
 const noChange=async(source,status)=>{
  const before=await state();
  assert.equal(await run(source),status);
  assert.equal(await state(),before,'a refused option cannot change materials, gear, position or the save');
 };
 const candidate=()=>run('!!expeditionCraftCandidate(expRoom())');
 page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;Math.random=()=>.4;});
  await page.setViewportSize({width:320,height:740});
  await page.goto(h.url+'/?scene=adventure');
  await run(`
   window.clearCraftRoom=()=>{for(const e of enemies)defeatEnemy(e);expeditionStep();};
   window.standAtCraft=(local=113,y=96,dir=1)=>{
    p.x=expRoomBase()+local;p.y=y;p.dir=dir;vy=xrem=yrem=0;
   };
   window.selectCraft=(id,target=window.craftTarget)=>fieldCraftServiceOffer(target)?.options.find(o=>o.id===id);
   clearCraftRoom();expEnter('lab');clearCraftRoom();standAtCraft(184);`);
  assert.equal(await run("groups.some(b=>b.fixture?.id==='lab.instrument')"),true);
  assert.equal(await candidate(),false,'a laboratory instrument bench is scenery, not player crafting authority');

  await run("expEnter('workshop');clearCraftRoom();standAtCraft(95)");
  assert.equal(await run('placeHome()'),true);
  await run('profile.world.materials={wood:40,metal:40};standAtCraft(172,96,-1)');
  assert.equal(await run("groups.some(b=>b.fixture?.id==='workshop.bench')"),true);
  assert.equal(await candidate(),false,'owning the flag does not convert a scenery bench into a player workstation');
  await run('standAtCraft(95)');
  assert.equal(await run("changePart(1,'workbench','wood',false,20)"),true,'use the existing physical construction rules');
  assert.equal(await run('workshopReady()'),true,'legacy crafting at the flag still works');
  await run('standAtCraft();profile.world.materials={wood:10,metal:10};persistProfile()');

  const beforePreview=await state();
  const quoteSummary=await run(`(()=>{
   window.craftTarget=expeditionCraftCandidate(expRoom());
   const field=fieldCraftServiceOffer(craftTarget),normal=selectCraft('craft:blade'),local=selectCraft('regional:blade');
   return {hint:craftTarget.label,kind:craftTarget.kind,service:craftTarget.service,room:craftTarget.room,title:field.title,
    normal:normal.token.cost,local:local.token.cost,localText:local.detail,
    regionalCoat:!!selectCraft('regional:coat'),
    unique:field.options.some(o=>Expedition.defs[o.token.base].unique),
    flag:workshopReady(),standing:grounded()};
  })()`);
  assert.deepEqual(quoteSummary,{hint:'作業台で製作',title:'作業台で製作',kind:'fieldService',service:'craft',room:'workshop',
   normal:{wood:1,metal:3},local:{wood:1,metal:2},localText:'木材 1 / 金属 2 ／ 設備の精密加工',regionalCoat:false,unique:false,flag:false,standing:true});
  assert.equal(await state(),beforePreview,'finding a workstation and quoting recipes is a read-only operation');
  await noChange("String(craftGear('blade'))",'false');

  await run("window.bladeQuote=selectCraft('regional:blade').token");
  const send="applyFieldCraftService(craftTarget,'regional:blade',bladeQuote).status";
  await run('p.dir=-1');
  await noChange(send,'target');await run('standAtCraft()');
  await page.keyboard.press('KeyF');
  await noChange(send,'target');
  await run('cancelPlayerAttack();cool=0;standAtCraft(103)');
  await noChange(send,'target');
  await run(`standAtCraft(113,86);
   for(let x=p.x;x<p.x+p.w;x++)put(x,102,2,0);`);
  assert.equal(await run('grounded()'),true,'wrong-height case has actual support');
  await noChange(send,'target');
  await run(`for(let x=p.x;x<p.x+p.w;x++)put(x,102,0);standAtCraft();
   for(let y=101;y<111;y++)put(expRoomBase()+122,y,2,0);`);
  await noChange(send,'target');
  await run('for(let y=101;y<111;y++)put(expRoomBase()+122,y,0);profile.world.homeOwner="security"');
  await noChange(send,'target');
  await run('profile.world.homeOwner="player";profile.world.polity.relation=-25');
  assert.equal(await run("visitorLaw('workshop','work')"),false);
  await noChange(send,'target');
  await run("profile.world.polity.relation=24;adventure.states.get('workshop').cleared=false");
  await noChange(send,'target');
  await run(`adventure.states.get('workshop').cleared=true;
   const site=partSite(craftTarget.part),foot=site.cells.find(i=>Math.floor(i/W)===site.y+site.h-1);
   window.deckSupport=foot+W;put(deckSupport%W,Math.floor(deckSupport/W),0);`);
  assert.equal(await run('!!intactBody(craftTarget.part)'),true);
  await noChange(send,'target');
  await run('put(deckSupport%W,Math.floor(deckSupport/W),2,0);profile.world.materials.metal=0');
  await noChange(send,'materials');
  await run('profile.world.materials.metal=9');
  await noChange(send,'stale');
  await run(`profile.world.materials.metal=10;window.smallInventory=profile.inventory;
   profile.inventory=Array.from({length:Expedition.inventoryLimit},(_,i)=>({id:'craft-full-'+i,base:'charm',rarity:0,level:1,affixes:[]}));`);
  await noChange(send,'capacity');
  await run('profile.inventory=smallInventory;gamePaused=true');
  assert.equal(await run('fieldCraftOffer(craftTarget)'),null,'legacy pause is not itself crafting authority');
  assert.equal(await run('!!fieldCraftServiceOffer(craftTarget)'),true,'the active service can quote while holding its own pause');
  await noChange("applyFieldCraftService(craftTarget,'craft:blade',bladeQuote).status",'stale');
  await noChange("applyFieldCraftService(craftTarget,'regional:blade',{...bladeQuote,cost:{wood:1,metal:1}}).status",'stale');

  await run(`window.originalCraftWrite=Storage.prototype.setItem;window.craftWrites=[];
   window.forceCraftFailure=true;
   Storage.prototype.setItem=function(key,value){
    if(key===saveKey){
     const next=Expedition.readSave(value);
     craftWrites.push({diskRoom:next?.checkpoint?.room,owns:next?.gearCatalog.includes('blade'),
      beforeOwns:profile.gearCatalog.includes('blade'),beforeStock:profile.world.materials.metal,
      afterStock:next?.world.materials.metal});
     if(forceCraftFailure)throw new DOMException('quota fixture','QuotaExceededError');
    }
    return originalCraftWrite.call(this,key,value);
   };`);
  await noChange(send,'save_failed');
  assert.deepEqual(await run('craftWrites'),[{diskRoom:'workshop',owns:true,beforeOwns:false,beforeStock:10,afterStock:8}]);
  const local=await run("forceCraftFailure=false;applyFieldCraftService(craftTarget,'regional:blade',bladeQuote)");
  assert.equal(local.status,'ok');
  assert.equal(local.item.base,'blade');
  assert.equal(local.item.rarity,0);
  assert.deepEqual(await run('[profile.world.materials,p.x-expRoomBase(),p.y,profile.world.home.x,workshopReady(),profile.equipped.weapon]'),
   [{wood:9,metal:8},113,96,95,false,null],'save-first commit has no teleport or auto-equip');
  assert.deepEqual(await run('craftWrites'),Array.from({length:2},()=>({diskRoom:'workshop',owns:true,beforeOwns:false,beforeStock:10,afterStock:8})));
  await noChange(send,'stale');
  await run('Storage.prototype.setItem=originalCraftWrite;gamePaused=false');
  const normal=await run("applyFieldCraftService(craftTarget,'craft:charm',selectCraft('craft:charm').token)");
  assert.equal(normal.status,'ok');
  assert.equal(normal.item.base,'charm');
  assert.notEqual(normal.item.id,local.item.id);
  assert.deepEqual(await run('profile.world.materials'),{wood:8,metal:6});

  await page.reload();
  assert.deepEqual(await run(`({
   room:adventure.room,home:profile.world.home.x,stock:profile.world.materials,
   items:profile.inventory.map(i=>i.id).sort(),catalog:profile.gearCatalog.slice().sort()
  })`),{room:'workshop',home:95,stock:{wood:8,metal:6},items:[local.item.id,normal.item.id].sort(),catalog:['blade','charm']});
  await run(`
   window.reachCraft=(x,dir=1)=>{p.x=expRoomBase()+x;p.y=96;p.dir=dir;vy=xrem=yrem=0;};
   reachCraft(113);window.craftTarget=expeditionCraftCandidate(expRoom());
   window.bladeQuote=fieldCraftServiceOffer(craftTarget).options.find(o=>o.id==='regional:blade').token;
   expEnter('hall');`);
  await noChange(send,'target');
  assert.equal(await run('reachCraft(95);createOutpost()'),true,'keep the intact workshop as an owned inactive outpost');
  await run("expEnter('workshop');reachCraft(113)");
  assert.equal(await run("profile.world.outposts.some(b=>b.home.room==='workshop'&&Expedition.ownedBase(b)&&b.parts.some(p=>!!intactBody(p)))"),true);
  assert.equal(await candidate(),false,'crafting does not activate a different flag or extend permissions to an inactive outpost');
  await noChange(send,'target');

  assert.equal(await run("expEnter('hall');visitOutpost('workshop')"),true,'only the existing explicit base change reactivates that bench');
  assert.equal(await run('reachCraft(113);!!expeditionCraftCandidate(expRoom())'),true);
  await run(`
   window.craftTarget=expeditionCraftCandidate(expRoom());
   window.bladeQuote=fieldCraftServiceOffer(craftTarget).options.find(o=>o.id==='regional:blade').token;
   const site=partSite(craftTarget.part),i=site.cells[0];
   put(i%W,Math.floor(i/W),0);rebuild();`);
  await noChange(send,'target');
  assert.equal(await candidate(),false,'a damaged placed workbench is unavailable before the next frame');
  await run(`for(const i of partSite(craftTarget.part).cells)put(i%W,Math.floor(i/W),0);
   rebuild();checkConstruction();reachCraft(95);`);
  assert.equal(await run("changePart(1,'workbench','wood',false,20)"),true);
  assert.equal(await run(`reachCraft(113);const current=expeditionCraftCandidate(expRoom());
   current.key===craftTarget.key&&current.part!==craftTarget.part`),true);
  await noChange(send,'target');

  assert.deepEqual(errors,[]);
  console.log('PASS FIELD-004 craft provider: owned physical bench, live intent and law, active flag, regional quote, save-first failure/retry and reload');
 }finally{await h.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
