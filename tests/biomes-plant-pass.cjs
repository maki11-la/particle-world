'use strict';
const assert=require('node:assert/strict'),{harness}=require('./harness.cjs');
(async()=>{const h=await harness(),{page}=h,errs=[];page.on('pageerror',e=>errs.push(e.message));
 const run=s=>page.evaluate(s=>window.__test.run(s),s);
 const boot=async()=>{await page.goto(h.url+'/?scene=adventure&seed=1&terrain=biomes');await page.waitForFunction(()=>window.__test?.run('!!adventure'));};
 try{
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;Math.random=()=>.4});
  await boot();
  const setup=await run(`(()=>{const s=adventure.stream,root=-6419,begin=root-19;
   streamLoad(s,begin,WorldStream.naturalSurface(profile.world.seed,begin)-16);
   enemies=[];s.ecoSites=[];p.x=begin-s.x;p.y=WorldStream.naturalSurface(profile.world.seed,begin)-p.h-s.y;p.dir=1;vy=xrem=yrem=0;
   while(rectOccupied(p.x,p.y))p.y--;
   window.vegetationRoot=root;window.plantCells=[];let stems=0,leaves=0;
   for(let y=0;y<H;y++)for(let x=root-s.x-10;x<=root-s.x+10;x++){
     const i=x+y*W;if(nativePlantAt(i)){plantCells.push([s.x+x,s.y+y,cellMaterial(i),cellDamage(i)]);if(cellMaterial(i)===4)stems++;else leaves++;
     if(!solidAt(x,y)||actorSolidAt(x,y))throw Error('native plant queries disagree');}
   }
   window.contacts=[];const original=applySweptContact;
   applySweptContact=(s,cs,floor)=>{contacts.push(...cs.filter(q=>nativePlantAt(q.i)).map(q=>({x:q.x,y:q.y,m:cellMaterial(q.i)})));return original(s,cs,floor)};
   return {start:s.x+p.x,stems,leaves,grounded:grounded(),rect:rectOccupied(p.x,p.y)}
  })()`);
  assert.ok(setup.stems>10&&setup.leaves>0&&!setup.rect);
  // Ordinary character movement through the actual generated trunk, no material edits.
  const crossed=await run(`(async()=>{const s=adventure.stream;keys.right=true;let insidePlant=false;
   for(let i=0;i<160&&s.x+p.x<vegetationRoot+13;i++){
    sim();if(pendingTopology)await new Promise(r=>setTimeout(r,0));
    for(let y=p.y;y<p.y+p.h;y++)for(let x=p.x;x<p.x+p.w;x++)if(nativePlantAt(x+y*W))insidePlant=true;
   }keys.right=false;
   const untouched=plantCells.every(([wx,wy,m,d])=>{const i=wx-s.x+(wy-s.y)*W;return cellMaterial(i)===m&&cellDamage(i)===d});
   return {x:s.x+p.x,insidePlant,untouched,rect:rectOccupied(p.x,p.y)}
  })()`);
  assert.ok(crossed.x> -6419+7&&crossed.insidePlant&&crossed.untouched&&!crossed.rect,'walk passes actual tree, without cutting it');
  // Jump beneath the native canopy: no overhead weight or fake footing.
  const jump=await run(`(()=>{const s=adventure.stream,x=vegetationRoot-s.x,f=WorldStream.naturalSurface(profile.world.seed,vegetationRoot)-s.y;
   p.x=x-3;p.y=f-p.h;p.dir=1;vy=xrem=yrem=0;while(rectOccupied(p.x,p.y))p.y--;
   const before=p.y,wasGround=grounded(),load=overheadLoad();startJump();
   const began=vy<0;for(let n=0;n<4;n++)tryMove(0,-1);
   return {wasGround,loadBlocked:load.blocked,began,rise:before-p.y,solid:rectOccupied(p.x,p.y)}
  })()`);
  assert.ok(jump.wasGround&&!jump.loadBlocked&&jump.began&&jump.rise>=3&&!jump.solid,'jump through a native canopy without losing support of real ground');
  // Enemy footprint and movement use the same walk-through collision rule.
  const enemy=await run(`(()=>{const s=adventure.stream,x=vegetationRoot-s.x,y=WorldStream.naturalSurface(profile.world.seed,vegetationRoot)-s.y-16;
   const e={x:x-10,y,w:7,h:16};let good=true;for(let k=0;k<19;k++)if(!enemyMove(e,1,0)){good=false;break;}
   return {good,x:s.x+e.x,solid:enemyTerrain(x,y,7,16)}
  })()`);
  assert.ok(enemy.good&&enemy.x>=-6419&&!enemy.solid,'NPC passes the same plant');
  // Attack the tree with ordinary in-game melee input. Projectile probe
  // independently demonstrates the material still exists for weapon traces.
  const attackSetup=await run(`(()=>{const s=adventure.stream,root=vegetationRoot-s.x,f=WorldStream.naturalSurface(profile.world.seed,vegetationRoot)-s.y;
   p.x=root-16;p.y=f-p.h;p.dir=1;vy=xrem=yrem=0;while(rectOccupied(p.x,p.y))p.y--;
   let trace=traceProjectile(root-14,f-9,root+7,f-9);
   return {trace:!!trace&&trace.x!==undefined&&nativePlantAt(trace.x+trace.y*W),tool:effectiveTool().name}
  })()`);
  await page.keyboard.press('KeyF');
  const hit=await run(`(async()=>{for(let k=0;k<65;k++){sim();if(pendingTopology)await new Promise(r=>setTimeout(r,0))}
   const s=adventure.stream,changed=plantCells.filter(([wx,wy,m,d])=>{const i=wx-s.x+(wy-s.y)*W;return cellMaterial(i)!==m||cellDamage(i)>d}).length;
   return {contacts:contacts.length,changed,valid:!!Expedition.readSave((persistProfile(),localStorage.getItem(saveKey)))}
  })()`);
  assert.ok(attackSetup.trace,'weapon ray still finds plant');
  assert.ok(hit.contacts>0&&hit.changed>0&&hit.valid,'native swing contacts and damages organic cells');
  // Plant mask regenerated through the real save and reload path.
  await boot();
  const reload=await run(`(()=>{const s=adventure.stream;return {valid:!!Expedition.readSave(localStorage.getItem(saveKey)),native:s.plantTint.some((v,i)=>(v&128)&&nativePlantAt(i)),solid:s.plantTint.some((v,i)=>(v&128)&&nativePlantAt(i)&&actorSolidAt(i%W,(i/W)|0))};})()`);
  assert.ok(reload.valid&&reload.native&&!reload.solid);
  const wall=await run(`(()=>{const s=adventure.stream,wall=WorldCity.breach.descriptors(profile.world.seed,1240,2000).find(v=>v.mat===4);
   if(!wall)throw Error('timber wall absent');streamLoad(s,wall.x-10,wall.floor-16);const i=wall.x-s.x+(wall.floor-10-s.y)*W;
   return {wood:cellMaterial(i),solid:solidAt(i%W,(i/W)|0),actor:actorSolidAt(i%W,(i/W)|0),native:nativePlantAt(i)}
  })()`);
  assert.deepEqual(wall,{wood:4,solid:true,actor:true,native:false},'constructed timber wall stays solid');
  console.log('PASS native flora traversal and actual weapon damage', {setup,crossed,jump,enemy,attackSetup,hit,reload,wall});
  assert.deepEqual(errs,[]);
 }finally{await h.close();}
})().catch(e=>{console.error(e);process.exit(1)});
