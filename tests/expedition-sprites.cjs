'use strict';
const assert=require('node:assert/strict');
const E=require('../expedition.js');
const {harness}=require('./harness.cjs');
const capture=process.env.CAPTURE_PREFIX,baseline=!!process.env.SOURCE_REV;
const fixture=E.fresh();fixture.world.streamGeneration=16;
for(const id of ['boostHammer','harpoon','gravityGun'])fixture.inventory.push({id,base:id,rarity:0,level:1,affixes:[]});
(async()=>{
 const h=await harness(),p=h.page,errors=[];
 const run=code=>p.evaluate(code=>window.__test.run(code),code);
 p.on('pageerror',e=>errors.push(e.message));
 try{
  await p.setViewportSize({width:390,height:844});
  await p.addInitScript(f=>{
   Math.random=()=>.4;window.requestAnimationFrame=()=>0;
   if(!localStorage.getItem('particle-world-expedition-v2-seed-2654435769-gameplay-r6'))localStorage.setItem('particle-world-expedition-v2-seed-2654435769-gameplay-r6',JSON.stringify(f));
  },fixture);
  const looks=[];
  for(let clothing=0;clothing<3;clothing++){
   await p.goto(h.url+'/?scene=character');
   await p.getByRole('button',{name:'観測員',exact:true}).click();
   await p.getByLabel('衣服',{exact:true}).selectOption(String(clothing));
   await p.locator('#characterPlay').click();
   await p.waitForURL('**/\?scene=adventure');
   const rendered=await run(`(()=>{
    cam=0;p.x=105;draw();
    const q=characterJoints(),look=profile.appearance;
    const site=[q.hip.x-q.shoulder.x,q.hip.y-q.shoulder.y,q.head.x-q.shoulder.x,q.head.y-q.shoulder.y,p.w,p.h];
    const before=JSON.stringify(profile);
    let silhouette=null;
    if(typeof ExpeditionSprites!=='undefined'){
     const c=document.createElement('canvas');c.width=48;c.height=32;
     const ctx=c.getContext('2d');
     const sample={shoulder:{x:24,y:10},hip:{x:24,y:15.2},head:{x:24,y:6.8},dir:1};
     ExpeditionSprites.drawOutfit(ctx,look,sample,0);
     const pixels=ctx.getImageData(0,0,48,32).data;
     silhouette=[];
     for(let y=0;y<32;y++){
      let n=0;for(let x=0;x<48;x++)if(pixels[(x+y*48)*4+3]>110)n++;
      silhouette.push(n);
     }
    }
    return {cloth:look.clothing,skin:look.skin,hair:look.hairColor,site,silhouette,same:before===JSON.stringify(profile)};
   })()`);
   assert.equal(rendered.cloth,clothing);
   assert.ok(rendered.same);
   looks.push(rendered);
   if(capture)await p.screenshot({path:capture+'-clothing'+clothing+'.png'});
  }
  assert.equal(new Set(looks.map(x=>JSON.stringify(x.site))).size,1,'customization preserves the existing pose and body collider');
  assert.equal(new Set(looks.map(x=>x.skin+x.hair)).size,1,'same colors, only clothing shape varied');
  if(!baseline)assert.equal(new Set(looks.map(x=>JSON.stringify(x.silhouette))).size,3,'three distinct clothing silhouettes, not palette swaps');
  if(!baseline){
   const heads=await run(`(()=>{
    const c=document.createElement('canvas');c.width=32;c.height=22;const q={head:{x:16,y:7},dir:1},ctx=c.getContext('2d');
    const paint=(hair,dir)=>{
     ctx.clearRect(0,0,32,22);q.dir=dir;
     ExpeditionSprites.drawHead(ctx,{...profile.appearance,hair,accessory:0},q,0);
     return ctx.getImageData(0,0,32,22).data;
    };
    const variants=[0,1,2].map(i=>paint(i,1));
    const alpha=a=>Array.from(a).filter((_,i)=>i%4===3).map(v=>v>127?1:0).join('');
    const right=variants[1],left=paint(1,-1);
    let mirror=0;
    for(let y=0;y<22;y++)for(let x=0;x<32;x++)
     if(Math.abs(left[(x+y*32)*4+3]-right[((31-x)+y*32)*4+3])>20)mirror++;
    return {hair:new Set(variants.map(alpha)).size,mirror};
   })()`);
   assert.equal(heads.hair,3,'three hair silhouettes in the same saved colors');
   assert.ok(heads.mirror<=4,'the profile mirrors with facing');
  }
  const frames=async n=>run('for(let k=0;k<'+n+';k++)sim(); draw()');
  const equip=async(name)=>{
   await p.locator('#packOpen').click();
   await p.getByRole('button',{name:new RegExp('^'+name+' Lv\\.')}).click();
   await p.locator('.gearEquip').click();
   await p.keyboard.press('Escape');
  };
  const palette=[];
  for(const [id,label] of [['starter',null],['boostHammer','ブーストハンマー'],['harpoon','インパクトアンカー'],['gravityGun','グラビティガン']]){
   if(label)await equip(label);
   const item=await run(`(()=>{
    cam=0;p.x=105;draw();
    const v=effectiveTool(),before=JSON.stringify({px:p.x,h:p.h,pw:p.w,inventory:profile.inventory,eq:profile.equipped,material:v.pixels,reach:v.length,r:v.radius});
    let pixels=null,occupied=0;
    if(typeof ExpeditionSprites!=='undefined'){
     const c=document.createElement('canvas');c.width=72;c.height=40;
     const ctx=c.getContext('2d');ctx.translate(26.5,20.5);
     ExpeditionSprites.drawWeapon(ctx,v);
     pixels=ctx.getImageData(0,0,72,40).data;
     const cells=new Set(v.pixels.map(c=>(c.lx+26)+(c.ly+20)*72));
     for(let i=0;i<72*40;i++){
      if((pixels[i*4+3]>127)!==cells.has(i))throw Error('sprite changed contact-cell silhouette '+v.name+' '+i);
      if(cells.has(i))occupied++;
     }
     pixels=pixels.reduce((n,p)=>Math.imul(n^p,16777619),2166136261);
    }
    const same=before===JSON.stringify({px:p.x,h:p.h,pw:p.w,inventory:profile.inventory,eq:profile.equipped,material:v.pixels,reach:v.length,r:v.radius});
    return {name:v.name,base:profile.equipped.weapon,reach:v.length,r:v.radius,n:v.pixels.length,pixels,same,occupied};
   })()`);
   assert.ok(item.same);
   if(label)assert.equal(item.base,id);
   if(!baseline)assert.equal(item.occupied,item.n);
   palette.push(item);
   if(capture)await p.screenshot({path:capture+'-'+id+'.png'});
  }
  if(!baseline)assert.equal(new Set(palette.map(p=>p.pixels)).size,4,'one visual identity per actual weapon');
  await p.keyboard.down('KeyA');try{await frames(4)}finally{await p.keyboard.up('KeyA')}
  assert.equal(await run('characterJoints().dir'),-1);
  if(capture)await p.screenshot({path:capture+'-left.png'});
  await p.keyboard.down('KeyD');try{await frames(4)}finally{await p.keyboard.up('KeyD')}
  assert.equal(await run('characterJoints().dir'),1);
  const ms=await run(`(()=>{for(let i=0;i<10;i++)draw();const ms=[];for(let j=0;j<5;j++){
   const start=performance.now();for(let i=0;i<26;i++)draw();ms.push((performance.now()-start)/26);
  }ms.sort((a,b)=>a-b);return ms[2];})()`);
  assert.deepEqual(errors,[]);
  console.log('PASS actual editor outfits, equipment, left/right and untouched contact cells',JSON.stringify({styles:looks.map(x=>x.silhouette),palette,ms}));
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
