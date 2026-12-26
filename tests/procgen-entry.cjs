const assert = require('node:assert/strict');
const { harness } = require('./harness.cjs');
const Expedition = require('../expedition.js');
const legacyKey = 'particle-world-expedition-v1';
const slotKey = seed => 'particle-world-expedition-v2-seed-' + seed;
const DEFAULT_SEED = 0x9e3779b9;

// Stage C entry: the generated world is the only world. The entry is
// ?seed=N (default 0x9e3779b9); each seed keeps its own v2 save slot.
// A version-1 save is never read: the old key is left untouched, and a
// v1-shaped payload sitting in a v2 slot is treated as no save (fresh
// start, no crash).
(async () => {
 const h = await harness(), { page } = h, errs = [];
 page.on('pageerror', e => errs.push(e.message));
 const run = s => page.evaluate(s => window.__test.run(s), s);
 const legacy = Expedition.fresh();
 legacy.version = 1; legacy.shards = 4242; legacy.runs = 7;
 const legacyRaw = JSON.stringify(legacy);
 const plan123 = Expedition.generateProcgenWorld(123);
 const plan777 = Expedition.generateProcgenWorld(777);
 try {
  await page.addInitScript(({ key, raw }) => {
   window.requestAnimationFrame = () => 0; Math.random = () => .4;
   if (!localStorage.getItem(key)) localStorage.setItem(key, raw);
  }, { key: legacyKey, raw: legacyRaw });
  const waitAdventure = async () => {
   for (let i = 0; i < 100; i++) { if (await run('!!adventure')) return true; await new Promise(r => setTimeout(r, 50)); }
   return false;
  };
  const boot = async url => {
   await page.goto(h.url + url + (url.includes('?')?'&':'?') + 'terrain=legacy');
   await page.waitForFunction(() => window.__test);
   assert.ok(await waitAdventure(), 'adventure started: ' + url);
  };
  const stored = k => page.evaluate(k => localStorage.getItem(k), k);
  const storedEventually = async k => {
   for (let i = 0; i < 40; i++) { const v = await stored(k); if (v !== null) return v; await new Promise(r => setTimeout(r, 50)); }
   return null;
  };

  // 1. ?seed=123 enters the generated world in its own v2 slot; the
  // v1 save under the old key is never read or modified.
  await boot('/?scene=adventure&seed=123');
  assert.equal(await run('saveKey'), slotKey(123));
  assert.equal(await run('profile.world.seed'), 123);
  assert.equal(await run('profile.version'), 2);
  assert.equal(await run('adventure.room'), 'frontier0');
  const planJson123 = await run('JSON.stringify(adventure.procgen)');
  assert.deepEqual(JSON.parse(planJson123), JSON.parse(JSON.stringify(plan123)));
  const backdrop = await run(`(()=>{const x=expeditionSlots.get('frontier0')+adventure.procgen.start.x;return {air:solidAt(x,80),actor:rectOccupied(x,76),floor:solidAt(x,112)}})()`);
  assert.deepEqual(backdrop,{air:false,actor:false,floor:true},'draw-only backdrop never blocks actors; actual ground remains solid');
  assert.equal(await stored(legacyKey), legacyRaw, 'v1 save untouched by v2 boot');
  const slot123 = await storedEventually(slotKey(123));
  assert.ok(slot123, 'v2 slot was written');
  assert.equal(JSON.parse(slot123).world.seed, 123);
  assert.equal(JSON.parse(slot123).version, 2);

  // 2. A different seed is a different generated world and slot.
  await boot('/?scene=adventure&seed=777');
  assert.equal(await run('saveKey'), slotKey(777));
  assert.equal(await run('profile.world.seed'), 777);
  const planJson777 = await run('JSON.stringify(adventure.procgen)');
  assert.notEqual(planJson777, planJson123);
  assert.deepEqual(JSON.parse(planJson777).heights, plan777.heights);
  assert.equal(await stored(legacyKey), legacyRaw, 'v1 save untouched by seed 777');

  // 3. Destruction in the generated world persists across a reload in
  // the same slot.
  await boot('/?scene=adventure&seed=123');
  await run(`window.base0=expeditionSlots.get('frontier0')`);
  const swX = plan123.start.x, swY = plan123.ground + 8;
  const slitCount = () => run(`(()=>{let n=0;for(let dx=0;dx<12;dx++)if(a[base0+${swX}+dx+${swY}*W])n++;return n})()`);
  assert.equal(await slitCount(), 12, 'ground starts solid');
  await run(`cutLine(base0+${swX},${swY},base0+${swX + 11},${swY},2);rebuild();persistProfile();0`);
  assert.equal(await slitCount(), 0, 'slit cut open');
  await page.reload();
  await page.waitForFunction(() => window.__test);
  assert.ok(await waitAdventure(), 'adventure restarted after reload');
  assert.equal(await run('profile.world.seed'), 123);
  assert.equal(await run('JSON.stringify(adventure.procgen)'), planJson123, 'same plan after reload');
  await run(`window.base0=expeditionSlots.get('frontier0')`);
  assert.equal(await slitCount(), 0, 'destruction persists after reload');
  assert.equal(await stored(legacyKey), legacyRaw, 'v1 save untouched by v2 play');

  // 4. A v1-shaped payload in a v2 slot is treated as no save: the
  // world starts fresh from the seed instead of crashing or loading
  // the old progress.
  await page.evaluate(({ k, raw }) => localStorage.setItem(k, raw), { k: slotKey(123), raw: legacyRaw });
  await boot('/?scene=adventure&seed=123');
  assert.equal(await run('profile.world.seed'), 123);
  assert.equal(await run('profile.shards'), 0, 'v1 progress is not carried over');
  assert.equal(await run('profile.runs'), 0);
  assert.ok(await run('!!adventure.procgen'), 'generated world started from the seed');

  // 5. The plain URL (no seed) enters the generated world with the
  // default seed; there is no legacy-map entry left.
  await boot('/?scene=adventure');
  assert.equal(await run('saveKey'), slotKey(DEFAULT_SEED));
  assert.equal(await run('profile.world.seed'), DEFAULT_SEED);
  assert.ok(await run('!!adventure.procgen'), 'default entry is the generated world');
  assert.equal(await run('adventure.room'), 'frontier0');
  // The original roof skin may be stripped without collapsing sound rock.
  await boot("/?scene=adventure&seed=123");
  const tunnelCheck=await run(`(()=>{
   const plan=adventure.procgen,base=expeditionSlots.get("frontier0");
   const flood=plan.pipes.flood;
   const walls=Expedition.procgenTunnelStructure(plan).walls.filter(w=>w.x+w.w<flood.x0||w.x>flood.x1);
   walls.sort((a,b)=>b.w-a.w);const wall=walls[0];
   const x=base+wall.x+4,y=wall.roof-1,far=base+wall.x+wall.w-3;
   const i=x+y*W,core=far+(y-2)*W;
   const before={roof:cellMaterial(core),owner:cellOwner(core),air:solidAt(x,y+2),floor:solidAt(x,112),bearing:tunnelBearing(i)};
   const attack=impact(x,y,22,1,{ux:0,uy:-1,mode:"blunt",charge:1});const chips=[...spallMotion.keys()];rebuild();
   const afterAttack={core:cellOwner(core),spalled:attack.spalled,detached:chips.filter(i=>cellOwner(i)>0).length};
   blastAt(x,y+3);const blastChips=[...spallMotion.keys()];rebuild();
   const afterBlast={core:cellOwner(core),detached:blastChips.filter(i=>cellOwner(i)>0).length};
   for(let dx=0;dx<wall.w;dx++)put(base+wall.x+dx,wall.roof-1,0,0);
   rebuild();const afterStrip={core:cellOwner(core),rock:cellMaterial(core)};
   const flake=far+(y-1)*W;
   for(const j of neighborIndices(flake))if(cellMaterial(j)&&cellOwner(j)===0)bondScars.set(gridKey(flake,j),1);
   rebuild();
   return {before,afterAttack,afterBlast,afterStrip,flake:{owner:cellOwner(flake),rock:cellMaterial(flake)}};
  })()`);
  assert.deepEqual(tunnelCheck.before,{roof:2,owner:0,air:false,floor:true,bearing:true},"grounded sidewall does not block tunnel passage");
  assert.ok(tunnelCheck.afterAttack.core===0&&tunnelCheck.afterAttack.spalled>0&&tunnelCheck.afterAttack.detached>0,"ordinary attack spalls without collapsing roof: "+JSON.stringify(tunnelCheck));
  assert.ok(tunnelCheck.afterBlast.core===0&&tunnelCheck.afterBlast.detached>0,"explosion spalls without collapsing distant rock: "+JSON.stringify(tunnelCheck));
  assert.deepEqual(tunnelCheck.afterStrip,{core:0,rock:2},"stripping roof skin retains sound rock");
  assert.ok(tunnelCheck.flake.owner>0&&tunnelCheck.flake.rock===2,"isolated flake detaches: "+JSON.stringify(tunnelCheck));
  await boot('/?scene=adventure&seed=456');
  const walk=await run(`(()=>{
    p.x=16;p.y=96;keys.left=true;
    for(let t=0;t<32;t++)sim();
    keys.left=false;
    drawWithCamera(1,16);
    const s=adventure.stream;
    if(!s)return [p.x,p.y];
    const x=s.x+p.x,y=s.y+p.y;
    put(p.x,114-s.y,0);persistProfile();
    return [x,y,profile.world.stream.chunks.length,saveWarning];
  })()`);
  console.log('stream walk',walk);
  assert.ok(walk[0]<0&&walk[2]>0&&!walk[3]);
  await boot('/?scene=adventure&seed=456');
  const trip=await run(`(()=>{
   const s=adventure.stream;
   if(!s)return {error:'missing resume',at:profile.world.stream?.at};
   const x=s.x+p.x,y=s.y+p.y;
   const move=(gx,gy)=>{p.x=gx-s.x;p.y=gy-s.y;streamStep();drawWithCamera(1,16)};
   const results=[];
   for(const [gx,gy] of [[-500,80],[-1000,80],[-1000,400],[-1000,-400],[1400,80],[2300,80],[x,y]]){
    move(gx,gy);results.push(s.x+p.x===gx&&s.y+p.y===gy&&a.length===1240*164);
   }
   const m=get(p.x,114-s.y);
   move(26,96);
   return {x,y,results,m,back:!adventure.stream,saveWarning};
  })()`);
  console.log('stream trip',trip);
  const actual=await run(`(()=>{
   p.x=1221;p.y=96;keys.right=true;
   for(let i=0;i<43;i++)sim();
   keys.right=false;
   const s=adventure.stream;
   if(!s)return {failed:p.x};
   const start=s.x+p.x;
   for(let i=0;i<90;i++)sim();
   const depth=s.y+p.y;
   drawWithCamera(1,16);
   return {start,depth};
  })()`);
  console.log('right edge and fall',actual);
  assert.ok(actual.start>1240&&actual.depth>200);
  assert.deepEqual(trip,{x:walk[0],y:walk[1],results:Array(7).fill(true),m:0,back:true,saveWarning:false});


  const climb=await run(`(()=>{
   const s=adventure.stream;
   streamFlush(s);streamLoad(s,1367,96);vy=xrem=yrem=0;
   const levels=[];
   for(let step=1;step<=12;step++){
    const target=1367+(step%2?4:-4);
    keys.left=s.x+p.x>1367;keys.right=s.x+p.x<1367;keys.jump=true;sim();keys.jump=false;
    for(let t=0;t<55;t++){
     const clear=s.y+p.y<=96-step*12;
     const aim=clear?target:1367;
     keys.left=s.x+p.x>aim;keys.right=s.x+p.x<aim;sim();
     if(grounded()&&vy>=0)break;
    }
    keys.left=keys.right=false;
    levels.push([s.x+p.x,s.y+p.y]);
   }
   return levels;
  })()`);
  console.log('climb',climb);
  assert.ok(climb.at(-1)[1]<0);


  const eco=await run(`(()=>{
   const s=adventure.stream;
   streamRecord(s);streamLoad(s,1410,96);vy=0;
   const site=s.ecoSites.find(q=>q.x===1460&&q.f<130);
   const x=site.x-s.x,y=site.y-s.y;
   tick+=12-tick%12;ecoStep();
   const rec=ecoState(site),before=rec.left,pipe=get(x+9,y+5);
   put(x+9,y+5,0);ecoStep();waterRelax(adventure);drawWithCamera(1,16);
   const e=enemies.find(e=>e.ecoId===site.id);
   if(e)defeatEnemy(e,{dirX:1},true);
   persistProfile();
   return {kind:site.kind,pipe,before,left:rec.left,acid:adventure.waterDrops.some(d=>d.m===ACID),
    foe:e?.kind,loot:rec.item?.id,valid:!!Expedition.readSave(localStorage.getItem(saveKey)),saveWarning};
  })()`);
  console.log('ecology',eco);
  assert.ok(eco.kind==='acid'&&eco.before===32&&eco.left===31&&eco.pipe===6&&eco.acid&&eco.foe&&eco.loot&&eco.valid&&!eco.saveWarning);
  await boot('/?scene=adventure&seed=456');
  const revisit=await run(`(()=>{
   const s=adventure.stream,site=s.ecoSites.find(q=>q.x===1460&&q.f<130);
   const rec=ecoState(site),pipe=get(site.x-s.x+9,site.y-s.y+5);
   const left=rec.left,acid=adventure.waterDrops.some(d=>d.m===ACID);
   tick+=12-tick%12;ecoStep();
   const drop=adventure.drops.find(d=>d.ecoId===site.id);
   if(drop)collectDrop(drop);
   for(let i=0;i<36;i++){tick+=4;ecoStep()}
   const result={left,pipe,acid,foe:enemies.some(e=>e.ecoId===site.id),loot:drop?.item.id,empty:rec.left===0,taken:!rec.item};
   persistProfile();return result;
  })()`);
  console.log('revisited',revisit);
  assert.deepEqual(revisit,{left:31,pipe:0,acid:true,foe:false,loot:eco.loot,empty:true,taken:true});


  assert.deepEqual(errs, []);
  console.log('PROCGEN ENTRY OK');
 } finally { await h.close(); }
})().catch(e => { console.error(e); process.exit(1); });
