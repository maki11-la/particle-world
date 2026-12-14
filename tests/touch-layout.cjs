const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');

const layoutKey='particle-world:touch-layout-v1';
const standard=['left','right','hit','context'];
const layouts=[
 ['standard',standard],
 ['action-first',['left','right','context','hit']],
 ['move-right',['hit','context','left','right']],
 ['move-right-swapped',['context','hit','left','right']]
];
const idle=[false,false,false,0,0];
const viewport=[[320,740],[390,844],[740,390]];

(async()=>{
 const h=await harness(),errors=[];
 const mobile=await h.browser.newContext({
  viewport:{width:320,height:740},screen:{width:320,height:740},hasTouch:true,isMobile:true,deviceScaleFactor:1
 });
 try{
  const page=await mobile.newPage(),cdp=await mobile.newCDPSession(page);
  page.on('pageerror',err=>errors.push(err.message));
  await page.addInitScript(key=>{
   window.requestAnimationFrame=()=>1;
   const {getItem,setItem,removeItem}=Storage.prototype;
   function check(name){if(name===key&&window.blockTouchLayout)throw new DOMException('Test blocked storage','SecurityError')}
   Storage.prototype.setItem=function(name,value){check(name);return setItem.call(this,name,value)};
   Storage.prototype.removeItem=function(name){check(name);return removeItem.call(this,name)};
   window.persistedTouchLayout=()=>getItem.call(localStorage,key);
  },layoutKey);
  await page.goto(h.url+'/?scene=adventure');
  const run=code=>page.evaluate(code=>window.__test.run(code),code);
  const row=page.locator('.expeditionTouchRow'),stick=page.locator('#touchStick');
  const context=page.locator('#journeyAction'),attack=page.locator('#hitButton');
  const controls=page.locator('.touchLayoutSettings');
  const order=controls.getByRole('combobox',{name:'ボタンの並び'});
  const size={
   move:controls.getByRole('combobox',{name:'移動の大きさ',exact:true}),
   attack:controls.getByRole('combobox',{name:'攻撃の大きさ',exact:true}),
   context:controls.getByRole('combobox',{name:'状況アクションの大きさ',exact:true})
  };
  const reset=controls.getByRole('button',{name:'配置とサイズを標準に戻す'});
  const status=controls.getByRole('status');
  const checkbox=page.getByRole('checkbox',{name:'左右移動を仮想スティックにする'});
  const resume=()=>page.getByRole('button',{name:'再開',exact:true}).click();
  const settings=async()=>{
   await page.keyboard.press('Escape');
   await controls.locator('summary').click();
  };
  const state=()=>run('[!!keys.right,!!keys.hit,!!keys.jump,controlSources.size,contextSources.size]');
  const saved=()=>page.evaluate(()=>persistedTouchLayout());
  const send=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
  const until=(condition,arg=null)=>page.waitForFunction(condition,arg,{timeout:5000,polling:25});
  const point=async(locator,id=1,bias=0)=>{
   const r=await locator.boundingBox();
   const touch={id,x:r.x+r.width*(.5+bias),y:r.y+r.height/2};
   assert.equal(await locator.evaluate((el,{x,y})=>document.elementFromPoint(x,y)?.closest('button,#touchStick')===el,touch),true);
   return touch;
  };
  async function rotated(width,height,angle=width>height?90:0){
   const landscape=width>height;
   await cdp.send('Emulation.setDeviceMetricsOverride',{
    width,height,deviceScaleFactor:1,mobile:true,screenWidth:width,screenHeight:height,
    screenOrientation:{type:landscape?(angle===270?'landscapeSecondary':'landscapePrimary'):
     (angle===180?'portraitSecondary':'portraitPrimary'),angle}
   });
   await until(([w,h,a])=>innerWidth===w&&innerHeight===h&&screen.orientation.angle===a,[width,height,angle]);
  }
  async function geometry(expected){
   await row.evaluate(el=>el.scrollIntoView({block:'center'}));
   const data=await row.evaluate(el=>{
    const keys=[...el.querySelectorAll('button[data-key],#touchStick')].filter(e=>!e.hidden);
    return {screen:[innerWidth,innerHeight],doc:document.documentElement.scrollWidth,
     keys:keys.map(e=>{
      const {x,y,width,height}=e.getBoundingClientRect();
      return {id:e.dataset.key||'stick',x,y,width,height,
       hittable:document.elementFromPoint(x+width/2,y+height/2)?.closest('button,#touchStick')===e,
       unclipped:e.scrollWidth<=e.clientWidth&&e.scrollHeight<=e.clientHeight};
     })};
   });
   assert.deepEqual(data.keys.map(k=>k.id),expected,'visual controls retain the selected DOM/focus order');
   assert.equal(data.doc,data.screen[0],'the document does not overflow horizontally');
   const available=new Map(data.keys.map(k=>[k.id,k]));
   const before=expected[0]==='left'||expected[0]==='stick';
   const move=data.keys.filter(k=>['left','right','stick'].includes(k.id));
   const other=data.keys.filter(k=>!move.includes(k));
   assert.ok(move.every(m=>other.every(o=>before?m.x+m.width<=o.x+.01:o.x+o.width<=m.x+.01)),
    'movement stays on the selected side of both action buttons');
   for(const [i,a] of data.keys.entries()){
    assert.ok(a.hittable&&a.unclipped&&a.width>=40&&a.height>=40&&a.x>=0&&a.y>=0&&
     a.x+a.width<=data.screen[0]+.01&&a.y+a.height<=data.screen[1]+.01,
    'button is a visible, unobstructed touch target: '+JSON.stringify(a));
    for(const b of data.keys.slice(i+1))
     assert.ok(a.x+a.width<=b.x+.01||b.x+b.width<=a.x+.01||
      a.y+a.height<=b.y+.01||b.y+b.height<=a.y+.01,'controls never overlap: '+a.id+'/'+b.id);
   }
   return available;
  }
  const sizes=boxes=>[...boxes.values()].map(({id,width,height})=>[id,width,height]);
  const gameplaySave=await run('localStorage.getItem(saveKey)');
  const exactDefault=sizes(await geometry(standard));
  assert.equal(await saved(),null);

  // Every group can be enlarged independently, not only the row as a whole.
  for(const [key,ids] of [['move',['left','right']],['attack',['hit']],['context',['context']]]){
   await settings();
   await size[key].selectOption('large');await resume();
   const actual=await geometry(standard);
   for(const [id,w,h] of exactDefault){
    const target=actual.get(id);
    if(ids.includes(id))assert.ok(target.width>=w&&target.height>h,key+' grows the target without narrowing it: '+JSON.stringify([w,h,target]));
    else assert.deepEqual([target.width,target.height],[w,h],`${id} size is unaffected`);
   }
   await settings();await reset.tap();await resume();
   assert.deepEqual(sizes(await geometry(standard)),exactDefault);
   assert.equal(await saved(),null);
  }

  await settings();
  for(const field of Object.values(size))await field.selectOption('large');
  await resume();
  for(const [value,keys] of layouts){
   await settings();await order.selectOption(value);await resume();
   await geometry(keys);
  }
  const expectedArrows=layouts.at(-1)[1],expectedStick=['context','hit','stick'];
  assert.equal(await run('localStorage.getItem(saveKey)'),gameplaySave,'layout settings are separate from gameplay saves');
  const choice=JSON.stringify({order:'move-right-swapped',move:'large',attack:'large',context:'large'});
  assert.equal(await saved(),choice);
  for(const [w,h] of viewport){await rotated(w,h);await geometry(expectedArrows);}
  await rotated(320,740);await page.reload();
  await geometry(expectedArrows);

  // Even with blocked preference writes/removal, the current layout is
  // usable, survives reopening pause, and never overwrites the last save.
  await page.evaluate(()=>{window.blockTouchLayout=true});
  await settings();await order.selectOption('move-right');
  assert.match(await status.textContent(),/このタブ内でのみ有効/);await resume();
  await geometry(layouts[2][1]);
  await settings();assert.equal(await order.inputValue(),'move-right');
  await reset.tap();assert.match(await status.textContent(),/このタブ内でのみ有効/);await resume();
  assert.deepEqual(sizes(await geometry(standard)),exactDefault);
  assert.equal(await saved(),choice);
  await page.reload();await geometry(expectedArrows);

  // Actual movement, attack and contextual jump on three distinct contacts.
  async function hold(mover,bias){
   await run(`cancelPlayerAttack();enemies=[];p.x=30;p.y=96;p.dir=1;cool=dash=vy=xrem=yrem=0;
    adventure.parryUntil=0;adventure.fireUntil=0;adventure.moveTap=null;adventure.airJump=false;refreshExpeditionContext()`);
   await row.evaluate(el=>el.scrollIntoView({block:'center'}));
   const movement=await point(mover,1,bias),jump=await point(context,2),hit=await point(attack,3);
   await send('touchStart',movement);await send('touchStart',movement,jump);await send('touchStart',movement,jump,hit);
   assert.deepEqual(await state(),[true,true,true,3,1],'movement, attack and context are independent touch sources');
  }
  await hold(page.locator('[data-key="right"]'),0);
  await rotated(740,320);
  await until(()=>window.__test.run('controlSources.size')===0);
  assert.deepEqual(await state(),idle,'rotation releases held arrows, attack and context before finger lift');
  await send('touchEnd');await geometry(expectedArrows);

  await settings();await checkbox.check();await resume();
  for(const [w,h] of viewport){await rotated(w,h);await geometry(expectedStick);}
  await rotated(390,844);
  await hold(stick,.19);
  await page.keyboard.down('d');
  assert.deepEqual(await state(),[true,true,true,4,1]);
  await rotated(844,390);
  await until(()=>window.__test.run('controlSources.size')===1);
  assert.deepEqual(await state(),[true,false,false,1,0],'rotation preserves another physical owner of movement');
  assert.equal(await stick.getAttribute('data-direction'),'0');
  await send('touchEnd');
  assert.deepEqual(await state(),[true,false,false,1,0],'a stale contact cannot cancel keyboard movement');
  await page.keyboard.up('d');
  assert.deepEqual(await state(),idle);
  await hold(stick,.19);
  await rotated(844,390,270);
  await until(()=>window.__test.run('controlSources.size')===0);
  assert.deepEqual(await state(),idle,'opposite landscape also releases controls without a viewport resize');
  await send('touchEnd');
  await hold(stick,.19);await send('touchEnd');
  assert.deepEqual(await state(),idle,'fresh three-finger controls release normally in landscape');

  // The layout reset applies to placement/size, not the independent
  // arrows/stick setting or the controls in other demos.
  await rotated(320,740);
  await settings();await reset.tap();await resume();
  assert.equal(await saved(),null);
  assert.equal(await stick.isVisible(),true);
  await geometry(['stick','hit','context']);
  await settings();await checkbox.uncheck();await resume();
  assert.deepEqual(sizes(await geometry(standard)),exactDefault);
  await page.evaluate(key=>localStorage.setItem(key,JSON.stringify({
   order:'__proto__',move:'2px',attack:'anything',context:false
  })),layoutKey);
  await page.reload();assert.deepEqual(sizes(await geometry(standard)),exactDefault);

  await settings();await order.selectOption('move-right-swapped');await resume();
  await page.locator('#combatDemo').click();
  assert.equal(await context.isVisible(),false);
  assert.equal(await page.locator('[data-key="jump"]').isVisible(),true);
  assert.equal(await page.locator('[data-key="dash"]').isVisible(),true);
  const legacy=await row.locator('button[data-key]:visible').evaluateAll(buttons=>buttons.map(b=>b.dataset.key));
  assert.deepEqual(legacy,['left','right','jump','dash','hit']);
  await page.keyboard.press('Escape');assert.equal(await controls.count(),0);await resume();
  await page.goto(h.url+'/?scene=adventure');await geometry(expectedArrows);
  assert.deepEqual(errors,[]);
  console.log('PASS touch layout: bounded ordering and 3 independent sizes, real three-touch arrows/stick, rotation, persistence failure and unchanged defaults/demos');
 }finally{await mobile.close();await h.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
