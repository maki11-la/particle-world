/* Particle World · expedition-combat */
(function (root) {
  'use strict';
  // Cosmetic articulated bodies share terrain occupancy, not live actor hitboxes.
  const ragdollLife=210,ragdollFade=45;
  // Minimum defeat launch budget (energy-like, divided by ragdoll mass):
  // deaths that arrive with little or no impulse still toss the body.
  const defeatLaunchEnergy=25;
  // Shared linear and angular impulse in world units (J / mass, r x J / inertia).
  function impulseDelta(mass,inertia,cx,cy,x,y,jx,jy){return {vx:jx/Math.max(1,mass),vy:jy/Math.max(1,mass),omega:((x-cx)*jy-(y-cy)*jx)/Math.max(1,inertia)};}
  function createRagdoll(e,impact={}){
    const w=e.w,h=e.h,cx=e.x+w*.5,y=e.y,d=e.dir||1;
    const coords=[
      [0,.17,1.35],[0,.36,.9],[0,.65,.9],
      [-.32,.46,.65],[-.38,.64,.65],[.32,.46,.65],[.44,.61,.65],
      [-.23,.80,.7],[-.29,.94,.7],[.23,.80,.7],[.29,.94,.7]
    ];
    const weights=[.12,.22,.24,.055,.045,.055,.045,.055,.055,.055,.055];
    const total=weights.reduce((a,b)=>a+b,0),mass=w*h*.225*(e.kind==='boss'?1.6:e.kind==='guard'?1.35:e.kind==='shield'?1.2:1);
    const centerY=y+h*coords.reduce((v,c,i)=>v+c[1]*weights[i],0)/total;
    const centerX=cx+w*d*coords.reduce((v,c,i)=>v+c[0]*weights[i],0)/total;
    const inertia=coords.reduce((v,c,i)=>v+mass*weights[i]/total*((cx+c[0]*w*d-centerX)**2+(y+c[1]*h-centerY)**2),0);
    const cap=(v,m)=>Math.max(-m,Math.min(m,v));
    const jx=impact.jx||0,jy=impact.jy||0;
    // Rigid props run every two simulation ticks; convert their impulse
    // to per-tick velocity for the articulated body.
    const delta=impulseDelta(mass,inertia,centerX,centerY,impact.x??centerX,impact.y??centerY,jx,jy);
    const vx0=cap((impact.vx??e.vx??0)+delta.vx*.5,12),vy0=cap((impact.vy??e.vy??0)+delta.vy*.5,10);
    let vx=vx0,vy=vy0,omega=cap(delta.omega*.5,.42);
    // Minimum defeat launch: a kill with little or no impulse (burn,
    // debris, counter, terrain) still tosses the body away from the
    // attacker so the defeat reads instead of crumpling in place. The
    // floor is a fixed energy budget over mass, so heavy bodies launch
    // slower than light ones; a launch already above the floor keeps its
    // original direction and strength untouched.
    const floorV=Math.sqrt(2*defeatLaunchEnergy/mass);
    if(Math.abs(vx)<floorV){
      const dirX=Math.sign(impact.dirX||0)||Math.sign(vx)||(e.dir||1);
      vx=dirX*floorV;
      if(vy>-1.2)vy=-1.2;
      omega=cap(omega+dirX*.06,.42);
    }
    const nodes=coords.map(([x,t,r],i)=>{
      let px=cx+x*w*d,py=y+t*h;
      return {x:px,y:py,px:px-cap(vx-omega*(py-centerY),12),py:py-cap(vy+omega*(px-centerX),10),r:Math.max(.55,r*h/15),im:total/weights[i]};
    });
    const pairs=[[0,1],[1,2],[1,3],[3,4],[1,5],[5,6],[2,7],[7,8],[2,9],[9,10]];
    const links=pairs.map(([a,b])=>({a,b,len:Math.hypot(nodes[a].x-nodes[b].x,nodes[a].y-nodes[b].y)}));
    // Soft anti-fold limit prevents the head and feet collapsing into the torso.
    links.push({a:0,b:2,len:Math.hypot(nodes[0].x-nodes[2].x,nodes[0].y-nodes[2].y)*.82,min:true});
    return {nodes,links,mass,inertia,initial:{vx,vy,omega}};
  }
  function stepRagdoll(r,solid){
    if(!r)return;
    const blocked=(p,x,y)=>solid(Math.floor(x),Math.floor(y))||solid(Math.floor(x-p.r),Math.floor(y))||solid(Math.floor(x+p.r),Math.floor(y))||solid(Math.floor(x),Math.floor(y-p.r))||solid(Math.floor(x),Math.floor(y+p.r));
    function move(p,dx,dy){
      let n=Math.max(1,Math.ceil(Math.max(Math.abs(dx),Math.abs(dy))/.65)),bx=false,by=false;
      for(let i=0;i<n;i++){
        if(!bx){let x=p.x+dx/n;if(!blocked(p,x,p.y))p.x=x;else bx=true;}
        if(!by){let y=p.y+dy/n;if(!blocked(p,p.x,y))p.y=y;else by=true;}
      }
      return [bx,by];
    }
    for(let p of r.nodes){
      let vx=Math.max(-12,Math.min(12,(p.x-p.px)*.991)),vy=Math.max(-10,Math.min(10,(p.y-p.py)*.99+.20));
      p.px=p.x;p.py=p.y;
      let [bx,by]=move(p,vx,vy);
      if(bx)p.px=p.x+vx*.22;
      if(by){p.py=p.y+vy*.18;p.px=p.x-(p.x-p.px)*.88;}
    }
    for(let i=0;i<5;i++)for(let c of r.links){
      let a=r.nodes[c.a],b=r.nodes[c.b],dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);
      if(d<.001||(c.min&&d>=c.len))continue;
      let f=(d-c.len)/d,ai=a.im/(a.im+b.im),bi=1-ai;move(a,dx*f*ai,dy*f*ai);move(b,-dx*f*bi,-dy*f*bi);
    }
  }
  function drawRagdoll(g,e,cam){
    const r=e.ragdoll;if(!r)return;
    const n=r.nodes,h=e.h,w=e.w,scale=h/15;
    const col=e.kind==='boss'?'#697d83':e.kind==='elite'?'#9563ad':e.kind==='gunner'?'#d2b75e':e.kind==='charger'?'#b36d42':e.kind==='shield'?'#548ba9':e.kind==='guard'?'#a44935':e.kind==='leaper'?'#5fae5a':e.kind==='drone'?'#8fb8c8':e.kind==='bomber'?'#d24b4b':'#c45e35';
    g.save();g.globalAlpha=Math.min(1,e.death/ragdollFade);g.lineCap='round';g.lineJoin='round';
    function limb(a,b,width,color){g.strokeStyle=color;g.lineWidth=width*scale;g.beginPath();g.moveTo(n[a].x-cam,n[a].y);g.lineTo(n[b].x-cam,n[b].y);g.stroke();}
    limb(2,9,2.7,'#25323b');limb(9,10,2.4,'#202b33');
    limb(1,5,2.5,'#344350');limb(5,6,2.1,'#536775');
    limb(1,2,Math.max(4,w*.65/scale),'#344350');limb(1,2,Math.max(2.6,w*.40/scale),col);
    limb(2,7,2.8,'#425260');limb(7,8,2.5,'#26333c');
    limb(1,3,2.6,'#465966');limb(3,4,2.2,'#667b89');
    const head=n[0],neck=n[1],ang=Math.atan2(neck.y-head.y,neck.x-head.x)-Math.PI*.5;
    g.save();g.translate(head.x-cam,head.y);g.rotate(ang);g.fillStyle='#303d47';g.fillRect(-w*.40,-h*.14,w*.80,h*.28);g.fillStyle=col;g.fillRect(-w*.31,-h*.11,w*.62,h*.19);g.fillStyle='#b4a478';g.fillRect((e.dir>0?.04:-.24)*w,-h*.045,w*.20,scale);g.restore();
    g.restore();
  }
  const bossPhase=e=>e.hp*2<=e.max?2:1;
  function startBossWind(e,p,dx,{enemyTerrain,lineClear}){
    const stomp=bossPhase(e)===2&&e.bossAttack!=='stomp';
    const y=stomp?e.y+e.h-3:e.y+e.h*.55,feet=p.y+p.h-(e.y+e.h);
    const visible=stomp?Math.abs(feet)<7:Math.abs(p.y+p.h*.5-y)<e.h*.8;
    if(Math.abs(dx)>e.bossReach-8||!visible||!enemyTerrain(e.x,e.y+1,e.w,e.h)||
       !lineClear(e.x+e.w*.5,y,p.x+p.w*.5,stomp?y:p.y+p.h*.5))return false;
    e.bossAttack=stomp?'stomp':'sweep';e.state='wind';e.attackDir=e.dir;
    e.timer=e.attackWind=stomp?e.stompWind:e.wind;
    return true;
  }
  // Only ordinary expedition chargers have a targetable drive assembly.
  // This combat state belongs to the live actor, not its saved spawn/HP.
  const driveIntegrity=18,damagedChargerReach=11;
  const driveBroken=e=>e.kind==='charger'&&e.driveDamage>=driveIntegrity;
  const enemyAttackRange=e=>driveBroken(e)?damagedChargerReach:e.range;
  function hitChargerDrive(e,contact,damage){
    if(e.kind!=='charger'||!e.hp||driveBroken(e)||damage<=0)return false;
    if(contact.x<e.x||contact.x>=e.x+e.w||contact.y<e.y+e.h*.65||contact.y>=e.y+e.h)return false;
    e.driveDamage=Math.min(driveIntegrity,(e.driveDamage||0)+damage);
    return driveBroken(e);
  }
  // Newer roles share spawn posts with the older ones. The choice is a pure
  // function of the post's identity, so a revisit always finds the same enemy.
  const variants=Object.freeze({scout:['scout','scout','leaper','drone'],guard:['guard','guard','bomber','leaper'],gunner:['gunner','gunner','drone','drone']});
  function variantKind(kind,key){
    const list=variants[kind];if(!list)return kind;
    let h=2166136261;for(const c of String(key))h=Math.imul(h^c.charCodeAt(0),16777619)>>>0;
    return list[((h^(h>>>15))>>>0)%list.length];
  }
  // Leap and dive are airborne strikes: the body itself is the weapon.
  const bodyStrike=e=>e.state==='leap'||e.state==='dive';
  const leapTicks=40;
  const strikeContact=(e,p)=>p.x<e.x+e.w+2&&p.x+p.w>e.x-2&&p.y<e.y+e.h+2&&p.y+p.h>e.y-2;
  const flying=(e,tick)=>e.kind==='drone'&&e.state!=='stun'&&e.state!=='broken'&&!(e.impactUntil>tick);
  function enemyAttackBox(e) {
    const cx=e.x+e.w*.5;
    if(bodyStrike(e))return {x:e.x-2,y:e.y-2,w:e.w+4,h:e.h+4};
    if(e.kind==='bomber')return {x:cx-e.blast,y:e.y+e.h*.5-e.blast,w:e.blast*2,h:e.blast*2};
    if(e.kind==='leaper')return {x:e.attackDir>0?cx:cx-e.range,y:e.y,w:e.range,h:e.h};
    if(e.kind==='drone'){
      const cy=e.y+e.h*.5,tx=cx+(e.lockX||0),ty=cy+(e.lockY||0);
      return {x:Math.min(cx,tx)-4,y:Math.min(cy,ty)-4,w:Math.abs(tx-cx)+8,h:Math.abs(ty-cy)+8};
    }
    if(e.kind==='boss'){
      return e.bossAttack==='stomp'?{x:cx-e.bossReach,y:e.y+e.h-7,w:e.bossReach*2,h:7}:
        {x:e.attackDir>0?cx-3:cx-e.bossReach,y:e.y+8,w:e.bossReach+3,h:e.h-8};
    }
    if(e.kind==='elite'&&e.usePulse)return {x:cx-e.pulseRange,y:e.y+e.h-6,w:e.pulseRange*2,h:6};
    if(e.kind==='gunner')return {x:e.attackDir>0?cx:cx-e.range,y:e.y+Math.floor(e.h*.48)-1,w:e.range,h:3};
    if(e.kind==='charger'&&!driveBroken(e)&&e.state==='wind')return {x:e.attackDir>0?cx:cx-e.range,y:e.y+2,w:e.range,h:e.h-2};
    const reach=enemyAttackRange(e)+e.w*.5;
    return { x: e.attackDir > 0 ? cx - 2 : cx - reach, y: e.y + 1, w: reach + 2, h: e.h - 1 };
  }
  // Share the real attack geometry with the input router; the query does
  // not advance wind-up, deal damage, or choose an enemy's next attack.
  function attackReachesPlayer(e,p,lineClear,enemyTerrain){
    const z=enemyAttackBox(e),cx=e.x+e.w*.5,px=p.x+p.w*.5,py=p.y+p.h*.5;
    // A leap or dive cannot hurt until it is airborne.
    if(e.kind==='leaper'||e.kind==='drone')return bodyStrike(e)&&strikeContact(e,p)&&lineClear(cx,e.y+e.h*.5,px,py);
    if(!(p.x<z.x+z.w&&p.x+p.w>z.x&&p.y<z.y+z.h&&p.y+p.h>z.y))return false;
    if(e.kind==='bomber')return lineClear(cx,e.y+e.h*.5,px,py);
    const low=e.kind==='elite'&&e.usePulse||e.kind==='boss'&&e.bossAttack==='stomp',y=z.y+(low?3:1);
    if(low)return enemyTerrain(e.x,e.y+1,e.w,e.h)&&lineClear(cx,y,px,y);
    return e.kind==='gunner'?lineClear(cx,y,px,y):lineClear(cx,e.y+e.h*.55,px,py);
  }
  function chargeReachesPlayer(e,p,lineClear){
    const cx=e.x+e.w*.5,px=p.x+p.w*.5,py=p.y+p.h*.5,d=py-(e.y+e.h*.5),gap=(px-cx)*e.attackDir;
    return gap>=0&&gap<=e.w*.5+p.w*.5+e.chargeSpeed+1&&Math.abs(d)<e.h*.7&&lineClear(cx,e.y+e.h*.55,px,py);
  }
  function imminentAttack(e,p,ticks,lineClear,enemyTerrain){
    if(bodyStrike(e)){
      const ax=e.x+e.w*.5,ay=e.y+e.h*.5,bx=p.x+p.w*.5,by=p.y+p.h*.5;
      const reach=(e.state==='dive'?e.diveSpeed:Math.abs(e.leapSpeed)+1.5)*ticks+(e.w+p.w)*.5+2;
      return e.hp>0&&Math.hypot(bx-ax,by-ay)<=reach&&lineClear(ax,ay,bx,by);
    }
    return e.hp>0&&(e.state==='charge'?chargeReachesPlayer(e,p,lineClear):
      e.state==='wind'&&e.timer>0&&e.timer<ticks&&attackReachesPlayer(e,p,lineClear,enemyTerrain));
  }
  // Purely cosmetic windup language: one silhouette, colour and mark per role.
  // Values are read by the renderer and never feed movement, hitboxes or timing.
  const attackTells=Object.freeze({
    scout:Object.freeze({fill:'rgba(255,157,79,.26)',edge:'#ff9d4f',bar:'#ffc070',mark:'#ffe4bd',lean:1,crouch:1,arm:-.70,glyph:'slash'}),
    guard:Object.freeze({fill:'rgba(255,88,102,.26)',edge:'#ff5866',bar:'#ff8d98',mark:'#ffd3d8',lean:2,crouch:0,arm:-2.20,glyph:'heavy'}),
    gunner:Object.freeze({fill:'rgba(255,224,102,.22)',edge:'#ffe066',bar:'#fff0a6',mark:'#fff7cf',lean:0,crouch:0,arm:-.06,glyph:'aim'}),
    charger:Object.freeze({fill:'rgba(255,111,43,.28)',edge:'#ff6f2b',bar:'#ffa05e',mark:'#ffd6ae',lean:3,crouch:2,arm:.55,glyph:'charge'}),
    damagedCharger:Object.freeze({fill:'rgba(252,176,98,.25)',edge:'#f8ac73',bar:'#ffc487',mark:'#ffdfbb',lean:1,crouch:2,arm:-.80,glyph:'slash'}),
    shield:Object.freeze({fill:'rgba(127,227,255,.24)',edge:'#7fe3ff',bar:'#a9efff',mark:'#dcfaff',lean:1,crouch:1,arm:-.32,glyph:'brace'}),
    pulse:Object.freeze({fill:'rgba(207,138,255,.30)',edge:'#cc90ff',bar:'#dcacff',mark:'#f3dcff',lean:0,crouch:2,arm:1.20,glyph:'pulse'}),
    sweep:Object.freeze({fill:'rgba(250,166,94,.28)',edge:'#ffaa68',bar:'#ffd1a6',mark:'#fff0dc',lean:2,crouch:1,arm:-1.85,glyph:'bossSweep'}),
    stomp:Object.freeze({fill:'rgba(108,219,180,.32)',edge:'#6cdbb4',bar:'#9af5cf',mark:'#d8ffed',lean:0,crouch:2,arm:1.10,glyph:'bossStomp'}),
    leaper:Object.freeze({fill:'rgba(140,230,110,.24)',edge:'#8ce66e',bar:'#bdf5a8',mark:'#e6ffdc',lean:1,crouch:4,arm:.90,glyph:'charge'}),
    drone:Object.freeze({fill:'rgba(120,190,255,.22)',edge:'#78beff',bar:'#b4dbff',mark:'#e2f2ff',lean:0,crouch:0,arm:0,glyph:'aim'}),
    bomber:Object.freeze({fill:'rgba(255,60,40,.22)',edge:'#ff3c28',bar:'#ff8a70',mark:'#ffe0d6',lean:0,crouch:1,arm:1.20,glyph:'bomb'})
  });
  function attackTell(e){
    if(e&&driveBroken(e))return attackTells.damagedCharger;
    if(e?.kind==='boss')return e.bossAttack==='stomp'?attackTells.stomp:attackTells.sweep;
    return e?.kind==='elite'&&e.usePulse?attackTells.pulse:attackTells[e?.kind]||attackTells.scout;
  }
  // Pressure and breaks are expedition-only, runtime state. The checkpoint
  // continues to carry the existing HP/spawn identity, not temporary combat timers.
  const postureLimits=Object.freeze({scout:42,gunner:40,charger:60,guard:56,shield:54,boss:72,leaper:36,drone:30,bomber:32});
  const postureBreakTicks=54,postureGraceTicks=48,postureDecayDelay=84;
  const postureLimit=e=>postureLimits[e.kind]||postureLimits.scout;
  const postureBroken=(e,tick)=>e.postureBreakUntil>tick;
  function applyPosturePressure(e,amount,tick,pellet=false){
    if(!e.hp||amount<=0||e.postureGraceUntil>tick)return false;
    if(pellet){
      if(e.posturePelletTick===tick)return false;
      e.posturePelletTick=tick;
    }
    e.posture=(e.posture||0)+amount;
    e.postureHitAt=tick;
    if(e.posture<postureLimit(e))return false;
    e.posture=0;e.postureBreakUntil=tick+postureBreakTicks;
    e.postureGraceUntil=e.postureBreakUntil+postureGraceTicks;
    e.state='broken';e.timer=0;e.stun=0;e.attackFlash=0;
    if(e.kind==='elite')e.usePulse=false;
    return true;
  }
  function advancePosture(e,tick){
    if(postureBroken(e,tick)){
      e.state='broken';e.timer=0;e.stun=0;e.attackFlash=0;
      return true;
    }
    if(e.state==='broken')e.state='approach';
    if(e.posture>0&&tick-e.postureHitAt>postureDecayDelay)e.posture=Math.max(0,e.posture-.7);
    return false;
  }
  function postureGauge(e,tick){
    if(postureBroken(e,tick))return (e.postureBreakUntil-tick)/postureBreakTicks;
    return (e.posture||0)/postureLimit(e);
  }
  // Pair coordination is expedition-only and never admits special actors
  // such as elites/bosses. Role/turn state is transient, like windup timers.
  const ordinaryKinds=new Set(['scout','guard','gunner','charger','shield']);
  const groundKinds=new Set([...ordinaryKinds,'leaper','bomber']);
  const coverLimit=54,enemyGravity=.22;
  const hopSpeed=1.3,hopLift=2.6,hopTicks=27,safeDrop=4,probeDelay=18;

  // Try only two short arcs in the current lane. Probe the same body box
  // and horizontal-before-vertical integration used by the live actor.
  // No planned step moves the actor; the ordinary collision loop still
  // handles new rubble, other actors and interruptions during the hop.
  function probeHop(e,dir,terrain){
    for(const delay of [2,5]){
      let x=e.x,y=e.y,rx=0,ry=0,vy=-hopLift,blocked=false;
      for(let t=0;t<hopTicks&&!blocked;t++){
        if(t>=delay)rx+=hopSpeed;
        while(rx>=1){
          if(terrain(x+dir,y,e.w,e.h)){blocked=true;break;}
          x+=dir;rx--;
        }
        if(blocked)break;
        vy+=enemyGravity;ry+=vy;
        while(Math.abs(ry)>=1){
          const dy=Math.sign(ry);
          if(terrain(x,y+dy,e.w,e.h)){
            const front=dir>0?x+e.w-1:x;
            if(dy>0&&Math.abs(x-e.x)>=Math.ceil(e.w*.75)&&y<=e.y+safeDrop&&
               terrain(front,y+e.h,1,1))return delay;
            blocked=true;break;
          }
          y+=dy;ry-=dy;
        }
        if(y>e.y+safeDrop)break;
      }
    }
    return null;
  }
  function terrainWalk(e,walk,tick,p,terrain,canHop,covering){
    if(!terrain(e.x,e.y+e.h,e.w,1))return walk;
    const dir=Math.sign(walk),front=dir>0?e.x+e.w:e.x-1;
    const wall=terrain(front,e.y,1,e.h);
    const support=terrain(front,e.y+e.h,1,safeDrop+1);
    if(wall){
      // Do not replace the existing short ground step, or a gunner's
      // retreat-into-wall shot, with a vault.
      if(!canHop)return walk;
      for(let rise=1;rise<=5;rise++){
        if(terrain(e.x,e.y-rise,e.w,rise))break;
        if(!terrain(front,e.y-rise,1,e.h))return walk;
      }
    }else if(support)return walk;
    if(canHop&&!(e.terrainProbeAt>tick)&&Math.abs(p.y+p.h-e.y-e.h)<22){
      e.terrainProbeAt=tick+probeDelay;
      const delay=probeHop(e,dir,terrain);
      if(delay!==null){
        e.terrainHop={dir,start:tick,delay};
        e.remX=e.remY=0;e.vx=0;e.vy=-hopLift;
      }
    }else if(!wall&&!canHop&&e.kind==='gunner'&&!covering&&walk*e.dir<0){
      // The cliff behind it acts like a wall, rather than trapping it
      // forever in the ordinary close-range retreat branch.
      beginRetreatShot(e,tick,true);
    }
    return 0;
  }
  function beginRetreatShot(e,tick,adventure){
    e.state='wind';e.timer=Math.max(1,e.wind+(e.factionStance==='friendly'?6:e.factionStance==='wary'?-3:0));e.attackDir=e.dir;
    if(adventure)e.teamAttackAt=tick;
  }
  function coordinationPlan(enemies,p,tick,lineClear){
    if(enemies.length<2)return null;
    const px=p.x+p.w*.5,py=p.y+p.h*.5,candidates=[];
    for(const e of enemies){
      if(!e.hp||!ordinaryKinds.has(e.kind)||e.terrainHop||postureBroken(e,tick))continue;
      const committed=e.state==='wind'||e.state==='charge';
      if(!committed&&e.state!=='approach')continue;
      const x=e.x+e.w*.5,y=e.y+e.h*.55,gap=Math.abs(px-x),height=Math.abs(py-(e.y+e.h*.5)),range=enemyAttackRange(e);
      if(gap>Math.max(40,range+e.w*.5)||height>=e.h*.85||!lineClear(x,y,px,py))continue;
      // A gunner normally backs away at close range rather than starting
      // a shot. Do not make a partner wait for that nonexistent attack.
      const ready=gap<=range+e.w*.5-2&&height<e.h*.75&&
        !(e.kind==='gunner'&&gap<16&&height<12);
      candidates.push({e,x,y,gap,committed,ready});
    }
    if(candidates.length<2)return null;
    const leaders=candidates.filter(a=>a.ready||a.committed);
    leaders.sort((a,b)=>Number(b.committed)-Number(a.committed)||
      (a.e.teamAttackAt??-1)-(b.e.teamAttackAt??-1)||a.gap-b.gap||a.e.id-b.e.id);
    for(const lead of leaders){
      const cover=new Set();
      for(const other of candidates){
        if(other===lead||other.committed||Math.abs(other.x-lead.x)>62||
           !lineClear(lead.x,lead.y,other.x,other.y))continue;
        cover.add(other.e);
      }
      if(cover.size)return cover;
    }
    return null;
  }
  function updateEnemies(
    enemies,
    p,
    battle,
    adventure,
    tick,
    { lineClear, hurtPlayer, actorBodyImpact, enemyTerrain, actorTerrainImpact, enemyMove, ragdollSolid, detonate },
  ) {
    const covers=adventure&&!battle.result?coordinationPlan(enemies,p,tick,lineClear):null;
    for (let e of enemies) {
      const assigned=covers?.has(e);
      if(assigned)e.coverAt??=tick;
      else if(e.coverAt!==undefined)delete e.coverAt;
      const covering=!!assigned&&tick-e.coverAt<coverLimit;
      if(covering)e.teamCover=true;
      else if(e.teamCover)delete e.teamCover;
      if (e.flash) e.flash--;
      if (e.attackFlash > 0) e.attackFlash--;
      if (!e.hp) {
        if(e.death>0){if(e.ragdoll&&ragdollSolid)stepRagdoll(e.ragdoll,ragdollSolid);if(--e.death<=0)e.ragdoll=null;}
        continue;
      }
      if (battle.result) continue;
      const navigation=adventure&&groundKinds.has(e.kind)&&e.state==='approach'&&
        !postureBroken(e,tick)&&!(e.impactUntil>tick)&&Math.abs(e.vx)<.20;
      if(e.terrainHop&&(!navigation||tick-e.terrainHop.start>=hopTicks))e.terrainHop=null;
      let dx = p.x + p.w * 0.5 - (e.x + e.w * 0.5),
        dy = p.y + p.h * 0.5 - (e.y + e.h * 0.5),
        walk = 0;
      if(adventure&&advancePosture(e,tick)){
        // Cancel attacks and voluntary movement, but preserve ballistic motion.
      } else if (e.state === 'stun') {
        if (--e.stun <= 0) {
          e.state = 'recover';
          e.timer = 12;
        }
      } else if (e.state === 'recover') {
        if (--e.timer <= 0) e.state = 'approach';
      } else if(bodyStrike(e)){
        walk=e.state==='leap'?e.leapSpeed:e.diveX;
        const landed=e.state==='leap'&&e.timer<leapTicks-6&&e.vy>=0&&enemyTerrain(e.x,e.y+e.h,e.w,1);
        if(strikeContact(e,p)&&lineClear(e.x+e.w*.5,e.y+e.h*.5,p.x+p.w*.5,p.y+p.h*.5)){
          hurtPlayer(e);
          if(bodyStrike(e)){e.state='recover';e.timer=e.recover;e.attackFlash=5;}
          walk=0;
        }else if(--e.timer<=0||landed){e.state='recover';e.timer=e.recover;walk=0;}
      } else if(e.state==='charge'){
        walk=e.attackDir*e.chargeSpeed;
        if(chargeReachesPlayer(e,p,lineClear)){
          hurtPlayer(e);
          if(e.state==='charge'){e.state='recover';e.timer=e.recover;e.attackFlash=5;}
          walk=0;
        }else if(--e.timer<=0){e.state='recover';e.timer=e.recover;walk=0;}
      } else if (e.state === 'wind') {
        if (--e.timer <= 0) {
          if(e.kind==='leaper'){
            e.state='leap';e.timer=leapTicks;e.vy=-e.leapLift;e.remY=0;
            // Aim at where the player stands now; moving away dodges it.
            const air=2*e.leapLift/enemyGravity;
            e.leapSpeed=e.attackDir*Math.max(.4,Math.min(e.range,Math.abs(dx))/air);
          }else if(e.kind==='drone'){
            const len=Math.max(1,Math.hypot(e.lockX,e.lockY));
            e.state='dive';e.diveX=e.lockX/len*e.diveSpeed;e.diveY=e.lockY/len*e.diveSpeed;
            e.timer=Math.ceil(len/e.diveSpeed)+4;e.attackFlash=5;
          }else if(e.kind==='bomber'){
            if(attackReachesPlayer(e,p,lineClear,enemyTerrain)){e.attackDir=dx>=0?1:-1;hurtPlayer(e);}
            // A parry changes the state and disarms the fuse.
            if(e.state==='wind'){if(detonate)detonate(e);else e.hp=0;}
          }else if(e.kind==='charger'&&!driveBroken(e)){
            e.state='charge';e.timer=15;e.attackFlash=5;
          }else{
            const pulse=e.kind==='elite'&&e.usePulse,stomp=e.kind==='boss'&&e.bossAttack==='stomp';
            if(attackReachesPlayer(e,p,lineClear,enemyTerrain)){
              if(pulse||stomp)e.attackDir=p.x+p.w*.5>=e.x+e.w*.5?1:-1;
              hurtPlayer(e);
            }
            if(e.state==='wind'){
              e.state='recover';e.timer=pulse?e.pulseRecover:stomp?e.stompRecover:e.recover;e.flash=4;
              e.attackFlash=e.kind==='gunner'?9:5;
            }
          }
        }
      } else {
        e.dir = dx >= 0 ? 1 : -1;
        if(e.kind==='boss'){
          // Keep its voluntary patrol out of the lift and both doorways;
          // ordinary hit and terrain reactions still move its body.
          if(!startBossWind(e,p,dx,{enemyTerrain,lineClear})&&Math.abs(dx)>e.w*.5+p.w*.5+1){
            const target=e.x+e.dir*e.speed;
            const withinBay=target>=e.bossMin&&target<=e.bossMax;
            const returning=e.x<e.bossMin&&e.dir>0||e.x>e.bossMax&&e.dir<0;
            if(withinBay||returning)walk=e.dir*e.speed;
          }
        }else if(e.terrainHop){
          const {dir,start,delay}=e.terrainHop;
          if(tick-start>=delay)walk=dir*hopSpeed;
        }else if(covering){
          // Briefly hold spacing on the current side of the player.
          // Movement still uses the ordinary collision/step solver.
          const spacing=e.kind==='gunner'?34:23,gap=Math.abs(dx);
          if(gap<spacing-3)walk=-e.dir*e.speed*.65;
          else if(gap>spacing+4)walk=e.dir*e.speed*.65;
        }else if(e.kind==='gunner'&&Math.abs(dx)<16&&Math.abs(dy)<12&&lineClear(e.x+e.w*.5,e.y+e.h*.55,p.x+p.w*.5,p.y+p.h*.5))walk=-e.dir*e.speed;
        else {
          const pulse=e.kind==='elite'&&!(e.pulseReady>tick)&&Math.abs(dx)<=e.pulseRange-5&&
            Math.abs(p.y+p.h-e.y-e.h)<6&&enemyTerrain(e.x,e.y+1,e.w,e.h)&&
            lineClear(e.x+e.w*.5,e.y+e.h-3,p.x+p.w*.5,e.y+e.h-3);
          const tall=e.kind==='drone'?e.hover+14:e.kind==='leaper'?e.h:e.h*.75;
          const melee=Math.abs(dx)<=enemyAttackRange(e)+e.w*.5-2&&Math.abs(dy)<tall&&
            lineClear(e.x+e.w*.5,e.y+e.h*.55,p.x+p.w*.5,p.y+p.h*.5);
          if(pulse||melee){
            if(e.kind==='elite'){e.usePulse=pulse;if(pulse)e.pulseReady=tick+e.pulseCooldown;}
            e.state='wind';
            if(adventure&&ordinaryKinds.has(e.kind))e.teamAttackAt=tick;
            e.timer=Math.max(1,(pulse?e.pulseWind:e.wind)+(e.factionStance==='friendly'?6:e.factionStance==='wary'?-3:0));
            e.attackDir=e.dir;
            if(e.kind==='drone'){e.lockX=dx;e.lockY=dy;}
          }else if(Math.abs(dx)>e.w*.5+p.w*.5+1)walk=e.dir*e.speed;
        }
      }
      if(navigation&&e.state==='approach'&&!e.terrainHop&&walk){
        walk=terrainWalk(e,walk,tick,p,enemyTerrain,!covering&&walk*e.dir>0,covering);
      }
      let launched = adventure && e.impactUntil > tick,
        impactSpeed = Math.abs(e.vx);
      e.remX += walk + e.vx;
      e.vx *= launched ? 0.93 : 0.82;
      while (Math.abs(e.remX) >= 1) {
        let step = Math.sign(e.remX);
        let nx = e.x + step;
        if (nx < p.x + p.w && nx + e.w > p.x && e.y < p.y + p.h && e.y + e.h > p.y) {
          if(e.terrainHop)e.terrainHop=null;
          e.remX = 0;
          break;
        }
        if (actorBodyImpact(e, step, 0, impactSpeed)) {
          e.remX = 0;
          break;
        }
        if (
          launched &&
          enemyTerrain(nx, e.y, e.w, e.h) &&
          actorTerrainImpact(e, step, 0, impactSpeed)
        ) {
          e.remX = 0;
          break;
        }
        if (!enemyMove(e, step, 0)) {
          if(e.terrainHop)e.terrainHop=null;
          else if(e.state==='charge'){e.state='recover';e.timer=e.recover;}
          else if(!covering&&e.kind==='gunner'&&e.state==='approach'&&walk*e.dir<0)beginRetreatShot(e,tick,adventure);
          e.remX = 0;
          break;
        }
        e.remX -= step;
      }
      if (!e.hp) continue;
      if(flying(e,tick)){
        // A drone holds station above the player, and only its dive descends.
        const lift=p.y+p.h*.5-e.hover+Math.sin((tick+e.id*17)*.09)*3-(e.y+e.h*.5);
        e.vy=e.state==='dive'?e.diveY:e.state==='wind'?0:Math.max(-.7,Math.min(.7,lift*.08));
      }else e.vy = Math.min(adventure ? 5 : 3, e.vy + enemyGravity);
      e.remY += e.vy;
      while (Math.abs(e.remY) >= 1) {
        let dy = Math.sign(e.remY);
        if (actorBodyImpact(e, 0, dy, Math.abs(e.vy))) {
          e.remY = 0;
          break;
        }
        if (!enemyMove(e, 0, dy)) {
          if(e.terrainHop)e.terrainHop=null;
          if(e.state==='dive'){e.state='recover';e.timer=e.recover;}
          let bounced = actorTerrainImpact(e, 0, dy, Math.abs(e.vy));
          if (!bounced) e.vy = 0;
          e.remY = 0;
          break;
        }
        e.remY -= dy;
      }
    }
    return enemies.filter((e) => e.hp > 0 || e.death > 0);
  }
  // One event per construct in a short window, independent of particle count
  // and how many substeps the physics solver needs for this displacement.
  const DEBRIS_HURT_CELLS = 24;
  function debrisContacts(enemies, state, cells, speed, tick, damage, downward, solidAt) {
    // Grit and small shards bounce off; only a sizeable chunk hurts.
    if (speed < 1.5 || !state.weight || cells.length < DEBRIS_HURT_CELLS) return;
    const amount = Math.min(32, Math.ceil(Math.sqrt(state.weight) * speed * 0.65));
    for (const enemy of enemies) {
      if (!enemy.hp || enemy.debrisUntil > tick) continue;
      if (Math.abs(state.x - enemy.x - enemy.w / 2) > state.radius * (state.scale || 1) + enemy.w / 2 + 3 ||
          Math.abs(state.y - enemy.y - enemy.h / 2) > state.radius * (state.scale || 1) + enemy.h / 2 + 3) continue;
      const hit = cells.some(c => c.x >= enemy.x && c.x < enemy.x + enemy.w &&
        c.y >= enemy.y && c.y < enemy.y + enemy.h);
      if (!hit) continue;
      enemy.debrisUntil = tick + 12;
      // A glancing touch or an airborne construct only takes impact damage.
      const center = enemy.x + Math.floor(enemy.w / 2);
      const pinned = downward && speed >= 3 && state.weight >= 48 &&
        solidAt(center, enemy.y + enemy.h) &&
        cells.some(c => c.y === enemy.y && Math.abs(c.x - center) <= 1);
      damage(enemy, pinned ? enemy.hp : amount, pinned, state);
    }
  }
  root.ExpeditionCombat = { DEBRIS_HURT_CELLS, imminentAttack, hitChargerDrive, driveBroken, bossPhase, applyPosturePressure, postureBroken, postureGauge, enemyAttackBox, attackTell, updateEnemies, debrisContacts, createRagdoll, stepRagdoll, drawRagdoll, ragdollLife, ragdollFade, impulseDelta, variantKind };
})(window);
