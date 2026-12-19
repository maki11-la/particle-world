const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
(async()=>{
 const h=await harness(),errors=[];
 h.page.on('pageerror',e=>errors.push(e.message));
 h.page.on('console',msg=>{if(/WebGL/i.test(msg.text()))console.log(msg.text().slice(0,180))});
 try{
  await h.page.addInitScript(()=>window.requestAnimationFrame=()=>0);
  const run=s=>h.page.evaluate(s=>window.__test.run(s),s);
  await h.page.goto(h.url+'/?scene=building&renderer=webgl');
  const result=await run(`(()=>{
   const renderer=ParticleRender.get();
   if(!renderer)return null;
   const {stats}=renderer;
   const top=officeViewY(),height=60*R;
   const frame=()=>{draw(1);return g.getImageData(0,0,c.width,c.height).data};
   const gpu=frame(),first=stats.uploaded;
   frame();
   const idle=stats.uploaded-first;
   buf[top*V*4]^=1;
   renderer.begin(V,height,top,2);renderer.pixels('terrain',buf,top);
   const delta=stats.uploaded-first-idle;
   const get=ParticleRender.get;
   ParticleRender.get=()=>null;
   const cpu=frame();
   let err=0;
   for(let i=0;i<gpu.length;i++)err+=Math.abs(cpu[i]-gpu[i]);
   ParticleRender.get=get;
   const before=stats.vertices;
   for(let i=0;i<120;i++)sim();
   switchOfficeFloor(1);
   const pipe=facility.pipes.find(f=>officeLayer(f.x)===facility.layer&&f.x>=cam&&f.x<cam+V&&f.y+f.h>=officeViewY()&&f.y<officeViewY()+height);
   gameShock(pipe.x+2*R,pipe.y+3*R);
   for(let n=0;n<100&&facility.waterDrops.length<8;n++)sim();
   smokeFX.push({x:cam+20,y:officeViewY()+10,size:2,t:20,life:25,shade:.1});
   seedShockFlame(cam+15,officeViewY()+15);
   const impact=frame();
   ParticleRender.get=()=>null;waterRenderCache=null;
   const reference=frame();
   let impactError=0;
   for(let i=0;i<impact.length;i++)impactError+=Math.abs(impact[i]-reference[i]);
   ParticleRender.get=get;
   const gl=renderer.canvas.getContext('webgl2');
   return {delta,idle,mae:err/gpu.length,impactMae:impactError/impact.length,vertices:stats.vertices-before,
    water:facility.waterDrops.length,error:gl.getError(),name:gl.getParameter(gl.getExtension("WEBGL_debug_renderer_info")?.UNMASKED_RENDERER_WEBGL||gl.RENDERER)};
  })()`);
  console.log('GL comparison',result);
  assert.ok(result,'WebGL2 unavailable');
  assert.equal(result.idle,0);assert.equal(result.delta,64);assert.equal(result.error,0);
  assert.ok(result.mae<1&&result.impactMae<3);
  assert.ok(result.vertices>0&&result.water>0);
  await run("ParticleRender.get().canvas.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext()");
  await h.page.waitForFunction(()=>!window.ParticleRender.get());
  await run('draw(1)');
  assert.deepEqual(errors,[]);
  console.log('PASS WebGL layers and lost-context fallback');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
