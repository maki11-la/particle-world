'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const body=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
assert.equal(body.schema,'pw-authored-body-v1');
assert.equal(body.fps,60);
const phases=['wind','uncoil','sweep','reseat'];
const keys={
 hip:'pelvis',shoulder:'chest',head:'head',front:'ankle_front',back:'ankle_rear',
 frontKnee:'knee_front',backKnee:'knee_rear',armShoulder:'shoulder_front',rearShoulder:'shoulder_rear',
 elbow:'elbow_front',rearElbow:'elbow_rear',frontHip:'hip_front',backHip:'hip_rear',
 frontToe:'toe_front',backToe:'toe_rear',other:'hand_rear',grip:'hand_front',
};
const knots=[0,6,10,14,19,24];
const clips=Object.fromEntries(phases.map(phase=>[phase,knots.map(t=>{
 const sample=body.poses[body.markers[phase]-1+t];
 assert.ok(sample);
 return Object.values(keys).flatMap(k=>{
  const [x,y]=sample.joints[k];
  return [Math.round(x*100),Math.round((16-y)*100)];
 });
})]));
const angle=(a,b)=>Math.atan2(a[1]-b[1],b[0]-a[0]);
const shapes=Object.fromEntries(phases.map(phase=>[phase,knots.map(t=>{
 const j=body.poses[body.markers[phase]-1+t].joints;
 const start=angle(j.blade_0_base,j.blade_0_tip),next=angle(j.blade_1_base,j.blade_1_tip);
 const bend=Math.atan2(Math.sin(next-start),Math.cos(next-start));
 const gap=Math.hypot(j.blade_1_base[0]-j.blade_0_tip[0],j.blade_1_base[1]-j.blade_0_tip[1]);
 return [gap/6,start,bend].map(x=>Math.round(x*1000));
})]));
const source=`/* Original Particle World animation. Generated from editable Blender controls;
   contacts, root travel, facing and gameplay timing stay in the simulation. */
(function(root){
'use strict';
const keys=${JSON.stringify(Object.keys(keys))};
const knots=${JSON.stringify(knots)};
const clips=${JSON.stringify(clips)};
const shapes=${JSON.stringify(shapes)};
function sample(phase,t){
 const clip=clips[phase];
 if(!clip||!Number.isFinite(t))return null;
 t=Math.max(0,Math.min(1,t))*24;
 let i=1;
 while(i<knots.length-1&&t>knots[i])i++;
 let w=(t-knots[i-1])/(knots[i]-knots[i-1]);
 w=w*w*(3-2*w);
 const a=clip[i-1],b=clip[i],out={};
 for(let j=0;j<keys.length;j++)out[keys[j]]=[(a[j*2]+(b[j*2]-a[j*2])*w)*.01,(a[j*2+1]+(b[j*2+1]-a[j*2+1])*w)*.01];
 return out;
}
function shape(phase,t){
 const clip=shapes[phase];if(!clip||!Number.isFinite(t))return null;
 t=Math.max(0,Math.min(1,t))*24;
 let i=1;while(i<knots.length-1&&t>knots[i])i++;
 let w=(t-knots[i-1])/(knots[i]-knots[i-1]);w=w*w*(3-2*w);
 const [reach,angle,bend]=clip[i-1].map((n,k)=>(n+(clip[i][k]-n)*w)*.001);
 return {reach,angle,bend};
}
root.ChainSwordMotion={sample,shape,grip:(phase,t)=>sample(phase,t)?.grip||null};
})(typeof window==='undefined'?globalThis:window);
`;
fs.writeFileSync(process.argv[3],source);
console.log('Generated',Buffer.byteLength(source),'bytes from',body.poses.length,'Blender samples.');
