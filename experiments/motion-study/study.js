'use strict';
const canvas=document.querySelector('canvas'),g=canvas.getContext('2d'),buttons=[...document.querySelectorAll('[data-clip]')];
const scrub=document.querySelector('#scrub'),counter=document.querySelector('#frame'),caption=document.querySelector('#phase'),play=document.querySelector('#play');
const links=[['pelvis','chest'],['chest','head'],['chest','shoulder_l'],['chest','shoulder_r'],
 ['shoulder_l','elbow_l'],['shoulder_r','elbow_r'],['elbow_l','wrist_l'],['elbow_r','wrist_r'],
 ['pelvis','knee_l'],['pelvis','knee_r'],['knee_l','ankle_l'],['knee_r','ankle_r']];
const phaseText={'LOAD':'構える','CONTACT visual reference':'支点に当たる姿勢',
 'LOWER FOOT planted':'先に後ろ足が着く','SETTLE':'下の足場で立て直す',
 'ENTER':'梁の手前で姿勢を変える','LOW':'通り切るまで身体を低く保つ','EXIT':'梁が終わってから立つ'};
let clips=[],selected=0,animation=0;
function find(poses,f){
 const last=poses[poses.length-1];if(f>=last.frame)return [last,last,0];
 const i=poses.findIndex(p=>p.frame>=f);if(i<=0)return [poses[0],poses[0],0];
 const a=poses[i-1],b=poses[i];return [a,b,(f-a.frame)/(b.frame-a.frame)];
}
function show(f){
 const clip=clips[selected], [a,b,t]=find(clip.poses,f);
 const joints={};for(const j of Object.keys(a.joints)){
  const [x,y]=a.joints[j], [u,v]=b.joints[j];joints[j]=[x+(u-x)*t,y+(v-y)*t];
 }
 const point=j=>[360+joints[j][0]*118,219-joints[j][1]*118];
 g.fillStyle='#1d3038';g.fillRect(0,0,720,330);
 g.strokeStyle='#47626d';g.lineWidth=2;g.setLineDash([9,7]);g.beginPath();g.moveTo(42,219);g.lineTo(678,219);g.stroke();g.setLineDash([]);
 g.lineCap='round';
 for(const [u,v] of links){
  const [x,y]=point(u),[a,b]=point(v);g.strokeStyle=u.endsWith('_r')||v.endsWith('_r')?'#7fb4b9':'#c5f3e4';
  g.lineWidth=9;g.beginPath();g.moveTo(x,y);g.lineTo(a,b);g.stroke();
 }
 for(const j of Object.keys(joints)){
  g.fillStyle=/^(pelvis|wrist|ankle)/.test(j)?'#ffd48b':'#e7f8f0';
  g.beginPath();g.arc(...point(j),j==='head'?12:4.25,0,Math.PI*2);g.fill();
 }
 let phase='準備姿勢';for(const marker of clip.phases)if(f>=marker.frame)phase=phaseText[marker.name]??marker.name;
 if(caption.textContent!==phase)caption.textContent=phase;
 scrub.value=String(Math.round(f)); counter.value=String(Math.round(f));
}
function stop(){if(animation)cancelAnimationFrame(animation);animation=0;play.textContent='半速で再生';}
function select(i){
 stop();selected=i;buttons.forEach((b,k)=>b.setAttribute('aria-pressed',String(i===k)));
 const frames=clips[i].poses;
 scrub.min=frames[0].frame;scrub.max=frames.at(-1).frame;show(frames[0].frame);
}
buttons.forEach((b,i)=>b.addEventListener('click',()=>{if(clips.length)select(i)}));
scrub.addEventListener('input',()=>{stop();show(Number(scrub.value));});
play.addEventListener('click',()=>{
 if(animation){stop();return}
 const clip=clips[selected],a=clip.poses[0].frame,end=clip.poses.at(-1).frame,start=performance.now();
 play.textContent='一時停止';
 animation=requestAnimationFrame(function step(now){
  const f=Math.min(end,a+(now-start)*clip.fps/2000);show(f);
  if(f<end)animation=requestAnimationFrame(step);else stop();
 });
});
fetch('./clips.json').then(r=>{if(!r.ok)throw Error(r.status);return r.json()})
 .then(data=>{clips=data.clips;play.disabled=scrub.disabled=false;select(0);})
 .catch(()=>{caption.textContent='表示データを読み込めません。HTTPでこのページを開いてください。';});
