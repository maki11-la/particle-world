const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..');
// Legacy browser probes use array notation. This adapter is injected only
// by the test server, never into the distributed game. All operations read
// or write the live grid; snapshots use the game's canonical flat ordering.
function rasterProbe(read, write, snapshot, length) {
 const index = key => typeof key === 'string' && /^(0|[1-9]\d*)$/.test(key) ? Number(key) : -1;
 return new Proxy(Object.create(null), {
  get(_, key) {
   if (key === 'length') return length();
   const i = index(key);
   if (i >= 0) return read(i);
   if (key === 'slice') return snapshot;
   if (key === 'reduce' || key === 'findIndex' || key === Symbol.iterator)
    return (...args) => { const a = snapshot(); return a[key](...args); };
   return undefined;
  },
  set(_, key, value) {
   const i = index(key);
   if (i >= 0) write(i, value);
   return true;
  },
 });
}
async function harness() {
 const server = http.createServer((req,res) => {
  const name = new URL(req.url,'http://localhost').pathname;
  const file = path.join(root,name==='/'?'index.html':name);
  if (!file.startsWith(root+path.sep)) {res.writeHead(403).end();return;}
  try {
   let source=fs.readFileSync(file);
   if(file.endsWith('index.html')) {
    if(process.env.SOURCE_REV)source=require('node:child_process').execFileSync('git',['show',process.env.SOURCE_REV+':index.html'],{cwd:root,encoding:'utf8',maxBuffer:4*1024*1024});
    source=source.toString().replace('})();</script>', `
     if (typeof cellMaterial === 'function') {
      const wrapRaster = ${rasterProbe.toString()};
      const snapshotMaterial = (start=0,end=N) => materialSlice(start,end);
      const testMaterial = wrapRaster(cellMaterial,setCellMaterial,snapshotMaterial,()=>N);
      const snapshotOwner = (start=0,end=N) => Int32Array.from({length:end-start},(_,i)=>cellOwner(start+i));
      const testOwner = wrapRaster(cellOwner,setCellOwner,snapshotOwner,()=>N);
      window.__test = {run(code) { const a=testMaterial,owner=testOwner; return eval(code); }};
     } else window.__test={run:code=>eval(code)};
     })();</script>`);
   }
   res.setHeader('Content-Type', file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.webp')?'image/webp':file.endsWith('.png')?'image/png':'text/html');res.end(source);
  } catch {res.writeHead(404).end();}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({headless:true});
 const page=await browser.newPage({viewport:{width:1280,height:800}});
 return {page,browser,url:`http://127.0.0.1:${server.address().port}`,close:async()=>{await browser.close();await new Promise(r=>server.close(r));}};
}
module.exports={harness};
