/* Draw-only expedition art: existing poses, contact cells and appearance data. */
(function(root){
'use strict';
const outline='#182932',paint=new Map(),gearPaths=new WeakMap();
function tint(hex,light,weight){
 const key=hex+'/'+light+'/'+weight;
 if(paint.has(key))return paint.get(key);
 const rgb=[1,3,5].map(i=>Math.round(parseInt(hex.slice(i,i+2),16)*(1-weight)+light*weight));
 const color='rgb('+rgb.join(',')+')';
 if(paint.size>=48)paint.delete(paint.keys().next().value);
 paint.set(key,color);return color;
}
function polygon(g,fill,points){
 g.fillStyle=fill;g.beginPath();g.moveTo(points[0],points[1]);
 for(let i=2;i<points.length;i+=2)g.lineTo(points[i],points[i+1]);
 g.closePath();g.fill();
}
const outfits=[
 {shell:[-2.6,-1,2.2,-1,3,1.2,2.15,4.7,1.8,6.1,-2.15,6.1,-2.75,3.2],
  face:[-2.1,-.5,1.9,-.5,2.35,1.2,1.55,5.5,-1.6,5.5,-1.95,3.1]},
 {shell:[-3.45,-1.3,2.65,-1.05,3.3,1.55,2.4,4.2,3.05,8.1,.35,7.8,-.15,6.1,-.8,7.6,-3.7,7.6,-2.85,3.7],
  face:[-2.85,-.72,2.02,-.65,2.65,1.45,1.85,4.22,2.37,7.45,.75,7.12,.04,5.63,-.92,6.94,-2.98,7.05,-2.25,3.6]},
 {shell:[-4,-.95,3.4,-.95,3.55,.8,2.3,2.3,2.2,5.6,-2.35,5.6,-2.48,2.7,-3.78,1.8],
  face:[-3.35,-.45,2.82,-.45,2.98,.69,1.84,2.13,1.68,5.05,-1.74,5.05,-1.92,2.4,-3.33,1.45]},
];
function drawOutfit(g,look,q,cam){
 const {shoulder,hip,dir}=q,dx=hip.x-shoulder.x,dy=hip.y-shoulder.y,span=Math.hypot(dx,dy)||1;
 const w=[.89,1,1.15][look.body]||1,style=outfits[look.clothing]||outfits[0];
 const light=tint(look.clothColor,255,.28),shadow=tint(look.clothColor,12,.44),cloth=look.clothColor;
 g.save();
 // Local y follows the existing torso joint. Outfit shape never retargets it.
 g.transform(dir*dy/span*w,-dir*dx/span*w,dx/5.2,dy/5.2,shoulder.x-cam,shoulder.y);
 polygon(g,outline,style.shell);polygon(g,cloth,style.face);
 if(look.clothing===1){
  polygon(g,light,[-2.6,-.4,-.4,-.65,-.2,2.5,-1.23,1.66]);
  polygon(g,light,[-2.77,4.32,-2.07,4.55,-2.56,6.96,-3.14,7.09]);
  polygon(g,shadow,[.4,1.6,1.84,.35,1.35,4.3,2,7.2,.85,6.8,-.1,5.8]);
  g.fillStyle=look.accent;g.fillRect(-2.55,4.2,1.42,.7);
 }else if(look.clothing===2){
  g.fillStyle=shadow;g.fillRect(-3.35,0,1.18,1.8);g.fillRect(2.0,-.18,.88,1.56);
  g.fillStyle=light;g.fillRect(-3.36,-.5,1.78,.62);g.fillRect(1.57,-.48,1.42,.60);
  polygon(g,look.accent,[-1.65,-.4,-.9,-.4,1.49,4.4,.74,4.4]);
  polygon(g,light,[1.4,-.41,2,-.41,-.71,4.44,-1.36,4.44]);
  g.fillStyle=shadow;g.fillRect(-1.7,4.1,3.45,1.1);
  g.fillStyle=look.accent;g.fillRect(.45,4.26,.93,.61);
 }else{
  polygon(g,light,[-2.12,-.4,1.55,-.4,1.1,.35,-1.8,.63]);
  g.fillStyle=look.accent;g.fillRect(-2.0,1.1,.79,3.28);
  g.fillStyle=shadow;g.fillRect(.35,1.6,.7,3);
 }
 if(look.accessory===1){
  g.save();g.translate(1.25+look.accessoryX/26,1.25+look.accessoryY/26);
  g.rotate(look.accessoryRotation*Math.PI/180);g.scale(look.accessoryScale,look.accessoryScale);
  g.fillStyle=outline;g.fillRect(-.9,-.75,1.8,1.5);
  g.fillStyle=look.accent;g.fillRect(-.59,-.42,1.1,.82);g.restore();
 }
 g.restore();
}
const hairShapes=[
 [-3,-2.3,-1.5,-3.5,1.95,-3.5,3,-2.3,2.95,-.1,1.7,-.52,.3,-.52,-.3,.4,-2.85,.5],
 [-3.42,-1.9,-2.45,-3.38,1.48,-3.73,3.04,-2.85,3.16,-.65,1.6,-.8,.8,-1.35,-1.6,.29,-1.45,3.3,-2.55,5.04,-4.3,4.62,-3.59,2.19],
 [-3.1,-1.7,-2.73,-3.15,-1.39,-3.86,.01,-3.65,1.84,-4.49,3.45,-3.85,3.08,-1.88,2.54,-.76,1.26,-1.52,.32,-.49,-2.43,.11],
];
function drawHead(g,look,q,cam){
 g.save();g.translate(q.head.x-cam,q.head.y);g.scale(q.dir,1);
 if(look.hair===1)polygon(g,tint(look.hairColor,10,.32),hairShapes[1]);
 polygon(g,outline,[-2.72,-1.95,2.25,-2.04,2.98,-.65,2.73,.23,3.07,.86,2.57,1.42,2.25,2.45,1.13,3.17,-1.56,3.11,-2.62,2.12]);
 polygon(g,look.skin,[-1.93,-1.31,1.9,-1.5,2.33,-.1,2.37,.38,2.66,.9,2.13,1.21,1.83,2.34,.81,2.56,-1.55,2.48,-2.04,1.82]);
 g.fillStyle=tint(look.skin,16,.25);g.fillRect(-1.8,1.6,2,.62);
 polygon(g,look.hairColor,hairShapes[look.hair]||hairShapes[0]);
 const highlights=[
  [-2.45,-2,-1.1,-3,1.74,-2.97,2.05,-2.52,-.49,-2.48],
  [-3.43,3.68,-2.73,2.13,-2.37,-1.45,-1.77,-2.54,-.65,-2.86,-1.7,-1.41,-2.05,3.38],
  [-2.48,-2.75,-1.28,-3.2,-.35,-2.75,1.94,-3.96,2.72,-3.72,.26,-2.04,-.86,-2.48,-2.15,-1.72],
 ];
 polygon(g,tint(look.hairColor,255,look.hair===2?.44:.26),highlights[look.hair]||highlights[0]);
 g.fillStyle=look.eyeColor;g.fillRect(1.3,-.02,.76,look.eyes===0?.48:.76);
 if(look.accessory===2){
  g.save();g.translate(q.dir*look.accessoryX/22,-1.72+look.accessoryY/22);
  g.rotate(q.dir*look.accessoryRotation*Math.PI/180);g.scale(look.accessoryScale,look.accessoryScale);
  g.fillStyle=outline;g.fillRect(-3.08,-.71,6.12,1.65);
  g.fillStyle=tint(look.accent,255,.22);g.fillRect(-2.55,-.38,1.63,.88);g.fillRect(.16,-.38,2.28,.88);
  g.restore();
 }
 g.restore();
}
function weaponFacets(v){
 let gpu=gearPaths.get(v);
 if(gpu)return gpu;
 gpu=new Map();
 const cells=new Set(v.pixels.map(c=>c.lx+','+c.ly));
 for(const c of v.pixels){
  const x=c.lx,y=c.ly,top=!cells.has(x+','+(y-1)),bottom=!cells.has(x+','+(y+1));
  let color=c.color;
  if(c.material===6){
   if(v.gunblade){
    if(x>=8&&y<0)color=top?'#e8f0de':y===-1?'#466979':(x+y)%7===1?'#78acb9':'#a4c4ce';
    if(x>=8&&y>=0)color=bottom?'#172d3d':y===1&&x<19?'#8fa9ad':'#465b69';
    if(x>=4&&x<=6&&y>=-2&&y<=2)color=y===0?'#f1c477':'#916441';
   }else if(v.special==='boost'){
    if(x>=15)color=top?'#e0c28a':bottom?'#384654':Math.abs(y)===2?'#58483c':x===17||x===22?'#d6a568':'#8d7665';
   }else if(v.special==='harpoon'){
    if(x>=17)color=top||bottom?'#b6d5d6':Math.abs(y)<=1?'#264454':'#648e9a';
    else if(x>=11)color=y===0?'#8aafbb':'#405966';
   }else if(v.special==='gravity'){
    if(x>=4)color=top||bottom?'#679da3':Math.abs(y)<2&&x<11?'#a1e6dd':'#2d4b5d';
   }else if(v.special==='chain'){
    if(x>=8)color=top||bottom?(x%2?'#384a52':'#dbe7d3'):y===0?'#d39a4b':'#526b74';
   }else if(v.special==='fist'){
    if(x>=1)color=top?'#e4ad70':bottom?'#50394a':x>=8?'#c1cdd0':y===0?'#d08f6b':'#745874';
   }else if(v.special==='flame'){
    if(x>=4&&x<=9)color=top||bottom?'#604431':y===0?'#efbd6d':'#a87046';
   }else if(v.special==='shotgun'){
    if(x>=5)color=top?'#b8d1d3':bottom?'#2c4351':y===0?'#5c7682':'#829da6';
   }
  }else if(x<5&&Math.abs(y)<=2&&x%3===0)color='#a28267';
  if(!gpu.has(color))gpu.set(color,new Path2D());
  gpu.get(color).rect(x-.5,y-.5,1,1);
 }
 gearPaths.set(v,gpu);return gpu;
}
function drawWeapon(g,v){
 for(const [color,path] of weaponFacets(v)){g.fillStyle=color;g.fill(path);}
}
root.ExpeditionSprites={drawOutfit,drawHead,drawWeapon};
})(window);
