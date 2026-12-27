const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness(),page=h.page,errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 const strength=page.getByRole('combobox',{name:'画面揺れ',exact:true});
 const dim=async()=>page.evaluate(()=>{
  const m=new DOMMatrixReadOnly(getComputedStyle(document.getElementById('game')).transform);
  return [m.e,m.f];
 });
 try{
  // Drive the real animation frame at a fixed timestamp so camera shake is observable and repeatable.
  await page.addInitScript(()=>{
   window.requestAnimationFrame=fn=>{window.nextGameFrame=fn;return 1};
  });
  await page.setViewportSize({width:320,height:700});
  await page.goto(h.url+'/?scene=adventure&terrain=classic&seed=10');
  assert.equal(await strength.inputValue(),'normal');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),320);
  await page.locator('#soundToggle').click();
  const firstFrame=await run(`(()=>{
   p.dir=1;
   const e=enemies[0];
   e.x=p.x+10;e.y=p.y;
   expeditionParry();hurtPlayer(e);
   const impulse=shake,initialPause=hitPause;
   const snapshot=()=>({x:p.x,y:p.y,vy,cam,recoil,worldTicks:profile.world.clock.ticks,playerHp:battle.hp,enemyHp:e.hp,land:feel.land,slow:feel.slow,hitPause,strongFeel,soundOn,rngState,shake,shakePhase});
   nextGameFrame(1000);
   const world=snapshot();
   window.captureShakeState=snapshot;
   return {world,impulse,initialPause};
  })()`);
  assert.equal(firstFrame.impulse,4.2,'real parry counter starts shake');
  assert.equal(firstFrame.world.shake,4.2*.72,'real frame keeps existing decay');
  assert.equal(firstFrame.initialPause,3);
  assert.equal(firstFrame.world.hitPause,2,'hit pause still runs independently');
  const d=await dim();
  assert.ok(d[0]>1&&d[1]<-.1,'real frame translates the game canvas');
  const phase=firstFrame.world.shakePhase;
  for(const [choice,scale] of [['low',.5],['high',1.5],['normal',1],['off',0]]){
   assert.equal(await strength.selectOption(choice).then(v=>v[0]),choice);
   const magnitude=firstFrame.world.shake*scale;
   const expected=[Math.sin(phase*2.4)*magnitude,Math.cos(phase*1.8)*magnitude*.55].map(f=>Number(f.toFixed(1))||0);
   assert.deepEqual(await dim(),expected);
   assert.deepEqual(await page.evaluate(()=>window.captureShakeState()),firstFrame.world,'strength changes only rendered shake');
  }
  assert.equal(await page.locator('#game').evaluate(el=>el.style.transform),'');
  await page.evaluate(()=>nextGameFrame(1000)); // no simulation time elapsed; the real frame must stay still too
  assert.deepEqual(await dim(),[0,0]);
  assert.equal(await run('strongFeel'),true,'off does not disable hit effects');
  assert.equal(await page.locator('#soundToggle').textContent(),'効果音 OFF','sound toggle unchanged');

  await page.reload();
  assert.equal(await strength.inputValue(),'off','stored preference survives reload');
  await page.evaluate(()=>localStorage.setItem('particle-world:screen-shake','corrupt'));
  await page.reload();
  assert.equal(await strength.inputValue(),'normal','unrecognized preference retains default');
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.reload();
  assert.equal(await strength.inputValue(),'off','defaults to no movement for reduced motion');
  await strength.selectOption('high');await page.reload();
  assert.equal(await strength.inputValue(),'high','explicit user choice takes precedence');
  assert.equal(await run('strongFeel'),false,'system impact effects remain reduced');
  const noStorage=await h.browser.newPage({viewport:{width:320,height:700}});
  noStorage.on('pageerror',e=>errors.push(e.message));
  await noStorage.addInitScript(()=>{
   window.requestAnimationFrame=()=>1;
   Object.defineProperty(window,'localStorage',{get(){throw new Error('disabled')}});
  });
  await noStorage.goto(h.url+'/?scene=adventure&terrain=classic&seed=10');
  const offlineStrength=noStorage.getByRole('combobox',{name:'画面揺れ',exact:true});
  assert.equal(await offlineStrength.inputValue(),'normal','game stays usable without storage');
  await offlineStrength.selectOption('off');
  assert.equal(await noStorage.evaluate(()=>window.__test.run('shakeScale')),0,'still works in this tab');
  await noStorage.close();
  assert.deepEqual(errors,[]);
  console.log('PASS FX-008: rendered shake and independent state, mobile UI, persistence, reduced motion and unavailable storage');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
