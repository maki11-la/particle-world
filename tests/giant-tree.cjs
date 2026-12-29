const assert=require('node:assert/strict'),{harness}=require('./harness.cjs');
(async()=>{const h=await harness(),{page}=h,errors=[];page.on("pageerror",e=>{errors.push(e.message);console.log("ERR",e.message)});try{
 await page.addInitScript(()=>requestAnimationFrame=()=>0);
 const run=s=>page.evaluate(s=>window.__test.run(s),s);
 const open=async()=>{await page.goto(h.url+'/?scene=adventure');await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'));
  await run(`window.__f=WorldStream.naturalSurface(profile.world.seed,-340);
   window.__pos=()=>[adventure.stream.x+p.x+p.w/2,adventure.stream.y+p.y+p.h];
   window.__step=()=>{enemies=[];battle.hp=battle.max;sim()};for(let i=0;i<40;i++)__step()`);};
 await open();
 await run(`keys.left=true;for(let t=0;t<900&&__pos()[0]>-297;t++){const was=p.x+adventure.stream.x;__step();if(grounded()&&p.x+adventure.stream.x===was)expeditionJump()}keys.left=false;for(let i=0;i<40;i++)__step()`);
 // Climb every branch: 18 cells apart, alternating sides of the trunk.
 let climbed=0;
 for(let i=0;i<13;i++){
  const ok=await run(`(()=>{const tx=-340+${i%2?1:-1}*36,ty=__f-${17+i*18};let t=0;
   for(let k=0;k<400;k++){const [x,y]=__pos(),dx=tx-x;keys.left=dx<-3;keys.right=dx>3;
    if(grounded()&&y<=ty+1&&y>=ty-2&&Math.abs(dx)<14){keys.left=keys.right=false;return true}
    const slope=grounded()&&y>ty+1&&y<=ty+10&&Math.abs(dx)<40&&Math.sign(x+340)===Math.sign(tx+340)&&Math.abs(x+340)>14;if(!slope&&grounded()&&t>8){expeditionJump();t=0}else if(!grounded()&&vy>-.6&&!adventure.airJump&&y>ty-1)expeditionJump();
    t++;__step()}
   return false})()`);
  if(!ok)break;climbed++;
 }
 assert.equal(climbed,13,'every branch is reachable');
 await run(`for(let i=0;i<120;i++)__step()`);
 const top=await run(`({y:__pos()[1]-__f,on:grounded(),groups:groups.length})`);
 assert.ok(top.y<-225&&top.on,'the top branch holds '+JSON.stringify(top));
 assert.equal(top.groups,0,'the tree stands on its own');
 // Branches are solid, the trunk and leaves are plants, the sky stays open.
 const cells=await run(`(()=>{const s=adventure.stream,at=(x,y)=>{const i=x-s.x+(y-s.y)*W;return [a[i],(s.floraTint[i]&128)>0]};
  return {branch:at(-340-40,__f-233),trunk:at(-340,__f-222),open:s.skyFloor?s.skyFloor[-480-s.x]>=Math.min(H,s.skyHorizon[-480-s.x]):true}})()`);
 assert.deepEqual(cells,{branch:[4,false],trunk:[4,true],open:true});
 await run('persistProfile()');await open();
 const again=await run(`(()=>{const s=adventure.stream;adventure.stream&&draw();return WorldCity.bedrock.giantTree.x})()`);
 assert.equal(again,-340);
 assert.deepEqual(errors,[]);console.log('PASS giant tree',JSON.stringify({climbed,top}));
}finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
