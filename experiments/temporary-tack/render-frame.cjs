'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');

const base='1958cae5866597bd7f60eddc4cfeea92e6c8f945';
const digest='a1cc67fba51390a4f8c0fc27640e26be5c5d8f5e365d530addc217f4a906200c';
const scripts=Object.freeze([
 'assets/characters/catalog.js','character-portrait.js','expedition-combat.js',
 'expedition-environment.js','expedition-ui.js','expedition-view.js','expedition.js',
 'facility-art.js','gunblade-body-motion.js','particle-physics.js','world-layout.js'
]);
const modes=Object.freeze(['tack','stock','no-seat','owned']);
const frameSandbox="sandbox allow-scripts; frame-ancestors 'self'";
const memoryStorage=`const localStorage=(()=>{
 const entries=new Map();
 return Object.freeze({getItem:key=>entries.get(String(key))??null,
  setItem:(key,value)=>entries.set(String(key),String(value)),removeItem:key=>entries.delete(String(key))});
})();`;

function exactlyOnce(source,needle,replacement){
 if(source.split(needle).length!==2)throw Error('Expected a unique stock marker.');
 return source.replace(needle,()=>replacement);
}

// In-memory library entry, not a distribution/build command. Any future host
// must sandbox the iframe AND direct responses, never add allow-same-origin.
function prepare(root){
 const files=new Map(),h=createHash('sha256');
 for(const name of ['index.html',...scripts].sort()){
  const bytes=fs.readFileSync(path.join(root,name));
  files.set(name,bytes);
  h.update(name+'\0').update(bytes).update('\0');
 }
 if(h.digest('hex')!==digest)throw Error('Use the campaign runtime from '+base+' (#98); index and scripted dependencies must match.');
 const stock=files.get('index.html');
 const stage=fs.readFileSync(path.join(__dirname,'trial.js'),'utf8');
 const initial='\n(()=>{\nconst c=document',boot='initExpeditionUI();if(typeof location',renderer=';drawWithCamera(1,0);let last=';
 const source=exactlyOnce(stock.toString(),initial,'\n(()=>{\n'+memoryStorage+'\nconst c=document');
 if(source.split(boot).length!==2||source.split(renderer).length!==2)throw Error('Unexpected stock boot boundary.');
 const start=source.indexOf(boot),end=source.indexOf(renderer,start);
 if(end<=start)throw Error('Unexpected stock renderer position.');
 return {
  stock,
  script:name=>scripts.includes(name)?files.get(name):null,
  renderFrame(mode,{assetBase='/',test=false}={}){
   if(!modes.includes(mode))throw Error('Unknown temporary-tack mode.');
   if(!/^(?:\/|(?:\.\.\/)+)$/.test(assetBase))throw Error('Expected a root or relative stock asset path.');
   const prefix=exactlyOnce(source.slice(0,start),'<head>','<head><base href="'+assetBase+'">');
   return prefix+stage+'\ninitExpeditionUI();setupTemporaryTack('+JSON.stringify(mode)+','+(test===true)+')'+source.slice(end);
  }
 };
}
module.exports={base,scripts,modes,frameSandbox,prepare};
