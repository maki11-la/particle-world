const A=require('node:assert/strict');
const {harness}=require('./harness.cjs');
const M=require('../expedition.js');

const saveKey='particle-world-expedition-v1';
const guard=(room,faction,stance)=>({kind:'reaction',actor:'guard:'+room,faction,stance,at:42});
function fixture({full=false,reverse=false,live=false,fresh=false,active='hall'}={}){
 const s=M.fresh(),w=s.world,p=w.polity;
 p.affiliation='station';p.relation=-30;
 if(full){
  for(let i=1;i<=32;i++){
   M.advanceClock(w.clock,'hall',1);
   p.reputation.station=i%2?0:-30;
   M.observeFactionReaction(w,'guard:hall','station');
  }
  M.advanceClock(w.clock,'hall',10);
 }else{
  M.advanceClock(w.clock,'hall',2);M.observeFactionReaction(w,'guard:hall','station');
  M.advanceClock(w.clock,'hall',1);M.observeFactionReaction(w,'resident:hall.trader','station');
  M.advanceClock(w.clock,'hall',39);
 }
 p.reputation.station=0;
 Object.assign(p.reactions,{'guard:hall':fresh?'neutral':'friendly','guard:workshop':'neutral',
  'resident:hall.trader':'friendly','resident:workshop.technician':'wary'});
 w.runEvent={id:'records',claimed:true};
 const hall={id:'hall',hp:[0,0],spawnIds:['hall.west','hall.east'],drops:[],wall:[],survey:1};
 const shop={id:'workshop',hp:[0,live?19:0,0],spawnIds:['workshop.west','workshop.mid','workshop.east'],drops:[],wall:[],survey:1};
 if(!fresh)s.checkpoint={room:active,hp:71,rooms:reverse?[shop,hall]:[hall,shop],
                        archiveOpen:false,cacheTaken:false,shortcutOpen:false,spray:-1};
 s.shards=42;s.xp=3;
 A.ok(M.readSave(JSON.stringify(s)));
 A.equal(M.lawDecision(w,'workshop','station','enter').allowed,false);
 A.equal(M.factionStance(w,'maintenance'),'wary');
 A.equal(p.events.length,full?32:2);
 return s;
}

(async()=>{
 const h=await harness(),page=h.page,errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 const stored=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),saveKey);
 const ledger=p=>({events:p.world.polity.events,reactions:p.world.polity.reactions});
 try{
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>1});
  for(const [label,options] of [
   ['remote cleared',{}],['remote cleared, reversed slots',{reverse:true}],
   ['remote cleared, full history',{full:true}],['remote live but not visited',{live:true}],
   ['current live',{live:true,active:'workshop'}],['no checkpoint',{fresh:true}]
  ]){
   // This same-origin 404 seeds synthetic data without installing any game
   // unload handlers. The real adventure entry subsequently performs the save.
   await page.goto(h.url+'/__guard-restore-fixture__');
   const before=fixture(options);
   await page.evaluate(({key,value})=>localStorage.setItem(key,JSON.stringify(value)),{key:saveKey,value:before});
   A.deepEqual(await stored(),before);
   await page.goto(h.url+'/?scene=adventure');
   const expected=ledger(structuredClone(before));
   const current=options.active??'hall';
   if(options.active==='workshop'||options.fresh){
    const event=options.fresh?guard('hall','station','friendly'):guard('workshop','maintenance','wary');
    expected.events.push(event);expected.reactions[event.actor]=event.stance;
   }
   const check=async()=>{
    const after=await stored();
    A.deepEqual(ledger(after),expected,label+': primary guard ledger differs');
    A.deepEqual([after.world.clock.ticks,after.xp,after.shards],[42,3,42],label);
    A.equal(await run('adventure.room'),current,label);
    A.equal(await run("visitorLaw('workshop','enter')"),false,label);
    if(!options.fresh){
     A.deepEqual(after.checkpoint.rooms.find(r=>r.id==='workshop').hp,[0,options.live?19:0,0],label);
     A.equal(await run("adventure.states.get('workshop').cleared"),!options.live,label);
    }
   };
   await check();
   await page.reload();await check();
   if(options.active==='workshop'){
    A.equal(await run("enemies.find(e=>e.spawnId==='workshop.mid').factionStance"),'wary');
    // Existing in-room observation must still update living actors after restore.
    await run("profile.world.polity.reputation.maintenance=70;syncFactionReactions();persistProfile()");
    const observed=ledger(await stored());
    A.deepEqual(observed.events.slice(-2),[
     guard('workshop','maintenance','friendly'),
     {kind:'reaction',actor:'resident:workshop.technician',faction:'maintenance',stance:'friendly',at:42}
    ]);
    A.equal(await run("enemies.find(e=>e.spawnId==='workshop.mid').factionStance"),'friendly');
   }
  }
  // Invalid input is not a real importer path. Inject one exception from
  // a test-only temporary room restoration to verify the observation gate
  // unwinds and does not persist a partial ledger.
  await page.goto(h.url+'/__guard-restore-fixture__');
  await page.evaluate(({key,value})=>localStorage.setItem(key,JSON.stringify(value)),{key:saveKey,value:fixture({live:true})});
  await page.goto(h.url+'/?scene=adventure');
  const unchanged=ledger(await stored());
  const threw=await run(`(()=>{
   const cp=structuredClone(profile.checkpoint);
   cp.rooms.find(r=>r.id==='workshop').drops=null;
   try{resumeRooms(cp);return false;}catch(e){return e instanceof TypeError;}
  })()`);
  A.equal(threw,true);
  A.equal(await run('adventure.restoringCheckpoint'),false);
  A.deepEqual(await run('({events:profile.world.polity.events,reactions:profile.world.polity.reactions})'),unchanged);
  A.deepEqual(ledger(await stored()),unchanged);
  A.deepEqual(errors,[]);
  console.log('PASS guard restore: cleared/offscreen and full ledgers unchanged, live current/fresh/in-room observations, unwind and reload');
 }finally{await h.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
