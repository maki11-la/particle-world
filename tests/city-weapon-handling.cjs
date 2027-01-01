const assert=require('node:assert/strict'),{harness}=require('./harness.cjs');
const fs=require('node:fs'),path=require('node:path');
(async()=>{const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;Math.random=()=>.4;let ms=0;performance.now=()=>++ms*.05});
  await page.setViewportSize({width:1104,height:720});
  const run=s=>page.evaluate(s=>window.__test.run(s),s);
  async function boot(mode='city'){
   await page.goto(h.url);await page.evaluate(()=>localStorage.clear());
   await page.goto(h.url+'/?scene=adventure&seed=456&terrain='+mode);
   await page.waitForFunction(mode=>window.__test?.run(mode==='city'?'!!adventure?.stream':'!!adventure'),mode);
  }
  const evidence=[],preview=process.env.PREVIEW_DIR;
  if(preview)fs.mkdirSync(preview,{recursive:true});
  const snap=async name=>{if(preview)await page.locator('#game').screenshot({path:path.join(preview,name+'.png')});};
  for(const place of ['inside','street'])for(const weapon of ['blade','boostHammer','chainBlade'])for(const sizeOnly of [false,true]){
   await boot();
   const setup=await run(`(()=>{const id='handling-probe',weapon=${JSON.stringify(weapon)},insideRoom=${place==='inside'};
    // A/B the same actual city. For the old-size control only, return the
    // original unscaled item. Test code does not modify a production pose.
    if(!${sizeOnly})cityWeapon=v=>v;
    profile.inventory.push({id,base:weapon,rarity:0,level:1,affixes:[]});Expedition.equip(profile,id);applyEquipment(false);
    let st=adventure.stream,seed=profile.world.seed,b=WorldCity.plans(seed,1240,2600)[0].buildings[0],k=enemyKinds.scout;
    streamRecord(st);streamLoad(st,b.x+WorldCity.envelope(b).landing+8,b.floor-b.rise-p.h);enemies=[];st.ecoSites=[];vy=0;p.dir=1;
    function candidate(x,y,dir){
     p.x=x-st.x;p.y=y-st.y;p.dir=dir;if(!grounded()||enemyTerrain(p.x,p.y,p.w,p.h))return null;
     const ex=p.x+dir*(insideRoom?13:18),ey=p.y+p.h-k.h;if(enemyTerrain(ex,ey,k.w,k.h))return null;
     if(!lineClear(p.x+p.w*.5,p.y+p.h*.5,ex+k.w*.5,ey+k.h*.5))return null;
     const o=grip();let ceiling=false;
     for(let a=insideRoom?-2:-5;a<=(insideRoom?12:20);a++)for(let dy=insideRoom?-4:-8;dy<=(insideRoom?3:5);dy++)if(solidAt(Math.round(o.x+dir*a),Math.round(o.y+dy)))return null;
     for(let a=0;a<=18;a++)for(let dy=-22;dy<=-10;dy++)ceiling||=solidAt(Math.round(o.x+dir*a),Math.round(o.y+dy));
     if(ceiling!==insideRoom)return null;
     if(!insideRoom){for(let a=-8;a<=30;a++)for(let dy=-25;dy<=6;dy++)if(solidAt(Math.round(o.x+dir*a),Math.round(o.y+dy)))return null;}
     return [x,y,dir,ex+st.x,ey+st.y];
    }
    let found;
    if(insideRoom){for(let l=0;l<b.levels&&!found;l++)for(let x=b.x+3;x<b.x+b.w-7&&!found;x++)for(const dir of [1,-1]){found=candidate(x,b.floor-b.rise*l-p.h,dir);if(found)break;}}
    else for(let x=b.x+b.w+165;x<st.x+W-35&&!found;x+=2){const d=WorldCity.plans(seed,x,x+1)[0],road=d&&WorldCity.roadAt(d,x);if(road)found=candidate(x,road.f-p.h,1);}
    if(!found)throw Error('no real room/street test position');
    streamRecord(st);streamLoad(st,found[0],found[1]);enemies=[];st.ecoSites=[];p.dir=found[2];vy=0;for(let i=0;i<3;i++)sim();
    // Use the real site record as the world does. A lethal rubble hit now
    // reaches the reward/persistence path, which requires a registered site.
    const site={id:found[3]+','+(found[1]+p.h),kind:'city',enemyKind:'scout',enemyOnly:true,x:found[3],f:found[1]+p.h};
    const rec=ecoState(site);Object.assign(rec,{enemyKind:'scout',x:found[3],y:found[4]});ecoEnemy(site,rec,true);
    const e=enemies[0];if(!e)throw Error('native actor fixture blocked');e.state='stun';e.stun=120;
    snapExpeditionView();draw();
    const v=effectiveTool(),q=displayedPoseRaw(),style=selectSwing(v),source={v,dir:p.dir,variant:0,aim:style.aim,chainSword:{room:adventure.room}};
    // All intended original movement samples must be bitwise equal for
    // the two item sizes, before real collision can adjust accepted poses.
    const path=v.special==='chain'?chainSwordPhases.flatMap(phase=>Array.from({length:5},(_,i)=>chainSwordHand(source,phase,i/4))):v.gunblade?Array.from({length:GunbladeBodyMotion.duration(0)+1},(_,i)=>[GunbladeBodyMotion.pose(source,i),GunbladeBodyMotion.sample(source,i)]):weaponMotion(v,style.aim,0);
    return {hp:e.hp,loc:[st.x+p.x,st.y+p.y],dir:p.dir,kind:v.special||'gunblade',n:v.pixels.length,len:v.length,idle:q.pose,path};
   })()`);
   const label=(sizeOnly?'smaller':'original')+'-'+place+'-'+weapon;
   if(weapon==='blade')await snap(label+'-idle');
   await page.keyboard.press('KeyF');
   let started=false,ended=false,maxAge=0,duration=0,blocked=0,overlap=0,low=Infinity,high=-Infinity,hit=false,authored=false,nativeLinks=null,frames=0;
   for(let i=0;i<120;i++){
    const f=await run(`(()=>{sim();draw();let s=activeSwing;if(!s)return null;
     const chain=s.chainSword,visible=!chain||!chain.concealed&&!chainSwordObstruction(s,chain.frame);
     const pts=chain?chain.frame.parts.flatMap((part,i)=>chain.sections[i].pixels.map(c=>posePoint(s,c,part.pose,part.start))):s.pixels.map(c=>posePoint(s,c,s.pose,s.origin));
     return {hp:enemies[0]?.hp,hit:!!s.hit,authored:!!s.authored,age:s.age,duration:s.duration,blocked:!!s.wallRebound,overlap:visible?pts.filter(q=>solidAt(Math.round(q.x),Math.round(q.y))).length:0,low:Math.min(...pts.map(q=>q.y+adventure.stream.y)),high:Math.max(...pts.map(q=>q.y+adventure.stream.y)),links:chain?[chain.frame.parts.length,Math.hypot(chain.frame.parts[0].end.x-chain.frame.parts[0].start.x,chain.frame.parts[0].end.y-chain.frame.parts[0].start.y),chain.physics.gapCap]:null};
    })()`);
    if(f){started=true;frames++;maxAge=Math.max(maxAge,f.age);duration=f.duration;blocked+=Number(f.blocked);overlap+=f.overlap;low=Math.min(low,f.low);high=Math.max(high,f.high);hit||=f.hit;authored||=f.authored;if(f.links)nativeLinks=f.links;}
    if(weapon==='blade'&&i<30)await snap(label+'-frame'+String(i).padStart(3,'0'));
    if(!f&&i>=29){ended=true;break;}
   }
   const hp=await run('enemies[0]?.hp??0'),{path:intended,...brief}=setup;
   const result={place,weapon,sizeOnly,setup:brief,hp,started,ended,maxAge,duration,blocked,overlap,low,high,hit,authored,nativeLinks,frames,intended};
   const {intended:_,...summary}=result;console.log(JSON.stringify(summary));evidence.push(result);
   assert.equal(overlap,0,'visible accepted sprite never overlaps solid');
   if(started)assert.ok(ended);
   if(weapon==='chainBlade'&&started){assert.equal(nativeLinks[0],5);assert.ok(Math.abs(nativeLinks[1]-3*(sizeOnly?.72:1))<1e-6);assert.ok(Math.abs(nativeLinks[2]-15*(sizeOnly?.72:1))<1e-6,'swing gap cap scales without changing the intended motion');}
   if(weapon==='blade'&&started){assert.equal(duration,24);assert.ok(authored,'same authored whole-body motion indoors and outdoors');}
   if(place==='street')assert.ok(started&&ended&&hit&&hp<setup.hp,'live original-motion attack must affect the native actor on an open street');
  }
  for(const place of ['inside','street'])for(const weapon of ['blade','boostHammer','chainBlade']){
   const a=evidence.find(r=>r.weapon===weapon&&r.place===place&&!r.sizeOnly),b=evidence.find(r=>r.weapon===weapon&&r.place===place&&r.sizeOnly);
   assert.deepEqual(a.setup.loc,b.setup.loc);assert.deepEqual(a.setup.idle,b.setup.idle);assert.deepEqual(a.intended,b.intended,'original intended pose / authored body samples unchanged');
   assert.ok(b.setup.n<a.setup.n&&b.setup.len<a.setup.len);
   if(a.started&&b.started)assert.equal(a.duration,b.duration);
  }
  for(const weapon of ['blade','boostHammer','chainBlade']){const a=evidence.find(r=>r.weapon===weapon&&r.place==='inside'&&r.sizeOnly),b=evidence.find(r=>r.weapon===weapon&&r.place==='street'&&r.sizeOnly);assert.equal(a.setup.n,b.setup.n);assert.equal(a.setup.len,b.setup.len);}
  await boot('natural');assert.equal(await run('effectiveTool().length'),24);assert.equal(await run('!!effectiveTool().cityScale'),false);
  assert.deepEqual(errors,[]);console.log('PASS city weapon mesh/collision scale only, original intended motion + idle and open-area attack retained; real cramped contacts measured without bypass');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exit(1)});
