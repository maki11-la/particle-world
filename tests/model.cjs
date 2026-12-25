const assert=require('node:assert/strict');
const m=require('../expedition.js');
let s=m.fresh();
assert.equal(m.stats(s).damage,0);
for(let k=0;k<100;k++){let i=m.roll(7,()=>k/100);assert.ok(m.defs[i.base]);assert.ok(i.affixes.length<=2);assert.ok(i.level===7);}
const rare=m.roll(3,()=>.97);s.inventory.push(rare);m.equip(s,rare.id);assert.equal(s.equipped[m.defs[rare.base].slot],rare.id);assert.ok(m.stats(s).damage>0||m.stats(s).armor>0||m.stats(s).health>0);
assert.equal(m.salvage(s,rare.id),false,'equipped item cannot be destroyed');
let cosmetic=JSON.stringify(m.stats(s));s.appearance.hairColor='#ff0000';assert.equal(JSON.stringify(m.stats(s)),cosmetic);
let restored=m.restore(JSON.stringify(s));assert.deepEqual(restored,s);
assert.deepEqual(m.restore('{bad'),m.fresh());
assert.deepEqual(m.restore('{"version":99}'),m.fresh());
let poison=m.restore(JSON.stringify({version:2,level:-10,shards:Infinity,appearance:{skin:'url(evil)',accessoryScale:1e9},inventory:[{base:'fake'}],equipped:{weapon:'bad'}}));
assert.equal(poison.level,1);assert.equal(poison.appearance.skin,m.fresh().appearance.skin);assert.ok(poison.appearance.accessoryScale<=2);assert.equal(poison.inventory.length,0);assert.equal(poison.equipped.weapon,null);assert.equal(m.restore(JSON.stringify({version:2,inventory:[{id:'p',base:'__proto__'}]})).inventory.length,0);
let normal=m.roll(1,()=>.1);s.inventory.push(normal);let old=s.shards;assert.equal(m.salvage(s,normal.id),true);assert.ok(s.shards>old);
console.log('PASS model: rolling, equipment, salvage, cosmetic separation, save validation');

const known=[];for(let k=0;k<7;k++){let item=m.roll(1,()=>.1,known,true);assert.ok(m.weaponVariants.some(w=>w.key===item.base));assert.ok(!known.includes(item.base));known.push(item.base)}
assert.equal(m.weaponKeys.length,8);assert.ok(!m.defs.axe&&!m.defs.dagger&&!m.defs.maul);
const retired=m.restore(JSON.stringify({...m.fresh(),inventory:[{id:'old',base:'axe',rarity:2,level:4,affixes:[]}],equipped:{weapon:'old',armor:null,charm:null}}));assert.equal(retired.inventory.length,0);assert.equal(retired.shards,8);assert.equal(retired.equipped.weapon,null);

assert.ok(known.includes('flamethrower'));assert.equal(m.defs.flamethrower.tool,22);

for(const [level,expected] of [[1,[9,18,4,7]],[19,[5,8,2,3]],[99,[5,8,2,3]]]){
 const armor=m.itemStats({base:'coat',level,rarity:0,affixes:[]}).armor;
 assert.deepEqual([false,true].flatMap(guard=>[12,21].map(power=>m.incomingDamage(power,armor,guard))),expected);
}
for(const power of [12,21]){
 assert.equal(m.incomingDamage(power,0),power);
 for(let armor=1;armor<=200;armor++){
  const plain=m.incomingDamage(power,armor);
  assert.ok(plain<=m.incomingDamage(power,armor-1));
  assert.ok(m.incomingDamage(power,armor,true)<plain);
 }
}
console.log('PASS damage: early/late armor, monotonic mitigation and guard');

const read=data=>m.readSave(JSON.stringify(data));
assert.deepEqual(read(m.fresh()),m.fresh(),'v2 without checkpoint');
assert.equal(m.readSave('{bad'),null);
assert.equal(read({...m.fresh(),checkpoint:{room:'unknown',hp:20,rooms:[]}}),null);
const legacy={...m.fresh(),version:1,shards:123,checkpoint:{room:'hall',hp:80,rooms:[{id:'hall',hp:[10,20],drops:[]}]}};
assert.equal(read(legacy),null,'legacy progress is not migrated');
assert.deepEqual(m.restore(JSON.stringify(legacy)),m.fresh(),'legacy save starts fresh');
const allIds=m.map.allRooms.flatMap(r=>[r.id,...r.objects.map(o=>o.id),...r.enemies.map(e=>e[2])]);
assert.ok(allIds.every(id=>typeof id==='string'&&id.length>0));
assert.equal(new Set(allIds).size,allIds.length);
const land=m.fresh();
land.world.seed=20261220;
land.world.materials.wood=2;
assert.deepEqual(read(land),land);
const entries=m.procgenRoomEntries(m.generateProcgenWorld(land.world.seed));
const [id,defs]=Object.entries(entries.enemiesByRoom).find(([,defs])=>defs.length>=2);
const spawnIds=defs.map(e=>e[2]),hp=defs.map((_,i)=>10+i);
const room={id,hp:[...hp],spawnIds:[...spawnIds],wall:[],drops:[]};
land.checkpoint={room:id,hp:80,rooms:[room]};
assert.deepEqual(read(land).checkpoint.rooms[0].hp,hp);
room.spawnIds.reverse();room.hp.reverse();
assert.deepEqual(read(land).checkpoint.rooms[0].hp,hp,'generated enemies restored by stable id');
for(const list of [spawnIds.map(()=>spawnIds[0]),['bad',...spawnIds.slice(1)],[],null]){
 room.spawnIds=list;assert.equal(read(land),null);
}
delete land.checkpoint;
for(const change of [{version:1},{seed:-1},{seed:0x100000000},{seed:1.5},{removed:['unknown']},{removed:['hall.case','hall.case']},
 {materials:{wood:-1,metal:2}},{materials:{wood:1,metal:1.1}}]){
 assert.equal(read({...land,world:{...land.world,...change}}),null);
}
console.log('PASS v2 world data, legacy rejection, generated enemy identity and invalid references');

// v2 retains the clock, not the retired regional simulation.
const timed=m.fresh(),clock=timed.world.clock;
assert.equal(m.advanceClock(clock,"frontier0",3600),true);
assert.equal(m.worldTime(clock.ticks).label,"Day 1 09:00");
assert.equal(m.advanceClock(clock,"frontier1",-1),false);
assert.deepEqual(read(timed).world.clock,clock);
for(const api of ["regionalClimate","vegetationReport","agricultureReport","wildlifeReport","markClockObserved","takeWaterPulses"])assert.equal(m[api],undefined,api+" retired");
console.log("PASS retained world clock and retired regional APIs");
