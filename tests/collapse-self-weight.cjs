const assert=require('node:assert/strict'),{harness}=require('./harness.cjs');
(async()=>{const h=await harness(),{page}=h;try{
 await page.setViewportSize({width:390,height:844});
 await page.addInitScript(()=>{requestAnimationFrame=()=>0;Math.random=()=>.4;let clock=0;performance.now=()=>clock+=.10});
 await page.goto(h.url+'/?scene=adventure&seed=42');
 await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'),null,{polling:20});
 const result=await page.evaluate(()=>window.__test.run(`(()=>{
  const out=[],st=adventure.stream;
  function setup({m=2,w=14,h=28,gap=0,support=4,topMass=0,round=160}){
   streamRecord(st);streamLoad(st,-202,98);enemies=[];adventure.drops=[];groups=[];adventure.waterDrops=[];heat.clear();burning.clear();kicks.clear();bondScars.clear();crushProgress.clear();
   const x=p.x+40,y=94;
   for(let u=0;u<W;u++)for(let v=0;v<y;v++)put(u,v,0);
   for(let u=x-38;u<x+53;u++)for(let v=0;v<132;v++)put(u,v,0);
   for(let u=x-38;u<x+53;u++)for(let v=y;v<132;v++)put(u,v,7,0);
   for(let u=x-Math.floor(support/2);u<x-Math.floor(support/2)+support;u++)for(let v=y-11;v<y;v++)put(u,v,m,0);
   p.x=x-29;p.y=y-16;vy=0;battle.hp=100;dirty=false;xrem=yrem=recoil=0;
   const expected={};
   const make=(id,mat,startX,startY,ww,hh)=>{
    const cells=[];for(let j=0;j<hh;j++)for(let i=0;i<ww;i++){const xx=startX+i,yy=startY+j;cells.push({x:xx,y:yy,m:mat,slot:cells.length});put(xx,yy,mat,id);}
    const r=rigidState(cells,0,0,0);
    groups.push({id,cells:Int32Array.from(cells,c=>c.x+c.y*W),materials:Uint8Array.from(cells,c=>c.m),debris:true,foundation:[],vx:0,vy:0,omega:0,rigid:r});
    expected[mat]=(expected[mat]||0)+ww*hh;
   };
   make(77,m,x-Math.floor(w/2),y-11-gap-h,w,h);
   if(topMass)make(78,6,x-Math.floor(w/2),y-11-gap-h-topMass,w,topMass);
   const initial=Array.from({length:132-8},(_,j)=>Array.from({length:91},(_,i)=>cellMaterial(x-38+i+(8+j)*W))).flat();
   const before=Object.fromEntries([...new Set(initial)].map(mat=>[mat,initial.filter(v=>v===mat).length]));
   function snap(){let errors=0,ownerCells=0,sizes=groups.map(b=>b.cells.length).sort((a,b)=>b-a);for(const b of groups)for(let i of b.cells){ownerCells++;if(cellOwner(i)!==b.id||!cellMaterial(i))errors++}
    let xs=[],ys=[],loose=0,matCounts={};for(let u=x-38;u<x+53;u++)for(let v=0;v<132;v++){let i=u+v*W,mat=cellMaterial(i);matCounts[mat]=(matCounts[mat]||0)+1;if(mat===m&&cellOwner(i)>0){xs.push(u);ys.push(v)}if(mat===m&&cellOwner(i)===-1)loose++}
    return {sizes,ownerCells,errors,loose,span:ys.length?[Math.min(...xs),Math.max(...xs),Math.min(...ys),Math.max(...ys)]:[],matCounts,actorOverlap:rectOccupied(p.x,p.y),rest:groups.map(b=>b.rigid?.rest||0),scars:groups.reduce((n,b)=>n+(b.rigid?.links.size||0),0)};
   }
   let frames=[snap()];
   for(let k=0;k<round*2;k++){sim();if(k===round*2-1||k%40===39)frames.push(snap());}
   return {m,w,h,gap,support,before,frames};
  }
  for(const params of [{m:2,w:14,h:28,gap:0,support:4},{m:2,w:14,h:28,gap:0,support:14},{m:4,w:14,h:28,gap:0,support:4},{m:6,w:14,h:28,gap:0,support:4},{m:2,w:14,h:28,gap:20,support:4},{m:1,w:14,h:28,gap:0,support:4},{m:2,w:12,h:18,gap:0,support:5,topMass:10}])out.push(setup(params));
  return out;
 })()`));
 for(const t of result){const first=t.frames[0],last=t.frames.at(-1);console.log(JSON.stringify({m:t.m,gap:t.gap,support:t.support,initial:first.sizes,final:last.sizes,span:[first.span,last.span],loose:last.loose,conserved:JSON.stringify(first.matCounts)===JSON.stringify(last.matCounts)}));}
 const [stone,broad,wood,iron,fall,soil,stacked]=result;
 for(const t of result){
  const first=t.frames[0],last=t.frames.at(-1);
  assert.deepEqual(last.matCounts,first.matCounts,'all regional cells survive without conversion or deletion');
  assert.ok(t.frames.every(f=>f.errors===0&&!f.actorOverlap),'rigid ownership and actor occupancy stay valid');
  assert.ok(last.sizes.some(n=>n>=20),'cohesive rubble remains');
 }
 assert.ok(stone.frames.at(-1).sizes[0]<300&&stone.frames.at(-1).span[3]>=stone.frames[0].span[3]+8,'stone flanks shear and sink on overloaded narrow bearing');
 assert.deepEqual(broad.frames.at(-1).sizes,[392],'broad stone support stays sound');
 assert.deepEqual(wood.frames.at(-1).sizes,[392],'lighter wooden body stays sound');
 assert.ok(iron.frames.at(-1).sizes[0]>stone.frames.at(-1).sizes[0],'iron maintains a larger coherent part than stone');
 assert.ok(fall.frames.at(-1).sizes[0]<300,'large fall produces real cohesive secondary fractures');
 assert.ok(soil.frames.at(-1).span[3]>=soil.frames[0].span[3]+8,'soil settles downward instead of floating as a block');
 assert.ok(stacked.frames.at(-1).sizes[0]<216,'weight of upper body propagates into lower body');
 console.log('PASS ordinary streamed adventure self-weight, broad support, material distinction, fall and stacked mass conservation');
 }finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
