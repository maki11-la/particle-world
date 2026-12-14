'use strict';
const fs=require('node:fs'),path=require('node:path');
const {execFileSync}=require('node:child_process'),{createHash}=require('node:crypto');
const repo=path.resolve(__dirname,'../..');
const base='714955041778e74d4e97aaf6d1762251a3f034a7';
const hash=v=>createHash('sha256').update(v).digest('hex');
function once(source,needle,replace){
 if(source.split(needle).length!==2)throw Error('Missing/ambiguous pinned stock marker: '+needle);
 return source.replace(needle,()=>replace);
}
const policy="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'; object-src 'none'; frame-src 'none'; connect-src 'none'";
const packedAssets=[
 'particle-physics.js','expedition-environment.js','expedition-view.js','expedition-combat.js',
 'facility-art.js','expedition.js','world-layout.js','assets/characters/catalog.js',
 'character-portrait.js','expedition-ui.js','gunblade-body-motion.js'
];
function assemble(){
 const sources={};
 const from=name=>{
  const data=execFileSync('git',['show',base+':'+name],{cwd:repo,encoding:'utf8',maxBuffer:8*1024*1024});
  sources[name]=hash(data);return data;
 };
 let stock=from('index.html'),css=from('expedition.css');
 const trial=from('experiments/moving-fulcrum/trial.js');
 const start='initExpeditionUI();if(typeof location',render=';drawWithCamera(1,0);let last=';
 const inFrame=fs.readFileSync(path.join(__dirname,'in-frame.js'),'utf8');
 const scripts=[];
 stock=stock.replace(/<script src="([\w./-]+)\?v=[0-9a-f]+"><\/script>/g,(_,name)=>{
  if(name!==packedAssets[scripts.length])throw Error('Unexpected pinned classic script: '+name);
  if(name==='facility-art.js'){scripts.push('');return '';} // Only the building/photo demos use it.
  let code=from(name);
  if(name==='expedition-ui.js'){
   const include=code.match(/const style=document\.createElement\('link'\);style\.rel='stylesheet';style\.href='expedition\.css\?v=[0-9a-f]+';document\.head\.append\(style\);/)?.[0];
   if(!include)throw Error('Unexpected expedition CSS loader.');
   code=once(code,include,'/* The pinned stylesheet is already inline. */');
  }
  if(/<\/script/i.test(code))throw Error('A pinned script contains an HTML script-close delimiter.');
  scripts.push(code);
  return '';
 });
 if(scripts.length!==packedAssets.length||/<\/style/i.test(css))throw Error('Unexpected asset inventory.');
 stock=once(stock,'<head>','<head><meta http-equiv="Content-Security-Policy" content="'+policy+'">');
 stock=once(stock,'</head>','<style>\n'+css+'\n</style></head>');
 if(stock.split(start).length!==2||stock.split(render).length!==2)throw Error('Unexpected stock entry point.');
 const boot=stock.indexOf(start),end=stock.indexOf(render,boot);
 if(end<boot)throw Error('Unexpected frame loop boundary.');
 const split=' if(test){';
 if(trial.split(split).length!==2)throw Error('Unexpected probe boundary.');
 const cleanTrial=trial.split(split)[0]+'}\n';
 const code=cleanTrial+'\n'+inFrame+'\nseedFulcrum();initExpeditionUI();setupFulcrum("moving",'+'false);readyFulcrumPhone()';
 stock=stock.slice(0,boot)+code+stock.slice(end);
 const scriptOpen='<script>';
 // All classic scripts run in a single inert-until-sandboxed closure.
 // Legacy storage helpers see a no-op lexical binding, not the browser API.
 const guarded='\nif(self.origin==="null" && self!==top){\n'+
  'const localStorage=Object.freeze({getItem:()=>null,setItem:()=>{},removeItem:()=>{}});\n'+
  scripts.join('\n;\n')+'\n;\n';
 stock=once(stock,scriptOpen,scriptOpen+guarded);
 stock=once(stock,'</script>','\n}\n</script>');
 const packet={format:'pw-fulcrum-phone-v1',base,sources,document:stock};
 // No HTML tokens in the hosted payload, even if a static server were to
 // mislabel it as text/html. There is no standalone executable game URL.
 const data=JSON.stringify(packet).replace(/</g,'\\u003c')+'\n';
 const script=once(fs.readFileSync(path.join(__dirname,'launch.template.js'),'utf8'),'__ARENA_HASH__',hash(data));
 return {data,script,hash:hash(data)};
}
if(require.main===module){
 const {data,script,hash}=assemble(),files={'arena.json':data,'launch.js':script};
 for(const [name,value] of Object.entries(files)){
  const file=path.join(__dirname,name);
  if(process.argv.includes('--check')){
   if(fs.readFileSync(file,'utf8')!==value)throw Error(name+' is stale; regenerate on the pinned source.');
  }else fs.writeFileSync(file,value);
 }
 console.log(hash,'arena.json');
}
module.exports={assemble};
