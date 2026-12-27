const assert=require('node:assert/strict'),{harness}=require('./harness.cjs');
(async()=>{const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));try{
 await page.addInitScript(()=>{requestAnimationFrame=()=>0;Math.random=()=>.4});
 const run=s=>page.evaluate(s=>window.__test.run(s),s);
 const boot=async mode=>{await page.goto(h.url+'/?scene=adventure&seed=42&terrain='+mode);await page.waitForFunction(()=>window.__test?.run('!!adventure'))};
 await boot('nature');const old=await run('localStorage.getItem(saveKey)');await boot('wild-v2');assert.equal(await run('profile.world.streamGeneration'),10);
 const setup=await run(`(()=>{const s=adventure.stream;streamRecord(s);streamLoad(s,-4500,104);
 const forest={wood:0,leaves:0,humus:0,pass:0};
 for(let i=0;i<N;i++){if(cellMaterial(i)===4&&nativePlantAt(i))forest.wood++;if(cellMaterial(i)===5&&nativePlantAt(i)){forest.leaves++;if(!actorSolidAt(i%W,Math.floor(i/W)))forest.pass++;}if(cellMaterial(i)===HUMUS)forest.humus++;}
 // Clear a test lane in the actual stream world and erect a real limestone wall.
 const x=550,y=72;for(let xx=x-35;xx<x+70;xx++){for(let yy=y-18;yy<y+16;yy++)put(xx,yy,0);for(let yy=y+16;yy<y+18;yy++)put(xx,yy,2);}
 for(let xx=x+16;xx<x+30;xx++)for(let yy=y-8;yy<y+16;yy++)put(xx,yy,LIMESTONE);
 p.x=x;p.y=y;p.dir=1;vy=xrem=yrem=recoil=0;enemies=[];rebuild();cam=Math.round(expViewTarget());snapExpeditionView();return{forest,x,y};
 })()`);
 assert.ok(setup.forest.wood>100&&setup.forest.leaves>100&&setup.forest.pass===setup.forest.leaves&&setup.forest.humus>100);
 await page.keyboard.press('KeyF');
 const result=await run(`(()=>{for(let n=0;n<45;n++)sim();const s=adventure.stream,x=${setup.x},y=${setup.y};let remain=0;for(let xx=x+16;xx<x+30;xx++)for(let yy=y-8;yy<y+16;yy++)if(get(xx,yy)===LIMESTONE)remain++;
 const px=p.x+40,py=p.y+16;put(px,py,MUD);put(px+1,py,HUMUS);put(px+2,py,6);wetIronProgress.set(px+2+py*W,18);
 const world=[s.x+px,s.y+py];persistProfile();return{remain,world,valid:!!Expedition.readSave(localStorage.getItem(saveKey))};
 })()`);
 console.log('nature game',setup,result);assert.ok(result.remain<14*24&&result.valid,'real melee damages new material');
 await boot('wild-v2');
 const restore=await run(`(()=>{const s=adventure.stream,x=${result.world[0]}-s.x,y=${result.world[1]}-s.y;return [get(x,y),get(x+1,y),get(x+2,y),wetIronProgress.get(x+2+y*W)];})()`);
 assert.deepEqual(restore,[12,14,6,18]);assert.equal(await run('localStorage.getItem("particle-world-expedition-v2-seed-42-nature")'),old);assert.deepEqual(errors,[]);
 console.log('PASS actual gen10 entry, native plants, limestone hit, material and partial reaction persistence, isolated gen9 save');
 }finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
