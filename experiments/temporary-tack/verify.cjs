'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {start}=require('./serve.cjs');
const [mode,intent='leave']=process.argv.slice(2);
const primary=bodies=>bodies.reduce((a,v)=>!a||a.n<v.n?v:a,null);
(async()=>{
 const browser=await chromium.launch({headless:true});
 let host;
 try{
  host=await start({test:true});
  const page=await browser.newPage({viewport:{width:390,height:844}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
   window.requestAnimationFrame=()=>1;Math.random=()=>.4;window.inputs=[];
   for(const e of ['keydown','keyup'])addEventListener(e,x=>{
    if(['KeyF','KeyA','KeyD','KeyE'].includes(x.code))inputs.push([e,x.code,x.isTrusted]);
   },true);
  });
  await page.goto(host.trialURL+'frame?mode='+mode);
  const read=()=>page.evaluate(()=>tackProbe.sample()),frames=n=>page.evaluate(n=>tackProbe.advance(n),n);
  const advance=async n=>(await frames(n)).at(-1);
  const held=async(key,fn)=>{await page.keyboard.down(key);try{return await fn();}finally{await page.keyboard.up(key);}};
  const initial=await read(),ready=await advance(5);
  if(mode==='owned'){
   let at=ready;
   await held('KeyA',async()=>{for(let i=0;i<20&&at.x>111;i++)at=await advance(1);});
   assert.ok(at.work&&at.home==='factory'&&at.service==='terrain',JSON.stringify(at));
   await page.keyboard.press('KeyE');
   const dialog=page.locator('#expeditionDialog');
   assert.ok(await dialog.isVisible());
   const pick=dialog.getByLabel('工事する部材',{exact:true}),confirm=dialog.getByRole('button',{name:'工事を確定',exact:true});
   await pick.selectOption('place:1:floor:wood');await confirm.click();
   assert.match(await dialog.getByRole('status').textContent(),/増築しました/);
   const built=await read();
   assert.deepEqual([built.materials.wood,built.parts[0]?.kind,built.joined],[19,'floor',null]);
   assert.deepEqual(errors,[]);
   console.log(JSON.stringify({mode,intent,at,built,inputs:await page.evaluate(()=>inputs)},null,2));return;
  }
  assert.ok(ready.shelf.every(body=>body.x>=92&&body.x<=190),'only bodies originating in this shelf are measured');
  assert.equal(ready.work,false);assert.equal(ready.home,null);assert.equal(ready.ground,true);
  assert.equal(primary(ready.shelf).f,0,'the actual loose object has no foundation before the hit');
  await page.keyboard.press('KeyF');
  const shot=await frames(76),first=shot.find(s=>s.contact),supported=shot.at(-1);
  assert.ok(first&&first.contact.feet===0);
  if(mode==='tack'){
   assert.deepEqual(supported.joined.ends,[154,155]);
   assert.ok(supported.active&&supported.anchoredLoadContacts>0,JSON.stringify(supported));
   assert.ok(supported.shelf.some(b=>b.f===2&&b.low<96));
  }else assert.equal(supported.joined,null);
  let next=null,returnPath=[];
  if(intent==='idle'){
   next=await advance(22);
   assert.ok(next.active&&next.anchoredLoadContacts>0,'leaving it alone retains the actual weight throughout the release-control interval');
  }else if(intent==='release'){
   await page.keyboard.press('KeyF');
   for(let i=0;i<26;i++){
    const s=await advance(1);
    if(s.release){next=s;break;}
   }
   assert.equal(next?.release?.reason,'actual-strike-release','physical second contact removes the real load path');
   returnPath=await held('KeyA',()=>frames(15));
   assert.ok(returnPath.at(-1).x<ready.x&&returnPath.at(-1).hp===100);
   next=await advance(60);
   assert.equal(next.active,false);
   assert.equal(primary(next.shelf).f,0);
   assert.ok(primary(next.shelf).low>=primary(supported.shelf).low+3,'real shelf sags into a different raster row after release');
   assert.equal(next.anchoredLoadContacts,0,'load may follow the shelf; no part remains connected to the fixed seam');

  }else{
   let step=supported;
   await held('KeyD',async()=>{for(let i=0;i<32&&!step.marked;i++){step=await advance(1);returnPath.push(step);}});
   next=step;
   const atInspection=next.marked&&next.ground&&next.y>=94&&next.y<=96;
   if(mode==='tack')assert.ok(next.active&&atInspection&&next.anchoredLoadContacts>0,JSON.stringify(next));
   else assert.ok(!atInspection,'no flat access under the carried load without the joint');
  }
  const inputs=await page.evaluate(()=>window.inputs);
  assert.ok(inputs.every(e=>e[2]));
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({mode,intent,initial,ready,first,supported,next,returnPath,inputs},null,2));
 }finally{await browser.close();await host?.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
