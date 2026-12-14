'use strict';
const arena=document.querySelector('#arena'),play=document.querySelector('#play'),leave=document.querySelector('#leave');
play.onclick=()=>{
 const frame=document.createElement('iframe');
 frame.title='動く足場で折り返す';frame.sandbox='allow-scripts';frame.src='/moving-fulcrum/frame';
 arena.replaceChildren(frame);frame.focus();play.textContent='もう一度';leave.hidden=false;
};
leave.onclick=()=>{arena.replaceChildren();leave.hidden=true;play.textContent='試す';play.focus();};
