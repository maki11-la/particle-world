'use strict';
const form=document.querySelector('form'),mode=document.querySelector('#mode'),
 arena=document.querySelector('#arena'),play=document.querySelector('#play'),leave=document.querySelector('#leave');
form.addEventListener('submit',event=>{
 event.preventDefault();
 const frame=document.createElement('iframe');
 frame.title='Particle World 反動支点の試験場';
 frame.setAttribute('sandbox','allow-scripts');
 frame.src='/trial/frame?mode='+encodeURIComponent(mode.value)+(document.querySelector('#art').checked?'&art=1':'');
 frame.addEventListener('load',()=>{if(arena.firstChild===frame&&document.activeElement===play)frame.focus();});
 arena.replaceChildren(frame);
 play.textContent='もう一度';
 leave.hidden=false;
});
leave.addEventListener('click',()=>{
 arena.replaceChildren();
 play.textContent='試す';
 leave.hidden=true;
 mode.focus();
});
