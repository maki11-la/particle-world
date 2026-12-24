const assert=require('node:assert/strict');
const m=require('../expedition.js');
const {harness}=require('./harness.cjs');
const make=(id,extra={})=>({id,base:'coat',level:8,rarity:2,locked:false,favorite:false,
 affixes:[{key:'health',value:18},{key:'armor',value:3}],...extra});
const original=make('reroll');
{
 const s=m.fresh();
 const item=make('model');
 const stock=make('warehouse');
 const locked=make('locked',{locked:true}),favorite=make('favorite',{favorite:true});
 const unique=make('unique',{base:'archiveEcho',rarity:3,affixes:[]});
 const common=make('common',{rarity:0,affixes:[]});
 s.inventory=[item,locked,favorite,unique,common];
 s.world.materials={wood:12,metal:14};s.shards=9;
 assert.equal(m.rerollQuote(s,item.id,0).reason,'base');
 s.world.home={room:'frontier0',x:190,y:96};
 s.world.storage=[stock];
 const quote=(id,index=0)=>m.rerollQuote(s,id,index);
 const reject=(id,index=0)=>{
  const before=JSON.stringify(s);
  assert.equal(m.rerollAffix(s,quote(id,index),()=>assert.fail('invalid action must not consume RNG')),null);
  assert.equal(JSON.stringify(s),before);
 };
 for(const id of ['unowned',stock.id,locked.id,favorite.id,unique.id,common.id])reject(id);
 for(const index of [-1,1.5,2,'0'])reject(item.id,index);
 const initial=quote(item.id),before=JSON.stringify(s);
 assert.equal(m.rerollAffix(s,initial,()=>1),null,'invalid RNG has no material effect');
 assert.equal(JSON.stringify(s),before);
 item.favorite=true;
 assert.equal(m.rerollAffix(s,initial,()=>assert.fail('protection rechecked')),null);
 item.favorite=false;
 s.world.materials.metal=1;
 assert.equal(m.rerollAffix(s,initial,()=>assert.fail('materials rechecked')),null);
 s.world.materials.metal=14;
 assert.ok(m.equip(s,item.id));
 assert.deepEqual(m.rerollAffix(s,initial,()=>0),{before:{key:'health',value:18},after:{key:'damage',value:6}});
 assert.deepEqual(item.affixes,[{key:'damage',value:6},{key:'armor',value:3}]);
 assert.equal(s.inventory[0],item,'the same item and equipped ID are retained');
 assert.deepEqual([item.id,item.base,item.rarity,item.level,item.locked,item.favorite,s.equipped.armor],
  ['model','coat',2,8,false,false,'model']);
 assert.deepEqual(s.world.materials,{wood:11,metal:12});
 assert.equal(s.shards,9);
 assert.equal(m.rerollAffix(s,initial,()=>assert.fail('stale result cannot repeat')),null);
 const cap=make('max',{level:99,rarity:3,affixes:[{key:'crit',value:40}]});
 s.inventory.push(cap);
 assert.ok(m.rerollAffix(s,quote(cap.id),()=>.45));
 assert.deepEqual(cap.affixes,[{key:'health',value:100}],'deterministic value fits existing save bound');
 assert.deepEqual(m.readSave(JSON.stringify(s)),s);
}
(async()=>{
 const h=await harness(),page=h.page,errors=[],dialogs=[];
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 const panel=page.getByRole('region',{name:'特性再抽選',exact:true});
 const button=name=>page.getByRole('button',{name,exact:true});
 const select=()=>panel.getByLabel('再抽選する装備',{exact:true});
 const trait=panel.getByLabel('変更する特性',{exact:true});
 const reroll=panel.getByRole('button',{name:'再抽選（木材 1 / 金属 2）',exact:true});
 const record=()=>run(`[profile.inventory,profile.world.materials,profile.equipped,profile.shards,profile.checkpoint,
  localStorage.getItem(saveKey),battle.hp,battle.max]`);
 let accept=false;
 page.on('pageerror',e=>errors.push(e.message));
 page.on('dialog',async d=>{dialogs.push(d.message());await (accept?d.accept():d.dismiss())});
 try{
  await page.setViewportSize({width:320,height:740});
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>1;Math.random=()=>0});
  await page.goto(h.url+'/?scene=adventure');
  await run(`gamePaused=true;
   for(const e of enemies)defeatEnemy(e);expeditionStep();
   for(let x=180;x<200;x++){p.x=x;p.y=96;if(homeOptions()?.place){placeHome();break}}
   profile.inventory=${JSON.stringify([original,make('fav',{favorite:true}),make('lock',{locked:true}),make('unique',{base:'archiveEcho',rarity:3,affixes:[]})])};
   profile.equipped.armor='reroll';applyEquipment();
   battle.hp=142;profile.world.materials={wood:40,metal:24};profile.shards=9;`);
  const pos=await run(`(()=>{
   for(const side of [1,-1])for(let offset=0;offset<=48;offset++){
    const o=buildOptions(side,'workbench','wood',offset);
    if(o&&!o.reason)return {side,offset,cost:o.site.cost};
   }
   return null;
  })()`);
  assert.ok(pos,'valid workshop site');
  await page.locator('#packOpen').click();
  assert.equal(await panel.count(),0,'no reroll without an intact accessible workbench');
  await page.getByLabel('建築する側',{exact:true}).selectOption(String(pos.side));
  await page.getByLabel('旗からの距離',{exact:true}).selectOption(String(pos.offset));
  await button('家具を設置（木材 '+pos.cost+'）').click();
  assert.equal(await run('workshopReady()'),true);
  assert.equal((await select().locator('option').allTextContents()).some(value=>value.includes('残響の護符')),false);
  await select().selectOption('fav');
  assert.ok(await reroll.isDisabled());
  assert.match(await panel.getByRole('status').innerText(),/お気に入り・分解ロック/);
  await select().selectOption('lock');
  assert.ok(await reroll.isDisabled());
  await run('profile.world.materials.metal=1');
  await select().selectOption('reroll');
  assert.ok(await reroll.isDisabled());
  assert.match(await panel.getByRole('status').innerText(),/建材が不足/);
  await run('profile.world.materials.metal=24;persistProfile()');
  await trait.selectOption('1');
  assert.match(await trait.locator('option:checked').innerText(),/堅牢/);
  await trait.selectOption('0');
  assert.match(await trait.locator('option:checked').innerText(),/生命（HP \+18）/);
  assert.ok((await reroll.boundingBox()).height>=40);
  assert.equal(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth),true);
  const before=await record();
  await reroll.click(); // dismiss permanent replacement
  assert.match(dialogs.at(-1),/生命.*木材 1 \/ 金属 2.*元の特性には戻せません/);
  assert.deepEqual(await record(),before);
  await run(`window.beforeAffixSave=Storage.prototype.setItem;
   Storage.prototype.setItem=function(key,value){if(key===saveKey)throw new DOMException('test quota','QuotaExceededError');return beforeAffixSave.call(this,key,value)};`);
  accept=true;
  await reroll.click();
  assert.match(await panel.getByRole('status').innerText(),/保存できなかったため/);
  assert.deepEqual(await record(),before,'persistence failure restores all resources, HP and the original trait');
  await run('Storage.prototype.setItem=window.beforeAffixSave');
  await reroll.click();
  assert.match(await panel.getByRole('status').innerText(),/生命（HP \+18） → 猛攻（攻撃 \+6）/);
  const after=await record();
  assert.deepEqual(after[0][0],{...original,affixes:[{key:'damage',value:6},{key:'armor',value:3}]});
  assert.deepEqual(after[0].slice(1),before[0].slice(1));
  assert.deepEqual(after[1],{wood:39-pos.cost,metal:22});
  assert.deepEqual(after.slice(2,4),before.slice(2,4));
  assert.deepEqual(after.slice(-2),[126,126],'equipped reroll updates and clamps real HP');
  await page.reload();
  assert.deepEqual((await record()).slice(0,4),after.slice(0,4));
  assert.deepEqual((await record()).slice(-2),[126,126]);
  assert.deepEqual(errors,[]);
  console.log('PASS RPG-003: workbench one-affix replacement, deterministic odds, item protections, resource and save rollback, stats, reload and mobile');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
