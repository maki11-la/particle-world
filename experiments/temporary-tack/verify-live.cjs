'use strict';
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {chromium}=require('playwright');
const {start}=require('./serve.cjs');

const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const stockHash='52a30e3c6b194b25f568a2eb8570f6f47922a154c2ef2cee09b9d4ff3579a954';
const marker='iframe[title="仮止め打ちの試験室"]';
const controls=frame=>frame.locator('#temporaryTackStatus');
const read=frame=>frame.evaluate(()=>window.tackProbe.sample());
async function wait(frame,start,delta){
 await frame.waitForFunction(target=>window.tackProbe.sample().tick>=target,start+delta,{timeout:15_000});
 return read(frame);
}
async function readAfterFrames(frame){
 const ready=await read(frame);
 await frame.evaluate(()=>new Promise(resolve=>{
  let remaining=90;
  function present(){if(--remaining)requestAnimationFrame(present);else resolve();}
  requestAnimationFrame(present);
 }));
 const still=await read(frame);
 assert.deepEqual(still,ready,'the whole trial waits through real animation frames');
 return still;
}
async function startViaShell(page,{touch=false,retry=false}={}){
 const button=page.getByRole('button',{name:retry?'もう一度':'試す',exact:true});
 await (touch?button.tap():button.click());
 const frame=await (await page.waitForSelector(marker)).contentFrame();
 await controls(frame).waitFor();
 await page.waitForFunction(()=>document.activeElement?.tagName==='IFRAME');
 return frame;
}
const position=sample=>[sample.x,sample.y,sample.hp];
const storageError=frame=>frame.evaluate(()=>{
 try{ void window.localStorage.length; return null; }
 catch(error){return error.name;}
});

(async()=>{
 const browser=await chromium.launch({headless:true});
 let host,publicHost;
 try{
  host=await start({test:true});publicHost=await start();
  const errors=[];
  const context=await browser.newContext({viewport:{width:1024,height:820}});
  const page=await context.newPage();
  page.on('pageerror',error=>errors.push(error.message));
  // A fixed random seed is convenient, but real requestAnimationFrame and real
  // performance.now are left alone: no clock or sim advancement comes from the test.
  await page.addInitScript(()=>{Math.random=()=>.4;});
  const app=await page.request.get(host.url+'/index.html');
  assert.equal(hash(await app.body()),stockHash,'ordinary route is exact campaign bytes');
  await page.goto(host.trialURL);
  await page.evaluate(()=>{
   localStorage.setItem('particle-world-expedition-v1','campaign-primary-sentinel');
   localStorage.setItem('particle-world-expedition-v1-backup','campaign-backup-sentinel');
   localStorage.setItem('particle-world:touch-move-v1','buttons');
  });
  const snapshot=()=>page.evaluate(()=>Object.fromEntries(Object.entries(localStorage)));
  const original=await snapshot();
  let frame=await startViaShell(page);
  assert.equal(await storageError(frame),'SecurityError','frame cannot access native campaign storage');
  const ready=await readAfterFrames(frame);
  assert.ok(ready.ground&&!ready.active&&!ready.contact,'starting shelf remains ready while player reads');
  await page.keyboard.press('KeyF');
  try{await frame.waitForFunction(()=>window.tackProbe.sample().active,undefined,{timeout:7000});}
  catch(error){console.error({ready,after:await read(frame)});throw error;}
  const bound=await read(frame);
  const settled=await wait(frame,bound.tick,45);
  assert.ok(settled.active&&settled.anchoredLoadContacts>0,JSON.stringify(settled));
  await page.keyboard.down('KeyD');
  try{await frame.waitForFunction(()=>window.tackProbe.sample().marked,undefined,{timeout:7000});}
  catch(error){console.error(JSON.stringify({ready,bound,settled,after:await read(frame)}));throw error;}
  finally{await page.keyboard.up('KeyD');}
  const low=await read(frame);
  assert.ok(low.active&&low.marked&&low.y>=94&&low.hp===100,JSON.stringify(position(low)));
  assert.deepEqual(await snapshot(),original);

  // Replacing a live frame with one tap/click discards its physical and save state.
  const old=frame;
  frame=await startViaShell(page,{retry:true});
  assert.ok(old.isDetached());
  assert.ok(await read(frame).then(s=>s.x===ready.x&&!s.active&&!s.contact&&!s.release));
  await page.getByLabel('試す条件').selectOption('stock');
  frame=await startViaShell(page,{retry:true});
  const stockReady=await readAfterFrames(frame);
  assert.ok(stockReady.ground&&stockReady.x===ready.x);
  await page.keyboard.press('KeyF');
  await frame.waitForFunction(()=>window.tackProbe.sample().contact,undefined,{timeout:7000});
  const stockHit=await read(frame);
  assert.deepEqual([stockHit.contact.x,stockHit.contact.y],[bound.contact.x,bound.contact.y]);
  const beforeWalk=await wait(frame,stockHit.tick,45);
  await page.keyboard.down('KeyD');
  let stock;
  try{stock=await wait(frame,beforeWalk.tick,50);}finally{await page.keyboard.up('KeyD');}
  assert.ok(!stock.active&&stock.anchoredLoadContacts===0&&!(stock.marked&&stock.y>=94),JSON.stringify(position(stock)));
  assert.ok(stock.x>ready.x,'the real D command does move the stock player');
  await page.getByRole('button',{name:'終了',exact:true}).click();
  assert.equal(await page.locator(marker).count(),0);
  assert.equal(await page.locator('#play').evaluate(b=>document.activeElement===b),true);
  await page.reload();
  assert.equal(await page.locator(marker).count(),0);
  assert.deepEqual(await snapshot(),original);

  // Direct visits are sandboxed at the response level too, not just by shell markup.
  const direct=await context.newPage();
  const response=await direct.goto(host.trialURL+'frame?mode=owned');
  assert.match(response.headers()['content-security-policy'],/^sandbox allow-scripts;/);
  assert.equal(await storageError(direct),'SecurityError');
  await direct.reload();
  assert.equal(await storageError(direct),'SecurityError');
  assert.deepEqual(await snapshot(),original);
  await direct.close();
  assert.equal((await page.request.get(host.trialURL+'frame?mode=tack&mode=stock')).status(),400);
  assert.deepEqual(errors,[]);

  // Verify the actual non-probe runner and stock touch input, not a simulated DOM click.
  const phone=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  phone.on('pageerror',error=>errors.push(error.message));
  await phone.goto(publicHost.trialURL);
  let touchFrame=await startViaShell(phone,{touch:true});
  assert.equal(await touchFrame.evaluate(()=>window.tackProbe),undefined);
  assert.equal(await storageError(touchFrame),'SecurityError');
  await touchFrame.locator('#hitButton').tap();
  await controls(touchFrame).getByText(/棚を仮止めした/).waitFor({timeout:7000});
  const replaced=touchFrame;
  touchFrame=await startViaShell(phone,{touch:true,retry:true});
  assert.ok(replaced.isDetached());
  assert.match(await controls(touchFrame).textContent(),/待機中/);
  await touchFrame.locator('#hitButton').tap();
  await controls(touchFrame).getByText(/棚を仮止めした/).waitFor({timeout:7000});
  await phone.getByRole('button',{name:'終了',exact:true}).tap();
  assert.equal(await phone.locator(marker).count(),0);
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({tack:position(low),stock:position(stock),anchoredLoadContacts:low.anchoredLoadContacts,
   directSandbox:true,reloadAndRepeat:true,untouchedCampaignStorage:true,touchAttackTwice:true,nativeRAF:true}));
 }finally{await browser.close();await host?.close();await publicHost?.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
