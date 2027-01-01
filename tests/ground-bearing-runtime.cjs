// The required ground scenarios in the real game loop, using the same five
// rigs the ?groundLab=1 scene shows. Only one condition changes at a time.
const assert=require('node:assert/strict'),{harness}=require('./harness.cjs');
(async()=>{const h=await harness(),{page}=h,errors=[];try{
 page.on('pageerror',e=>errors.push(e.message));
 // A fixed clock keeps the time-budgeted body updates identical between runs.
 await page.addInitScript(()=>{requestAnimationFrame=()=>0;Math.random=()=>.4;let clock=0;performance.now=()=>clock+=.10});
 await page.goto(h.url+'/?scene=adventure&seed=42&groundLab=1');
 await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'),null,{timeout:90000,polling:100});
 const result=await page.evaluate(()=>window.__test.run(`(()=>{
  const pitch=42,at=k=>Math.floor(W/2)-106+k*pitch,surface=70;
  const fill=(x,y,w,h,m,id=0)=>{for(let v=y;v<y+h;v++)for(let u=x;u<x+w;u++)put(u,v,m,id)};
  // The 14x24 block of one rig, wherever its pieces went.
  const block=k=>{let n=0,x=0,y=0;for(let v=0;v<H;v++)for(let u=at(k)+3;u<at(k+1);u++){const i=u+v*W;if(cellOwner(i)>0&&cellMaterial(i)===2){n++;x+=u;y+=v}}return {n,x:x/n,y:y/n}};
  const angle=k=>Math.max(0,...groups.filter(b=>{const u=b.cells[0]%W;return u>=at(k)&&u<at(k+1)&&b.cells.length>=200}).map(b=>Math.abs(b.rigid?.angle||0)));
  const run=n=>{for(let t=0;t<n;t++)sim()};
  const drop=(k,n=240)=>{const a=block(k);run(n);return block(k).y-a.y};
  const report=k=>{draw(1);return groundFrame.filter(f=>f.report.length&&f.report[0].i%W>=at(k)&&f.report[0].i%W<at(k+1))};
  const out={};

  groundLabInit();
  // A tipping block can land flat again, so keep the largest tilt seen.
  const start=[0,1,2,3,4].map(block);out.tilt=[0,0,0,0,0];
  for(let t=0;t<24;t++){run(10);out.tilt=out.tilt.map((v,k)=>Math.max(v,angle(k)))}
  out.lab=[0,1,2,3,4].map(k=>block(k).y-start[k].y);
  out.cells=[block(0).n,start[0].n];

  // The iron slab with and without piles, on an open mud bed (no side walls).
  const open=legs=>{groundLabInit();for(const k of [3,4])fill(at(k),surface-6,3,40,0),fill(at(k),surface,3,34,12);
   if(!legs)for(const u of [4,20,36])fill(at(3)+u,surface,4,34,12);rebuild()};
  open(true);out.openPiles=drop(3);
  open(false);out.noPiles=drop(3);

  // Excavate under half of the stable wide slab.
  groundLabInit();run(240);const before=block(2);
  fill(at(2)+3,surface+1,18,14,0);run(240);
  out.excavated={drop:block(2).y-before.y,tilt:angle(2)};

  // The same block on soil, dry and then with water lying against it.
  const soil=()=>{groundLabInit();fill(at(1)+3,surface,39,34,1);rebuild()};
  soil();out.drySoil=drop(1,480);
  soil();for(let n=0;n<12;n++){adventure.waterDrops.push(liquidDrop(WATER,at(1)+13-(n%4),surface-1-(n>>2)),liquidDrop(WATER,at(1)+30+(n%4),surface-1-(n>>2)))}
  out.wetSoil=drop(1,480);

  // More weight on the same footing is more load and more pressure.
  groundLabInit();run(16);const light=report(1)[0];
  fill(at(1)+15,surface-48,14,24,2,20);rebuild();run(16);const heavy=report(1);
  out.load=[light.total,Math.max(...heavy.map(f=>f.total))];

  // A stable structure left alone is neither deformed nor re-examined.
  groundLabInit();for(const k of [0,4]){fill(at(k)+3,surface-30,39,64,0);fill(at(k)+3,104,39,8,2)}rebuild();run(320);
  let calls=0;const original=GroundBearing;window.GroundBearing={...original,settle(...a){calls++;return original.settle(...a)}};
  const pose=()=>JSON.stringify([1,2,3].map(block)),still=pose(),moved=groundState.stats.moved;run(480);
  window.GroundBearing=original;
  out.stable={calls,moved:groundState.stats.moved-moved,same:pose()===still};
  return out;
 })()`));
 console.log(JSON.stringify(result));
 const [mud,rock,wide,piles,split]=result.lab;
 assert.ok(mud>6,'the block sinks deep into mud');
 assert.ok(Math.abs(rock)<.5,'the same block is stable on rock');
 assert.ok(wide<mud/3,'a wide slab reduces settlement');
 assert.ok(piles<1&&result.openPiles<1&&result.noPiles>2,'piles reaching rock reduce settlement');
 assert.ok(result.tilt[4]>.04&&result.tilt[1]<.01,'unequal ground tilts the block');
 assert.ok(result.excavated.drop>1.5||result.excavated.tilt>.04,'excavation removes support');
 assert.ok(result.wetSoil>result.drySoil+.5,'water weakens soil');
 assert.ok(result.load[1]>result.load[0]*1.8,'added weight increases the load');
 assert.deepEqual(result.stable,{calls:0,moved:0,same:true},'a stable structure rests without recalculation');
 assert.deepEqual(errors,[]);
 console.log('PASS ground bearing in game: mud/rock, slab width, piles, uneven ground, excavation, water, added weight, rest');
}finally{await h.close()}})().catch(e=>{console.error(e);process.exit(1)});
