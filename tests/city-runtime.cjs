const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;Math.random=()=>.4});
  const run=s=>page.evaluate(s=>window.__test.run(s),s);
  async function boot(mode,seed=456){await page.goto(h.url+'/?scene=adventure&seed='+seed+'&terrain='+mode);await page.waitForFunction(()=>window.__test?.run('!!adventure'))}
  const preserved=[];
  for(const mode of ['legacy','natural']){
   await boot(mode);
   const slot=await run("streamStart(1410,96);persistProfile();saveKey");
   preserved.push([slot,await page.evaluate(k=>localStorage.getItem(k),slot)]);
  }
  await boot('city');
  const result=await run(`(()=>{const b=WorldCity.plans(profile.world.seed,1240,2600)[0].buildings[0],en=WorldCity.envelope(b),mirror=WorldCity.isMirrored(profile.world.seed,b);
   const loc=()=>[(adventure.stream?.x||0)+p.x,(adventure.stream?.y||0)+p.y,grounded(),battle.hp];
   const worldX=u=>mirror?b.x+b.w-u-p.w:b.x+u;
   function walk(u){let target=worldX(u);for(let i=0;i<120;i++){let x=loc()[0];if(Math.abs(x-target)<=1)break;keys.right=x<target;keys.left=x>target;sim()}keys.right=keys.left=false}
   function wait(n){for(let i=0;i<n;i++)sim()}
   wait(12);const start=loc(),kinds=new Set(enemies.map(e=>e.kind));
   // Actual movement on human-scale treads, no per-floor teleport.
   walk(en.landing+3);wait(3);const first=loc();let upper=[];
   for(let level=2;level<=b.levels;level++){
    walk(en.landing-17);wait(3);expeditionJump();wait(13);walk(en.landing+3);wait(25);upper.push(loc())
   }
   const roof=upper.at(-1);
   // Roof parapet is now human-scale, so jump over it rather than
   // treating a two-cell lip as a realistic safety rail.
   // This is a route check: a drone that follows the player must not block it.
   for(const e of enemies){kinds.add(e.kind);e.hp=0;e.death=0;if(e.ecoId)profile.world.ecology.sites[e.ecoId].hp=0;}
   walk(b.w+3);wait(3);expeditionJump();walk(b.w+20);wait(60);const street=loc();
   // Encounter records, because a drone can leave the resident window.
   for(const e of enemies)kinds.add(e.kind);for(const r of Object.values(profile.world.ecology.sites))if(r.enemyKind)kinds.add(r.enemyKind);
   // Walk from the original home seam into the same streaming world.
   streamReturn(adventure.stream,1221,96);
   keys.right=true;
   for(let i=0;i<90;i++){sim();let s=adventure.stream;if(s&&s.x+p.x>=1245)break;if(i%8===0&&grounded())expeditionJump()}
   keys.right=false;wait(10);const seam=loc();draw();
   return {b,en,mirror,start,first,upper,roof,street,seam,kinds:[...kinds],generation:profile.world.streamGeneration,slot:saveKey};
  })()`);
  console.log('city route',result);
  assert.equal(result.generation,4);
  assert.ok(result.slot.endsWith('-city')&&preserved.every(([s])=>s!==result.slot));
  assert.ok(result.start[2]&&(result.mirror?result.start[0]>result.b.x+result.b.w:result.start[0]<result.b.x));
  assert.equal(result.first[1],result.b.floor-result.b.rise-16);
  assert.ok(result.first[2]);
  for(let i=0;i<result.upper.length-1;i++){
   assert.ok(result.upper[i][1]>=result.b.floor-result.b.rise*(i+2)-19&&result.upper[i][1]<=result.b.floor-result.b.rise*(i+2)-16,'upper floor reached at slab or actual low window sill');
   assert.ok(result.upper[i][2]);
  }
  assert.ok(result.roof[2]&&result.roof[1]<=result.en.roof-16&&result.roof[1]>=result.en.roof-28);
  assert.ok((result.mirror?result.street[0]<result.b.x-11:result.street[0]>result.b.x+result.b.w+11)&&result.street[2]&&result.street[3]>0);
  assert.ok(result.seam[0]>=1245);
  // Each city post keeps its role family: the original or one of its variants.
  assert.ok(['gunner','drone'].some(k=>result.kinds.includes(k))&&['scout','leaper','drone'].some(k=>result.kinds.includes(k)),result.kinds.join());
  // Isolate the building-material test from actor AI, but use normal
  // equip/attack controls and the exact generated support wall.
  const before=await run(`(()=>{const s=adventure.stream,seed=profile.world.seed,b=WorldCity.plans(seed,1240,2600)[0].buildings[0],mirror=WorldCity.isMirrored(seed,b);
   // Ground level now has a real street doorway. Enter from
   // the street without destroying a cell, then use the actual inner
   // stair pier for the material-strike test.
   const outside=${result.street[0]},outsideY=${result.street[1]};
   streamRecord(s);streamLoad(s,outside,outsideY);s.ecoSites=[];enemies=[];
   let enterDir=mirror?1:-1;
   keys.right=enterDir===1;keys.left=enterDir===-1;
   for(let i=0;i<60;i++){sim();const x=s.x+p.x;if(mirror?x>=b.x+5:x+p.w<=b.x+b.w-5)break;}
   keys.right=keys.left=false;
   const entered=mirror?s.x+p.x>=b.x+5:s.x+p.x+p.w<=b.x+b.w-5;
   const en=WorldCity.envelope(b),localX=en.landing+24;
   streamRecord(s);streamLoad(s,mirror?b.x+b.w-localX-p.w:b.x+localX,b.floor-16);s.ecoSites=[];enemies=[];p.dir=mirror?1:-1;
   for(let i=0;i<8;i++)sim();
   const id='city-probe-blade';profile.inventory.push({id,base:'blade',rarity:0,level:1,affixes:[]});Expedition.equip(profile,id);applyEquipment(false);
   const wx=mirror?b.x+b.w-en.landing-3:b.x+en.landing,top=b.floor-b.rise;
   return {entered,wx,top,width:3,floor:b.floor,x:s.x+p.x,y:s.y+p.y,clear:!rectOccupied(p.x,p.y),wall:Array.from({length:3*b.rise},(_,i)=>get(wx+Math.floor(i/b.rise)-s.x,top+i%b.rise-s.y))};
  })()`);
  assert.ok(before.entered,'ground street doorway can be entered through actual movement');
  assert.ok(before.clear&&before.wall.every(Boolean)&&before.wall.length===3*result.b.rise);
  await page.getByLabel('射撃の照準',{exact:true}).evaluate(el=>{el.value='0';el.dispatchEvent(new Event('input',{bubbles:true}))});
  let broken;
  for(let n=0;n<20;n++){
   await page.keyboard.press('KeyG');
   const changed=await run(`(()=>{for(let i=0;i<60;i++)sim();const s=adventure.stream,cells=[];
    for(let x=${before.wx};x<${before.wx}+${before.width};x++)for(let y=${before.top};y<${before.floor};y++)if(!get(x-s.x,y-s.y))cells.push([x,y]);return cells;
   })()`);
   if(changed.length){broken=changed[0];break}
  }
  assert.ok(broken,'normal weapon strike actually removed a generated wall cell');
  const after=await run(`(()=>{const s=adventure.stream;streamRecord(s);streamLoad(s,3500,96);streamRecord(s);streamLoad(s,${before.x},${before.y});
   const m=get(${broken[0]}-s.x,${broken[1]}-s.y);persistProfile();
   return{m,valid:!!Expedition.readSave(localStorage.getItem(saveKey)),warn:saveWarning,at:[s.x+p.x,s.y+p.y]}
  })()`);
  assert.equal(after.m,0);assert.ok(after.valid&&!after.warn);
  await boot('city');
  const reloaded=await run(`(()=>{const s=adventure.stream;return{m:get(${broken[0]}-s.x,${broken[1]}-s.y),at:[s.x+p.x,s.y+p.y],generation:s.generation}})()`);
  assert.deepEqual(reloaded,{m:0,at:after.at,generation:4});
  for(const [slot,v] of preserved)assert.equal(await page.evaluate(k=>localStorage.getItem(k),slot),v);
  const climbed=[];
  for(const [seed,kind,rise] of [[4294967295,'office',32],[42,'workshop',36]]){
   await boot('city',seed);
   const r=await run(`(()=>{const b=WorldCity.plans(profile.world.seed,1240,2600)[0].buildings[0],en=WorldCity.envelope(b),mirror=WorldCity.isMirrored(profile.world.seed,b);
    for(let i=0;i<12;i++)sim();const target=mirror?b.x+b.w-en.landing-3-p.w:b.x+en.landing+3;
    for(let i=0;i<120;i++){let x=adventure.stream.x+p.x;if(Math.abs(x-target)<=1)break;keys.right=x<target;keys.left=x>target;sim()}keys.right=keys.left=false;for(let i=0;i<4;i++)sim();
    return {kind:b.kind,rise:b.rise,y:adventure.stream.y+p.y,expected:b.floor-b.rise-p.h,grounded:grounded(),hp:battle.hp}})()`);
   assert.equal(r.kind,kind);assert.equal(r.rise,rise);assert.equal(r.y,r.expected);assert.ok(r.grounded&&r.hp>0);
   climbed.push(r)
  }
  console.log('PASS human-scale office and workshop live stair traversal',climbed);
  assert.deepEqual(errors,[]);
  console.log('PASS city start, real stairs/upper ruin parkour, roof crossing, home approach, existing enemies/weapon destruction, rebase/reload, other save slots',{broken,after});
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exit(1)});
