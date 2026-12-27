/* Shade-adapted cave ground cover. All geometry is generated only at a
 * real floor anchor; tags use the normal native-flora physics. */
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.NaturalCaveGarden=api;
})(globalThis,function(){
  'use strict';
  function chance(seed,x,y,salt){
    let h=(seed^Math.imul(x,0x9e3779b1)^Math.imul(y,0x85ebca77)^salt)>>>0;
    h=Math.imul(h^(h>>>16),0x7feb352d);h=Math.imul(h^(h>>>15),0x846ca68b);
    return ((h^(h>>>16))>>>0)/4294967296;
  }
  const mod=(n,d)=>((n%d)+d)%d;
  // A colony shares a moisture field and coherent local plant palette.
  // Cheap integer tests replace a secondary raster or wide search.
  function floor(seed,x,y,moisture,geothermal,wet,open,paint){
    if(geothermal>=.54||moisture<.45)return;
    const lush=wet||moisture>=.60;
    const theme=chance(seed,Math.floor(x/44),Math.floor(y/27),75019);
    const tone=theme<.30?1:theme<.68?2:6;
    // Dense ragged carpets: continuous rooted low grass interspersed
    // with moss. Never overpaint the substrate or bridge an air gap.
    const roll=chance(seed,x,y,75023);
    const height=roll<.15?1:2+Math.floor(chance(seed,x,y,75029)*(lush?8:5));
    let clear=0;
    while(clear<height&&open(x,y-clear)){
      paint(x,y-clear,5,clear>=height-2&&roll>.60?2:tone);clear++;
    }
    // Taller flowers, fern fronds, rosettes and cap fungi are sparse
    // inside the same continuous undergrowth. Absolute spacing avoids
    // viewport-dependent choices; bounded footprints keep cost low.
    if(mod(x,lush?7:9)!==0||clear<2||(!lush&&roll<.5))return;
    const kind=chance(seed,x,y,75031),h=5+Math.floor(chance(seed,x,y,75041)*(lush?7:4));
    for(let k=0;k<=h+5;k++)if(!open(x,y-k))return;
    // All shape branches must be connected to an already emitted stem;
    // closed rock clips the whole branch prefix, never spawns floaters.
    for(let k=0;k<=h;k++)paint(x,y-k,4,tone);
    function arm(dy,side,n,tint,drift=0){
      let yy=y-dy;
      for(let i=1;i<=n;i++){
        const xx=x+side*i;
        if(!open(xx,yy))break;
        paint(xx,yy,5,tint);
        if(drift&&i<n){
          const ny=yy+drift;
          if(!open(xx,ny))break;
          paint(xx,ny,5,tint);yy=ny;
        }
      }
    }
    if(kind<.46){
      // Tall fern: tapered alternating fronds, with curved ends.
      for(let k=2;k<h;k+=2){
        const n=Math.min(6,2+Math.floor((h-k)*.65));
        arm(k,-1,n,6,-1);arm(k,1,n,k%4===0?1:6,-1);
      }
      paint(x,y-h,5,2);
    }else if(kind<.74){
      // Broadleaf rosette with basal leaves and upright pale new growth.
      for(const side of [-1,1]){
        arm(2,side,5,6,-1);arm(3,side,4,6,-1);arm(4,side,4,1,-1);arm(5,side,3,1,-1);arm(6,side,2,2,-1);
      }
      if(open(x-1,y-h))paint(x-1,y-h,5,2);
      if(open(x+1,y-h))paint(x+1,y-h,5,2);
      paint(x,y-h,5,2);
    }else if(kind<.92){
      // Tiered mushroom: a joined cap, not a background sprite.
      const tint=kind>.84?12:5;
      paint(x,y-h,5,tint);
      for(const side of [-1,1]){
        arm(h,side,3,tint,1);
        if(open(x+side,y-h-1)&&open(x,y-h-1)){
          paint(x,y-h-1,5,tint);paint(x+side,y-h-1,5,tint);
        }
      }
    }else{
      // Stalk with contrasting flowers in cool wet grottoes.
      for(const side of [-1,1]){arm(3,side,3,6,-1);arm(h-1,side,2,kind>.97?3:9,-1);}
      paint(x,y-h,5,kind>.97?3:9);
    }
  }
  // Decomposed litter over the actual exposed mineral floor. The upper
  // moss-rich humus is green/olive, and the deeper organic substrate is
  // brown. Do not create extra collision volume: replace only existing
  // eligible solid cells and stop before voids, ore or a geological hazard.
  function substrate(seed,x,y,moisture,geothermal,wet,solid,paint){
    if(geothermal>=.54||moisture<.42)return;
    const lush=wet||moisture>=.60;
    const patch=chance(seed,Math.floor(x/9),Math.floor(y/7),77019);
    const grain=chance(seed,x,y,77023);
    const thickness=(lush?7:4)+Math.floor(3*patch+grain);
    for(let d=0;d<thickness;d++){
      const yy=y+d;
      if(!solid(x,yy))break;
      // Broad contiguous matte moss; isolated lighter speckles show
      // decomposing leaf litter. Exposed soil is an actual HUMUS parcel.
      const tint=d===0?(patch<.32?24:25):d<(lush?4:2)?(patch<.68?24:25):d<(lush?6:3)?26:27;
      paint(x,yy,14,tint);
    }
  }
  return Object.freeze({floor,substrate});
});
