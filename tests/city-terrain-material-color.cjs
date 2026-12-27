const assert=require('node:assert/strict');const {harness}=require('./harness.cjs');
(async()=>{const h=await harness(),{page}=h;try{await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;Math.random=()=>.4});await page.goto(h.url+'/?scene=adventure&seed=456&terrain=city');await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream?.cityService'));const run=c=>page.evaluate(c=>window.__test.run(c),c);
async function sample(mode){
 return run(`(()=>{const s=adventure.stream,b=WorldCity.plans(profile.world.seed,1240,2600)[0].buildings[0],en=WorldCity.envelope(b);
 streamRecord(s); const wx=${mode==='sand'?2457:'b.x+en.landing+8'}, wy=${mode==='sand'?'WorldStream.naturalSurface(profile.world.seed,wx)-16':'b.floor-b.rise-16'};
 streamLoad(s,wx,wy);enemies=[];s.ecoSites=[];snapExpeditionView();draw();
 const groups={soil:[],sand:[],stone:[],ice:[]};
 for(let y=Math.max(112,expViewYPixel);y<Math.min(H,expViewYPixel+expeditionViewHeight);y++)for(let x=cam;x<cam+V;x++){const i=x+y*W,m=cellMaterial(i),key=({1:'soil',2:'stone',3:'sand',11:'ice'})[m];if(cellOwner(i)!==0||!key)continue;const a=groups[key];if(a.length<20)a.push({wx:s.x+x,wy:s.y+y,color:Array.from(g.getImageData(x-cam,y-expViewYPixel,1,1).data)})}
 return groups})()`);
}
const samples=await sample('urban');
console.log('actual exposed material colors',Object.fromEntries(Object.entries(samples).map(([k,v])=>[k,v[0]])));
assert.ok(samples.soil.length>=10&&samples.stone.length>=10,'actual visible soil and stone below old local-depth threshold');
assert.equal(samples.ice.length+samples.sand.length,0,'temperate street example has no arbitrary frost/sand block');
assert.ok(samples.soil.every(({color:[r,g,b]})=>r>b+20&&r>g),'soil uses brown actual material palette');
assert.ok(samples.stone.every(({color:[r,g,b]})=>Math.abs(r-b)<32),'stone retains stone palette');
await page.goto(h.url+'/?scene=adventure&seed=1&terrain=city');await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream?.cityService'));
const basin=await sample('sand');
console.log('actual buried sediment color',basin.sand[0]);assert.ok(basin.sand.length>=10,'sediment is retained in appropriate basin');
assert.ok(basin.sand.every(({color:[r,g,b]})=>r>b+35&&g>b+25),'sand uses warm actual material palette');
console.log('PASS actual urban soil, bedrock and buried sediment material palette');
}finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
