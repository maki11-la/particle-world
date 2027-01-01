'use strict';
const A=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync(require.resolve('../index.html'),'utf8');
const names=['chainAimable','chainAim','boostAimable','syncFlameAim','chargeUI','expeditionQuickAttack',
 'beginChainGesture','moveChainGesture','finishChainGesture','cancelChainGesture','finishControlPointer','trackTouchPointer',
 'protectHeldControl','bindInputButton','pressControl','releaseControl','action','endAction',
 'cancelTouchLayoutInputs','resetControlInputs','suspendGameInput'];
const src=names.map(name=>{
 const start=html.indexOf('\nfunction '+name+'(')+1;A.ok(start,name);
 const line=html.slice(start,html.indexOf('\n',start));
 return line.endsWith('}')&&line.split('{').length===line.split('}').length?line:html.slice(start,html.indexOf('\n}',start)+2);
}).join('\n');
function button(key){
 return {dataset:{key},style:{},attrs:{},setAttribute(k,v){this.attrs[k]=v},removeAttribute(k){delete this.attrs[k]},
  addEventListener(){},setPointerCapture(id){this.capture=id}};
}
function fixture(){
 const calls=[],hit=button('hit'),right=button('right'),panel={hidden:false},nodes={hitButton:hit,flameAimPanel:panel,flameAngleInput:button(),flameAngleValue:{},aimHelp:{}};
 const c={adventure:{room:'room',chainAim:.2,fireUntil:0},battle:{},p:{dir:1},weapon:{special:'chain',kind:'sword'},
  heldTool:18,tick:0,cool:0,dash:0,chargeMax:60,chargeTicks:-1,playerStun:0,activeSwing:null,chainGesture:null,
  keys:{left:false,right:false,hit:false},controlSources:new Map(),contextSources:new Set(),touchPointerOwners:new Map(),
  dropHeld:null,gamePaused:false,facility:null,pendingCharge:null,aim:null,partDrag:null,cutStart:null,
  document:{getElementById:id=>nodes[id]},rangedAimable:()=>false,effectiveTool:()=>c.weapon,isFirearm:()=>false,
  counterActive:()=>false,riseForAction:()=>true,expeditionMoveTap:()=>false,unlockSound(){},resetGamepadInput(){},clearExpeditionInput(){},
  touchMovement:{cancel(){}},releaseCharge(){},beginCharge(){c.chargeTicks=0;calls.push({mode:'charge'});},
  setRangedAim(a){c.adventure.boostAim=a;},startChainSword(aim=c.chainAim()){
   calls.push({mode:'slash',aim,dir:c.p.dir});c.activeSwing={chainSword:{traction:false}};
   return true;
  },releaseChainTraction(){calls.push({mode:'release'});c.activeSwing=null;},flameActive:()=>false};
 vm.createContext(c);vm.runInContext(src,c);c.bindInputButton(hit);c.bindInputButton(right);
 return {c,hit,right,calls,panel};
}
const ev=(id=1,x=100,y=100)=>({pointerId:id,clientX:x,clientY:y,pointerType:'touch',button:0,preventDefault(){}});
const mode=f=>f.calls.map(x=>x.mode);
{
 const f=fixture(),{c,hit}=f;c.syncFlameAim();A.equal(f.panel.hidden,true,'slider hidden for chain only');
 hit.onpointerdown(ev());A.equal(f.calls.length,0,'no premature slash');
 c.finishControlPointer(1,false,ev(1,105,103));hit.onpointerup(ev());
 A.deepEqual(mode(f),['slash']);A.equal(f.calls[0].aim,null,'tap uses facing, not old PC aim');A.equal(c.adventure.chainAim,.2);
 A.equal(c.controlSources.size,0);A.equal(c.touchPointerOwners.size,0);
}
for(let deg=-180;deg<180;deg+=15){
 const f=fixture(),{c,hit,right}=f,a=deg*Math.PI/180,point=ev(5,100+35*Math.cos(a),100+35*Math.sin(a));
 right.onpointerdown(ev(2));hit.onpointerdown(ev(5));c.moveChainGesture(point);
 A.equal(c.activeSwing,null);A.equal(hit.textContent,'方向攻撃');A.equal(c.adventure.chainAim,.2,'preview does not alter other aim');
 A.ok(c.keys.right);c.finishControlPointer(5,false,point);hit.onpointerup(point);
 A.deepEqual(mode(f),['slash']);A.ok(c.keys.right,'weapon release does not release movement thumb');
 A.ok(Math.abs(Math.atan2(Math.sin(f.calls[0].aim.world-a),Math.cos(f.calls[0].aim.world-a)))<1e-8);
 A.equal(c.p.dir,1);
 c.activeSwing.chainSword.traction=true; // Only a successful physical hit enters attachment.
 c.chargeUI();A.equal(hit.textContent,'解除');
 hit.onpointerdown(ev(5));hit.onpointerup(ev(5));A.deepEqual(mode(f),['slash','release']);
 A.ok(c.keys.right);right.onpointerup(ev(2));A.equal(c.keys.right,false);
}
{
 const f=fixture(),{c,hit}=f;hit.onpointerdown(ev());c.moveChainGesture(ev(1,130,100));c.moveChainGesture(ev());
 hit.onpointerup(ev());A.deepEqual(mode(f),[],'returning to dead zone cancels rather than slashes');
}
for(const cancel of ['pointercancel','lostcapture','layout','pause','weapon','room','session']){
 const f=fixture(),{c,hit,right}=f;right.onpointerdown(ev(2));hit.onpointerdown(ev());c.moveChainGesture(ev(1,100,55));
 if(cancel==='pointercancel')hit.onpointercancel(ev());
 if(cancel==='lostcapture')hit.onlostpointercapture(ev());
 if(cancel==='layout')c.cancelTouchLayoutInputs();
 if(cancel==='pause')c.suspendGameInput();
 if(cancel==='weapon'){c.cancelChainGesture();c.weapon={special:'boost'};}
 if(cancel==='room')c.adventure.room='next';
 if(cancel==='session')c.adventure={room:'room'};
 hit.onpointerup(ev(1,100,55));A.deepEqual(mode(f),[],cancel+' must not attack');A.equal(c.chainGesture,null);
 if(['pointercancel','lostcapture'].includes(cancel))A.ok(c.keys.right,'unrelated held movement survives');
}
{
 const f=fixture(),{c,hit}=f;hit.onpointerdown(ev(1));hit.onpointerdown(ev(3));c.moveChainGesture(ev(3,160,100));
 hit.onpointerup(ev(3));A.deepEqual(mode(f),[],'second thumb cannot hijack weapon gesture');
 hit.onpointerup(ev(1));A.deepEqual(mode(f),['slash']);
}
{
 const f=fixture(),{c,hit}=f;hit.onpointerdown(ev());c.tick+=120;
 A.deepEqual(mode(f),[],'stationary hold does not start or repeat attack');
 hit.onpointerup(ev());A.deepEqual(mode(f),['slash']);
 hit.onpointerdown(ev(2));hit.onpointerup(ev(2));A.deepEqual(mode(f),['slash'],'no queued swing during recovery');
}
{
 const f=fixture(),{c,hit}=f;c.activeSwing={chainSword:{traction:true}};
 hit.onpointerdown(ev());c.activeSwing=null;hit.onpointerup(ev());
 A.deepEqual(mode(f),[],'lost anchor during a release press never launches a fresh attack');
}
{
 const f=fixture(),{c}=f;c.pressControl('keyboard:KeyF','hit');
 A.deepEqual(mode(f),['slash'],'keyboard attack still fires on keydown using manual aim');
 c.releaseControl('keyboard:KeyF');c.activeSwing={chainSword:{traction:true}};
 c.pressControl('keyboard:KeyJ','hit');A.deepEqual(mode(f),['slash','release']);
}
{
 const f=fixture(),{c,hit}=f;c.weapon={special:'boost'};c.syncFlameAim();A.equal(f.panel.hidden,false);
 hit.onpointerdown(ev());A.deepEqual(mode(f),['charge'],'hammer still charges immediately');
 hit.onpointermove(ev(1,100,65));A.ok(Math.abs(c.adventure.boostAim+Math.PI/2)<1e-8);
}
console.log('PASS chain gestures: release-only tap and 24 directions, independent movement, recenter, pointer ownership, cancellation, keyboard and hammer regression');
