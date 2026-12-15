'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const body=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
assert.equal(body.schema,'pw-authored-body-v1');
assert.equal(body.fps,60);
const phases=['strike','pursuit','followup','recover'];
const keys={
 hip:'pelvis',shoulder:'chest',head:'head',front:'ankle_front',back:'ankle_rear',
 frontKnee:'knee_front',backKnee:'knee_rear',armShoulder:'shoulder_front',rearShoulder:'shoulder_rear',
 elbow:'elbow_front',rearElbow:'elbow_rear',frontHip:'hip_front',backHip:'hip_rear',
 frontToe:'toe_front',backToe:'toe_rear',other:'hand_rear',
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
const source=`/* Original Particle World animation. Generated from editable Blender controls;
   contacts, root travel, facing and gameplay timing stay in the simulation. */
(function(root){
'use strict';
const keys=${JSON.stringify(Object.keys(keys))};
const knots=${JSON.stringify(knots)};
const clips=${JSON.stringify(clips)};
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
root.BurstArmMotion={sample};
})(typeof window==='undefined'?globalThis:window);
`;
fs.writeFileSync(process.argv[3],source);
console.log('Generated',Buffer.byteLength(source),'bytes from',body.poses.length,'Blender samples.');
