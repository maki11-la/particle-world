'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {createHash}=require('node:crypto');
const base='0b9724514d6ee91bf2e288815bc26004a165296a';
const runtimeSHA='5d45902f83933c007e3bcf5c057ae0c63f5eab77ec1a0e77045084cf488c74db';
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8',
 '.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.mp3':'audio/mpeg','.ogg':'audio/ogg'};
const modes=new Set(['clear','fallen','restricted']),weapons=new Set(['blade','boostHammer','flamethrower']);
const shell=new Map([['/low-route','launch.html'],['/low-route/','launch.html'],
 ['/low-route/launch.js','launch.js'],['/low-route/launch.css','launch.css']]);

// Only the generated document shadows the stock Storage calls. The CSP
// and iframe sandbox independently deny browser storage and parent access.
const opaqueStorage=`const localStorage=(()=>{
 const entries=new Map();
 return Object.freeze({getItem:key=>entries.get(String(key))??null,
  setItem:(key,value)=>entries.set(String(key),String(value)),removeItem:key=>entries.delete(String(key))});
})();`;

function replaceOnce(source,needle,sub){
 if(source.split(needle).length!==2)throw Error('Low-route boot marker did not match the pinned stock app: '+needle);
 return source.replace(needle,()=>sub);
}
function start({test=false}={}){
 const root=fs.realpathSync(path.resolve(__dirname,'../..')),stock=fs.readFileSync(path.join(root,'index.html'));
 const digest=createHash('sha256');
 const runtime=fs.readdirSync(root).filter(name=>name==='index.html'||/\.(css|js)$/.test(name)).sort();
 for(const name of runtime)digest.update(name+'\0').update(fs.readFileSync(path.join(root,name))).update('\0');
 if(digest.digest('hex')!==runtimeSHA)throw Error('Trial runtime differs from Particle World #91. Use an isolated checkout of '+base+' plus experiments/low-route only.');
 const stage=fs.readFileSync(path.join(__dirname,'trial.js'),'utf8');
 const initial='\n(()=>{\nconst c=document',boot='initExpeditionUI();if(typeof location',renderer=';drawWithCamera(1,0);let last=';
 const contextual=" if(adventure.traverse)return simple('traversing','block','段差を越えています');";
 const interact=" if(target.kind==='drop'){collectDrop(target.drop,true);return;}";
 const step="if(battle&&(playerStun||battle.result)||counterActive())d=0;if(!stepExpeditionTraverse(d))";
 let inner=replaceOnce(stock.toString(),'<head>','<head><base href="/">');
 inner=replaceOnce(inner,initial,'\n(()=>{\n'+opaqueStorage+'\nconst c=document');
 inner=replaceOnce(inner,contextual,` if(adventure.lineSlide)return simple('lowTravel','block','低い通路：左右で移動');
 if(lineSlideOffer())return simple('lineSlide','interact','勢いを保って低い通路へ');
`+contextual);
 inner=replaceOnce(inner,interact," if(target.kind==='lineSlide'){beginLineSlide();return;}\n"+interact);
 inner=replaceOnce(inner,step,"if(battle&&(playerStun||battle.result)||counterActive())d=0;if(adventure?.lineSlide)mobility*=stepLineSlide(d);if(!stepExpeditionTraverse(d))");
 if(inner.split(boot).length!==2||inner.split(renderer).length!==2)throw Error('Unexpected stock boot boundary.');
 const at=inner.indexOf(boot),after=inner.indexOf(renderer,at);
 if(after<at)throw Error('Unexpected renderer position.');
 const pages=new Map(),avatarPages=new Map();
 const setup=(mode,weapon)=>{
  const args=JSON.stringify(mode)+','+JSON.stringify(weapon);
  return '\nseedLowRoute('+args+');initExpeditionUI();setupLowRoute('+args+','+test+')';
 };
 for(const mode of modes)for(const weapon of weapons)
  pages.set(mode+':'+weapon,inner.slice(0,at)+stage+setup(mode,weapon)+inner.slice(after));
 // Load only on the opted-in path. Missing/invalid preview art must not
 // stop the default drill, and campaign never reads this local clip.
 function avatarPage(mode,weapon){
  const key=mode+':'+weapon;
  if(avatarPages.has(key))return avatarPages.get(key);
  const art=fs.readFileSync(path.join(__dirname,'avatar.js'),'utf8');
  const clip=JSON.parse(fs.readFileSync(path.join(__dirname,'avatar-poses.json'),'utf8'));
  if(clip.version!=='courier-pose2d-v1'||clip.joints.join(',')!==
     'pelvis,chest,head,shoulder_l,shoulder_r,elbow_l,elbow_r,wrist_l,wrist_r,knee_l,knee_r,ankle_l,ankle_r'||
     clip.frames.length!==36||!clip.frames.every(row=>row.length===26&&row.every(Number.isFinite)))throw Error('Invalid local ART-002 pose clip.');
  const safeClip=JSON.stringify(clip).replace(/</g,'\\u003c');
  const page=inner.slice(0,at)+stage+'\n'+art+setup(mode,weapon)+
   ';mountLowRouteAvatar('+safeClip+','+test+')'+inner.slice(after);
  avatarPages.set(key,page);
  return page;
 }
 let boundHost;
 const server=http.createServer((req,res)=>{
  try{
   // Reject requests to imported/forged hosts; never bind a LAN interface.
   if(req.headers.host!==boundHost)return res.writeHead(421).end();
   if(req.method!=='GET'&&req.method!=='HEAD')return res.writeHead(405).end();
   const url=new URL(req.url,'http://127.0.0.1'),route=decodeURIComponent(url.pathname);
   const send=(body,type,extra={})=>res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store',
    'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',...extra}).end(req.method==='HEAD'?undefined:body);
   if(shell.has(route)){
    const file=path.join(__dirname,shell.get(route));
    return send(fs.readFileSync(file),mime[path.extname(file)]);
   }
   if(route==='/low-route/frame'){
    const mode=url.searchParams.get('mode'),weapon=url.searchParams.get('weapon');
    const variant=url.searchParams.get('avatar'),expected=variant===null?2:3;
    const allowed=variant===null||variant==='courier';
    const page=pages.get(mode+':'+weapon);
    if(!allowed||!page||url.searchParams.size!==expected)return res.writeHead(400).end('Choose this experiment from /low-route.');
    return send(variant===null?page:avatarPage(mode,weapon),mime['.html'],{'Content-Security-Policy':"sandbox allow-scripts; frame-ancestors 'self'"});
   }
   if(route==='/'||route==='/index.html')return send(stock,mime['.html']);
   const parts=route.split('/').slice(1),type=mime[path.extname(route)];
   if(!type||type===mime['.html']||!parts.every(part=>/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(part))||
      (parts.length>1&&parts[0]!=='assets'))return res.writeHead(404).end();
   const file=fs.realpathSync(path.join(root,...parts));
   if(!file.startsWith(root+path.sep))return res.writeHead(404).end();
   return send(fs.readFileSync(file),type);
  }catch{return res.writeHead(404).end();}
 });
 return new Promise((resolve,reject)=>{
  server.once('error',reject);
  server.listen(0,'127.0.0.1',()=>{
   boundHost='127.0.0.1:'+server.address().port;
   resolve({url:'http://'+boundHost,close:()=>new Promise(done=>server.close(done))});
  });
 });
}
if(require.main===module)(async()=>{const {url}=await start();console.log(url+'/low-route');})().catch(e=>{console.error(e.message);process.exitCode=1});
module.exports={start};
