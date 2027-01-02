const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness(),page=h.page,errors=[];
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 const step=(n=1)=>run(`for(let i=0;i<${n};i++)sim()`);
 const state=()=>run('({x:p.x,y:p.y,h:p.h,foot:p.y+p.h,vy,ground:grounded(),slide:p.slide&&p.slide.speed,wall:p.wall&&{dir:p.wall.dir,hang:p.wall.hang},jump:adventure.airJump})');
 // A flat room: floor at y=112, then whatever the case adds.
 const room=(build='')=>run(`(()=>{
  resetControlInputs();resetParkour();enemies=[];adventure.drops=[];adventure.traverse=null;adventure.moveTap=null;
  for(let x=0;x<310;x++)for(let y=0;y<H;y++)put(x,y,y>=112?2:0,y>=112?0:undefined);
  const box=(x0,x1,y0,y1)=>{for(let x=x0;x<x1;x++)for(let y=y0;y<y1;y++)put(x,y,6,0)};
  ${build}
  p.x=60;p.y=96;p.dir=1;p.slideReady=0;p.wallCool=0;vy=xrem=yrem=recoil=dash=dodgeCooldown=0;activeSwing=null;pendingCharge=null;cool=0;rebuild();gamePaused=false;
 })()`);
 page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;});
  await page.goto(h.url+'/?scene=adventure&terrain=classic');

  // Slide: down while moving. Down while standing does nothing.
  await room();await step(2);
  await page.keyboard.press('s');
  assert.equal((await state()).h,16,'standing still never slides');
  await page.keyboard.down('d');await step(4);
  const before=await state();
  await page.keyboard.down('s');
  let s=await state();
  assert.deepEqual([s.h,s.foot,s.slide],[10,before.foot,3],'low body keeps the feet');
  await step(10);
  assert.ok((await state()).x-s.x>20,'faster than the 20 cells walked in ten ticks');
  await step(60);s=await state();assert.deepEqual([s.h,s.slide],[10,0],'stays low while down is held');
  await page.keyboard.up('s');await step();await page.keyboard.up('d');
  s=await state();assert.deepEqual([s.h,s.slide,s.foot],[16,null,112],'stands when down is released');

  // Releasing down mid-slide ends it at once.
  await room();await page.keyboard.down('d');await step(4);await page.keyboard.down('s');await step(3);
  await page.keyboard.up('s');await step();await page.keyboard.up('d');
  assert.deepEqual([(await state()).h,(await state()).slide],[16,null]);

  // Letting go keeps the momentum: the standing body skids on and slows.
  const skid=async(after)=>{
   await room();await run('p.x=160');await step(2);await page.keyboard.down('d');await step(4);await page.keyboard.down('s');await step(3);
   await page.keyboard.up('s');await after?.();
   const xs=[(await state()).x];for(let i=0;i<50;i++){await step();xs.push((await state()).x);}
   await page.keyboard.up('d');await page.keyboard.up('a');await step(60);
   return {first:xs[10]-xs[0],total:xs[50]-xs[0],late:xs[50]-xs[40]};
  };
  const free=await skid(()=>page.keyboard.up('d')),onward=await skid(),back=await skid(async()=>{await page.keyboard.up('d');await page.keyboard.down('a');});
  assert.ok(free.first>=20&&free.total>=35&&free.total<=70&&free.late===0,'skids to rest: '+JSON.stringify(free));
  assert.ok(onward.first>22&&onward.late===20,'faster than a walk, then walking: '+JSON.stringify(onward));
  assert.ok(back.first<=-16&&back.late===-20,'the other way turns at once: '+JSON.stringify(back));
  // A jump or a wall ends it.
  await room();await step(2);await page.keyboard.down('d');await step(4);await page.keyboard.down('s');await step(3);
  await page.keyboard.up('s');await page.keyboard.up('d');await step(2);await page.keyboard.press('Space');await step(2);
  assert.equal(await run('p.coast'),null,'jump');
  await step(60);await room('box(90,96,60,112);');await step(2);await page.keyboard.down('d');await step(4);await page.keyboard.down('s');await step(3);
  await page.keyboard.up('s');await page.keyboard.up('d');await step(30);
  assert.deepEqual([(await state()).x,await run('p.coast')],[83,null],'wall');

  // A 12 cell gap stops a walk but not a slide, and the roof keeps the body low.
  await room('box(0,4,26,112);box(0,160,20,26);box(90,160,26,100);');await page.keyboard.down('d');await step(40);
  s=await state();assert.equal(s.x,83,'standing body is stopped by the beam');
  await run('p.x=70;p.slideReady=0');await page.keyboard.down('s');await step(30);
  await page.keyboard.up('s');await page.keyboard.up('d');await step(5);
  s=await state();assert.equal(s.h,10,'no room to stand under the beam');
  assert.ok(s.x>83&&s.x<153,JSON.stringify(s));
  assert.deepEqual(await run('streamSpot({x:1000,y:200})'),[70,96],'a save under the roof returns to where the body last stood');
  await page.keyboard.press('Space');await page.keyboard.press('f');await page.keyboard.press('Shift');await step(3);
  assert.deepEqual(await run('[p.h,p.y+p.h,!!activeSwing,adventure.parryUntil>tick,rectOccupied(p.x,p.y)]'),[10,112,false,false,false],'no jump, attack or parry into the roof');
  await page.keyboard.down('d');await step(70);await page.keyboard.up('d');
  s=await state();assert.ok(s.h===16&&s.x>=160&&s.foot===112,'crawls out and stands: '+JSON.stringify(s));

  // Jump cancels a slide in the open.
  await room();await page.keyboard.down('d');await step(2);await page.keyboard.down('s');await step(3);
  await page.keyboard.down('Space');await step(2);
  s=await state();assert.ok(s.h===16&&s.vy<0&&!s.ground,'slide jump: '+JSON.stringify(s));
  await page.keyboard.up('Space');await page.keyboard.up('s');await page.keyboard.up('d');

  // Double tap dash followed by down also slides.
  await room();await step(2);await page.keyboard.press('d');await page.keyboard.down('d');await page.keyboard.press('s');
  assert.deepEqual(await run('[p.h,dash,p.slide.speed]'),[10,0,3.4]);
  await page.keyboard.up('d');

  // Slopes: downhill keeps a slide alive and speeds it up, uphill cuts it short.
  const ride=async(build,y)=>{
   await room(build);await run(`p.x=40;p.y=${y}`);await step(2);
   await page.keyboard.down('d');await step(4);await page.keyboard.down('s');await page.keyboard.up('d');
   let ticks=0,top=0,last=0,drop=0;for(;ticks<300;ticks++){await step();const q=await state();if(!q.slide)break;top=Math.max(top,q.slide);drop=Math.max(drop,last-q.slide);last=q.slide;}
   await page.keyboard.up('s');
   return {ticks,top,last,drop,...await state()};
  };
  const flat=await ride('',96);
  const down=await ride('box(0,60,92,112);for(let x=60;x<100;x++)box(x,x+1,92+Math.floor((x-60)/2),112);',76);
  const up=await ride('for(let x=60;x<220;x++)box(x,x+1,112-Math.floor((x-60)/3),112);',96);
  assert.ok(flat.ticks>=52&&flat.ticks<=66&&flat.top<3,'flat: '+JSON.stringify(flat));
  // Momentum runs out gently: no sudden stop from speed.
  assert.ok(flat.drop<.08&&flat.last<.4,'coasts to rest: '+JSON.stringify(flat));
  assert.ok(down.ticks>flat.ticks+10&&down.top>3.8,'downhill: '+JSON.stringify(down));
  // The speed the slope gave carries on across the flat after it.
  assert.ok(down.x>100+flat.x-40&&down.foot===112&&down.drop<.08&&down.last<.4,'carries past the slope: '+JSON.stringify(down));
  assert.ok(up.ticks<flat.ticks-4,'uphill: '+JSON.stringify(up));

  // Screen controls: swipe down on a held movement button.
  await room();await step(2);
  const right=await page.locator('[data-key="right"]').boundingBox(),cx=right.x+right.width/2,cy=right.y+right.height/2;
  await page.mouse.move(cx,cy);await page.mouse.down();await step(3);await page.mouse.move(cx,cy+30);
  assert.equal((await state()).h,10,'downward swipe slides');
  await step(40);assert.equal((await state()).h,10,'low while the finger stays');
  await page.mouse.up();await step(2);assert.equal((await state()).h,16);

  // The guides that actually render in game explain the moves.
  for(const id of ['keyboardGuide','gamepadGuide'])assert.match(await page.locator('#'+id).textContent(),/スライディング.*壁ずり・崖つかまり/,id);
  assert.match(await page.locator('#controlsGuide #touchHelp').textContent(),/移動中は押している間スライディング.*壁ずり・崖つかまり/);

  // A dash on the ground trails dust behind the heels; walking does not.
  const puffs=()=>run('feel.dust.filter(e=>e.r).map(e=>e.x-(p.x+p.w/2))');
  await room();await run('feel.dust=[]');await page.keyboard.down('d');await step(6);
  assert.deepEqual(await puffs(),[]);
  await page.keyboard.up('d');await page.keyboard.press('d');await step(6);
  const trail=await puffs();assert.ok(trail.length>=12&&trail.every(dx=>dx<0),'dash dust trails behind: '+trail);
  await step(40);assert.deepEqual(await puffs(),[],'dust clears');

  // Tall wall: holding into it while falling slows the fall; jump kicks away.
  const air=(x,y)=>run(`p.x=${x};p.y=${y};vy=yrem=xrem=0;adventure.airJump=false`);
  await room('box(100,120,10,112);');await air(93,40);await page.keyboard.down('d');await step(12);
  s=await state();assert.deepEqual(s.wall,{dir:1,hang:false});
  assert.ok(s.vy<=1&&s.y-40<10,'wall slide is slow: '+JSON.stringify(s));
  const held=s;
  await page.keyboard.press('Space');await step(6);
  s=await state();assert.ok(s.x<=held.x-10&&s.y<held.y&&!s.wall,'kicked up and away: '+JSON.stringify(s));
  await step(40);s=await state();
  assert.ok(!s.wall&&s.y>held.y-4,'the same side cannot be climbed by repeating the kick: '+JSON.stringify(s));
  await page.keyboard.up('d');await step(60);
  // Kicking, then steering straight back with a second jump gains no height.
  await air(93,60);await page.keyboard.down('d');await step(4);const from=(await state()).y;
  await page.keyboard.press('Space');await step(3);await page.keyboard.press('Space');
  let top=999;for(let i=0;i<60;i++){await step();const q=await state();if(q.x+7>=99)top=Math.min(top,q.y);}
  assert.ok(top>=from,'returned to the kicked wall no higher than before: '+top+' from '+from);
  await page.keyboard.up('d');await step(60);
  await air(93,40);await page.keyboard.down('d');await step(4);assert.ok((await state()).wall,'landing restores the grab');
  await page.keyboard.up('d');await step(2);assert.equal((await state()).wall,null,'letting go of the direction releases');

  // The wall slide and kick art follow the actual move, facing the wall side.
  const art=()=>run('(()=>{const real=ElenMotion.draw;let move;ElenMotion.draw=(...a)=>{move=a[4];return real(...a)};draw();ElenMotion.draw=real;const q=ElenMotion.parkour(move);return q&&[q.sheet,q.i,q.side]})()');
  assert.deepEqual(await page.evaluate(()=>Promise.all(['wall-slide','slide-to-kick','wall-climb'].map(name=>new Promise(done=>{const i=new Image();i.onload=()=>done([i.naturalWidth,i.naturalHeight]);i.onerror=()=>done(null);i.src='assets/elen/parkour/elen-'+name+'.png'})))),[[1152,96],[1152,96],[1152,96]]);
  for(const [side,key,x] of [[1,'d',93],[-1,'a',120]]){
   await room('box(100,120,10,112);');await run('heldTool=23');await air(x,40);
   await page.keyboard.down(key);await step(14);
   let q=await art();assert.deepEqual([q[0],q[2]],['wall-slide',side]);assert.ok(q[1]>=3,'loops the held frames: '+q);
   await page.keyboard.press('Space');assert.deepEqual(await art(),['slide-to-kick',0,side]);
   const shown=[];for(let n=0;n<14;n++){await step();q=await art();if(!q)break;assert.equal(q[2],side,'the art turns by itself');shown.push(q[1]);}
   assert.deepEqual([...new Set(shown)],[1,2,3,4,5],'tuck, push, fly, recover: '+shown);
   await page.keyboard.up(key);await step(60);assert.equal(await art(),null,'landed');
  }

  // The climb art hangs from the ledge and plays through the in-place climb.
  for(const [side,key,x] of [[1,'d',93],[-1,'a',120]]){
   await room('box(100,120,60,112);');await run('heldTool=23');await air(x,50);
   await page.keyboard.down(key);await step(12);await page.keyboard.up(key);
   assert.deepEqual(await art(),['wall-climb',0,side]);
   const shown=[];for(let n=0;n<60;n++){await step();const q=await art();if(!q)break;assert.equal(q[2],side);shown.push(q[1]);}
   assert.deepEqual([...new Set(shown)],[0,1,2,3,4,5],'grab, pull, knee, crouch, stand: '+shown);
   assert.deepEqual([(await state()).foot,(await state()).ground],[60,true]);
  }

  // Ledge without a jump: hang for a beat, then climb in place.
  const lip=async()=>{await room('box(100,140,60,112);');await air(93,50);await page.keyboard.down('d');await step(12);await page.keyboard.up('d');};
  await lip();
  s=await state();assert.deepEqual(s.wall,{dir:1,hang:true});assert.equal(s.y,58);
  await step(6);assert.equal((await state()).y,58,'still choosing');
  let highest=999;for(let i=0;i<40;i++){await step();highest=Math.min(highest,(await state()).y);}
  s=await state();assert.deepEqual([s.x,s.foot,s.wall,s.ground],[100,60,null,true],'climbed in place: '+JSON.stringify(s));
  assert.equal(highest,44,'an in-place climb never rises above the ledge');

  // Jump: leap up over the lip and land on it. A held jump does not hop again.
  const leap=async()=>{
   let top=999;await page.keyboard.down('Space');
   for(let i=0;i<60;i++){await step();top=Math.min(top,(await state()).y);}
   const q=await state();await page.keyboard.up('Space');
   assert.ok(top<30,'jumped well above the ledge: '+top);
   assert.deepEqual([q.foot,q.ground,q.wall],[60,true,null],JSON.stringify(q));
   assert.ok(q.x>=100,'landed on the ledge: '+q.x);
  };
  await lip();await leap();
  // Jump still counts while the in-place climb is going up.
  await lip();for(let i=0;i<40&&(await state()).y===58;i++)await step();
  assert.ok((await state()).y<58);await leap();
  // Holding away keeps the hang.
  await lip();await page.keyboard.down('a');await step(60);
  assert.deepEqual([(await state()).y,(await state()).wall?.hang],[58,true]);await page.keyboard.up('a');

  // Down releases a hang; holding away plus jump kicks off it.
  await room('box(100,140,60,112);');await air(93,50);await page.keyboard.down('d');await step(12);await page.keyboard.up('d');
  await page.keyboard.press('s');await step(8);
  s=await state();assert.ok(!s.wall&&s.y>58,'released: '+JSON.stringify(s));
  await room('box(100,140,60,112);');await air(93,50);await page.keyboard.down('d');await step(12);await page.keyboard.up('d');
  await page.keyboard.down('a');await step(2);assert.ok((await state()).wall?.hang);
  await page.keyboard.press('Space');await step(5);await page.keyboard.up('a');
  s=await state();assert.ok(!s.wall&&s.x<85,'kick off the ledge: '+JSON.stringify(s));

  // The ledge can break: hands let go.
  await room('box(100,140,60,112);');await air(93,50);await page.keyboard.down('d');await step(12);await page.keyboard.up('d');
  await run('for(let x=100;x<140;x++)for(let y=58;y<70;y++)put(x,y,0);rebuild()');await step(3);
  assert.equal((await state()).wall,null);

  // Attacking lets go.
  await room('box(100,140,60,112);');await air(93,50);await page.keyboard.down('d');await step(12);await page.keyboard.up('d');
  await page.keyboard.press('f');assert.equal((await state()).wall,null);
  assert.deepEqual(errors,[]);
  console.log('PASS slide and wall actions: low gap, forced crawl, slide jump, dash slide, wall slide/kick, ledge hang/climb/release/break');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
