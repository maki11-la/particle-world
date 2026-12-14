const assert=require('node:assert/strict');
const M=require('../expedition.js');
const {harness}=require('./harness.cjs');
function model(){
 const s=M.fresh();
 assert.equal(M.regionalCulture('unknown'),null);
 assert.equal(M.regionalRecipe(s,'coat'),null,'an owned workshop is required by the in-game entry point');
 const quote=()=>Object.fromEntries(M.marketReport(s).buy.map(o=>[o.item.base,o.price]));
 assert.equal(quote().coat-quote().charm,2,'the station values armor over an otherwise equal charm');
 s.world.home={room:'hall',x:185,y:96};
 s.world.materials={wood:2,metal:1};
 assert.deepEqual(M.recipe(s,'coat'),{wood:3,metal:1});
 assert.deepEqual(M.regionalRecipe(s,'coat'),{wood:2,metal:1});
 const before=JSON.stringify(s);
 assert.equal(M.craft(s,'coat'),false);
 assert.equal(M.craft(s,'blade',true),false);
 assert.equal(JSON.stringify(s),before,'wrong recipe or insufficient materials have no effect');
 assert.ok(M.craft(s,'coat',true));
 assert.deepEqual(s.world.materials,{wood:0,metal:0});
 assert.equal(s.inventory[0].base,'coat');
 s.world.home.room='workshop';
 assert.deepEqual(M.regionalRecipe(s,'blade'),{wood:1,metal:2});
 assert.equal(M.regionalRecipe(s,'coat'),null);
 s.world.home.room='archive';
 assert.deepEqual(M.regionalRecipe(s,'charm'),{wood:1,metal:1});
 assert.deepEqual(M.readSave(JSON.stringify(s)),s,'specialties need no extra save state');
}
(async()=>{
 model();
 const h=await harness(),page=h.page,errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const run=code=>page.evaluate(code=>window.__test.run(code),code);
 try{
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;});
  await page.setViewportSize({width:390,height:844});await page.goto(h.url+'/?scene=adventure');
  await run(`(()=>{
   for(const e of enemies)defeatEnemy(e);expeditionStep();
   let home=false;for(let x=180;x<200;x++){p.x=x;p.y=96;if(homeOptions()?.place){home=placeHome();break;}}
   if(!home)throw Error('home');
   profile.world.materials={wood:40,metal:40};
   for(const side of [1,-1])for(let offset=0;offset<=48;offset++){
    const o=buildOptions(side,'workbench','wood',offset);
    if(o&&!o.reason&&changePart(side,'workbench','wood',false,offset)){
     profile.world.materials={wood:2,metal:1};persistProfile();return;
    }
   }
   throw Error('workbench fixture');
  })()`);
  assert.equal(await run('workshopReady()'),true);
  await page.locator('#packOpen').click();
  assert.ok(await page.getByText('地域の選好：防具には通常より高い値段が付きます。',{exact:true}).isVisible());
  await page.getByLabel('製作する装備',{exact:true}).selectOption('coat');
  assert.equal(await page.getByRole('button',{name:'製作（木材 3 / 金属 1）',exact:true}).isEnabled(),false);
  await page.getByRole('button',{name:'特産製作（木材 2 / 金属 1）',exact:true}).click();
  assert.deepEqual(await run("({stock:profile.world.materials,item:profile.inventory.filter(i=>i.base==='coat').length})"),{stock:{wood:0,metal:0},item:1});
  await page.getByText('地域の勢力',{exact:true}).click();
  assert.ok(await page.getByText('保守工房：修理と再利用 ｜ 設備の精密加工（得意 武器、選好 武器）',{exact:true}).isVisible());
  await page.reload();
  assert.equal(await run("profile.inventory.filter(i=>i.base==='coat').length"),1);
  assert.deepEqual(errors,[]);
  console.log('PASS CIV-006: regional technology changes crafting inputs, culture changes trade quotes, actual mobile fabrication and reload');
 }finally{await h.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
