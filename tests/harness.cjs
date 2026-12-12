const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..');
async function harness() {
 const server = http.createServer((req,res) => {
  const name = new URL(req.url,'http://localhost').pathname;
  const file = path.join(root,name==='/'?'index.html':name);
  if (!file.startsWith(root+path.sep)) {res.writeHead(403).end();return;}
  try {
   let source=fs.readFileSync(file);
   if(file.endsWith('index.html')) {
    if(process.env.SOURCE_REV)source=require('node:child_process').execFileSync('git',['show',process.env.SOURCE_REV+':index.html'],{cwd:root,encoding:'utf8',maxBuffer:4*1024*1024});
    source=source.toString().replace('})();</script>', `window.__test={run:code=>eval(code)};})();</script>`);
   }
   res.setHeader('Content-Type', file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.webp')?'image/webp':'text/html');res.end(source);
  } catch {res.writeHead(404).end();}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({headless:true});
 const page=await browser.newPage({viewport:{width:1280,height:800}});
 return {page,browser,url:`http://127.0.0.1:${server.address().port}`,close:async()=>{await browser.close();await new Promise(r=>server.close(r));}};
}
module.exports={harness};
