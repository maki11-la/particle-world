const {harness}=require('./harness.cjs');
(async()=>{const h=await harness(),{page}=h;try{
 await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;Math.random=()=>.4});
 await page.goto(h.url+'/?scene=adventure&seed=42&terrain=lakes');const run=s=>page.evaluate(s=>window.__test.run(s),s);
 const r=await run(`(()=>{
  const generic=waterRelaxActive.toString()
   .replace('waterPairsViscosity(ds,radius);', 'waterPairs(ds,radius,(p,q,w,nx,ny)=>{const a=liquids[p.m],b=liquids[q.m],av=p.skin?a.viscosity*VolcanicSurface.viscosityScale(p):a.viscosity,bv=q.skin?b.viscosity*VolcanicSurface.viscosityScale(q):b.viscosity;let u=(q.vx-p.vx)*nx+(q.vy-p.vy)*ny,f=(av+bv)*.5*w*u;p.vx+=f*nx;p.vy+=f*ny;q.vx-=f*nx;q.vy-=f*ny;});')
   .replace('let {count,overflow}=waterPairsDensity(ds,radius,pairs);','let count=0,overflow=false;waterPairs(ds,radius,(p,q,w,nx,ny,d,i,j)=>{let s=w*w,t=s*w;p.rho+=s;q.rho+=s;p.near+=t;q.near+=t;if(pairs&&!overflow){if(count>=pairs.i.length)overflow=true;else{pairs.i[count]=i;pairs.j[count]=j;pairs.w[count]=w;pairs.nx[count]=nx;pairs.ny[count]=ny;pairs.d[count]=d;count++}}});');
  const base=eval('('+generic+')');
  const site=WorldCity.lakes.landscape(profile.world.seed,-4000,40,9000,730,WorldEcology,()=>{}).find(s=>s.pool&&s.kind==='water'&&s.large);let s=adventure.stream;streamRecord(s);streamLoad(s,site.x,site.y-20);p.x=site.x-s.x-14;p.y=site.y-s.y-20;vy=xrem=yrem=0;enemies=[];
  if(typeof waterPairsViscosity!=='function')throw Error('patch not present');
  const result=[];
  function check(ds,label){let a={waterDrops:ds.map(d=>({...d}))},b={waterDrops:ds.map(d=>({...d}))};for(let i=0;i<4;i++){base(a.waterDrops,true);waterRelaxActive(b.waterDrops,true);if(JSON.stringify(a)!==JSON.stringify(b))throw Error('mismatch '+label+'/'+i)}result.push({label,count:ds.length,steps:4})}
  check(adventure.waterDrops.filter(d=>d.m===WATER),'native lake, bottom and bank contacts');
  streamRecord(s);streamLoad(s,6000,-40);
  for(const size of [64,384,512,800,1400,1800]){
   let ds=[];for(let j=0;j<size;j++)ds.push(liquidDrop([WATER,LAVA,ACID,OIL][j%4],p.x-50+(j%90)*1.10,p.y-30+Math.floor(j/90),(j%7-3)*.04,(j%5-2)*.03));check(ds,'mixed '+size);
   if(size===384)check(ds.map(d=>d.m===LAVA?{...d,skin:.75}:d),'mixed partial volcanic skin');
   if(size<=512)check(ds.map(d=>({...d,x:p.x+(d.x%1)*.02,y:p.y+(d.y%1)*.02})),'compressed mixed overflow '+size);
  }return result;
 })()`);console.log('PASS full JSON state parity original vs specialized',JSON.stringify(r));
 }finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1})
