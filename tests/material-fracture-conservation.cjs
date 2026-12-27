const assert=require('node:assert/strict'),{harness}=require('./harness.cjs');
const cases=[['soil',1],['stone',2],['sand',3],['wood',4],['metal',6]];
(async()=>{const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));try{
 await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;Math.random=()=>.4});
 await page.goto(h.url+'/?scene=adventure&terrain=classic&seed=456');
 await page.waitForFunction(()=>window.__test?.run('!!adventure'));
 const run=s=>page.evaluate(s=>window.__test.run(s),s);
 // Direct game-engine probes, not claims about the strength of an ordinary attack.
 // Isolated pocket of loose material with every valid displacement route obstructed.
 // Also test a genuinely fatigued moving body, not an artificial dust sprite.
 const probes=await run(`(()=>{
   const out=[];
   function arena(){expeditionInit();enemies=[];p.x=83;p.y=96;p.dir=1;vy=xrem=yrem=recoil=0;
    for(let x=40;x<230;x++){for(let y=45;y<112;y++)put(x,y,0);for(let y=112;y<H;y++)put(x,y,7,0)}
    rebuild();}
   function count(m){let n=0,loose=0;for(let x=40;x<230;x++)for(let y=45;y<H;y++){let i=x+y*W;if(cellMaterial(i)===m){n++;if(cellOwner(i)===-1)loose++;}}
    return {n,loose};}
   for(let [name,m] of ${JSON.stringify(cases)}){
    arena();const x=120,y=80,i=x+y*W;
    for(let u=x-4;u<=x+4;u++)for(let v=y-4;v<=y+4;v++)put(u,v,7,0);
    put(x,y,m,-1);rebuild();
    const pocketBefore=count(m),noPlan=planGrainYield([i],()=>false,(xx,yy)=>body(xx,yy),x,30,3)===null,d0=dust.filter(d=>d.m===m).length;
    yieldLoose(i,.8,0,true);
    const pocketAfter=count(m),pocketDust=dust.filter(d=>d.m===m).length-d0;
    arena();const u=125,v=83,j=u+v*W;
    put(u,v,m,912);put(u+1,v,m,912);rebuild();
    const b=groups.find(g=>g.cells.includes(j));if(!b||b.cells.length!==2)throw Error('fixture missing body '+name);
    b.debris=true;for(let k of b.cells)setCellDamage(k,.65);
    const fragileBefore=count(m),d1=dust.filter(d=>d.m===m).length;
    const yielded=yieldFragileRubble(j,1,.2);
    const fragileAfter=count(m),fragileDust=dust.filter(d=>d.m===m).length-d1;
    arena();const px=130,py=111,pi=px+py*W;
    put(px,py,m,0);rebuild();const pressureOwner=cellOwner(pi),pressureBefore=count(m),d2=dust.filter(d=>d.m===m).length;
    const failed=crushContacts({pressure:new Map([[pi,{top:100000,bottom:0}]])});
    const pressureAfter=count(m),pressureDust=dust.filter(d=>d.m===m).length-d2;
    out.push({name,m,noPlan,pocketBefore,pocketAfter,pocketDust,yielded,fragileBefore,fragileAfter,fragileDust,pressureOwner,failed,pressureBefore,pressureAfter,pressureDust,cellMass:mass[m]});
   }
   return out;
 })()`);
 console.log('direct material probes',JSON.stringify(probes));
 const attacks=[];
 for(const [name,m] of cases){
  const before=await run(`(()=>{
   expeditionInit();enemies=[];p.x=83;p.y=96;p.dir=1;vy=xrem=yrem=recoil=0;
   for(let x=40;x<230;x++){for(let y=45;y<112;y++)put(x,y,0);for(let y=112;y<H;y++)put(x,y,7,0)}
   for(let x=108;x<114;x++)for(let y=75;y<112;y++)put(x,y,${m},0);
   const id='fracture-test-${name}';profile.inventory.push({id,base:'blade',rarity:0,level:1,affixes:[]});Expedition.equip(profile,id);applyEquipment(false);rebuild();rngState=0x12345678;
   window.materialFixtureCount=()=>{let total=0,anchored=0,loose=0,rigid=0,sizes=[];for(let x=40;x<230;x++)for(let y=45;y<H;y++){let i=x+y*W;if(cellMaterial(i)!==${m})continue;total++;let o=cellOwner(i);if(o<0)loose++;else if(o===0)anchored++;else rigid++;}
    for(const b of groups){let size=0;for(let i of b.cells)if(cellMaterial(i)===${m}&&i%W>=40&&i%W<230&&Math.floor(i/W)>=45)size++;if(size)sizes.push(size);}
    sizes.sort((a,b)=>b-a);let world=0;for(let i=0;i<N;i++)if(cellMaterial(i)===${m})world++;return {total,world,anchored,loose,rigid,sizes};};
   return materialFixtureCount();
  })()`);
  let started=0,completed=0,contact=0,peakDust=0,ownerErrors=0,after;
  for(let strike=0;strike<3;strike++){
   await page.keyboard.press('KeyF');
   const state=await run(`(async()=>{let started=false,contact=false,peakDust=0,ownerErrors=0;for(let t=0;t<80;t++){sim();if(pendingTopology)await new Promise(r=>setTimeout(r,0));started||=!!activeSwing;contact||=!!activeSwing?.terrainTouched||!!activeSwing?.wallRebound;peakDust=Math.max(peakDust,dust.filter(d=>d.m===${m}).length);}
    for(const b of groups)if(b.cells.some(i=>cellOwner(i)!==b.id))ownerErrors++;return {started,ended:!activeSwing,contact,peakDust,ownerErrors,count:materialFixtureCount()};})()`);
   started+=Number(state.started);completed+=Number(state.ended);contact+=Number(state.contact);peakDust=Math.max(peakDust,state.peakDust);ownerErrors+=state.ownerErrors;after=state.count;
  }
  await page.keyboard.down('KeyD');
  const passage=await run(`(()=>{let from=p.x,trapped=0;for(let t=0;t<100;t++){sim();if(rectOccupied(p.x,p.y))trapped++;if(p.x>=128)break;}return {from,to:p.x,trapped,count:materialFixtureCount()};})()`);
  await page.keyboard.up('KeyD');attacks.push({name,m,before,after,started,completed,contact,peakDust,ownerErrors,passage});
 }
 console.log('actual F material trials',JSON.stringify(attacks));
 // Independently distinguish a blocked wall from genuinely loose particles:
 // a walk through already-granular sand must not require its destruction.
 const looseBefore=await run(`(()=>{expeditionInit();enemies=[];p.x=83;p.y=96;p.dir=1;vy=xrem=yrem=recoil=0;
  for(let x=40;x<230;x++){for(let y=45;y<112;y++)put(x,y,0);for(let y=112;y<H;y++)put(x,y,7,0)}
  for(let x=92;x<112;x++)for(let y=104;y<112;y++)put(x,y,3,-1);
  rebuild();rngState=0x12345678;let n=0;for(let i=0;i<N;i++)if(cellMaterial(i)===3)n++;return n;
 })()`);
 await page.keyboard.down('KeyD');
 const grainWalk=await run(`(()=>{const from=p.x;let trapped=0;for(let t=0;t<100&&p.x<118;t++){sim();if(rectOccupied(p.x,p.y))trapped++;}let n=0;for(let i=0;i<N;i++)if(cellMaterial(i)===3)n++;return{from,to:p.x,trapped,after:n};})()`);
 await page.keyboard.up('KeyD');
 console.log('actual loose sand walk',looseBefore,grainWalk);
 assert.deepEqual(errors,[]);
 if(!process.env.REPORT_ONLY){
  for(const p of probes){assert.ok(p.noPlan,p.name+' truly trapped');assert.equal(p.pocketBefore.n,p.pocketAfter.n,p.name+' constrained displacement preserves cell');assert.equal(p.fragileBefore.n,p.fragileAfter.n,p.name+' fatigued rubble preserves cells');assert.equal(p.pressureOwner,0,p.name+' pressure case genuinely anchored');assert.ok(p.failed>0,p.name+' pressure case activates crushing');assert.equal(p.pressureBefore.n,p.pressureAfter.n,p.name+' pressure failure preserves cells');}
  for(const t of attacks){assert.equal(t.started,3,t.name+' three real F attacks');assert.equal(t.completed,3,t.name+' three recoveries');assert.ok(t.contact,t.name+' actual F reaches target and recovers');assert.equal(t.ownerErrors,0,t.name+' owner consistency');assert.equal(t.after.world,t.before.world,t.name+' F trial preserves mass over entire grid');assert.equal(t.passage.count.world,t.before.world,t.name+' movement after fracture preserves mass over entire grid');assert.equal(t.passage.trapped,0,t.name+' player never inside solid');}
  // The fixture region is for morphology only: mobile cells can leave it.
  // Actual conservation is the whole-grid count above (one material ID = one cell mass).
  const stone=attacks.find(t=>t.name==='stone'),wood=attacks.find(t=>t.name==='wood'),sand=attacks.find(t=>t.name==='sand'),metal=attacks.find(t=>t.name==='metal');
  assert.ok(stone.after.sizes.some(n=>n>=5),'stone keeps a connected fragment, not only loose grains');
  assert.ok(wood.after.sizes.some(n=>n>=5),'wood keeps a connected fragment, not only loose grains');
  assert.ok(sand.passage.count.loose>100,'sand fracture mostly remains granular');assert.ok(grainWalk.to>=118&&!grainWalk.trapped,'actual loose sand walk succeeds');assert.equal(grainWalk.after,looseBefore,'walk through loose sand preserves cells');
  assert.ok(metal.after.anchored>150&&metal.passage.to<108,'metal retains its hard obstruction under ordinary strikes');
 }
 console.log('PASS material fracture cell conservation probes and real F attack / movement trials');
}finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
