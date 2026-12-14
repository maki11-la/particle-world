'use strict';
const ARENA_HASH='dd5f58a836f4e1586ccf31565f17f69095b6c766017f35c3ced01732038ff8be';
const arena=document.querySelector('#arena'),play=document.querySelector('#play');
const leave=document.querySelector('#leave'),status=document.querySelector('#status');
let current=null,download=null,packed=null;
const hex=bytes=>Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('');
async function load(signal){
 if(packed)return packed;
 if(!window.crypto?.subtle)throw Error('protocol');
 const response=await fetch(new URL('./arena.json',document.baseURI),{
  signal,credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'
 });
 if(!response.ok)throw Error('download');
 const raw=await response.arrayBuffer();
 if(hex(await crypto.subtle.digest('SHA-256',raw))!==ARENA_HASH)throw Error('digest');
 const packet=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw));
 if(packet.format!=='pw-fulcrum-phone-v1'||typeof packet.document!=='string')throw Error('format');
 packed=packet.document;
 return packed;
}
function close(){
 if(current)clearTimeout(current.timer);
 download?.abort();download=null;current=null;
 arena.replaceChildren();leave.hidden=true;play.disabled=false;play.textContent='試験を開く';
 status.textContent='';play.focus();
}
window.addEventListener('message',event=>{
 if(!current||event.source!==current.frame.contentWindow||event.origin!=='null'||
    event.data!=='pw-fulcrum-phone-ready-v1')return;
 clearTimeout(current.timer);
 status.textContent='';play.disabled=false;play.textContent='やり直す';
});
play.addEventListener('click',async()=>{
 if(current){clearTimeout(current.timer);current=null;}
 arena.replaceChildren();
 const op=new AbortController();download=op;leave.hidden=false;play.disabled=true;
 status.textContent='試験を準備中…';
 try{
  const html=await load(op.signal);
  if(download!==op||op.signal.aborted)return;
  const frame=document.createElement('iframe');
  if(!('srcdoc' in frame)||!('sandbox' in frame))throw Error('isolation');
  frame.title='動く足場を使う試験';
  frame.setAttribute('sandbox','allow-scripts');frame.referrerPolicy='no-referrer';
  frame.srcdoc=html;
  const timer=setTimeout(()=>{
   if(current?.frame!==frame)return;
   close();status.textContent='安全に試験画面を開始できませんでした。';
  },9000);
  current={frame,timer};arena.append(frame);
 }catch{
  if(download!==op)return;
  close();status.textContent='試験データを確認できませんでした。再読み込みしてお試しください。';
 }finally{if(download===op)download=null;}
});
leave.addEventListener('click',close);
