import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const token=sha=>sha.slice(0,16);
const versionName=/^Particle World v(\d+\.\d+\.\d+)$/;
const localScript=/^((?:[a-z0-9_-]+\/)*[a-z0-9_.-]+\.js)(?:\?v=([a-z0-9_.-]+))?$/i;

function only(source,pattern,description){
 const matches=[...source.matchAll(pattern)];
 if(matches.length!==1)throw Error('Expected one '+description);
 return matches[0];
}
function withMatch(source,match,replacement){
 return source.slice(0,match.index)+replacement+source.slice(match.index+match[0].length);
}

// The HTML title is the only release value edited by hand. Materialize its
// header mirror for first paint without JS and fingerprint the served assets.
export function checkRelease({root=process.cwd(),sync=false,expectVersion}={}){
 const file=name=>resolve(root,name);
 const html=readFileSync(file('index.html'),'utf8');
 const title=only(html,/<title>([^<]*)<\/title>/g,'canonical HTML title');
 const version=versionName.exec(title[1])?.[1];
 if(!version)throw Error('Expected canonical title Particle World vX.Y.Z');
 if(expectVersion!==undefined&&expectVersion!==version)throw Error('Expected release v'+expectVersion+', found v'+version);
 const header=only(html,/(<span id="buildTitle">)([^<]*)(<\/span>)/g,'buildTitle header mirror');
 const problems=[];
 if(header[2]!==title[1])problems.push('index.html: header version differs from <title>');
 const mirrored=withMatch(html,header,header[1]+title[1]+header[3]);

 const assets=new Map();
 function asset(path,bytes=readFileSync(file(path))){
  const sha256=digest(bytes),resource={path,url:path+'?v='+token(sha256),sha256};
  assets.set(path,resource);return resource;
 }
 const css=asset('expedition.css');
 const uiPath='expedition-ui.js',ui=readFileSync(file(uiPath),'utf8');
 const cssHref=only(ui,/(\bstyle\.href\s*=\s*)(['"])(expedition\.css(?:\?v=[a-z0-9_.-]+)?)\2/g,'expedition stylesheet reference');
 if(cssHref[3]!==css.url)problems.push(uiPath+': stale stylesheet cache key: '+cssHref[3]+' → '+css.url);
 const nextUi=withMatch(ui,cssHref,cssHref[1]+cssHref[2]+css.url+cssHref[2]);
 const scripts=new Set();
 const nextHtml=mirrored.replace(/(<script\b[^>]*?\ssrc\s*=\s*)(['"])([^'"]+)\2/gi,(_tag,prefix,quote,src)=>{
  const match=localScript.exec(src);
  if(!match)throw Error('Expected relative local script: '+src);
  const path=match[1];
  if(scripts.has(path))throw Error('Repeated release script: '+path);
  scripts.add(path);
  const current=path===uiPath?asset(path,nextUi):asset(path);
  if(src!==current.url)problems.push('index.html: stale script cache key: '+src+' → '+current.url);
  return prefix+quote+current.url+quote;
 });
 if(!scripts.has(uiPath))throw Error('The expedition UI must be included in the release');
 if(problems.length&&!sync)throw Error(problems.join('\n')+'\nRun node tools/release-consistency.mjs --sync.');
 if(sync){
  if(ui!==nextUi)writeFileSync(file(uiPath),nextUi);
  if(html!==nextHtml)writeFileSync(file('index.html'),nextHtml);
 }
 return {version,index:{path:'index.html',sha256:digest(nextHtml)},assets:[...assets.values()]};
}

function cli(argv){
 const opts={};
 for(let i=0;i<argv.length;i++){
  const arg=argv[i];
  if(arg==='--sync')opts.sync=true;
  else if((arg==='--root'||arg==='--expect-version')&&argv[i+1]&&!argv[i+1].startsWith('--'))
   opts[arg==='--root'?'root':'expectVersion']=argv[++i];
  else throw Error('Usage: node tools/release-consistency.mjs [--sync] [--root DIR] [--expect-version X.Y.Z]');
 }
 console.log(JSON.stringify(checkRelease(opts),null,2));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 try{cli(process.argv.slice(2))}
 catch(error){console.error(error.message);process.exitCode=1}
}
