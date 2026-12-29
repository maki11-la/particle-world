'use strict';
// Water or ice quenches lava into a distinct black rock that can be saved.
const assert=require('node:assert/strict'),{harness}=require('./harness.cjs');
(async()=>{const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));try{
 await page.setViewportSize({width:844,height:390});await page.addInitScript(()=>{requestAnimationFrame=()=>0;Math.random=()=>.4});
 const run=s=>page.evaluate(s=>window.__test.run(s),s);
 await page.goto(h.url+'/?scene=adventure');await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'));
 const r=await run(`(()=>{const s=adventure.stream,O=NaturalMaterials.ids.OBSIDIAN,q=WorldCity.bedrock.landscape(profile.world.seed,-2500,-200,5000,1200,WorldEcology,()=>{}).find(z=>z.id==='-1342,358'&&z.kind==='lava');
  streamRecord(s);streamLoad(s,q.leftBank-14,q.f-p.h-4);ecoPrimePools(s);enemies=[];
  const step=()=>{enemies=[];battle.hp=battle.max;sim()};for(let i=0;i<400;i++)step();
  const count=m=>{let n=0;for(let i=0;i<N;i++)if(a[i]===m)n++;return n},lava=()=>adventure.waterDrops.filter(d=>d.m===LAVA).length;
  const before={rock:count(O),stone:count(2),lava:lava()};
  // One fixed height: the column below may quench away completely.
  const top=Math.min(...adventure.waterDrops.filter(d=>d.m===LAVA&&Math.abs(d.x+s.x-q.x)<3).map(d=>d.y));
  for(let n=0;n<600;n++){if(n<240&&n%3===0){for(let j=0;j<4;j++)adventure.waterDrops.push(liquidDrop(WATER,q.x-s.x+j-2,top-16,0,1))}step()}
  const after={rock:count(O),stone:count(2),lava:lava()};persistProfile();
  const finite=adventure.waterDrops.every(d=>[d.x,d.y,d.vx,d.vy].every(Number.isFinite));
  return{finite,name:NaturalMaterials.solids[O].name,before,after,valid:!!Expedition.readSave(localStorage.getItem(saveKey))}})()`);
 console.log('quench',r);
 assert.ok(r.finite&&r.valid&&r.name==='黒曜石'&&r.before.rock===0&&r.after.rock>100);
 assert.ok(r.before.lava-r.after.lava>=r.after.rock,'every quenched cell consumed lava');
 assert.ok(r.after.stone<=r.before.stone,'quenching no longer makes ordinary stone');
 const saved=r.after.rock;await page.reload();await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'));
 const kept=await run(`(()=>{const s=adventure.stream;let n=0;for(const c of s.changes.values())for(const [,v] of c)if(v[0]===NaturalMaterials.ids.OBSIDIAN)n++;return n})()`);
 console.log('reload',{saved,kept});assert.ok(kept>=saved*.9);assert.deepEqual(errors,[]);
 console.log('PASS water quenches lava into saved black rock');
}finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
