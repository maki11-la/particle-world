'use strict';
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const base='28e301e8c21f85f41fd26bedc3ac5b906e692c46';
const runtimeSHA='5d45902f83933c007e3bcf5c057ae0c63f5eab77ec1a0e77045084cf488c74db';
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8',
 '.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.mp3':'audio/mpeg','.ogg':'audio/ogg'};

// The #90 app already uses this Storage interface. Inside the sandbox only
// it receives a per-document memory object; readBackup/writeSave remain the
// original code. Native storage also stays inaccessible to the iframe.
const opaqueStorage=`const localStorage=(()=>{
 const entries=new Map();
 return Object.freeze({getItem:key=>entries.get(String(key))??null,
  setItem:(key,value)=>entries.set(String(key),String(value)),removeItem:key=>entries.delete(String(key))});
})();`;

function replaceOnce(source,needle,sub){
 if(source.split(needle).length!==2)throw Error('Experiment boot marker no longer matches the exact base: '+needle);
 return source.replace(needle,()=>sub);
}
function start({test=false}={}){
 const root=fs.realpathSync(path.resolve(__dirname,'../..')),stock=fs.readFileSync(path.join(root,'index.html'));
 const digest=createHash('sha256');
 const runtime=fs.readdirSync(root).filter(name=>name==='index.html'||/\.(css|js)$/.test(name)).sort();
 for(const name of runtime)digest.update(name+'\0').update(fs.readFileSync(path.join(root,name))).update('\0');
 if(digest.digest('hex')!==runtimeSHA)throw Error('Trial runtime differs from Particle World #90. Use an isolated checkout of '+base+' with only the experiment patch applied.');
 const stage=fs.readFileSync(path.join(__dirname,'trial.js'),'utf8');
 const shell=new Map([['/trial','launch.html'],['/trial/','launch.html'],['/trial/launch.js','launch.js'],['/trial/launch.css','launch.css']]);
 const boot='initExpeditionUI();if(typeof location',renderer=';drawWithCamera(1,0);let last=';
 const initial='\n(()=>{\nconst c=document';
 const variants=new Set(['supported','stock','loose','wall']);
 function view(mode,art,other){
  let source=replaceOnce(stock.toString(),'<head>','<head><base href="/">');
  source=replaceOnce(source,initial,'\n(()=>{\n'+opaqueStorage+'\nconst c=document');
  let artwork='',motion='null';
  if(art){
   artwork=fs.readFileSync(path.join(__dirname,'brace-motion.js'),'utf8');
   const data=JSON.parse(fs.readFileSync(path.join(__dirname,'brace-motion.json'),'utf8'));
   motion='createBraceMotion('+JSON.stringify(data)+')';
   source=replaceOnce(source,'drawCharacter(q);drawHeldTool(q);','trialBraceMotion?.draw?trialBraceMotion.draw(q):drawCharacter(q);drawHeldTool(q);');
  }
  if(source.split(boot).length!==2||source.split(renderer).length!==2)throw Error('Unexpected stock boot boundary.');
  const at=source.indexOf(boot),after=source.indexOf(renderer,at);
  if(after<at)throw Error('Unexpected renderer position.');
  return source.slice(0,at)+artwork+'\nconst trialBraceMotion='+motion+';\n'+stage+
   '\ninitExpeditionUI();setupRetreatTrial('+JSON.stringify(mode)+','+test+',trialBraceMotion,'+other+')'+source.slice(after);
 }
 const server=http.createServer((req,res)=>{
  try {
   const url=new URL(req.url,'http://127.0.0.1'),route=decodeURIComponent(url.pathname);
   const send=(bytes,type,extra={})=>res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store',...extra}).end(bytes);
   if(shell.has(route)){
    const file=path.join(__dirname,shell.get(route));
    return send(fs.readFileSync(file),mime[path.extname(file)]);
   }
   if(route==='/trial/frame'){
    const mode=url.searchParams.get('mode');
    if(!variants.has(mode))return res.writeHead(400).end('Choose a trial from /trial.');
    return send(view(mode,url.searchParams.get('art')==='1',test&&url.searchParams.get('fixture')==='blade'),mime['.html'],{'Content-Security-Policy':"sandbox allow-scripts; frame-ancestors 'self'"});
   }
   if(route==='/'||route==='/index.html')return send(stock,mime['.html']);
   const parts=route.split('/').slice(1),type=mime[path.extname(route)];
   if(!type||type===mime['.html']||!parts.every(part=>/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(part))||
      parts.length>1&&parts[0]!=='assets')return res.writeHead(404).end();
   const file=fs.realpathSync(path.join(root,...parts));
   if(!file.startsWith(root+path.sep))return res.writeHead(404).end();
   return send(fs.readFileSync(file),type);
  }catch{return res.writeHead(404).end();}
 });
 return new Promise((resolve,reject)=>{
  server.once('error',reject);
  server.listen(0,'127.0.0.1',()=>resolve({url:'http://127.0.0.1:'+server.address().port,
   close:()=>new Promise(done=>server.close(done))}));
 });
}
if(require.main===module)(async()=>{const {url}=await start();console.log(url+'/trial');})().catch(e=>{console.error(e.message);process.exitCode=1});
module.exports={start};
