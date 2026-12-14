const assert=require('node:assert/strict');
const fs=require('node:fs');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness(),errors=[];h.page.on('pageerror',e=>errors.push(e.message));
 try{
  const seed=Number(process.env.PLAYTHROUGH_SEED??117);
  assert.ok(Number.isInteger(seed)&&seed>=0&&seed<=0xffffffff,'valid playthrough seed');
  await h.page.addInitScript(seed=>{
   let rng=seed;
   Math.random=()=>((rng=(Math.imul(rng,1664525)+1013904223)>>>0)/4294967296);
  },seed);
  await h.page.goto(h.url+'/?scene=adventure');
  await h.page.evaluate(()=>window.__test.run(`
   (()=>{
    window.playLog=[];window.playTrace=[];
    let lastRoom='',lastX=p.x,lastAttack=-100,stuck=0,chargeRelease=-1,dropTarget=null,approach=null;
    const context=()=>{pressControl('playthrough:context','context');releaseControl('playthrough:context');};
    function attack(){
     if(tick-lastAttack<42||activeSwing||cool||chargeTicks>=0)return;
     beginCharge();lastAttack=tick;chargeRelease=tick+6;
    }
    function drive(){
     if(!adventure||battle.result)return;
     if(adventure.room!==lastRoom){
      window.playLog.push({room:adventure.room,hp:battle.hp,tick});lastRoom=adventure.room;
      lastX=p.x;stuck=0;chargeRelease=-1;dropTarget=approach=null;
     }
     if(chargeRelease>=0&&tick>=chargeRelease){releaseCharge();chargeRelease=-1;}
     const enemy=enemies.filter(e=>e.hp>0).sort((a,b)=>Math.abs(a.x-p.x)-Math.abs(b.x-p.x))[0];
     const r=expRoom(),route=r.doors.filter(d=>Expedition.map.rooms.some(v=>v.id===d.to));
     const door=route.find(d=>!adventure.states.get(d.to)?.cleared)||route.at(-1);
     const exit=expAllClear()&&r.extract!==undefined;
     const loot=!enemy&&adventure.drops[0];
     if(loot!==dropTarget){dropTarget=loot;approach=null;}
     const px=p.x+p.w/2,py=p.y+p.h/2;
     let goal=enemy?enemy.x+enemy.w/2:loot?loot.x:expRoomBase(r)+(exit?r.extract:door.x);
     const visible=!loot||lineClear(px,py,loot.x,loot.y);
     const selected=expeditionContextAction(shownContext);
     if(!enemy&&adventure.phase==='explore'){
      if(loot?selected?.kind==='drop'&&selected.drop===loot:exit?selected?.kind==='exit':
          selected?.kind==='door'&&selected.door.to===door.to&&selected.door.x===door.x){
       keys.left=keys.right=keys.jump=false;context();return;
      }
     }
     if(loot&&approach===null&&!visible&&Math.abs(goal-px)<18){
      // Try a reachable flank before breaking intervening rubble.
      const {lo,hi}=officeBounds();
      const flanks=[loot.x-11,loot.x+11].sort((a,b)=>Math.abs(a-px)-Math.abs(b-px));
      approach=flanks.find(x=>x-p.w/2>=lo&&x+p.w/2<hi&&
       (lineClear(x,py,loot.x,loot.y)||lineClear(x,112-p.h/2,loot.x,loot.y)))??null;
     }
     if(loot&&approach!==null){
      if(visible||Math.abs(approach-px)<2)approach=null;
      else goal=approach;
     }
     const dx=goal-px,nearEnemy=!!enemy&&Math.abs(dx)<16;
     const moving=!nearEnemy&&Math.abs(dx)>2;
     stuck=moving&&Math.abs(p.x-lastX)<1?stuck+1:0;lastX=p.x;
     keys.left=moving&&dx<0;keys.right=moving&&dx>0;
     if(enemy&&Math.abs(dx)>1)p.dir=dx>0?1:-1;
     const crouchGap=!!enemy&&Math.abs(enemy.y-p.y)>7&&Math.abs(dx)<24;
     keys.jump=grounded()&&(stuck>=9||crouchGap&&enemy.y+enemy.h<p.y+p.h);
     if(!enemy&&selected?.kind==='ledge'&&moving&&p.dir===Math.sign(dx)){context();return;}
     if(enemy&&enemy.state==='wind'&&enemy.timer<16&&Math.abs(dx)<35)combatDodge();
     if(enemy&&Math.abs(dx)<28&&Math.abs(enemy.y-p.y)<26)attack();
     if(loot&&!visible&&Math.abs(loot.x-px)<16&&grounded()&&approach===null){
      if(Math.abs(loot.x-px)>2)p.dir=loot.x<px?-1:1;
      attack();
     }
     if(!enemy&&tick%24===0){
      window.playTrace.push({room:r.id,tick,p:[p.x,p.y,p.dir],goal,stuck,loot:loot?[loot.x,loot.y,visible,loot.item.base]:null,nearest:selected?.kind,draw:shownContext?.kind,inventory:profile.inventory.length});
      if(window.playTrace.length>14)window.playTrace.shift();
     }
    }
    // The renderer and actual simulation still run normally. Sample intent
    // on simulation steps, not a 100ms timer that can step past both sides
    // of a directional interaction before either side gets an input.
    const gameStep=sim;
    sim=()=>{drive();gameStep();};
   })()
  `));
  await h.page.waitForFunction(()=>window.__test.run('!!battle.result'),{},{timeout:60000}).catch(()=>{});
  const outcome=await h.page.evaluate(()=>window.__test.run(`({
   result:battle.result,hp:battle.hp,inventory:profile.inventory.length,rooms:window.playLog,
   cleared:battle.cleared,p,blocked,phase:adventure.phase,
   enemies:enemies.map(e=>({x:e.x,y:e.y,hp:e.hp,state:e.state})),trace:window.playTrace
  })`));
  const result={seed,...outcome};
  fs.mkdirSync('test-results',{recursive:true});fs.writeFileSync('test-results/playthrough.json',JSON.stringify(result,null,2));
  const {trace,...summary}=result;
  console.log(JSON.stringify(summary));
  await h.page.screenshot({path:'test-results/playthrough.png'});
  if(result.result!=='win'||result.inventory<5)console.log('Recent playthrough decisions',JSON.stringify(trace));
  assert.equal(result.result,'win','autonomous actor-input playthrough reaches final exit');
  assert.deepEqual(result.rooms.map(entry=>entry.room),['hall','workshop','hall']);
  assert.equal(result.cleared,5);
  assert.ok(result.inventory>=5);
  assert.deepEqual(errors,[]);
  console.log('PASS actor-input playthrough',JSON.stringify(summary));
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
