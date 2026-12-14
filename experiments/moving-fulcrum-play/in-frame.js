function readyFulcrumPhone(){
 // This is a visible start control, not an input buffer. The stock RAF
 // renders/load-focus independently; the stock sim is paused until Start.
 resetControlInputs();gamePaused=true;
 const main=document.querySelector('main'),action=document.querySelector('#journeyAction');
 const controls=action.closest('.row'),ready=document.createElement('button');
 ready.type='button';ready.id='fulcrumStart';ready.className='fulcrum-visible';
 ready.textContent='スタート：荷台を動かす';
 controls.before(ready);controls.inert=true;
 ready.addEventListener('click',()=>{
  resetControlInputs();gamePaused=false;controls.inert=false;ready.remove();
  action.focus({preventScroll:true});
 },{once:true});
 const style=document.createElement('style');
 style.textContent=`
  html,body{margin:0;overflow-x:hidden}
  #game{display:block;width:min(100%,max(192px,calc(200dvh - 216px)));height:auto;max-width:100%;max-height:clamp(96px,calc(100dvh - 108px),460px);margin-inline:auto}
  #fulcrumStart{min-height:44px;width:100%;margin:4px 0;touch-action:manipulation}
  .expeditionTouchRow{gap:4px!important}
  .expeditionTouchRow button{touch-action:none}
  #hitButton{max-width:111px;padding-inline:5px;font-size:12px;white-space:normal;line-height:1.15}
  #journeyAction{min-width:66px;padding-inline:5px;font-size:13px}
  #fulcrumStatus{padding:0 2px;margin:.3rem 0}
  @media (max-height:292px){#fulcrumStatus{font-size:.75rem;margin:.1rem 0}main{padding:4px}}
 `;
 document.head.append(style);
 // Only a fixed readiness marker leaves the child, no player data.
 parent.postMessage('pw-fulcrum-phone-ready-v1','*');
}
