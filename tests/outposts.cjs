const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
const M=require('../expedition.js');
const s=M.fresh(),gear={id:'base-gear',base:'coat',level:1,rarity:0,affixes:[]};
s.world.home={room:'frontier0',x:92,y:96};s.world.storage=[gear];
s.world.outposts=[{home:{room:'frontier1',x:400,y:96},homeOwner:'player',storage:[],parts:[]}];
assert.deepEqual(M.readSave(JSON.stringify(s)),s);
s.world.outposts[0].storage=[gear];assert.equal(M.readSave(JSON.stringify(s)),null);s.world.outposts[0].storage=[];
s.world.outposts[0].home.room='hall';assert.equal(M.readSave(JSON.stringify(s)),null);s.world.outposts[0].home.room='workshop';
s.world.homeOwner='security';assert.equal(M.transfer(s,gear.id,false),false);s.world.homeOwner='player';
(async()=>{const h=await harness(),page=h.page,errors=[];page.on('pageerror',e=>errors.push(e.message));const run=code=>page.evaluate(code=>window.__test.run(code),code);
try{
 await page.setViewportSize({width:390,height:844});await page.goto(h.url+'/?scene=adventure');
 await run("gamePaused=true;window.clearRoom=()=>{for(const e of enemies)defeatEnemy(e);expeditionStep()};clearRoom();p.x=92;p.y=96;if(!placeHome())throw Error('home');profile.world.materials={wood:20,metal:80};profile.inventory.push("+JSON.stringify(gear)+");if(!Expedition.transfer(profile,'base-gear',true))throw Error('storage')");
 for(const [kind,offset] of [['generator',0],['cable',18],['turret',23]]){
  const o=await run("buildOptions(-1,"+JSON.stringify(kind)+",'metal',"+offset+")");
  assert.ok(o&&!o.reason,kind+': '+o?.reason);
  assert.ok(await run("changePart(-1,"+JSON.stringify(kind)+",'metal',false,"+offset+")"));
 }
 assert.equal(await run("utilityStatus(-1,'turret').connected"),true);
 // A new expedition restores the base before enemies spawn. A real
 // security actor killed by its turret produces exactly one reward.
 assert.deepEqual(await run("(()=>{expeditionInit();gamePaused=true;let e=enemies[0];e.x=34;e.y=97;e.hp=9;let before=battle.cleared,drops=adventure.drops.length;let n=utilityNetwork(true).find(n=>n.part.kind==='turret');fireHomeDefense(n);fireHomeDefense(n);return [e.hp,battle.cleared-before,adventure.drops.length-drops]})()"),[0,1,1]);
 await run("clearRoom();expEnter('workshop');clearRoom();p.x=400;p.y=96");
 await page.locator('#packOpen').click();await page.getByRole('button',{name:'別のアジトを設置',exact:true}).click();
 assert.deepEqual(await run("[profile.world.home.room,profile.world.parts.length,profile.world.storage.length,profile.world.outposts[0].parts.length,profile.world.outposts[0].storage[0].id]"),['workshop',0,0,3,'base-gear']);
 assert.equal(await run("createOutpost()"),false);
 await page.reload();
 assert.deepEqual(await run("gamePaused=true;[profile.world.home.room,profile.world.outposts.length,profile.world.outposts[0].parts.every(p=>!!intactBody(p))]"),['workshop',1,true]);
 await run("expEnter('hall');p.x=92;p.y=96;window.turret=()=>utilityNetwork(true).find(n=>n.part.kind==='turret');window.target={id:987654,x:34,y:97,w:7,h:15,hp:50,max:50,owner:'player',vx:0,vy:0,dir:1,state:'approach'};enemies.push(target)");
 assert.equal(await run("fireHomeDefense(turret());target.hp"),50,'friendly target not attacked');
 assert.equal(await run("target.owner='security';fireHomeDefense(turret());target.hp"),41,'archived base defends itself');
 assert.equal(await run("fireHomeDefense(turret());target.hp"),41,'cooldown');
 await run("tick+=48;for(let y=90;y<112;y++)put(49,y,6,0)");
 assert.equal(await run("fireHomeDefense(turret());target.hp"),41,'wall blocks shot');
 await run("for(let y=90;y<112;y++)put(49,y,0);let b=intactBody(profile.world.outposts[0].parts.find(p=>p.kind==='cable'));let i=b.cells[0];put(i%W,Math.floor(i/W),0);rebuild();checkConstruction()");
 assert.equal(await run("fireHomeDefense(turret());target.hp"),41,'no power no shot');
 await run("enemies=enemies.filter(e=>e!==target);adventure.states.get('hall').enemies=enemies");
 assert.equal(await run("profile.world.outposts[0].homeOwner='security';visitOutpost('hall')"),false);
 assert.equal(await run("placeHome()"),false,'cannot claim occupied room');
 await run("profile.world.outposts[0].homeOwner='player'");
 assert.equal(await run("visitOutpost('hall')"),true);
 assert.deepEqual(await run("[profile.world.home.room,profile.world.storage[0].id,profile.world.outposts[0].home.room,utilityStatus(-1,'cable').damaged]"),['hall','base-gear','workshop',true]);
 assert.ok(await run("repairUtility(-1,'cable')"));
 assert.equal(await run("utilityStatus(-1,'turret').connected"),true);
 await run("p.x=95;p.y=96");
 assert.ok(await run("placeHome()"));
 assert.deepEqual(await run("[profile.world.home.room,profile.world.parts.length,profile.world.storage[0].id,profile.world.outposts[0].home.room]"),['hall',0,'base-gear','workshop']);
 assert.deepEqual(errors,[]);
 console.log('PASS HOME-005: multiple bases, independent storage, saved physical parts, owner restrictions, powered defense, friendly protection, wall and power checks, relocation');
}finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
