'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),path=require('node:path');
const {chromium}=require('playwright');
const root=__dirname,files=new Map([['/','index.html'],['/study.css','study.css'],['/study.js','study.js'],['/clips.json','clips.json']]);
const type={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.json':'application/json'};
const clips=JSON.parse(fs.readFileSync(path.join(root,'clips.json'))).clips;
assert.deepEqual(clips.map(x=>[x.name,x.poses.length,x.fps]),[['Brace Retreat',32,60],['Low Route',52,60]]);
assert.equal(clips[0].phases.find(p=>p.name==='CONTACT visual reference').frame-clips[0].poses[0].frame,6);
assert.deepEqual(clips[1].phases.map(p=>[p.name,p.frame]),[['ENTER',1],['LOW',14],['EXIT',41]]);
const jointKeys=Object.keys(clips[0].poses[0].joints).sort();assert.equal(jointKeys.length,13);
for(const clip of clips)for(const [i,p] of clip.poses.entries()){
 assert.equal(p.frame,i+1);assert.deepEqual(Object.keys(p.joints).sort(),jointKeys);
 assert.ok(Object.values(p.joints).every(pair=>pair.length===2&&pair.every(Number.isFinite)));
}
(async()=>{
 const s=http.createServer((q,r)=>{const f=files.get(q.url);if(!f)return r.writeHead(404).end();r.writeHead(200,{'Content-Type':type[path.extname(f)]});r.end(fs.readFileSync(path.join(root,f)));});
 await new Promise(resolve=>s.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({headless:true});
 try{for(const width of [320,390,1024]){
  const p=await browser.newPage({viewport:{width,height:800}}),errors=[],requests=[];
  try{
   p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>requests.push(r.url()));
   const origin='http://127.0.0.1:'+s.address().port;
   await p.goto(origin);await p.locator('#play').waitFor();await p.waitForFunction(()=>!document.querySelector('#play').disabled);
   const frame=p.locator('#scrub'),caption=p.locator('#phase'),pixels=()=>p.locator('canvas').evaluate(c=>c.toDataURL());
   const initial=await pixels();await frame.fill('7');assert.match(await caption.textContent(),/支点に当たる/);assert.notEqual(await pixels(),initial);
   await p.getByRole('button',{name:'低い道を抜ける'}).click();
   assert.equal(await p.getByRole('button',{name:'低い道を抜ける'}).getAttribute('aria-pressed'),'true');
   await frame.fill('40');assert.match(await caption.textContent(),/身体を低く/);
   await frame.fill('41');assert.match(await caption.textContent(),/梁が終わって/);
   await p.locator('#play').click();
   await p.waitForFunction(()=>document.querySelector('#scrub').value==='52'&&document.querySelector('#play').textContent==='半速で再生',{},{timeout:5000});
   assert.equal(await p.locator('#play').textContent(),'半速で再生');
   assert.deepEqual(await p.evaluate(()=>[localStorage.length,sessionStorage.length,document.documentElement.scrollWidth]),[0,0,width]);
   assert.ok(requests.every(u=>u.startsWith(origin+'/')));assert.deepEqual(errors,[]);
  }finally{await p.close();}
 }}finally{await browser.close();await new Promise(resolve=>s.close(resolve));}
 console.log('PASS common marker counts, frame/phase switching and half-speed playback at 320/390/1024; same-origin static only, no storage');
})().catch(e=>{console.error(e);process.exitCode=1});
