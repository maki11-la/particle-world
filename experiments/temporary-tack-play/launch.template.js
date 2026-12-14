'use strict';
const PIN=__PINNED_MANIFEST__;
const root=new URL('../../',document.baseURI);
const arena=document.querySelector('#arena'),play=document.querySelector('#play');
const leave=document.querySelector('#leave'),status=document.querySelector('#status');
const childPolicy="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'; object-src 'none'; frame-src 'none'; connect-src 'none'";
const signalReady='pw-tack-phone-ready-v1';
// Only presentation in the already sandboxed trial frame.
const trialStyle=`
 body.expedition main{padding:6px}
 #game{max-height:clamp(92px,calc(100dvh - 166px),420px)!important;aspect-ratio:2;height:auto}
 #temporaryTackStatus{margin:0 0 .25rem;line-height:1.3}
 .expeditionTouchRow{gap:4px}
 .expeditionTouchRow>.buttons{flex-wrap:nowrap;gap:4px}
 .expeditionTouchRow button{min-height:44px}
 .expeditionTouchRow #hitButton{min-width:44px;max-width:112px;padding-inline:5px;line-height:1.15;font-size:12px;white-space:normal}
 .expeditionTouchRow #journeyAction{min-width:68px;padding-inline:5px;font-size:12px}
 #objective{display:none!important}
`;
let current,download,assembled;
const hex=buffer=>Array.from(new Uint8Array(buffer),v=>v.toString(16).padStart(2,'0')).join('');
function once(text,marker,replace){
 if(text.split(marker).length!==2)throw Error('Unverified assembly marker');
 return text.replace(marker,()=>replace);
}
async function load(signal){
 if(assembled)return assembled;
 if(!window.crypto?.subtle||root.origin!==location.origin)throw Error('Insecure context');
 const decoder=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});
 const sources=Object.fromEntries(await Promise.all(Object.entries(PIN.assets).map(async([file,expected])=>{
  const assetURL=new URL(file,root);
  const response=await fetch(assetURL,{credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal});
  if(!response.ok||response.url!==assetURL.href)throw Error('Missing pinned source');
  const raw=await response.arrayBuffer();
  if(hex(await crypto.subtle.digest('SHA-256',raw))!==expected)throw Error('Runtime version mismatch');
  return [file,decoder.decode(raw)];
 })));
 const css=sources['expedition.css'];
 if(/<\/style/i.test(css))throw Error('Style boundary');
 const scripts=[];
 let html=sources['index.html'].replace(/<script src="([\w./-]+)\?v=[0-9a-f]+"><\/script>/g,(_,name)=>{
  if(name!==PIN.scripts[scripts.length])throw Error('Unexpected stock script');
  let source=sources[name]??'';
  if(name!==PIN.omit&&!source)throw Error('Missing game script');
  if(name==='expedition-ui.js'){
   const marker=source.match(/const style=document\.createElement\('link'\);style\.rel='stylesheet';style\.href='expedition\.css\?v=[0-9a-f]+';document\.head\.append\(style\);/)?.[0];
   if(!marker)throw Error('Stylesheet loader changed');
   source=once(source,marker,'/* pinned CSS is inline */');
  }
  if(/<\/script/i.test(source))throw Error('Script boundary');
  scripts.push(source);return '';
 });
 if(scripts.length!==PIN.scripts.length||/<script\s/i.test(html))throw Error('Unexpected remaining script tag');
 html=once(html,'<head>','<head><meta http-equiv="Content-Security-Policy" content="'+childPolicy+'"><meta name="referrer" content="no-referrer">');
 html=once(html,'</head>','<style>\n'+css+'\n'+trialStyle+'\n</style></head>');
 const trialParts=sources[PIN.trial].split(' if(test){');
 if(trialParts.length!==2||/<\/script/i.test(trialParts[0]))throw Error('Trial test boundary');
 const start='initExpeditionUI();if(typeof location',render=';drawWithCamera(1,0);let last=';
 if(html.split(start).length!==2||html.split(render).length!==2)throw Error('Game boot boundary');
 const boot=html.indexOf(start),end=html.indexOf(render,boot);
 if(end<boot)throw Error('Game renderer boundary');
 const trialCopy=once(trialParts[0],'待機中。右向きのままFで開始。黄：受け / 緑：点検印。',
  '待機中。右向きのまま「攻撃」または F。黄：受け / 緑：点検印。');
 html=html.slice(0,boot)+trialCopy+'}\ninitExpeditionUI();setupTemporaryTack("tack",false);parent.postMessage('+JSON.stringify(signalReady)+',"*")'+html.slice(end);
 // Same realm + lexical shim as #97. No persistent even within the arena.
 const preamble='\nif(self.origin==="null" && self!==top){\nconst localStorage=Object.freeze({getItem:()=>null,setItem:()=>{},removeItem:()=>{}});\n';
 html=once(html,'<script>','<script>'+preamble+scripts.join('\n;\n')+'\n;\n');
 assembled=once(html,'</script>','\n}\n</script>');
 return assembled;
}
function reset(){
 if(current)clearTimeout(current.timer);
 download?.abort();download=current=null;
 arena.replaceChildren();leave.hidden=true;play.disabled=false;play.textContent='試験を開始';
 status.textContent='';play.focus();
}
window.addEventListener('message',e=>{
 if(!current||e.source!==current.frame.contentWindow||e.origin!=='null'||e.data!==signalReady)return;
 clearTimeout(current.timer);play.disabled=false;play.textContent='やり直す';status.textContent='';
});
play.addEventListener('click',async e=>{
 if(!e.isTrusted)return;
 if(current){clearTimeout(current.timer);current=null;}
 arena.replaceChildren();
 const op=new AbortController();download=op;leave.hidden=false;play.disabled=true;
 status.textContent='確認中…';
 try{
  const doc=await load(op.signal);
  if(download!==op||op.signal.aborted)return;
  const frame=document.createElement('iframe');
  if(!('sandbox' in frame)||!('srcdoc' in frame))throw Error('Sandbox unavailable');
  frame.setAttribute('sandbox','allow-scripts');frame.referrerPolicy='no-referrer';
  frame.title='仮止め打ちの試験室';frame.srcdoc=doc;
  const timer=setTimeout(()=>{
   if(current?.frame!==frame)return;
   reset();status.textContent='隔離した試験画面を開始できませんでした。';
  },9000);
  current={frame,timer};
  arena.append(frame);
 }catch{
  if(download!==op)return;
  reset();status.textContent='固定した試験データを確認できないため開始しません。';
 }finally{if(download===op)download=null;}
});
leave.addEventListener('click',reset);
