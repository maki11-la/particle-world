const assert=require('node:assert/strict');
const {harness}=require('./harness.cjs');
const M=require('../expedition.js');

const rooms=['hall','workshop','archive','factory','lab','ruin'];
function fixture(current,visited=rooms,{archiveOpen=true,routeVariant=0}={}){
 const s=M.fresh();
 Object.assign(s.world,{routeVariant,serviceRoute:{id:'outage',restored:false}});
 s.world.polity.relation=24;
 s.checkpoint={room:current,hp:97,archiveOpen,rooms:visited.map(id=>({
  id,hp:M.map.allRooms.find(r=>r.id===id).enemies.map(()=>0),drops:[],wall:[]
 }))};
 assert.ok(M.readSave(JSON.stringify(s)));
 return s;
}
const fixtures={
 normal:fixture('factory'),
 reverse:fixture('factory',rooms,{routeVariant:1}),
 hidden:fixture('workshop',['hall','workshop'],{archiveOpen:false}),
 unvisited:fixture('factory',rooms.filter(id=>id!=='lab'))
};
(async()=>{
 const h=await harness(),errors=[];
 try{
  for(const [width,height] of [[320,740],[390,844]]){
   const page=await h.browser.newPage({
    viewport:{width,height},screen:{width,height},hasTouch:true,isMobile:true,deviceScaleFactor:1
   });
   page.on('pageerror',e=>errors.push(e.message));
   const run=code=>page.evaluate(code=>window.__test.run(code),code);
   const map=page.locator('#expeditionMap'),summary=map.locator('summary');
   const svg=map.getByRole('img'),route=map.locator('#mapRoute'),hint=map.locator('#mapSeams'),loc=map.locator('#mapLocation');
   const read=async()=>{
    await run('expeditionUI.objective("表示確認")');
    return Promise.all([loc.textContent(),route.textContent(),hint.textContent()]);
   };
   const state=()=>run(`JSON.stringify([p,vy,cam,tick,rngState,profile,adventure.rewarded.size,
    [...adventure.states].map(([id,s])=>[id,s.survey]),localStorage.getItem(saveKey)])`);
   const sample='[adventure.room,p.x,p.y,p.y+p.h,grounded(),rectOccupied(p.x,p.y),vy]';
   const pos=()=>run(sample);
   const frames=n=>run(`Array.from({length:${n}},()=>{sim();return ${sample}})`);
   const stage=(room,x,y=96)=>run(`expEnter('${room}');p.x=${x};p.y=${y};p.dir=1;vy=xrem=yrem=0;
      adventure.moveTap=null;refreshExpeditionContext();snapExpeditionView()`);
   const press=k=>page.keyboard.press(k);
   async function walk(key,count){
    await page.keyboard.down(key);
    try{return await frames(count)}finally{await page.keyboard.up(key)}
   }
   async function jumpTwice(){
    await press('Space');await frames(10);await press('Space');await frames(6);
   }
   async function open(name){
    await page.goto(h.url+'/?scene=adventure&mapFixture='+name);
    assert.equal(await map.locator('svg').isVisible(),false);
    const before=await state();
    await summary.tap();await svg.locator('.miniCursor').waitFor({state:'visible'});
    await summary.evaluate(e=>e.blur());
    const text=await read();
    assert.equal(await state(),before,'opening and updating the map never saves, advances or mutates the expedition');
    assert.ok(await map.evaluate(el=>[el,el.querySelector('svg'),el.querySelector('#mapRoute'),
     el.querySelector('#mapSeams:not([hidden])')].filter(Boolean).every(item=>{
      const r=item.getBoundingClientRect();return r.width>0&&r.left>=0&&r.right<=innerWidth;
     })&&document.documentElement.scrollWidth===innerWidth),width+'px fits without horizontal scrolling');
    assert.match(await svg.getAttribute('aria-describedby'),/mapSeams/);
    assert.equal(await hint.locator('a,button,[tabindex]').count(),0,'seam advice does not add a control');
    return text;
   }
   try{
    await page.addInitScript(data=>{
     requestAnimationFrame=()=>0;Math.random=()=>.4;
     const seed=new URLSearchParams(location.search).get('mapFixture');
     if(seed==='fresh')localStorage.clear();
     else localStorage.setItem('particle-world-expedition-v1',JSON.stringify(data[seed]));
    },fixtures);
    const normal=await open('normal');
    assert.match(normal[0],/旧組立工場 1F$/);
    assert.match(normal[1],/帰還口：旅客ホール東端。目の前の「保守工房」へ。/);
    assert.equal(normal[2],'同じ面：左：旧遺失物庫（屋根側） / 右：旧環境研究所（屋根側）。足場は現地で確認。');
    assert.match(await map.locator('#mapLinks').textContent(),/保守工房/);
    assert.equal(await svg.locator('title').filter({hasText:'足場は現地で確認'}).count(),0);
    await stage('factory',1185);
    assert.deepEqual((await pos()).slice(3,6),[112,true,false]);
    await jumpTwice();
    assert.match((await read())[0],/旧組立工場 1F$/,'a jump does not masquerade as a change of footing');
    await walk('KeyD',16);
    const roof=(await frames(39)).at(-1);
    assert.deepEqual(roof.slice(0,6),['factory',1217,60,76,true,false]);
    const atop=await read();
    assert.equal(atop[0],'現在地：旧組立工場 高所');
    assert.match(atop[1],/左の「保守工房」へ。/);
    assert.equal(atop[2],normal[2]);
    await run("profile.world.polity.owners.lab='maintenance';profile.world.polity.relation=-30");
    assert.equal(await run("visitorLaw('lab','enter')"),false);
    assert.doesNotMatch((await read())[2],/旧環境研究所/);
    await run('profile.world.polity.relation=24');
    assert.equal((await read())[2],normal[2]);
    await press('Space');await frames(22);
    const crossing=await walk('KeyD',24),i=crossing.findIndex(s=>s[0]==='lab');
    assert.ok(i>0&&crossing.every(s=>!s[5]),JSON.stringify(crossing));
    const old=crossing[i-1],next=crossing[i];
    assert.ok(old[0]==='factory'&&!old[4]&&!next[4]&&next[6]>old[6]&&Math.abs(next[1]-old[1])<=4);
    assert.match((await read())[2],/左：旧組立工場（屋根側）.*右：崩落した旧庁舎（屋根側）/);
    // Old fallback is still explicitly an actionable door rather than
    // the new right/left seam text. Use the normal key, not a map action.
    await stage('lab',1266);
    assert.match((await read())[1],/目の前の「旧組立工場」へ。/);
    assert.equal(await run('shownContext?.door?.to'),'factory');
    await press('KeyE');
    assert.deepEqual((await pos()).slice(0,3),['factory',1200,96]);
    await stage('factory',1023);
    await page.locator('#journeyAction').tap();
    await run('for(let i=0;i<24;i++){tick++;stepFloorLift()}');
    assert.deepEqual((await pos()).slice(0,6),['factory',1023,52,68,true,false]);
    const upper=await read();
    assert.equal(upper[0],'現在地：旧組立工場 2F');
    assert.match(upper[1],/先に1Fへ/);

    const reverse=await open('reverse');
    assert.doesNotMatch(reverse[2],/旧環境研究所|崩落した旧庁舎/);
    assert.match(await map.locator('#mapLinks').textContent(),/崩落した旧庁舎/,'the old alternate portal is unaffected');
    await stage('ruin',1604,90);
    assert.match((await read())[2],/左：旧環境研究所（屋根側）/);
    const unvisited=await open('unvisited');
    assert.doesNotMatch(unvisited[2],/旧環境研究所/,'a door name never grants discovery of a same-plane neighbor');
    assert.match(await map.locator('#mapAreas').textContent(),/旧環境研究所：未探索/);

    const hidden=await open('hidden');
    assert.equal(hidden[2],'同じ面：左：旅客ホール（地上側）。足場は現地で確認。');
    assert.doesNotMatch(await map.textContent(),/旧遺失物庫/);
    await stage('hall',271);
    assert.match((await read())[2],/右：保守工房（地上側）/);

    // Only fresh terrain has the underpass; compact old saves keep their
    // previous floor. Dig the real opening from the normal surface.
    await open('fresh');
    assert.equal(await run('adventure.stationUnderpass'),true);
    await stage('hall',271);
    await run("for(const e of enemies){e.state='recover';e.timer=9999}");
    for(let n=0;n<12;n++)await press('KeyX');
    assert.equal(await run('Math.round(gunbladeAim()*180/Math.PI)'),60);
    await press('KeyG');await frames(40);
    const descent=[...await walk('KeyD',11),...await frames(24)];
    assert.ok(descent.every(s=>!s[5])&&descent.at(-1)[3]>=128&&descent.at(-1)[4],JSON.stringify(descent.slice(-4)));
    assert.equal((await read())[0],'現在地：旅客ホール 地下');
    await page.locator('#journeyAction').tap();await frames(11);
    const climb=await walk('KeyA',12);
    assert.equal(climb.at(-1)[3],112);
    assert.equal((await read())[0],'現在地：旅客ホール');
   }finally{await page.close()}
  }
  assert.deepEqual(errors,[]);
  console.log('PASS minimap seam hints: touch 320/390, live roof/door/lift/underpass, altitude and disclosure, no state writes');
 }finally{await h.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
