const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');

const idle=[0,0,false,false];
const widths=[[390,760],[320,700],[740,390]];
const saveMessage=/保存できません（このタブ内のみ保持）/;

(async()=>{
 const h=await harness(),errors=[];
 try{
  for(const [width,height] of widths){
   const mobile=await h.browser.newContext({
    viewport:{width,height},screen:{width,height},hasTouch:true,isMobile:true,deviceScaleFactor:1
   });
   try{
    const page=await mobile.newPage(),cdp=await mobile.newCDPSession(page);
    page.on('pageerror',err=>errors.push(err.message));
    await page.addInitScript(()=>{
     // Step the real simulation deliberately between physical touch events.
     window.requestAnimationFrame=()=>1;
     window.menuTrace=[];
     for(const type of ['pointerdown','pointerup','pointercancel','click'])
      document.addEventListener(type,e=>{
       if(e.pointerType==='touch')menuTrace.push([e.type,e.target.closest?.('button')?.id||e.target.id||e.target.tagName]);
      },true);
     const setItem=Storage.prototype.setItem;
     Storage.prototype.setItem=function(key,value){
      if(window.blockExpeditionSave&&key==='particle-world-expedition-v1')
       throw new DOMException('Test storage quota','QuotaExceededError');
      return setItem.call(this,key,value);
     };
    });
    await page.goto(h.url+'/?scene=adventure');
    const run=code=>page.evaluate(code=>window.__test.run(code),code);
    const pack=page.locator('#packOpen'),objective=page.locator('#objective');
    const action=page.locator('#journeyAction'),map=page.locator('#expeditionMap'),dialog=page.locator('#expeditionDialog');
    const touch=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
    const clearTrace=()=>page.evaluate(()=>{menuTrace.length=0});
    const trace=()=>page.evaluate(()=>menuTrace);
    const controls=()=>run('[contextSources.size,controlSources.size,!!keys.jump,!!keys.dash]');
    const focus=locator=>locator.evaluate(el=>el.scrollIntoView({block:'center',inline:'center'}));
    const hit=async(locator,edge)=>{
     const box=await locator.boundingBox();
     assert.ok(box);
     const point={id:1,x:box.x+box.width/2,y:box.y+(edge==='upper'?2:box.height-2)};
     const actual=await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.closest('button')?.id,point);
     assert.equal(actual,await locator.getAttribute('id'),'touch begins on the visible control after scrolling');
     return point;
    };
    const rows=()=>page.locator('#expeditionBar .buttons button').evaluateAll(buttons=>buttons.map(button=>{
     const {x,y,width,height}=button.getBoundingClientRect();
     return [button.id,x,y,width,height];
    }));
    const reset=(x,dir=1)=>run(`profile.world.terrain=null;expeditionInit();enemies=[];p.x=${x};p.y=96;p.dir=${dir};tick=15;expeditionStep()`);
    const noticeHeight=async()=> (await objective.boundingBox()).height;
    const tabOrder=()=>page.evaluate(()=>{
     const ids=['packOpen','replay','objective','expeditionResult','expeditionMap'];
     const ordered=ids.every((id,i)=>i===0||!!(document.getElementById(ids[i-1])
      .compareDocumentPosition(document.getElementById(id))&Node.DOCUMENT_POSITION_FOLLOWING));
     return ordered&&document.querySelector('#objective').getAttribute('aria-live')==='polite';
    });
    async function releasedPack(before){
     const whileHeld=await rows();
     await touch('touchEnd');
     await page.waitForFunction(()=>menuTrace.some(([type])=>type==='click'));
     const events=await trace();
     assert.equal(await dialog.isVisible(),true,`${width}px: held inventory tap must open the inventory; ${JSON.stringify(events)}`);
     assert.equal(await map.evaluate(el=>el.open),false,'the minimap must not receive the menu tap');
     assert.deepEqual(whileHeld,before,`${width}px: a notice must not shift a held menu button`);
     assert.deepEqual(events,[['pointerdown','packOpen'],['pointerup','packOpen'],['click','packOpen']]);
     await page.keyboard.press('Escape');
     await dialog.waitFor({state:'hidden'});
    }

    // Keep the damaged target visible despite contact collection.
    await run('profile.world.materials.metal=999999');
    await reset(57,-1);
    await focus(pack);
    assert.ok(await page.evaluate(()=>scrollY>0),'test the usual game page scroll, not just a docked control');
    const beforeBench=await rows(),beforeBenchHeight=await noticeHeight();
    const bench=()=>run("groups.find(b=>b.fixture?.id==='hall.bench')?.cells.length");
    assert.equal(await bench(),56);
    await clearTrace();
    await touch('touchStart',await hit(pack,'lower'));
    for(let attempt=0;attempt<5&&!(await objective.textContent()).includes('待合ベンチ');attempt++){
     await page.keyboard.press('KeyF');
     await run('for(let i=0;i<18;i++)sim();tick+=15-tick%15;expeditionStep()');
    }
    assert.ok((await bench())<56,'ordinary melee damages actual station furniture while the finger is down');
    assert.match(await objective.textContent(),/待合ベンチの建材を回収/);
    if(width===390)assert.ok(await noticeHeight()<beforeBenchHeight,'the real Japanese objective shrinks at the failing width');
    await releasedPack(beforeBench);

    // A real save failure grows the live guidance instead of replacing it
    // with a synthetic string. In portrait it takes three lines, not two.
    await reset(35);
    await focus(pack);
    const beforeSave=await rows(),beforeSaveHeight=await noticeHeight();
    assert.doesNotMatch(await objective.textContent(),saveMessage);
    await clearTrace();
    await touch('touchStart',await hit(pack,'upper'));
    await page.evaluate(()=>{window.blockExpeditionSave=true});
    assert.equal(await run('persistProfile()'),false);
    assert.match(await objective.textContent(),saveMessage);
    if(width<500)assert.ok(await noticeHeight()>beforeSaveHeight,'the full save warning wraps in portrait');
    await releasedPack(beforeSave);
    await page.evaluate(()=>{window.blockExpeditionSave=false});
    assert.equal(await run('persistProfile()'),true);
    assert.doesNotMatch(await objective.textContent(),saveMessage);

    async function rotate(w,h,type,angle){
     await cdp.send('Emulation.setDeviceMetricsOverride',{
      width:w,height:h,deviceScaleFactor:1,mobile:true,screenWidth:w,screenHeight:h,
      screenOrientation:{type,angle}
     });
     await page.waitForFunction(([w,h])=>innerWidth===w&&innerHeight===h,[w,h]);
    }
    // A physical rotation may move controls. Releasing at the old contact
    // must not open a new target, and a fresh tap is usable immediately.
    if(width<500){
     await focus(pack);
     await clearTrace();
     await touch('touchStart',await hit(pack,'lower'));
     await rotate(height,width,'landscapePrimary',90);
     await touch('touchEnd');
     assert.equal(await dialog.isVisible(),false);
     assert.equal(await map.evaluate(el=>el.open),false);
     assert.equal(await run('adventure.room'),'hall');
     assert.ok((await trace()).every(([type])=>type!=='click'));
     await pack.tap();
     await dialog.waitFor({state:'visible'});
     await page.keyboard.press('Escape');
     await dialog.waitFor({state:'hidden'});
     await rotate(width,height,'portraitPrimary',0);
    }

    // The live target can change while a contextual jump is held. That
    // earlier gameplay control stays put and does not act a second time.
    await reset(35);
    await focus(action);
    const contextBefore=await action.boundingBox();
    await clearTrace();
    await touch('touchStart',await hit(action,'lower'));
    assert.deepEqual(await controls(),[1,1,true,false]);
    await run('p.x=73;p.y=96;p.dir=1;tick=30;expeditionStep()');
    assert.match(await page.locator('#contextPreview').textContent(),/保守通路・西/);
    assert.deepEqual(await action.boundingBox(),contextBefore);
    assert.equal(await run('adventure.room'),'hall');
    if(width<500)await rotate(height,width,'landscapePrimary',90);
    await touch('touchEnd');
    assert.deepEqual(await controls(),idle);
    assert.equal(await run('adventure.room'),'hall');
    assert.equal(await map.evaluate(el=>el.open),false);
    await focus(action);
    await touch('touchStart',await hit(action,'upper'));
    assert.equal(await run('adventure.room'),'workshop','only a fresh contextual touch takes the actual route');
    await run('tick=45;expeditionStep()');
    await touch('touchEnd');
    assert.equal(await run('adventure.room'),'workshop','holding or releasing does not retrigger the door');
    assert.deepEqual(await controls(),idle);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width<500?height:width);
    assert.equal(await tabOrder(),true,'reading and focus order follow the visible menu and guidance');
   }finally{await mobile.close()}
  }
  assert.deepEqual(errors,[]);
  console.log('PASS touch menu stability: real melee/reflow, save failure, scrolling, rotation and one-shot contextual touch at 320px, 390px and landscape');
 }finally{await h.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
