const assert=require('node:assert/strict');
const fs=require('node:fs');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness(),errors=[];h.page.on('pageerror',e=>errors.push(e.message));
 try{
  await h.page.goto(h.url+'/?scene=adventure');
  await h.page.evaluate(()=>window.__test.run(`
   window.playLog=[];let lastRoom=0,lastAttack=-100,stuck=0,lastX=p.x;
   window.bot=setInterval(()=>{
    if(!adventure||battle.result)return;
    if(adventure.room!==lastRoom){window.playLog.push({room:adventure.room,hp:battle.hp,tick});lastRoom=adventure.room}
    let enemy=enemies.filter(e=>e.hp>0).sort((a,b)=>Math.abs(a.x-p.x)-Math.abs(b.x-p.x))[0];
    let r=expRoom(),route=r.doors.filter(d=>Expedition.map.rooms.some(room=>room.id===d.to));
    let door=route.find(d=>!adventure.states.get(d.to)?.cleared)||route.at(-1);
    let loot=!enemy&&adventure.drops[0];
    let goal=enemy?enemy.x+enemy.w/2:loot?loot.x:expRoomBase(r)+(expAllClear()&&r.extract!==undefined?r.extract:door.x);
    let dx=goal-(p.x+p.w/2),near=Math.abs(dx)<20;
    keys.left=dx<0&&(!enemy||!near);keys.right=dx>0&&(!enemy||!near);
    if(enemy)p.dir=dx>=0?1:-1;
    stuck=Math.abs(p.x-lastX)<1&&(!enemy||!near)?stuck+1:0;lastX=p.x;
    keys.jump=stuck>=3||!!enemy&&(Math.abs(enemy.y-p.y)>7||near&&!lineClear(p.x+p.w/2,p.y+8,enemy.x+enemy.w/2,enemy.y+8));
    if(enemy&&enemy.state==='wind'&&enemy.timer<16&&Math.abs(dx)<35){combatDodge();}
    if(enemy&&Math.abs(dx)<28&&tick-lastAttack>42&&!activeSwing&&!cool){beginCharge();setTimeout(()=>releaseCharge(),100);lastAttack=tick;}
    if(!enemy&&adventure.phase==='explore'&&grounded()){
     if((loot&&Math.abs(dx)<24&&!expNearestDoor())||(!loot&&Math.abs(dx)<10))expeditionInteract();
    }
   },100);
  `));
  await h.page.waitForFunction(()=>window.__test.run('!!battle.result'),{},{timeout:60000}).catch(()=>{});
  const result=await h.page.evaluate(()=>window.__test.run('clearInterval(window.bot);({result:battle.result,hp:battle.hp,inventory:profile.inventory.length,rooms:window.playLog,cleared:battle.cleared,p,blocked,phase:adventure.phase,enemies:enemies.map(e=>({x:e.x,y:e.y,hp:e.hp,state:e.state}))})'));
  fs.mkdirSync('test-results',{recursive:true});fs.writeFileSync('test-results/playthrough.json',JSON.stringify(result,null,2));
  console.log(JSON.stringify(result));await h.page.screenshot({path:'test-results/playthrough.png'});assert.equal(result.result,'win','autonomous actor-input playthrough reaches final exit');assert.equal(result.cleared,5);assert.ok(result.inventory>=5);assert.deepEqual(errors,[]);
  console.log('PASS actor-input playthrough',JSON.stringify(result));
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
