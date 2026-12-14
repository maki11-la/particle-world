'use strict';
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const {prepare,modes,frameSandbox}=require('./render-frame.cjs');
const routeBase='/temporary-tack/';
const shell=new Map([[routeBase,'launch.html'],[routeBase+'launch.js','launch.js'],[routeBase+'launch.css','launch.css']]);
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8',
 '.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.mp3':'audio/mpeg','.ogg':'audio/ogg'};

function start({test=false}={}){
 const root=fs.realpathSync(path.resolve(process.env.PW_BASE||path.join(__dirname,'../..')));
 const runtime=prepare(root);
 const pages=new Map(modes.map(mode=>[mode,runtime.renderFrame(mode,{test})]));
 let host;
 const server=http.createServer((req,res)=>{
  try{
   if(req.headers.host!==host)return res.writeHead(421).end();
   if(req.method!=='GET'&&req.method!=='HEAD')return res.writeHead(405).end();
   const url=new URL(req.url,'http://'+host),route=decodeURIComponent(url.pathname);
   const send=(bytes,type,extra={})=>res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store',
    'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',...extra}).end(req.method==='HEAD'?undefined:bytes);
   if(route===routeBase.slice(0,-1)&&!url.search)return res.writeHead(302,{Location:routeBase}).end();
   if(shell.has(route)&&!url.search){
    const name=shell.get(route);
    return send(fs.readFileSync(path.join(__dirname,name)),mime[path.extname(name)]);
   }
   if(route===routeBase+'frame'){
    const mode=url.searchParams.get('mode')??'tack';
    if(url.searchParams.size!==(url.searchParams.has('mode')?1:0)||!pages.has(mode))return res.writeHead(400).end('Unknown trial mode.');
    return send(pages.get(mode),mime['.html'],{'Content-Security-Policy':frameSandbox});
   }
   if(route==='/'||route==='/index.html')return send(runtime.stock,mime['.html']);
   const stockScript=runtime.script(route.slice(1));
   if(stockScript)return send(stockScript,mime['.js']);
   const type=mime[path.extname(route)],parts=route.slice(1).split('/');
   if(parts[0]!=='assets'||!type||type.startsWith('text/')||!parts.every(part=>/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(part)))return res.writeHead(404).end();
   const file=fs.realpathSync(path.join(root,...parts));
   if(!file.startsWith(path.join(root,'assets')+path.sep))return res.writeHead(404).end();
   return send(fs.readFileSync(file),type);
  }catch{return res.writeHead(404).end();}
 });
 return new Promise((resolve,reject)=>{
  server.once('error',reject);
  server.listen(0,'127.0.0.1',()=>{
   host='127.0.0.1:'+server.address().port;
   const url='http://'+host;
   resolve({url,trialURL:url+routeBase,close:()=>new Promise((done,fail)=>server.close(error=>error?fail(error):done()))});
  });
 });
}
if(require.main===module)Promise.resolve().then(()=>start()).then(({trialURL})=>console.log(trialURL)).catch(e=>{console.error(e.message);process.exitCode=1;});
module.exports={start};
