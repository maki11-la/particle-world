'use strict';
const assert=require('node:assert/strict');
const K=require('../natural-karst'), W=require('../world-stream'), E=require('../world-ecology');
const pad=K.MAX_READ_HALO;
const poolBounds=(s,x,y)=>s.pool&&x>=s.leftBank&&x<=s.rightBank&&y>=s.f&&y<s.f+s.depth;
let oldCells=0,newCells=0,oldForms=0,newForms=0,straws=0,stalagmites=0,stalactites=0,matched=0;
let elapsedOld=0,elapsedNew=0;
for(const seed of [42,123,999,2654435769,456]){
  const left=-6000,top=160,w=6000,h=650,stride=w+2*pad,height=h+2*pad;
  // Same native terrain and hazard records with/without opt-in isolates
  // this generation's impact, rather than comparing two different caves.
  const a=new Uint8Array(stride*height);
  W.fillNaturalTerrain(seed,left-pad,top-pad,stride,height,E,a,stride,0,14);
  const read=(x,y)=>x>=left-pad&&x<left+w+pad&&y>=top-pad&&y<top+h+pad?a[x-left+pad+(y-top+pad)*stride]:-1;
  const sites=W.landscapeNatural(seed,left-pad,top-pad,stride,height,E,()=>{},undefined,14);
  function run(l,t,ww,hh,rich,siteSet=sites){
    const nodes=[...W.naturalPlan(seed,l-pad,t-pad,ww+2*pad,hh+2*pad).nodes,...W.detailPlan(seed,l-pad,t-pad,ww+2*pad,hh+2*pad).nodes];
    const added=new Map(),begin=performance.now(),out=K.apply({seed,left:l,top:t,w:ww,h:hh,eco:E,nodes,sites:siteSet,read,
      depthAware:true,richDripstone:rich,paint:(x,y,m,tint)=>{
        assert.equal(tint,0);assert(x>=l&&x<l+ww&&y>=t&&y<t+hh);added.set(x+','+y,m);
      }});
    return {nodes,out,added,ms:performance.now()-begin};
  }
  const old=run(left,top,w,h,false),now=run(left,top,w,h,true);
  elapsedOld+=old.ms;elapsedNew+=now.ms;
  const airCells=added=>[...added].filter(([k])=>{const [x,y]=k.split(',').map(Number);return read(x,y)===0;});
  oldCells+=airCells(old.added).length;newCells+=airCells(now.added).length;
  oldForms+=old.out.formations.length;newForms+=now.out.formations.length;
  straws+=now.out.formations.filter(f=>f.type==='stalactite'&&f.half===0).length;
  stalagmites+=now.out.formations.filter(f=>f.type==='stalagmite').length;
  stalactites+=now.out.formations.filter(f=>f.type==='stalactite').length;
  // New rock cells are attached to actual limestone, not only any solid.
  // Look along both directions through contiguous actual added limestone.
  for(const [key,m] of now.added){
    const [x,y]=key.split(',').map(Number),oldM=read(x,y);
    assert(m===K.LIMESTONE||m===K.GRAVEL);
    if(oldM!==0){assert([1,2,3,13,15].includes(oldM),'iron/ore/ice do not become limestone');continue;}
    assert.equal(m,K.LIMESTONE);
    let attached=false;
    for(const d of [-1,1])for(let i=1;i<=24;i++){
      const base=read(x,y+i*d),next=now.added.get(x+','+(y+i*d));
      if(base===K.LIMESTONE&&next!==K.GRAVEL){attached=true;break;}
      if(next!==K.LIMESTONE)break;
    }
    if(y>=top+24&&y<top+h-24)assert(attached,'physical limestone root '+key);
    assert(!sites.some(s=>poolBounds(s,x,y)),'no fluid replaced by new calcite '+key);
  }
  const byId=new Map(now.nodes.map(n=>[n.id??n.x+','+n.y,n]));
  for(const f of now.out.formations){
    const n=byId.get(f.node);assert(n);
    for(let x=f.x-f.half;x<=f.x+f.half;x++)for(let y=n.y-11;y<=n.y+12;y++){
      if(x<left||x>=left+w||y<top||y>=top+h||read(x,y)!==0)continue;
      assert(!now.added.has(x+','+y),'central 24-cell transit area unchanged');
    }
  }
  // Real window boundaries split formations and strata; ensure an
  // independently planned clipped tile yields identical material cells.
  for(const [x,y,ww,hh] of [[left+980,top+60,407,237],[left+3120,top+190,620,191]]){
    const sub=run(x,y,ww,hh,true),expected=new Map([...now.added].filter(([key])=>{
      const [a,b]=key.split(',').map(Number);return a>=x&&a<x+ww&&b>=y&&b<y+hh;
    }));
    assert.deepEqual([...sub.added].sort(),[...expected].sort(),'rich absolute-coordinate seam');
    matched+=ww*hh;
  }
  if(seed===42){
    // Deliberately put an acid/oil reservoir over an actual candidate
    // visible in the unblocked run. The occupied volume and native bed
    // must remain clear of newly projected decorations.
    const target=now.out.formations.find(f=>f.x>=left+30&&f.x<left+w-30&&f.y>=top+20&&f.y<top+h-20);
    assert(target);
    for(const kind of ['acid','oil','lava']){
      const fake={id:kind+'-guard',kind,pool:true,buried:true,x:target.x,leftBank:target.x-15,rightBank:target.x+15,f:target.y-6,depth:25};
      const covered=run(target.x-70,target.y-65,140,130,true,[...sites,fake]);
      for(const [key,m] of covered.added){
        const [x,y]=key.split(',').map(Number);
        if(poolBounds(fake,x,y))assert.notEqual(read(x,y),0,kind+' volume untouched');
      }
    }
  }
}
assert(newForms>=oldForms*2.25, 'material morphology frequency increases significantly');
assert(newCells>=oldCells*2.25, 'actual dripstone cells substantially increased');
assert(straws>8&&stalagmites>30&&stalactites>50,'wide variety of ceiling/floor calcite');
assert(matched>1000000);
console.log('PASS gen15 richer carbonate dripstone: material, true roots, 24-cell central clearance, pools, seams',
  {oldForms,newForms,oldCells,newCells,straws,stalactites,stalagmites,matched,pcApplyMs:[Math.round(elapsedOld),Math.round(elapsedNew)]});
// Standard seed, ordinary combat/exploration, in a naturally selected
// limestone cavern (no Lab, authored fixture, or debug geometry edits).
(async()=>{const {harness}=require('./harness.cjs'),h=await harness(),{page}=h,errors=[];
 try{
  page.on('pageerror',e=>errors.push(e.message));
  await page.setViewportSize({width:844,height:390});
  await page.addInitScript(()=>{requestAnimationFrame=()=>0;Math.random=()=>.4});
  await page.goto(h.url+'/?scene=adventure&terrain=gameplay-v5');
  await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'));
  const actual=await page.evaluate(()=>window.__test.run(`(()=>{
    const s=adventure.stream;streamRecord(s);streamLoad(s,-556,531);snapExpeditionView();draw();
    const base=new Uint8Array(W*H);
    WorldCity.fillTerrain(profile.world.seed,s.x,s.y,W,H,WorldEcology,base,W,0,s.generation);
    let count=0;for(let y=expViewYPixel;y<expViewYPixel+expeditionViewHeight;y++)for(let x=expViewPixel;x<expViewPixel+V;x++)
      if(base[x+y*W]===0&&a[x+y*W]===15)count++;
    return{generation:s.generation,world:[s.x+p.x,s.y+p.y],count,lab:playLab,ground:grounded(),valid:!!Expedition.readSave(JSON.stringify(profile))}
  })()`));
  assert.equal(actual.generation,15);assert.equal(actual.lab,false);
  assert(actual.count>=100&&actual.ground&&actual.valid,'ordinary exploration shows real dripstone with grounded player and valid save');
  assert.deepEqual(errors,[]);
  if(process.env.CAPTURE_PREFIX)await page.screenshot({path:process.env.CAPTURE_PREFIX+'-karst.png'});
  console.log('PASS actual gen15 play screen contains native limestone formations',actual);
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
