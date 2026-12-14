'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {createHash}=require('node:crypto');
const base='bb911eb71dc13970dc577f4b779c6867e91f5c5f';
const stockDigest='0b30d4206eaf971f80fa129939c18d1577c478ef3aa9b97b61834f0d5e10fc59';
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.png':'image/png','.jpeg':'image/jpeg','.jpg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml'};
const opaqueStorage=`const localStorage=(()=>{
 const entries=new Map();
 return Object.freeze({getItem:key=>entries.get(String(key))??null,
  setItem:(key,value)=>entries.set(String(key),String(value)),removeItem:key=>entries.delete(String(key))});
})();`;
function patch(source,needle,sub){
 if(source.split(needle).length!==2)throw Error('Expected a unique pinned stock marker.');
 return source.replace(needle,()=>sub);
}
function start({test=false}={}){
 const root=fs.realpathSync(path.resolve(__dirname,'../..'));
 const stock=fs.readFileSync(path.join(root,'index.html')),digest=createHash('sha256');
 for(const name of fs.readdirSync(root).filter(x=>x==='index.html'||/\.(css|js)$/.test(x)).sort())
  digest.update(name+'\0').update(fs.readFileSync(path.join(root,name))).update('\0');
 if(digest.digest('hex')!==stockDigest)throw Error('Use the unmodified campaign runtime '+base+'.');
 const stage=fs.readFileSync(path.join(__dirname,'trial.js'),'utf8');
 const initial='\n(()=>{\nconst c=document',boot='initExpeditionUI();if(typeof location',renderer=';drawWithCamera(1,0);let last=';
 let inner=patch(stock.toString(),'<head>','<head><base href="/">');
 inner=patch(inner,initial,'\n(()=>{\n'+opaqueStorage+'\nconst c=document');
 if(inner.split(boot).length!==2||inner.split(renderer).length!==2)throw Error('Unexpected pinned boot sequence.');
 const at=inner.indexOf(boot),after=inner.indexOf(renderer,at);
 if(after<at)throw Error('Unexpected renderer position.');
 const pages=new Map();
 for(const mode of test?['moving','stationary','absent']:['moving']){
  pages.set(mode,inner.slice(0,at)+stage+'\nseedFulcrum();initExpeditionUI();setupFulcrum('+JSON.stringify(mode)+','+test+')'+inner.slice(after));
 }
 const shell=new Map([['/moving-fulcrum','launch.html'],['/moving-fulcrum/','launch.html'],['/moving-fulcrum/launch.js','launch.js'],['/moving-fulcrum/launch.css','launch.css']]);
 let host;
 const server=http.createServer((req,res)=>{
  try{
   if(req.headers.host!==host)return res.writeHead(421).end();
   if(req.method!=='GET'&&req.method!=='HEAD')return res.writeHead(405).end();
   const url=new URL(req.url,'http://127.0.0.1'),route=decodeURIComponent(url.pathname);
   const send=(body,type,extra={})=>res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store',
    'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',...extra}).end(req.method==='HEAD'?undefined:body);
   if(shell.has(route)&&!url.search){
    const f=shell.get(route);return send(fs.readFileSync(path.join(__dirname,f)),mime[path.extname(f)]);
   }
   if(route==='/moving-fulcrum/frame'){
    const mode=url.searchParams.get('mode')??'moving';
    if(url.searchParams.size!==(url.searchParams.has('mode')?1:0)||!pages.has(mode))return res.writeHead(400).end();
    return send(pages.get(mode),mime['.html'],{'Content-Security-Policy':"sandbox allow-scripts; frame-ancestors 'self'"});
   }
   if(route==='/'||route==='/index.html')return send(stock,mime['.html']);
   const parts=route.split('/').slice(1),type=mime[path.extname(route)];
   if(!type||type===mime['.html']||!parts.every(x=>/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(x))||
    (parts.length>1&&parts[0]!=='assets'))return res.writeHead(404).end();
   const f=fs.realpathSync(path.join(root,...parts));
   if(!f.startsWith(root+path.sep))return res.writeHead(404).end();
   return send(fs.readFileSync(f),type);
  }catch{return res.writeHead(404).end();}
 });
 return new Promise((resolve,reject)=>{
  server.once('error',reject);server.listen(0,'127.0.0.1',()=>{
   host='127.0.0.1:'+server.address().port;
   resolve({url:'http://'+host,close:()=>new Promise(done=>server.close(done))});
  });
 });
}
if(require.main===module)start().then(({url})=>console.log(url+'/moving-fulcrum')).catch(e=>{console.error(e.message);process.exitCode=1});
module.exports={start};
