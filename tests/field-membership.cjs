const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
async function scenario(page,url,mobile=false){
 const run=code=>page.evaluate(source=>window.__test.run(source),code);
 const field=page.locator('#fieldConversation'),hint=page.locator('#contextPreview');
 const accept=field.getByRole('button',{name:'加入する'}),decline=field.getByRole('button',{name:'今はしない'});
 const action=page.locator('#journeyAction');
 const gear=page.locator('#expeditionDialog');
 const press=()=>mobile?action.tap():page.keyboard.press('e');
 const read=()=>run('profile.world.polity');
 const count=async()=> (await read()).events.filter(e=>e.kind==='join').length;
 const stand=(x=206,dir=1,y=96,refresh=true)=>run(`p.x=${x};p.y=${y};p.dir=${dir};vy=yrem=0;${refresh?'refreshExpeditionContext()':''}`);
 const assertOpen=async()=>{
  assert.equal(await field.isVisible(),true);
  assert.equal(await gear.isVisible(),false,'does not open the equipment or pause UI');
  assert.match(await field.locator('p').textContent(),/^ナギ：駅の共同体に入りますか/);
  assert.equal(await decline.evaluate(e=>document.activeElement===e),true,'default focused choice is to decline');
 };
 await page.addInitScript(()=>window.requestAnimationFrame=()=>0);
 await page.goto(url+'/?scene=adventure');
 await stand();
 assert.equal(await run('stationRepresentative(expRoom())'),null,'no resident encounter during an uncleared firefight');
 await press();assert.equal(await field.isVisible(),false);
 await run('for(const e of enemies)defeatEnemy(e);expeditionStep()');
 await stand();
 assert.match(await hint.textContent(),/^装備を回収$/,'current gear pickup still outranks the new dialogue');
 await press();
 assert.match(await hint.textContent(),/^ナギと話す$/);
 assert.equal(await count(),0,'proximity alone does not join');
 const actor=await run(`(()=>{
  const r=stationRepresentative(expRoom());
  cam=150;g.clearRect(0,0,V,H);drawExpedition();
  return [r.resident.id,grounded(),...g.getImageData(r.x-cam-2,r.foot-8,1,1).data];
 })()`);
 assert.deepEqual(actor,['hall.trader',true,130,201,193,255],'the real representative is drawn on the playfield');

 if(mobile){
  await action.tap();await assertOpen();
  assert.ok(await field.evaluate(e=>{
   const c=e.getBoundingClientRect(),f=document.querySelector('#playfield').getBoundingClientRect();
   return c.left>=0&&c.right<=innerWidth&&c.top>=f.top&&c.bottom<=f.bottom&&
    [...e.querySelectorAll('button')].every(b=>b.getBoundingClientRect().height>=44);
  }),'short confirmation and tap targets fit in the playfield at 320px');
  await decline.tap();assert.equal(await field.isVisible(),false);
  assert.equal(await count(),0);
  await action.tap();await accept.tap();
  assert.equal((await read()).affiliation,'station');
  assert.equal(await count(),1);
  return;
 }

 // Holding or pressing the context control again cannot activate a choice.
 const before=await read(),diskBefore=await run('localStorage.getItem(saveKey)');
 await page.keyboard.down('e');await assertOpen();
 await page.keyboard.down('e');await page.keyboard.up('e');await press();
 assert.equal(await field.isVisible(),true);
 assert.deepEqual(await read(),before);
 await page.keyboard.press('Enter');
 assert.equal(await field.isVisible(),false,'enter on the safe default declines');
 assert.deepEqual(await read(),before);
 assert.equal(await run('localStorage.getItem(saveKey)'),diskBefore,'declining does not write a save');
 await press();await assertOpen();await page.keyboard.press('Escape');
 assert.equal(await field.isVisible(),false);
 assert.equal(await gear.isVisible(),false,'one Escape closes only the field conversation');
 assert.deepEqual(await read(),before);

 for(const mode of ['away','high','wall','evacuate','left-region']){
  await stand();
  await run(`(()=>{
    if('${mode}'==='away')p.dir=-1;
    if('${mode}'==='high')p.y=85;
    if('${mode}'==='wall')for(let y=100;y<112;y++)put(215,y,2,0);
    if('${mode}'==='evacuate')profile.world.residents.people[0].action='evacuate';
    if('${mode}'==='left-region')profile.world.residents.people[0].room='workshop';
   })()`);
  await press();
  assert.equal(await field.isVisible(),false,mode+' invalidates the stale displayed conversation');
  assert.equal(await run('vy'),0,mode+' cannot execute another action instead');
  assert.deepEqual(await read(),before);
  await run(`if('${mode}'==='wall')for(let y=100;y<112;y++)put(215,y,0);
   profile.world.residents.people[0].action='shelter';profile.world.residents.people[0].room='hall';`);
 }

 await stand();await press();await assertOpen();
 await run('profile.world.polity.relation=-25'); // no simulation frame before consent
 await accept.click();
 assert.equal(await field.isVisible(),false);
 assert.equal(await count(),0,'the live law is checked at the confirmation, not just in the prompt');
 assert.equal(await run("visitorLaw('hall','enter')"),true);
 assert.equal(await run("visitorLaw('hall','work')"),false);
 await stand();assert.match(await hint.textContent(),/法域により加入不可/);
 await press();assert.equal(await field.isVisible(),false);
 assert.match(await run('battle.notice'),/法域により今は加入できません/);
 await page.locator('#packOpen').click();
 assert.equal(await gear.getByRole('button',{name:'駅の共同体に所属する'}).count(),0,'legacy menu follows the same law');
 await gear.getByRole('button',{name:'編集を閉じる'}).click();
 await run('profile.world.polity.relation=24');

 await stand();await press();await assertOpen();
 await page.keyboard.press('f');assert.equal(await field.isVisible(),false,'starting a real attack closes the non-modal choice');
 assert.equal(await count(),0);
 await run('cancelPlayerAttack();cool=0');
 await stand();await press();await assertOpen();
 await run(`(()=>{
  const k=enemyKinds.scout;
  enemies=[{...k,id:777,kind:'scout',hp:k.hp,max:k.hp,x:220,y:96,dir:-1,attackDir:-1,state:'wind',timer:2,vx:0,vy:0,remX:0,remY:0}];
  playerInv=0;
 })()`);
 await press();
 assert.equal(await field.isVisible(),false);
 assert.ok(await run('adventure.parryUntil>tick'),'imminent defense dismisses the choice and parries immediately');
 assert.equal(await count(),0);
 await run('enemies=[];adventure.parryUntil=0;adventure.parryReady=0;cancelPlayerAttack()');
 await stand();await press();await assertOpen();
 await stand(175,1,96,false);await accept.click();
 assert.equal(await field.isVisible(),false);
 assert.equal(await count(),0,'walking away before consent never joins');

 // A newly reachable supported ledge beats a nearby valid invitation.
 await stand(203);await press();await assertOpen();
 await run('for(let x=210;x<217;x++)for(let y=105;y<112;y++)put(x,y,2,0)');
 assert.equal(await run('fieldMembershipValid(adventure.fieldMembership)'),true,'the same NPC is still in reach');
 assert.equal(await run('refreshExpeditionContext().kind'),'ledge');
 assert.equal(await field.isVisible(),false);
 await press();assert.equal(await run('!!adventure.traverse'),true);
 await page.keyboard.press('Escape');
 assert.equal(await run('!!adventure.traverse'),false,'suspending still cancels a traverse');
 await page.getByRole('button',{name:'再開',exact:true}).click();
 await run('for(let x=210;x<217;x++)for(let y=105;y<112;y++)put(x,y,0);');
 assert.equal(await count(),0);

 // Movement stays live while the non-modal offer is open. Walking all the
 // way into the workshop dismisses the offer without a key-driven decision.
 await stand();await press();await assertOpen();
 await page.keyboard.down('KeyD');
 try{await run("for(let i=0;i<85&&adventure.room==='hall';i++)sim()")}finally{await page.keyboard.up('KeyD')}
 assert.equal(await run('adventure.room'),'workshop');
 assert.equal(await field.isVisible(),false);
 assert.equal(await count(),0);
 await run("expEnter('hall')");
 await stand();await press();await assertOpen();

 // Stress the shared room switch itself: a crossing can happen before
 // the next context redraw notices that the actor is no longer in reach.
 // Leave the real offer pending, stand one grid cell from the seam, then
 // complete it through the same physical path as a held movement key.
 await stand(309,1,96,false);
 assert.equal(await run('!!adventure.fieldMembership'),true);
 await run("if(!tryMoveGrid(1,0))throw Error('expected physical seam crossing')");
 assert.deepEqual(await run('[adventure.room,adventure.fieldMembership]'),['workshop',null]);
 assert.equal(await field.isVisible(),false);
 await field.locator('button').last().evaluate(button=>button.click());
 assert.equal(await count(),0,'a stale confirmation event after the crossing cannot start membership');
 assert.equal(await run('Expedition.readSave(localStorage.getItem(saveKey)).world.polity.affiliation'),null);
 await run("expEnter('hall')");
 await stand();
 assert.match(await hint.textContent(),/^ナギと話す$/,'returning requires reopening the conversation');

 // Failure of the real primary write leaves the faction, history, and
 // reactions unmodified. A subsequent opt-in writes exactly one event.
 await stand();await run('persistProfile()');await press();await assertOpen();
 const durable=await run('localStorage.getItem(saveKey)'),state=await read();
 await run(`window.originalWrite=Storage.prototype.setItem;window.primaryWrites=0;window.failMembership=true;
  Storage.prototype.setItem=function(key,value){
   if(key===saveKey){window.primaryWrites++;if(window.failMembership)throw new DOMException('test quota','QuotaExceededError');}
   return originalWrite.call(this,key,value);
  };`);
 await accept.click();
 assert.match(await run('battle.notice'),/加入は取り消しました/);
 assert.equal(await run('primaryWrites'),1);
 assert.equal(await run('localStorage.getItem(saveKey)'),durable);
 assert.deepEqual(await read(),state);
 await run('window.failMembership=false');await stand();await press();await assertOpen();
 await accept.click();
 assert.equal(await run('primaryWrites'),2,'one primary attempt per explicit consent');
 assert.equal((await read()).affiliation,'station');
 assert.equal((await read()).reputation.station,before.reputation.station,'opening and declining is not a reputation farm');
 assert.equal(await count(),1);
 const final=await read();
 assert.ok(final.events.some(e=>e.kind==='reaction'&&e.actor==='resident:hall.trader'&&e.stance==='friendly'));
 assert.deepEqual(await run('Expedition.readSave(localStorage.getItem(saveKey)).world.polity'),final);
 await run('Storage.prototype.setItem=originalWrite');await page.reload();
 assert.equal(await field.isVisible(),false);
 const reloaded=await read();
 assert.equal(reloaded.affiliation,final.affiliation);
 assert.deepEqual(reloaded.reputation,final.reputation);
 // The existing room restore can observe the first friendly guard
 // reaction before reconciling saved enemy HP. It must not repeat it.
 assert.deepEqual(reloaded.events.filter(e=>e.actor!=='guard:hall'),final.events);
 assert.ok(reloaded.events.filter(e=>e.actor==='guard:hall'&&e.stance==='friendly').length<=1);
 await page.reload();
 assert.deepEqual(await read(),reloaded,'an unchanged reload cannot repeat membership or reactions');
 await stand();assert.doesNotMatch(await hint.textContent(),/ナギと話す/);
 await press();assert.equal(await count(),1);
}
(async()=>{
 const h=await harness(),errors=[];
 try{
  h.page.on('pageerror',e=>errors.push(e.message));
  await scenario(h.page,h.url);
  const mobile=await h.browser.newPage({viewport:{width:320,height:740},hasTouch:true,isMobile:true});
  mobile.on('pageerror',e=>errors.push(e.message));
  await scenario(mobile,h.url,true);
  assert.deepEqual(errors,[]);
  console.log('PASS FIELD-003: rendered resident, real key/tap choices, safe decline, intent/terrain/law/combat, atomic membership and reload');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
