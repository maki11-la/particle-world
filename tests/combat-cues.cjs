const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
const KINDS=['scout','guard','gunner','charger','shield'];
const WIND={scout:26,guard:39,gunner:35,charger:24,shield:32};
const BODY={scout:'#c45e35',guard:'#a44935',gunner:'#d2b75e',charger:'#b36d42',shield:'#548ba9'};
const BOXES={
 scout:{x:102,y:81,w:18,h:14},
 guard:{x:103.5,y:81,w:23.5,h:18},
 gunner:{x:104,y:86,w:72,h:3},
 charger:{x:105,y:82,w:44,h:13},
 shield:{x:103,y:81,w:19,h:17}
};
function rgb(hex){return [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));}
function channel(v){v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;}
function luminance(hex){const [r,g,b]=rgb(hex).map(channel);return .2126*r+.7152*g+.0722*b;}
function contrast(a,b){const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);}
function near(a,b,tolerance=10){return a.slice(0,3).every((v,i)=>Math.abs(v-b[i])<=tolerance);}
(async()=>{
 const h=await harness(),errors=[];h.page.on('pageerror',e=>errors.push(e.message));
 const run=code=>h.page.evaluate(code=>window.__test.run(code),code);
 try{
  await h.page.goto(h.url+'/?scene=adventure&terrain=classic');
  await h.page.waitForTimeout(350);
  assert.equal(await run('!!adventure&&!!battle'),true,'expedition combat is ready');

  // The tell table is data only: stable role colours, silhouettes and marks.
  const tells=await run(`(()=>{const out={};for(const kind of ${JSON.stringify(KINDS)}){const e={kind,state:'wind',timer:10,wind:20};out[kind]=ExpeditionCombat.attackTell(e)}return out})()`);
  const expectedCues={
   scout:{edge:'#ff9d4f',glyph:'slash'},guard:{edge:'#ff5866',glyph:'heavy'},
   gunner:{edge:'#ffe066',glyph:'aim'},charger:{edge:'#ff6f2b',glyph:'charge'},
   shield:{edge:'#7fe3ff',glyph:'brace'}
  };
  for(const kind of KINDS){
   const t=tells[kind];
   assert.ok(t&&t.edge&&t.bar&&t.mark&&t.fill&&t.glyph,kind+' has a complete tell');
   assert.equal(t.edge,expectedCues[kind].edge,kind+' edge colour');
   assert.equal(t.glyph,expectedCues[kind].glyph,kind+' mark shape');
   assert.ok(Number.isFinite(t.lean)&&Number.isFinite(t.crouch)&&Number.isFinite(t.arm),kind+' posture values');
   assert.ok(contrast(t.edge,'#182329')>=3,kind+' edge is readable on the dark page');
   assert.ok(contrast(t.bar,'#182329')>=3,kind+' timer colour is readable on the dark page');
  }
  assert.equal(new Set(KINDS.map(k=>tells[k].edge)).size,KINDS.length,'every role has a distinct colour');
  assert.equal(new Set(KINDS.map(k=>tells[k].glyph)).size,KINDS.length,'every role has a distinct mark');
  assert.equal(new Set(KINDS.map(k=>`${tells[k].lean}/${tells[k].crouch}/${tells[k].arm}`)).size,KINDS.length,'every role has a distinct posture');

  // Cosmetic cues must not alter timing, boxes or actor state.
  const unchanged=await run(`(()=>{const out={};for(const kind of ${JSON.stringify(KINDS)}){const k=enemyKinds[kind],e={kind,state:'wind',timer:k.wind,wind:k.wind,x:100,y:80,w:k.w,h:k.h,attackDir:1,range:k.range};const before=JSON.stringify(e),box=enemyAttackBox(e),tell=ExpeditionCombat.attackTell(e);out[kind]={state:e.state,timer:e.timer,wind:e.wind,box,unchanged:JSON.stringify(e)===before,tell:tell.glyph}}return out})()`);
  for(const kind of KINDS){
   const u=unchanged[kind];
   assert.equal(u.wind,WIND[kind],kind+' wind duration is unchanged');
   assert.equal(u.timer,WIND[kind],kind+' timer is unchanged');
   assert.equal(u.state,'wind',kind+' stays in windup');
   assert.deepEqual(u.box,BOXES[kind],kind+' attack box is unchanged');
   assert.equal(u.unchanged,true,kind+' tell lookup does not mutate the enemy');
  }

  await run('gamePaused=true');
  const stateScript=(kind,state,timer)=>`(()=>{
   const kind=${JSON.stringify(kind)},k=enemyKinds[kind],state=${JSON.stringify(state)};
   const e={id:901,kind,...k,max:k.hp,hp:k.hp,hpTrail:k.hp,x:160,y:80,dir:1,attackDir:1,state,timer:${timer},wind:k.wind,stun:0,flash:0,attackFlash:0,death:0,remX:0,remY:0,vx:0,vy:0};
   enemies=[e];cam=0;
   g.save();g.setTransform(1,0,0,1,0,0);g.fillStyle='#101820';g.fillRect(0,0,c.width,c.height);g.restore();
   drawEnemies();
   const z=enemyAttackBox(e),tell=ExpeditionCombat.attackTell(e),cs=enemyCueScale(),px=Math.round(e.x-cam);
   const hex=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
   const read=(x,y)=>{const d=g.getImageData(x,y,1,1).data;return [d[0],d[1],d[2],d[3]]};
   const match=(c,hex,t=8)=>c.slice(0,3).every((v,i)=>Math.abs(v-hex[i])<=t);
   const bh=Math.max(3,Math.round(3*cs)),bw=Math.max(e.w,10),barY=e.y-13-bh;
   const bar=read(px+2,barY+Math.min(bh-1,2));
   const start=Math.round(z.x-cam),edgeAt=tell.glyph==='aim'?[start+z.w-3,Math.round(z.y)]:[px+e.w+1,Math.round(z.y+z.h-1)];
   const edge=read(edgeAt[0],edgeAt[1]);
   const body=hex(${JSON.stringify(BODY[kind])}),dd=g.getImageData(px-12,e.y-6,e.w+24,e.h+12).data;
   let minX=999,maxX=-1,minY=999,maxY=-1;
   for(let i=0;i<dd.length;i+=4){if(!match(dd.slice(i,i+3),body,2))continue;const p=(i/4)|0,x=px-12+p%(e.w+24),y=e.y-6+((p/(e.w+24))|0);minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y)}
   const s=Math.max(10,Math.round(10*cs));let bx=Math.round(px+e.w+3),by=Math.round(e.y+Math.max(0,e.h*.42-s*.5));
   if(bx+s>V-2)bx=Math.round(px-3-s);if(bx<2)bx=2;by=Math.max(2,Math.min(c.height-s-2,by));
   const md=g.getImageData(bx-1,by-1,s+2,s+2).data;let markCount=0;for(let i=0;i<md.length;i+=4)if(match(md.slice(i,i+3),hex(tell.mark),4))markCount++;
   return {bar,edge,markCount,cs,bh,bw,barY,s,bx,by,state:e.state,timer:e.timer,body:{minX,maxX,minY,maxY},box:z,tell:{edge:tell.edge,bar:tell.bar,mark:tell.mark,glyph:tell.glyph}};
  })()`;

  const signatures=new Set();
  for(const kind of KINDS){
   const tell=tells[kind],timer=Math.floor(WIND[kind]/2),out=await run(stateScript(kind,'wind',timer));
   assert.equal(out.state,'wind',kind+' render keeps windup state');
   assert.equal(out.timer,timer,kind+' render keeps windup timer');
   assert.ok(near(out.bar,rgb(tell.bar)),kind+' timer bar uses its role colour; got '+out.bar.slice(0,3));
   assert.ok(near(out.edge,rgb(tell.edge)),kind+' attack box border uses its role colour; got '+out.edge.slice(0,3));
   assert.ok(out.markCount>=10,kind+' role mark is actually rendered ('+out.markCount+' px)');
   assert.ok(out.body.maxX>out.body.minX&&out.body.maxY>out.body.minY,kind+' body is rendered');
   signatures.add(`${out.body.minX},${out.body.minY},${out.body.maxX},${out.body.maxY}`);
  }
  assert.equal(signatures.size,KINDS.length,'each role renders a distinct windup silhouette');

  // Neutral states show no windup garnish, and the current attack flash is untouched.
  for(const kind of KINDS){
   const out=await run(stateScript(kind,'approach',0));
   assert.equal(out.markCount,0,kind+' shows no role mark outside windup');
   assert.ok(!near(out.bar,rgb(tells[kind].bar)),kind+' shows no windup timer outside windup');
   assert.ok(!near(out.edge,rgb(tells[kind].edge)),kind+' shows no windup border outside windup');
  }
  const flash=await run(stateScript('guard','recover',0));
  assert.equal(flash.markCount,0,'active strike flash does not reuse the windup mark');

  // Real 390px layout: cues grow with the CSS downscale and survive the raster.
  await h.page.setViewportSize({width:390,height:844});
  await h.page.waitForTimeout(120);
  const small=await run(`(()=>{
   gamePaused=true;const kind='shield',k=enemyKinds[kind],e={id:902,kind,...k,max:k.hp,hp:k.hp,hpTrail:k.hp,x:160,y:80,dir:1,attackDir:1,state:'wind',timer:Math.floor(k.wind/2),wind:k.wind,stun:0,flash:0,attackFlash:0,death:0,remX:0,remY:0,vx:0,vy:0};
   enemies=[e];cam=0;
   g.save();g.setTransform(1,0,0,1,0,0);g.fillStyle='#101820';g.fillRect(0,0,c.width,c.height);g.restore();
   drawEnemies();
   const tell=ExpeditionCombat.attackTell(e),cs=enemyCueScale(),r=c.getBoundingClientRect(),px=Math.round(e.x-cam);
   const bh=Math.max(3,Math.round(3*cs)),bw=Math.max(e.w,10),barY=e.y-13-bh,s=Math.max(10,Math.round(10*cs));
   let bx=Math.round(px+e.w+3),by=Math.round(e.y+Math.max(0,e.h*.42-s*.5));if(bx+s>V-2)bx=Math.round(px-3-s);if(bx<2)bx=2;by=Math.max(2,Math.min(c.height-s-2,by));
   window.__cueProbe={V:c.width,H:c.height,bar:{x:px+2,y:barY+Math.min(bh-1,2),hex:tell.bar},mark:{x:bx+.3*s,y:by+.19*s,hex:tell.mark}};
   return {cs,displayWidth:r.width,displayHeight:r.height,naturalWidth:c.width,naturalHeight:c.height,markCss:s/V*r.width,barCss:bh/c.height*r.height};
  })()`);
  assert.deepEqual([small.naturalWidth,small.naturalHeight],[264,132],'physical grid expansion must not shrink the viewport contents');
  assert.ok(small.cs>1.2,'small screen enlarges cue garnish (scale '+small.cs.toFixed(2)+')');
  assert.ok(small.displayWidth<=390,'canvas fits the 390px viewport');
  assert.ok(small.markCss>=6,'role mark is at least 6 CSS px wide on a 390px screen ('+small.markCss.toFixed(2)+')');
  assert.ok(small.barCss>=2,'timer bar is at least 2 CSS px tall on a 390px screen ('+small.barCss.toFixed(2)+')');

  const shot=await h.page.locator('#game').screenshot();
  const raster=await h.page.evaluate(async b64=>{
   const img=new Image();img.src='data:image/png;base64,'+b64;await img.decode();
   const cv=document.createElement('canvas');cv.width=img.width;cv.height=img.height;const x=cv.getContext('2d');x.drawImage(img,0,0);
   const probe=window.__cueProbe,target=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
   function found(p){const tx=p.x/probe.V*img.width,ty=p.y/probe.H*img.height,hex=target(p.hex);let hits=0;
    for(let yy=Math.floor(ty)-4;yy<=Math.ceil(ty)+4;yy++)for(let xx=Math.floor(tx)-4;xx<=Math.ceil(tx)+4;xx++){
     if(xx<0||yy<0||xx>=img.width||yy>=img.height)continue;const d=x.getImageData(xx,yy,1,1).data;
     if(Math.abs(d[0]-hex[0])+Math.abs(d[1]-hex[1])+Math.abs(d[2]-hex[2])<=90)hits++;}
    return hits;}
   return {bar:found(probe.bar),mark:found(probe.mark),width:img.width,height:img.height};
  },shot.toString('base64'));
  assert.ok(raster.bar>0,'role timer colour survives the small-screen raster ('+raster.bar+' px)');
  assert.ok(raster.mark>0,'role mark survives the small-screen raster ('+raster.mark+' px)');

  assert.deepEqual(errors,[]);
  console.log('PASS combat cues: distinct role tells, unchanged boxes/timing, small-screen raster');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
