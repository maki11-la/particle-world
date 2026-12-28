/* Abandoned hard-rock drift mines and stone cave ruins, in native cells.
 * Reference: NPS, 19th Century Copper Mining (horizontal adits, timber):
 * https://www.nps.gov/articles/000/19th-century-copper-mining.htm
 * NPS, Keweenaw timber transport and supports:
 * https://www.nps.gov/media/video/view.htm?id=B30EFF4D-A828-4C08-EC10D847C06911BB
 * NPS, Bandelier carved cavities and tuff-block masonry:
 * https://www.nps.gov/band/learn/historyculture/carved.htm
 * These are game-scale interpretations: there is no painted scenery,
 * and solid columns never span the entire traversal cross-section.
 */
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.NaturalMine=api;
})(globalThis,function(){
  'use strict';
  const MAX_READ_HALO=230,MAX_REACH=110,MIN_CLEAR=23,ROCK=2,WOOD=4,IRON=6,LIME=15;
  const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
  function hash(seed,x,y,salt){
    let h=seed^Math.imul(x,0x9e3779b1)^Math.imul(y,0x85ebca6b)^salt;
    h=Math.imul(h^(h>>>16),0x7feb352d);h=Math.imul(h^(h>>>15),0x846ca68b);
    return ((h^(h>>>16))>>>0)/4294967296;
  }
  function span(read,n){
    if(read(n.x,n.y)!==0)return null;
    let y=n.y;
    while(y<n.y+56&&read(n.x,y)===0)y++;
    if(read(n.x,y)<=0||y-n.y<9)return null;
    return y;
  }
  function excluded(s,b){
    if(s.pool||s.crater||s.naturalSeep){
      const x=s.leftBank??s.regionLeft??s.x-(s.extent||50);
      const z=s.rightBank??s.regionRight??s.x+(s.extent||50);
      const y=s.roof??(s.f??s.y)-24;
      const bottom=(s.f??s.y)+(s.depth||0)+20;
      return b.right+4>=x&&b.left-4<=z&&b.bottom+4>=y&&b.top-4<=bottom;
    }
    // Reserved ecology outlets, ancient entrances, and future springs.
    // Service/ore markers may be nearby but never embedded in the structure.
    if(s.enemyOnly||s.kind==='resource')return false;
    const y=s.f??s.y;
    return Number.isFinite(s.x)&&Number.isFinite(y)&&s.x>=b.left-10&&s.x<=b.right+10&&y>=b.top-10&&y<=b.bottom+10;
  }
  function descriptor(seed,n,read,eco,sites,dir,short=false){
    const floor=span(read,n);if(floor===null)return null;
    const kind=hash(seed,n.c,n.l,3623)<.36?'ruin':'mine';
    const height=kind==='mine'?29:37;
    const length=short?32+Math.floor(hash(seed,n.c,n.l,3633)*16):kind==='mine'?84+Math.floor(hash(seed,n.c,n.l,3629)*18):62+Math.floor(hash(seed,n.c,n.l,3629)*15);
    const first=10,last=length;
    const slope=kind==='mine'?(hash(seed,n.c,n.l,3631)<.5?-1:1):0;
    let profile=null;const floorAt=u=>profile?.[u-first]??floor+Math.round(slope*Math.max(0,u-15)/26);
    const roofAt=u=>floorAt(u)-height-(kind==='ruin'&&u>23&&u<last-16?4:0);
    const left=Math.min(n.x+dir*first,n.x+dir*last),right=Math.max(n.x+dir*first,n.x+dir*last);
    const b={kind,x:n.x+dir*Math.floor((last+first)/2),y:floor-8,f:floor,id:'abandoned,'+n.id,left,right,top:floor-height-(short?20:8),bottom:floor+(short?18:8),dir,n,first,last,floorAt,roofAt};
    if(left<1240&&right>=0||b.top<155||sites.some(s=>excluded(s,b)))return null;
    const cl=eco?.climate?.(seed,b.x,b.y);
    if(cl&&Number.isFinite(cl.geothermal)&&cl.geothermal>.72)return null;
    // Sample actual rock rather than spanning an existing cavern or
    // punching through a connected water basin: the corridor needs
    // continuous foundation and solid roof over the excavated end.
    // At the entrance some natural cavity remains, ensuring connectivity.
    if(short){
      // Follow a real rock-backed seam instead of abandoning every
      // irregular floor. A bounded dynamic program selects one-cell
      // steps, minimizing drift from the original elevation.
      const radius=12,dim=radius*2+1,prev=[];
      let costs=new Float64Array(dim);costs.fill(Infinity);
      for(let u=first;u<=last;u++){
        const x=n.x+dir*u,level=floor+Math.round(slope*Math.max(0,u-15)/26),next=new Float64Array(dim);next.fill(Infinity);
        const back=new Int8Array(dim);back.fill(-1);
        for(let k=0;k<dim;k++){
          const y=floor-radius+k;
          if(read(x,y+1)<=0||read(x,y+2)<=0||u===first&&read(x,y-10)!==0)continue;
          const cost=Math.abs(y-level)+(!read(x,y)?3:0);
          if(u===first){next[k]=cost;continue;}
          for(let j=Math.max(0,k-1);j<=Math.min(dim-1,k+1);j++){
            const q=costs[j]+cost+(j===k?0:2);
            if(q<next[k]){next[k]=q;back[k]=j;}
          }
        }
        if(!next.some(Number.isFinite))return null;
        prev.push(back);costs=next;
      }
      let k=0;for(let j=1;j<dim;j++)if(costs[j]<costs[k])k=j;
      profile=new Int32Array(last-first+1);
      for(let i=profile.length-1;i>=0;i--){profile[i]=floor-radius+k;k=prev[i][k];}
    }
    let rock=0,total=0,firstRock=0;
    for(let u=first;u<=last;u++){
      const x=n.x+dir*u,f=floorAt(u),r=roofAt(u);
      if(read(x,f)<0||read(x,f+1)<0||read(x,r-1)<0)return null;
      if(u>18&&(read(x,f+1)<=0||read(x,f+3)<=0))return null;
      if(!short&&u>last-13&&read(x,r-2)<=0)return null;
      if(u<first+10&&read(x,f-12)>0)firstRock++;
      for(let y=r;y<f;y+=5){
        const m=read(x,y);if(m<0)return null;
        rock+=m>0?1:0;total++;
      }
    }
    if(firstRock>4||rock/total<(short?.06:.18)||rock/total>.94)return null;
    return b;
  }
  function apply({seed,left,top,w,h,eco,nodes,read,paint,sites=[]}){
    if(!w||!h||top+h<155)return [];
    const right=left+w,bottom=top+h,emit=(x,y,m,t=0)=>{if(x>=left&&x<right&&y>=top&&y<bottom)paint(x,y,m,t);};
    const seen=new Set(),out=[];
    for(const n of (nodes||[])){
      if(n.id?.startsWith('detail')||seen.has(n.id)||!Number.isInteger(n.c)||!Number.isInteger(n.l))continue;
      seen.add(n.id);
      if(n.x+MAX_REACH<left||n.x-MAX_REACH>=right||n.y+70<top||n.y-70>=bottom||n.l<0)continue;
      // Alternate canonical columns and layers to make interference
      // between two adjacent constructed sites impossible at game scale.
      if(((n.c-(seed&1))%2+2)%2!==0||((n.l-((seed>>>1)&1))%2+2)%2!==0)continue;
      const dir=hash(seed,n.c,n.l,3643)<.5?-1:1;
      const b=descriptor(seed,n,read,eco,sites,dir)||descriptor(seed,n,read,eco,sites,-dir)||descriptor(seed,n,read,eco,sites,dir,true)||descriptor(seed,n,read,eco,sites,-dir,true);
      if(!b||b.right+3<left||b.left-3>=right||b.bottom<top||b.top>=bottom)continue;
      const exposed=new Set();let excavated=0,structuralCells=0;
      for(let u=b.first;u<=b.last;u++){
        const x=n.x+b.dir*u,f=b.floorAt(u),r=b.roofAt(u);
        // A square working face and broad stone floor identify the
        // shaped human passage against the irregular natural cavity.
        // The underlying rock and ore are not globally converted.
        for(let y=r;y<f;y++){
          if(read(x,y)>0)excavated++;
          emit(x,y,0);
        }
        if(read(x,f+1)>0&&u>=b.first+4){
          const old=read(x,f);
          if(old<19&&(old!==IRON||b.kind==='mine'&&u%8<3)){
            const isSleeper=b.kind==='mine'&&u%8<3;
            const m=b.kind==='mine'?(isSleeper?WOOD:IRON):((u%10===0)?LIME:ROCK);
            if(b.kind==='ruin'||isSleeper||u%23!==0){emit(x,f,m);structuralCells++;}
          }else exposed.add(old);
        }
        // Readable cross-section of track bed / bonded blockwork.
        // The floor is physical (not a background line), remains on
        // actual substrate, and its added step is only one cell.
        if(u>=b.first+2&&read(x,f+1)>0){
          const sleeper=u%9<4;
          const base=read(x,f);
          if(b.kind==='mine'){
            if(base<19){
              emit(x,f-1,IRON);structuralCells++;
              emit(x,f,sleeper?WOOD:ROCK);structuralCells++;
            }
            for(let d=1;d<=3;d++){
              const old=read(x,f+d);
              if(old>0&&old<19&&old!==IRON){emit(x,f+d,sleeper&&d<=2?WOOD:ROCK);structuralCells++;}
            }
          }else{
            for(let d=0;d<=3;d++){
              const old=read(x,f+d);
              if((d===0||old>0)&&old<19&&old!==IRON){
                const joint=(u+Math.floor(d/2)*4)%9===0;
                emit(x,f+d,joint?LIME:ROCK);structuralCells++;
              }
            }
            // Remaining pillars have lost their upper load-bearing
            // courses; two stepped remnants leave a full body gap.
            const k=u%28;
            const height=k>=6&&k<=10?(k===6||k===10?3:6):0;
            for(let d=1;d<=height;d++){
              emit(x,f-d,d===height?LIME:ROCK);structuralCells++;
            }
          }
        }
        // Find the actual cavity roof above this column instead of
        // painting a fake suspended crossbar when the mined face has
        // opened into a larger natural cavern. A timber cap is embedded
        // in the rock; broken stone arch remains are rooted the same way.
        if(u>=b.first+4&&u<=b.last-2){
          let anchor=r-1;
          while(anchor>b.top+2&&read(x,anchor)===0)anchor--;
          if(read(x,anchor)>0&&anchor<f-MIN_CLEAR-3){
            const k=u%18,archK=u%22;
            const thickness=b.kind==='mine'?(k<13?(k<3||k>9?4:2):0):
              (archK<15?(archK<3||archK>11?5:2):0);
            for(let d=0;d<=thickness&&thickness;d++){
              const y=anchor+d;
              if(y>f-MIN_CLEAR-1||read(x,y)>=19)break;
              emit(x,y,b.kind==='mine'?WOOD:ROCK);structuralCells++;
            }
          }
        }
        if(u>b.first+10&&u<b.last-2&&read(x,r-1)>0){
          // At mine scale, the in-plane representation of a timber
          // cap/short diagonal knee hangs from the roof. Full-width
          // upright posts would form an impassable wall in this 2D slice.
          const k=u%18;
          if(b.kind==='mine'&&k<8){
            emit(x,r,WOOD);structuralCells++;
            if(k<2||k>=6){emit(x,r+1,WOOD);structuralCells++;}
            if(k===0||k===7){emit(x,r+2,WOOD);structuralCells++;}
            if(k===3){emit(x,r,IRON);}
          }
          // Remnants of a stone portal or chamber vault, with missing
          // voussoirs instead of a fully intact decorative arch.
          if(b.kind==='ruin'&&((u>=19&&u<=30)||(u>=b.last-19&&u<=b.last-8))){
            const k=u<36?u-19:u-(b.last-19);
            if(k!==4&&k!==8){
              emit(x,r,LIME);structuralCells++;
              const drop=Math.max(0,3-Math.min(k,11-k));
              for(let a=1;a<=drop;a++){emit(x,r+a,LIME);structuralCells++;}
            }
          }
        }
        // The rock face remains the authentic unmined ore stratum. Do
        // not replace arbitrary minerals with cosmetic "gold" sprites.
        if(read(x,r-1)>=19)exposed.add(read(x,r-1));
        if(read(x,f+1)>=19)exposed.add(read(x,f+1));
      }
      // Exposed working face / ruined jamb: line the terminal rock
      // wall itself, never the 2D walking gap. A long wooden upright in
      // the old solid cut face joins cap and bed. Broken remains on the
      // ruins' wall use alternating actual block/mortar material.
      // Only native solid cells can be lined; an adjoining natural
      // through-cave therefore cannot be closed by this feature.
      for(let d=1;d<=3;d++){
        const x=n.x+b.dir*(b.last+d),f=b.floorAt(b.last);
        if(x>=0&&x<1240)continue;
        for(let y=b.roofAt(b.last);y<=f;y++){
          const old=read(x,y);
          if(old<=0||old>=19||old===IRON)continue;
          if(b.kind==='mine'&&d<=2||b.kind==='ruin'){
            const m=b.kind==='mine'?(y%9===0?IRON:WOOD):((y+Math.floor(d/2)*3)%6===0?LIME:ROCK);
            emit(x,y,m);structuralCells++;
          }
        }
      }
      // A single ruined pier at the end of the stone chamber is joined
      // to its bed. It stops above the traversal height and leaves the
      // entrance open, creating a low obstacle rather than a full wall.
      if(b.kind==='mine')for(let u=b.last-6;u<=b.last-3;u++){
        const x=n.x+b.dir*u,f=b.floorAt(u);
        if(read(x,f+1)>0)for(let d=1;d<=2;d++){emit(x,f-d,d===1?WOOD:IRON);structuralCells++;}
      }
      if(b.kind==='ruin')for(let u=b.last-8;u<=b.last-5;u++){
        const x=n.x+b.dir*u,f=b.floorAt(u);
        if(read(x,f+1)>0)for(let d=1;d<=4+(u%2);d++){emit(x,f-d,LIME);structuralCells++;}
      }
      out.push({id:b.id,kind:b.kind,x:b.x,y:b.y,left:b.left,right:b.right,top:b.top,bottom:b.bottom,
        entrance:[n.x+b.dir*b.first,b.floorAt(b.first)-10],face:[n.x+b.dir*b.last,b.floorAt(b.last)-10],minClear:MIN_CLEAR,
        excavated,structuralCells,ores:[...exposed],floorY:Array.from({length:b.last-b.first+1},(_,i)=>b.floorAt(b.first+i))});
    }
    return out;
  }
  return Object.freeze({apply,MAX_READ_HALO,MIN_CLEAR});
});
