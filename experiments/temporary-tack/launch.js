'use strict';
const form=document.querySelector('#controls'),arena=document.querySelector('#arena'),mode=document.querySelector('#mode');
const play=document.querySelector('#play'),leave=document.querySelector('#leave');
form.addEventListener('submit',event=>{
 event.preventDefault();
 const frame=document.createElement('iframe');
 frame.title='仮止め打ちの試験室';
 frame.setAttribute('sandbox','allow-scripts');
 frame.addEventListener('load',()=>{if(arena.firstElementChild===frame)frame.focus();},{once:true});
 frame.src='./frame?mode='+encodeURIComponent(mode.value);
 arena.replaceChildren(frame);
 play.textContent='もう一度';
 leave.hidden=false;
});
leave.addEventListener('click',()=>{
 arena.replaceChildren();
 play.textContent='試す';
 leave.hidden=true;
 play.focus();
});
