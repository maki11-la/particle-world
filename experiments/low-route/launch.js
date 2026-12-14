'use strict';
const form=document.querySelector('form'),mode=document.querySelector('#mode'),weapon=document.querySelector('#weapon'),
 arena=document.querySelector('#arena'),play=document.querySelector('#play'),leave=document.querySelector('#leave');
form.addEventListener('submit',event=>{
 event.preventDefault();
 const frame=document.createElement('iframe');
 frame.title='Particle World 低い抜け道の試験場';
 frame.setAttribute('sandbox','allow-scripts');
 frame.src='/low-route/frame?'+new URLSearchParams({mode:mode.value,weapon:weapon.value});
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
