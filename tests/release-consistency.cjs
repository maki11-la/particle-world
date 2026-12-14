const assert=require('node:assert/strict');
const fs=require('node:fs');
const http=require('node:http');
const os=require('node:os');
const path=require('node:path');
const {harness}=require('./harness.cjs');
const root=path.join(__dirname,'..');

async function versionBeforeScripts(h,release){
 const url=h.url+'/?scene=adventure';
 const small=await h.browser.newPage({viewport:{width:320,height:740},javaScriptEnabled:false});
 try{
  await small.goto(url);
  const header=small.locator('#buildTitle'),label='Particle World v'+release.version;
  assert.equal(await small.title(),label);
  assert.equal(await header.textContent(),label,'the version is present in the HTML without JS');
  assert.ok(await header.evaluate(el=>{
   const r=el.getBoundingClientRect();return r.height>0&&r.left>=0&&r.right<=innerWidth;
  }),'first-paint header fits on a 320px display');
 }finally{await small.close()}

 const page=h.page,errors=[];page.on('pageerror',e=>errors.push(e.message));
 let releaseScript,noticed;
 const waiting=new Promise(resolve=>{noticed=resolve});
 const hold=new Promise(resolve=>{releaseScript=resolve});
 await page.route(/\/particle-physics\.js\?v=[a-f0-9]+$/,async route=>{
  noticed();await hold;await route.continue();
 });
 try{
  await page.goto(url,{waitUntil:'commit'});
  await waiting;
  await page.locator('#buildTitle').waitFor({state:'visible'});
  assert.equal(await page.locator('#buildTitle').textContent(),await page.title());
  assert.equal(await page.locator('#expeditionBar').count(),0,'game modules are still loading');
 }finally{releaseScript()}
 await page.locator('#expeditionBar').waitFor({state:'visible'});
 assert.equal(await page.locator('#buildTitle').textContent(),await page.title());
 assert.deepEqual(errors,[]);
}

async function cachedBrowser(h,tmp,checkRelease){
 const index=path.join(tmp,'index.html'),model=path.join(tmp,'expedition.js'),css=path.join(tmp,'expedition.css');
 const oldModel=fs.readFileSync(model,'utf8'),oldCss=fs.readFileSync(css,'utf8');
 const sourceVersion=version=>fs.writeFileSync(index,fs.readFileSync(index,'utf8')
  .replace(/<title>Particle World v[^<]+<\/title>/,'<title>Particle World v'+version+'</title>'));
 sourceVersion('1.31.72');
 const multiline=fs.readFileSync(index,'utf8').replace('<script src="particle-physics.js','<script\n  src = "particle-physics.js');
 fs.writeFileSync(index,multiline);
 fs.writeFileSync(model,oldModel+'\nwindow.__releaseFixture="previous";\n');
 fs.writeFileSync(css,oldCss+'\n:root{--release-fixture:previous}\n');
 const original=checkRelease({root:tmp,sync:true,expectVersion:'1.31.72'});
 assert.deepEqual(checkRelease({root:tmp,sync:true}),original,'sync is idempotent');

 const received=[];
 const server=http.createServer((request,response)=>{
  const url=new URL(request.url,'http://localhost'),relative=url.pathname.slice(1)||'index.html';
  if(!/^[a-z0-9._/-]+$/i.test(relative)||relative.split('/').includes('..'))return response.writeHead(404).end();
  const name=path.join(tmp,relative),alternative=path.join(root,relative);
  try{
   const asset=fs.readFileSync(fs.existsSync(name)?name:alternative);
   received.push(relative+url.search);
   response.setHeader('Cache-Control',url.searchParams.has('v')?'public, max-age=31536000, immutable':'no-store');
   response.setHeader('Content-Type',relative.endsWith('.js')?'text/javascript':
    relative.endsWith('.css')?'text/css':relative.endsWith('.webp')?'image/webp':'text/html');
   response.end(asset);
  }catch{response.writeHead(404).end()}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const page=await h.browser.newPage({viewport:{width:390,height:844}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const url='http://127.0.0.1:'+server.address().port+'/?scene=adventure';
 try{
  await page.goto(url);
  await page.locator('#expeditionBar').waitFor();
  const state=()=>page.evaluate(()=>[window.__releaseFixture,getComputedStyle(document.documentElement).getPropertyValue('--release-fixture').trim()]);
  assert.deepEqual(await state(),['previous','previous']);

  sourceVersion('1.31.73');
  fs.writeFileSync(model,oldModel+'\nwindow.__releaseFixture="current";\n');
  fs.writeFileSync(css,oldCss+'\n:root{--release-fixture:current}\n');
  assert.throws(()=>checkRelease({root:tmp,expectVersion:'1.31.72'}),/Expected release v1\.31\.72, found v1\.31\.73/);
  assert.throws(()=>checkRelease({root:tmp}),error=>[
   /header version differs/,/stale stylesheet cache key/,/stale script cache key: expedition\.js/
  ].every(pattern=>pattern.test(error.message)));
  const updated=checkRelease({root:tmp,sync:true,expectVersion:'1.31.73'});
  const asset=(manifest,name)=>manifest.assets.find(a=>a.path===name);
  for(const file of ['expedition.js','expedition.css','expedition-ui.js'])
   assert.notEqual(asset(updated,file).url,asset(original,file).url,file+' gets a fresh URL');
  assert.equal(asset(updated,'particle-physics.js').url,asset(original,'particle-physics.js').url,'unchanged modules retain their cache keys');

  await page.goto(url+'&next=1'); // Same browser context, with prior immutable asset URLs cached.
  await page.locator('#expeditionBar').waitFor();
  assert.deepEqual(await state(),['current','current']);
  assert.equal(await page.locator('#buildTitle').textContent(),'Particle World v1.31.73');
  for(const file of ['expedition.js','expedition.css','expedition-ui.js'])
   assert.ok(received.includes(asset(updated,file).url),file+' was actually requested at its new key');
  assert.deepEqual(errors,[]);

  // Validate the deployed-byte case independently of a browser cache: a CDN
  // returning the old bytes under the new URL must fail the release check.
  fs.writeFileSync(model,oldModel+'\nwindow.__releaseFixture="previous";\n');
  assert.throws(()=>checkRelease({root:tmp}),/stale script cache key: expedition\.js/);
 }finally{
  await page.close();await new Promise(resolve=>server.close(resolve));
 }
}

(async()=>{
 const {checkRelease}=await import('../tools/release-consistency.mjs');
 const release=checkRelease({root});
 const h=await harness(),tmp=fs.mkdtempSync(path.join(os.tmpdir(),'particle-release-'));
 try{
  await versionBeforeScripts(h,release);
  for(const file of [release.index,...release.assets]){
   const dst=path.join(tmp,file.path);fs.mkdirSync(path.dirname(dst),{recursive:true});
   fs.copyFileSync(path.join(root,file.path),dst);
  }
  assert.deepEqual(checkRelease({root:tmp}),release,'a byte-exact release snapshot validates outside Git');
  await cachedBrowser(h,tmp,checkRelease);
  console.log('PASS QA-006: first paint without scripts, canonical title, versioned release snapshots and stale HTML/JS/CSS, actual warm-cache upgrade');
 }finally{await h.close();fs.rmSync(tmp,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
