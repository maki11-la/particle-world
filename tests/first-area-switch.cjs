// The first area and the surrounding world are drawn differently. Jumping or
// hopping in a pit must not swap the two displays back and forth.
const assert=require('node:assert/strict'),{harness}=require('./harness.cjs');
(async()=>{const h=await harness(),{page}=h,errors=[];page.on('pageerror',e=>errors.push(e.message));try{
 await page.addInitScript(()=>{requestAnimationFrame=()=>0;localStorage.clear();Math.random=()=>.4});
 const run=s=>page.evaluate(s=>window.__test.run(s),s);
 const enter=async()=>{
  await page.goto(h.url+'/?scene=adventure&seed=42');await page.waitForFunction(()=>window.__test?.run('!!adventure?.stream'));
  await run(`(()=>{window.swaps=0;window.step=(n,hop)=>{for(let t=0;t<n;t++){enemies=[];battle.hp=battle.max;if(hop&&(t%70===2||t%70===22))expeditionJump();const was=!!adventure.stream;sim();if(was!==!!adventure.stream)swaps++}};
   streamLoad(adventure.stream,1100,60);step(120);swaps=0})()`);
  assert.equal(await run('!!adventure.stream'),false,'landing inside the first area shows that area');
 };
 await enter();
 // Double jumps from the ridges, high enough to reach the top of the area.
 let top=99;
 for(const x of [820,780,660,460]){
  await run(`(()=>{p.x=${x};p.y=20;vy=0;while(rectOccupied(p.x,p.y)&&p.y>9)p.y--;step(90);swaps=0;window.peak=99;for(let k=0;k<210;k++){enemies=[];if(k%70===2||k%70===22)expeditionJump();const was=!!adventure.stream;sim();window.peak=Math.min(window.peak,p.y);if(was!==!!adventure.stream)swaps++}})()`);
  top=Math.min(top,await run('window.peak'));assert.equal(await run('swaps'),0,'a jump does not swap the scenery at x '+x);
 }
 assert(top<8,'the jumps really reached the old trigger: '+top);
 // Standing on something up there does leave, once, and stays out.
 await run(`(()=>{p.x=460;for(let x=440;x<500;x++)for(let y=20;y<24;y++)put(x,y,2,0);p.y=20-p.h;vy=0;swaps=0;step(60)})()`);
 assert.deepEqual(await run('[!!adventure.stream,swaps]'),[true,1],'climbing out of the top still enters the world');
 // A pit through the floor: falling in leaves once, hopping inside does not flip.
 await enter();
 await run(`(()=>{const l=p.x-8,r=p.x+p.w+8;for(let x=l;x<r;x++)for(let y=100;y<H;y++)put(x,y,0,0);dirty=true;rebuild();swaps=0;step(40)})()`);
 assert.equal(await run('!!adventure.stream'),true,'falling through the floor enters the world');
 await run(`(()=>{const s=adventure.stream,f=132-s.y;for(let x=p.x-30;x<p.x+40;x++)for(let y=f;y<f+6;y++)put(x,y,2,0);p.y=f-p.h;vy=0;step(30);swaps=0;step(210,true)})()`);
 assert.equal(await run('swaps'),0,'hopping in the pit keeps one display');
 assert.deepEqual(errors,[]);console.log('first area switch: ok');
}finally{await h.close()}})().catch(e=>{console.error(e);process.exitCode=1});
