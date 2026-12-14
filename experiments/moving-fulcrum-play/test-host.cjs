'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const prefix='/particle-world/',lab=prefix+'experiments/moving-fulcrum-play/';
const repo=path.resolve(__dirname,'../..');
const types={'index.html':'text/html; charset=utf-8','phone.css':'text/css; charset=utf-8',
 'launch.js':'text/javascript; charset=utf-8','arena.json':'application/json; charset=utf-8'};
const staticNormal=new Set(['index.html','expedition.js','expedition-ui.js','expedition.css']);
function start({tampered=false,jsonAsHtml=false}={}){
 let bound;
 const server=http.createServer((req,res)=>{
  if(req.headers.host!==bound)return res.writeHead(421).end();
  if(req.method!=='GET'&&req.method!=='HEAD')return res.writeHead(405).end();
  const route=new URL(req.url,'http://127.0.0.1').pathname;
  if(route===lab.slice(0,-1))return res.writeHead(301,{Location:lab}).end();
  let file,type;
  if(route.startsWith(lab)){
   const name=route.slice(lab.length)||'index.html';
   if(!Object.hasOwn(types,name))return res.writeHead(404).end();
   type=name==='arena.json'&&jsonAsHtml?types['index.html']:types[name];
   file=fs.readFileSync(path.join(__dirname,name));
   if(tampered&&name==='arena.json')file=Buffer.concat([file,Buffer.from(' ')]);
  }else if(route.startsWith(prefix)&&staticNormal.has(route.slice(prefix.length)||'index.html')){
   const name=route.slice(prefix.length)||'index.html';
   file=fs.readFileSync(path.join(repo,name));
   type=name.endsWith('.css')?types['phone.css']:name.endsWith('.js')?types['launch.js']:types['index.html'];
  }else return res.writeHead(404).end();
  res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
  res.end(req.method==='HEAD'?undefined:file);
 });
 return new Promise((resolve,reject)=>{
  server.once('error',reject);
  server.listen(0,'127.0.0.1',()=>{
   bound='127.0.0.1:'+server.address().port;
   resolve({url:'http://'+bound,lab:lab,prefix,close:()=>new Promise(done=>server.close(done))});
  });
 });
}
if(require.main===module)start().then(({url,lab})=>console.log(url+lab)).catch(e=>{console.error(e.message);process.exitCode=1});
module.exports={start};
