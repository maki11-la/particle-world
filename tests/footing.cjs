const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness();
 try{
  await h.page.goto(h.url+'/?scene=adventure&terrain=classic');
  const state=await h.page.evaluate(()=>window.__test.run(`(()=>{
   expeditionInit();gamePaused=true;enemies=[];for(let x=55;x<145;x++){for(let y=65;y<112;y++)put(x,y,0);for(let y=112;y<H;y++)put(x,y,2,0);}rebuild();p.x=70;p.y=96;
   for(let x=90;x<119;x++)for(let y=110;y<112;y++)put(x,y,4,501);
   for(let x=98;x<110;x++)for(let y=108;y<110;y++)put(x,y,4,502);
   rebuild();
   for(let k=0;k<80;k++)sim();
   const heights=[];
   while(p.x<115){if(!horizontal(1))throw Error('blocked on steps');heights.push(p.y)}
   const landed=grounded()&&p.y===94;
   p.x=101;p.y=92;
   const still=Array.from({length:80},()=>{sim();return p.y===92&&grounded()}).every(Boolean);
   p.x=109;p.y=92;vy=-1;horizontal(1);
   const noStepDownDuringJump=p.y;
   p.x=101;p.y=92;vy=0;yrem=0;
   gamePaused=false;
   window.dispatchEvent(new KeyboardEvent('keydown',{code:'Space',cancelable:true}));
   window.dispatchEvent(new KeyboardEvent('keyup',{code:'Space'}));
   gamePaused=true;
   let rise=p.y,airborne=false,relanded=false;
   for(let frame=0;frame<100;frame++){
    sim();
    rise=Math.min(rise,p.y);
    if(!grounded())airborne=true;
    if(airborne&&grounded()&&vy===0){relanded=p.y===92;break;}
   }
   p.x=101;p.y=92;vy=0;yrem=0;
   for(let x=90;x<119;x++)for(let y=110;y<112;y++)put(x,y,0);
   rebuild();for(let k=0;k<60;k++)sim();
   return {landed,still,noStepDownDuringJump,airborne,rise,relanded,after:p.y,grounded:grounded(),top:Math.min(...heights)};
  })()`));
  const {rise,...checks}=state;
  assert.deepEqual(checks,{landed:true,still:true,noStepDownDuringJump:92,airborne:true,relanded:true,after:94,grounded:true,top:92});
  assert.ok(rise<92,`jump must lift player above rubble, apex at ${rise}`);
  console.log('PASS stacked rubble: walk, descend, stand, jump and wake after support loss');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
