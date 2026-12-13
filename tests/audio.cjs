const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness();const run=code=>h.page.evaluate(code=>window.__test.run(code),code);
 try{
  await h.page.goto(h.url+'/?scene=adventure');
  await h.page.keyboard.press('f');await h.page.waitForTimeout(100);
  assert.equal(await run('audio?.state'),'running','gesture unlocks persistent Web Audio context');
  assert.ok(await run('noiseBuffer.length')>0);
  // Stop fresh collision sounds while checking the lifetime of this batch.
  const voices=await run('gamePaused=true;for(let i=0;i<100;i++)swingSound(3,6);audioVoices');assert.ok(voices<=8,'synthesis is bounded');
  await h.page.waitForTimeout(500);assert.equal(await run('audioVoices'),0,'ended effect sources release voices');
  await run('gamePaused=false;window.originalAudio=audio;audio.suspend()');await h.page.keyboard.press('f');await h.page.waitForTimeout(50);assert.equal(await run('audio.state'),'running','gesture resumes suspended audio');
  await h.page.getByRole('button',{name:'効果音 ON',exact:true}).click();assert.equal(await run('soundOn'),false);await h.page.waitForTimeout(250);
  assert.equal(await run('swingSound(5,6);audioVoices'),0);
  await h.page.getByRole('button',{name:'効果音 OFF',exact:true}).click();
  await h.page.getByRole('button',{name:'破壊テスト',exact:true}).click();assert.equal(await run('audio===window.originalAudio'),true,'demo transitions reuse audio context');
  console.log('PASS audio lifecycle: gesture unlock/resume, bounded voices, source cleanup, mute, context reuse; perceptual playback unverified');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
