'use strict';
const assert=require('node:assert/strict'),{chromium}=require('playwright');
const {start}=require('./test-host.cjs');
const path=require('node:path');
// Optional wall-clock complement to verify.cjs; deliberately no mocked clock.
const sleep=ms=>new Promise(done=>setTimeout(done,ms));
(async()=>{
 const h=await start(),b=await chromium.launch({headless:true});
 try{
  for(const route of ['short','long']){
   let passed=false;
   for(let attempt=0;attempt<3&&!passed;attempt++){
    const p=await b.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
    try{
     await p.goto(h.url+h.lab);await p.locator('#play').tap();
     const f=await (await p.locator('#arena iframe').elementHandle()).contentFrame();
     await f.locator('#fulcrumStart').tap();
     assert.equal(await f.evaluate(()=>window.fulcrumProbe),undefined);
     const E=()=>p.keyboard.press('KeyE'),go=async(k,ms)=>{
      await p.keyboard.down(k);try{await sleep(ms);}finally{await p.keyboard.up(k);}
     };
     if(route==='short'){
      await E();await go('ArrowRight',[566,575,590][attempt]);
      await E();await go('ArrowLeft',[306,320,335][attempt]);
      await E();await go('ArrowLeft',425);await sleep(310);
     }else{
      await sleep(4500);await go('ArrowRight',[397,414,407][attempt]);
      await E();await go('ArrowRight',[255,260,240][attempt]);await E();await sleep([250,250,273][attempt]);
      await go('ArrowRight',252);await sleep(390);await go('ArrowLeft',[172,170,180][attempt]);
      await E();await go('ArrowLeft',[455,453,467][attempt]);
      await E();await go('ArrowLeft',548);await sleep(350);
     }
     const result=await f.locator('#fulcrumStatus').textContent();
     console.log('WALL',route,attempt+1,result);
     passed=/回収しました/.test(result);
     if(passed&&process.env.PW_PHONE_SCREEN_DIR)await p.screenshot({path:path.join(process.env.PW_PHONE_SCREEN_DIR,`phone-wall-${route}.png`)});
    }finally{await p.close();}
   }
   assert.ok(passed,'wall-clock '+route);
  }
 }finally{await b.close();await h.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
