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
    createStereoPanner(){return this.node('pan',{pan:param()})}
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

  assert.ok(await run('noiseNodes().at(-1).out.out.out.pan.events[0][0]>0'),'break to the right of player');
  const timbres=await run(`
   [2,4,6,7].map(m=>{
    audio.currentTime+=.1;
    fractureSound(50,m,95,80);
    return lastCue();
   });
  `);
  assert.equal(new Set(timbres.map(t=>t.hz)).size,4,'different materials at equal break count and range');
  assert.equal(new Set(timbres.map(t=>t.peak)).size,1,'material changes tone, not event strength');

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
  // Compare actual stereo samples. Offline contexts queue nodes before rendering,
  // so expose a running clock to the game's live-context guard only.
  const samples=await run(`
   (async()=>{
    soundOn=true;
    const render=async(earX,wallOwner=null,mono=false)=>{
     woodFixture();p.x=earX-p.w/2;p.y=80-p.h*.3;
     if(wallOwner!==null)for(let x=72;x<79;x++)for(let y=64;y<=96;y++)put(x,y,2,wallOwner);
     audio=new OfflineAudioContext(2,12000,48000);
     Object.defineProperty(audio,'state',{value:'running'});
     if(mono)audio.createStereoPanner=undefined;
     noiseBuffer=audio.createBuffer(1,12000,audio.sampleRate);
     const data=noiseBuffer.getChannelData(0);
     let seed=1;
     for(let i=0;i<data.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;data[i]=seed/2147483648-1}
     lastFractureAt=-1;
     const {chips}=impact(95,80,10,1,{ux:1,uy:0});
     const rendered=await audio.startRendering();
     const rms=channel=>Math.sqrt(rendered.getChannelData(channel).reduce((s,v)=>s+v*v,0)/rendered.length);
     const left=rms(0),right=rms(1);
     return {left,right,level:Math.hypot(left,right),chips};
    };
    return [await render(55),await render(135),await render(5),await render(55,0),await render(55,1),await render(55,-1),await render(55,null,true)];
   })()
  `);
  const [right,left,far,screened,body,loose,mono]=samples;
  assert.ok(right.chips>0&&samples.every(s=>s.chips===right.chips),'same real fracture');
  assert.ok(right.right>right.left*1.4&&left.left>left.right*1.4,'both noise and bass follow source direction');
  assert.ok(far.level<right.level*.85&&screened.level<right.level*.8,'distance and solid obstruction attenuate sound');
  assert.deepEqual(screened,body,'static terrain and connected bodies screen the same ray');
  assert.deepEqual(right,loose,'loose debris leaves the signal unchanged');
  assert.ok(mono.left>0&&mono.left===mono.right,'fallback without stereo panner stays audible');
  assert.deepEqual(errors,[]);
  console.log('Fracture RMS [L,R]',samples.map(s=>[s.left,s.right]));
  console.log('PASS FX-009: real break counts, materials, stereo position and obstruction; wave aggregation, mute, unlock and shared voice cleanup');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
