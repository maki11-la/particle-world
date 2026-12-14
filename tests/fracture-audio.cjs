const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness(),page=h.page,errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 try{
  // Keep the engine's real audio-graph construction but use a controlled context clock.
  await page.addInitScript(()=>{
   window.requestAnimationFrame=()=>1;
   const param=()=>({events:[],setValueAtTime(v,t){this.events.push([v,t])},
    exponentialRampToValueAtTime(v,t){this.events.push([v,t])}});
   window.AudioContext=class{
    constructor(){this.currentTime=0;this.sampleRate=8000;this.state='suspended';this.nodes=[];this.destination={}}
    resume(){this.state='running';return Promise.resolve()}
    createBuffer(channels,length){return {getChannelData:()=>new Float32Array(length)}}
    node(kind,fields){
     const n={kind,...fields,connect(out){this.out=out},disconnect(){this.disconnected=true},
      start(t){this.started=t},stop(t){this.stopped=t}};
     this.nodes.push(n);return n;
    }
    createBufferSource(){return this.node('noise')}
    createBiquadFilter(){return this.node('filter',{frequency:param(),Q:{}})}
    createGain(){return this.node('gain',{gain:param()})}
    createOscillator(){return this.node('tone',{frequency:param()})}
    finishAll(){for(const n of this.nodes)if(!n.finished&&n.kind==='noise'&&n.started!==undefined){
     n.finished=true;n.onended();
    }}
   };
  });
  await page.goto(h.url+'/?scene=world');
  await run(`
   window.woodFixture=()=>{
    init(1,true);gamePaused=true;
    for(let x=95;x<116;x++)for(let y=70;y<91;y++)put(x,y,4,1);
    rebuild();
   };
   window.woodImpact=force=>{
    woodFixture();
    const result=impact(95,80,force,1,{ux:1,uy:0});
    return {result,scars:[...bondScars],motion:[...strikeMotion],dirty,rngState};
   };
   window.noiseNodes=()=>audio.nodes.filter(n=>n.kind==='noise');
   window.lastCue=()=>{
    const n=noiseNodes().at(-1),env=n.out.out.gain.events;
    return {duration:n.stopped-n.started,peak:env[1][0],hz:n.out.frequency.events[0][0],type:n.out.type,
     tones:audio.nodes.filter(t=>t.kind==='tone'&&t.started===n.started).map(t=>t.frequency.events.map(e=>e[0]))};
   };
  `);
  assert.ok((await run('woodImpact(10)')).result.chips>40);
  assert.equal(await run('audio'),null,'simulation does not unlock or create audio');

  await page.getByRole('button',{name:'効果音 ON',exact:true}).click();
  const muted=await run('woodImpact(10)');
  assert.equal(await run('audio'),null,'muted damage remains silent');
  await page.getByRole('button',{name:'効果音 OFF',exact:true}).click();
  assert.equal(await run('audio.state'),'running');
  assert.equal((await run('woodImpact(.05)')).result.chips,0,'this hit only leaves scars');
  assert.equal(await run('noiseNodes().length'),0,'no fracture cue for damage without a break');

  const small=await run('woodImpact(.13)');
  assert.ok(small.result.chips>0&&small.result.chips<8);
  const light=await run('lastCue()');
  assert.equal(light.type,'bandpass');
  assert.deepEqual(light.tones,[],'a small crack has no bass tail');
  const large=await run('audio.currentTime=1;woodImpact(10)');
  assert.deepEqual(large,muted,'audio leaves material outcome and simulation state unchanged');
  const heavy=await run('lastCue()');
  assert.ok(heavy.hz<light.hz*.45,'large breaks move energy toward lower frequencies');
  assert.ok(heavy.duration>light.duration*1.7&&heavy.duration<=.22);
  assert.ok(heavy.peak>light.peak&&heavy.peak<=.22);
  assert.equal(heavy.tones.length,1);
  assert.ok(heavy.tones[0][0]>heavy.tones[0][1],'large destruction adds a decaying bass tone');

  const wave=await run(`
   audio.finishAll();audio.currentTime=2;woodFixture();
   const initial=noiseNodes().length;
   queueRocketContact(95,80,1,0);
   const contact=pendingRocketContacts[0],counts=[];
   for(let k=0;k<4;k++){tick++;audio.currentTime+=.02;stepGameRockets();counts.push(noiseNodes().length-initial)}
   ({counts,broken:contact.broken});
  `);
  assert.ok(wave.broken>0);
  assert.deepEqual(wave.counts,[1,1,1,2],'rocket keeps immediate contact and one measured cue after all four fronts');

  const limit=await run(`
   audio.finishAll();audio.currentTime=3;
   let first=noiseNodes().length;
   for(let k=0;k<50;k++)fractureSound(50,4);
   const burst=noiseNodes().length-first;
   for(let k=0;k<50;k++){audio.currentTime+=.08;fractureSound(50,4);swingSound(1,6)}
   const live=audioVoices;
   audio.finishAll();
   ({burst,live,voices:audioVoices,nodesClean:audio.nodes.every(n=>n.disconnected)});
  `);
  assert.deepEqual(limit,{burst:1,live:8,voices:0,nodesClean:true},'shared voice limit and graph cleanup');
  await page.getByRole('button',{name:'効果音 ON',exact:true}).click();
  assert.equal(await run('audio.currentTime+=1;let n=noiseNodes().length;woodImpact(10);noiseNodes().length-n'),0);
  assert.deepEqual(errors,[]);
  console.log('PASS FX-009: real break counts drive filtering, decay and bass; wave aggregation, mute, unlock and shared voice cleanup');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
