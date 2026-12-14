'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
async function start(){
 const root=fs.realpathSync(path.resolve(__dirname,'../..'));
 const original=fs.readFileSync(path.join(root,'index.html'),'utf8');
 if(createHash('sha256').update(original).digest('hex')!=='52a30e3c6b194b25f568a2eb8570f6f47922a154c2ef2cee09b9d4ff3579a954')throw Error('Requires the exact Particle World #97 archive');
 const layer=fs.readFileSync(path.join(__dirname,'room.js'),'utf8');
 const end='})();</script></body></html>';
 if(!original.includes(end)||!original.includes("const saveKey='particle-world-expedition-v1';"))throw Error('Expected the exact runtime');
 let source=original.replace("const saveKey='particle-world-expedition-v1';","const saveKey='particle-world-private-slide-cover';")
  .replace('initExpeditionUI();if(typeof location','persistProfile=()=>true;writeSave=()=>{};initExpeditionUI();if(typeof location')
  .replace(end,layer+'\n'+end);
 if(!source.includes('persistProfile=()=>true;writeSave=()=>{};initExpeditionUI()'))throw Error('Local trial must not save');
 const names={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml'};
 const server=http.createServer((req,res)=>{
  try{
   if(req.headers.host!=='127.0.0.1:'+server.address().port||req.method!=='GET')throw Error('local loopback GET only');
   res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
   res.setHeader('X-Content-Type-Options','nosniff');
   res.setHeader('Referrer-Policy','no-referrer');
   const uri=new URL(req.url,'http://127.0.0.1'),name=decodeURIComponent(uri.pathname);
   if(name==='/'||name==='/index.html'){
    if(uri.searchParams.get('scene')!=='adventure'){uri.searchParams.set('scene','adventure');res.writeHead(302,{Location:'/'+uri.search}).end();return}
    res.setHeader('Content-Type',names['.html']);res.setHeader('Cache-Control','no-store');res.end(source);return;
   }
   const allowed=new Set(['/particle-physics.js','/expedition-environment.js','/expedition-view.js','/expedition-combat.js','/facility-art.js','/expedition.js','/world-layout.js','/character-portrait.js','/expedition-ui.js','/gunblade-body-motion.js','/expedition.css']);
   if(!allowed.has(name)&&!name.startsWith('/assets/'))throw Error('scope');
   if(name.split('/').some(p=>p.startsWith('.')))throw Error('scope');
   const f=fs.realpathSync(path.resolve(root,'.'+name));
   if(!f.startsWith(root+path.sep)||!names[path.extname(f)])throw Error('scope');
   res.setHeader('Content-Type',names[path.extname(f)]);res.end(fs.readFileSync(f));
  }catch{res.writeHead(404).end();}
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)});
 return {url:'http://127.0.0.1:'+server.address().port+'/?scene=adventure',close:()=>new Promise(r=>server.close(r))};
}
if(require.main===module)start().then(s=>console.log(s.url)).catch(e=>{console.error(e);process.exitCode=1});
module.exports={start};
