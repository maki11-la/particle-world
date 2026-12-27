const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness(),page=h.page,errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 try{
  await page.addInitScript(()=>{
   window.requestAnimationFrame=()=>1;
   window.testHidden=false;window.timerCalls=0;
   Object.defineProperty(document,'hidden',{get:()=>window.testHidden});
   for(const name of ['setTimeout','setInterval']){
    const start=window[name];window[name]=(...args)=>{window.timerCalls++;return start(...args)};
   }
   const param=()=>({events:[],setValueAtTime(v,t){this.events.push([v,t])},
    exponentialRampToValueAtTime(v,t){this.events.push([v,t])}});
   window.AudioContext=undefined;
   // Exercise the legacy WebKit constructor fallback and stable graph
   // behavior without depending on a headless audio output device.
   window.webkitAudioContext=class{
    constructor(){this.currentTime=0;this.sampleRate=8000;this.state='suspended';this.nodes=[];this.buffers=[];this.destination={}}
    resume(){this.state='running';return Promise.resolve()}
    node(kind,fields){
     const n={kind,...fields,connect(out){this.out=out},disconnect(){this.disconnected=true},
      start(t){this.started=t},stop(t){this.stopped=t??this.started}};
     this.nodes.push(n);return n;
    }
    createBuffer(channels,length,sampleRate){
     const data=new Float32Array(length),buffer={channels,length,sampleRate,getChannelData:()=>data};
     this.buffers.push(buffer);return buffer;
    }
    createBufferSource(){return this.node('source')}
    createGain(){return this.node('gain',{gain:param()})}
    createBiquadFilter(){return this.node('filter',{frequency:param(),Q:{}})}
    createOscillator(){return this.node('tone',{frequency:param()})}
   };
  });
  await page.setViewportSize({width:390,height:844});
  await page.goto(h.url+'/?scene=adventure&terrain=classic&seed=10');
  const tick=()=>run('frame(last||1)');
  const now=()=>run("({mode:expeditionAudio?.mode??null,live:audio?.nodes.filter(n=>n.loop&&n.started!==undefined&&n.stopped===undefined&&!n.disconnected).length??0})");
  async function expect(mode){assert.deepEqual(await now(),{mode,live:mode?1:0})}
  await tick();await tick();
  await expect(null);
  assert.equal(await run('audio'),null,'opening an expedition with no gesture cannot create a context');

  await page.locator('button[data-key="left"]').click();await tick();await expect('combat');
  assert.equal(await run('audioVoices'),0,'the continuous bed does not occupy any of the 8 effect voices');
  const combat=await run(`(()=>{
   window.firstCombat=expeditionAudio;window.initialCtx=audio;
   const {source,gain}=expeditionAudio,b=source.buffer,x=b.getChannelData(0);
   const rms=Math.sqrt(x.reduce((a,v)=>a+v*v,0)/x.length);
   return {mono:b.channels,samples:b.length,rate:b.sampleRate,loop:source.loop,
    peak:gain.gain.events.at(-1)[0],rms,seam:Math.abs(x[0]-x.at(-1))};
  })()`);
  assert.deepEqual([combat.mono,combat.samples,combat.rate,combat.loop],[1,80640,12000,true]);
  assert.ok(combat.rms>.08&&combat.rms<.24&&combat.peak<.05&&combat.seam<.001,'bounded audible rhythm, low mix, seamless boundary');
  await tick();await tick();assert.equal(await run('expeditionAudio===firstCombat'),true,'no per-frame source churn');

  await run('enemies.forEach(e=>{e.hp=0});expeditionStep()');await tick();await expect('ambience');
  const ambient=await run(`(()=>{
   window.firstAmbience=expeditionAudio;
   const {source,gain}=expeditionAudio,x=source.buffer.getChannelData(0);
   return {samples:x.length,peak:gain.gain.events.at(-1)[0],different:source.buffer!==firstCombat.source.buffer,
    rms:Math.sqrt(x.reduce((a,v)=>a+v*v,0)/x.length),seam:Math.abs(x[0]-x.at(-1)),
    oldClean:firstCombat.source.disconnected&&firstCombat.gain.disconnected&&firstCombat.source.stopped===0};
  })()`);
  assert.equal(ambient.samples,72000);
  assert.ok(ambient.different&&ambient.oldClean&&ambient.peak<combat.peak&&ambient.rms>.07&&ambient.seam<.05,
   'different quieter seamless loop, combat graph fully disposed');

  await page.locator('#pauseToggle').click();await expect(null);
  assert.equal(await run('firstAmbience.source.disconnected&&firstAmbience.gain.disconnected'),true);
  await tick();await expect(null);
  await page.getByRole('button',{name:'再開',exact:true}).click();await expect('ambience');
  assert.equal(await run('expeditionAudio.source.buffer===firstAmbience.source.buffer'),true,'rebuild only the graph after pause');

  await run("window.testHidden=true;document.dispatchEvent(new Event('visibilitychange'))");await expect(null);
  await tick();await expect(null);
  await run("window.testHidden=false;document.dispatchEvent(new Event('visibilitychange'))");
  await tick();await expect('ambience');

  await page.getByRole('button',{name:'効果音 ON',exact:true}).click();await expect(null);
  await tick();await expect(null);
  await page.getByRole('button',{name:'効果音 OFF',exact:true}).click();await tick();await expect('ambience');
  await run("dispatchEvent(new Event('pagehide'))");await expect(null);await tick();await expect(null);
  await run("dispatchEvent(new Event('pageshow'))");await tick();await expect('ambience');

  await run("battle.result='win'");await tick();await expect(null);
  await run('expeditionInit()');await tick();await expect('combat');
  assert.equal(await run('expeditionAudio.source.buffer===firstCombat.source.buffer'),true);
  await run('init()');await expect(null);await tick();await expect(null);
  assert.equal(await run('audio===initialCtx&&audio.buffers.length===3'),true,'one existing effect buffer and two reusable loop buffers');
  assert.equal(await run('audio.nodes.every(n=>n.disconnected)'),true,'every created loop node is detached');
  const initialNodes=await run(`(()=>{
   expeditionInit();audio.createGain=()=>{throw new Error('device interruption')};return audio.nodes.length;
  })()`);
  await tick();await tick();await tick();await expect(null);
  assert.equal(await run('audio.nodes.length'),initialNodes+1,'do not repeatedly rebuild a failed graph');
  assert.equal(await run('audio.nodes.at(-1).disconnected'),true,'failure detaches even partially created nodes');
  assert.equal(await run('timerCalls'),0,'audio has no deferred timers after it stops');
  assert.deepEqual(errors,[]);
  console.log('PASS FX-010: original exploration/combat loops; gesture and WebKit fallback, bounded graphs, pause, mute, hiding, scene and timer cleanup');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
