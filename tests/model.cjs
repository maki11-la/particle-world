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
let poison=m.restore(JSON.stringify({version:1,level:-10,shards:Infinity,appearance:{skin:'url(evil)',accessoryScale:1e9},inventory:[{base:'fake'}],equipped:{weapon:'bad'}}));
assert.equal(poison.level,1);assert.equal(poison.appearance.skin,m.fresh().appearance.skin);assert.ok(poison.appearance.accessoryScale<=2);assert.equal(poison.inventory.length,0);assert.equal(poison.equipped.weapon,null);assert.equal(m.restore(JSON.stringify({version:1,inventory:[{id:'p',base:'__proto__'}]})).inventory.length,0);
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

assert.deepEqual(m.readSave(JSON.stringify(m.fresh())),m.fresh(),'v1 without checkpoint');
assert.equal(m.readSave('{bad'),null);
assert.equal(m.readSave(JSON.stringify({...m.fresh(),checkpoint:{room:'unknown',hp:20,rooms:[]}})),null);
assert.equal(m.readSave(JSON.stringify({...m.fresh(),version:2})),null);
const allIds=m.map.allRooms.flatMap(r=>[r.id,...r.objects.map(o=>o.id),...r.enemies.map(e=>e[2])]);
assert.ok(allIds.every(id=>typeof id==='string'&&id.length>0));
assert.equal(new Set(allIds).size,allIds.length);
const legacy=m.fresh();delete legacy.world;
legacy.checkpoint={room:'hall',hp:80,rooms:[{id:'hall',hp:[10,20],drops:[]}]};
const read=data=>m.readSave(JSON.stringify(data));
const migrated=read(legacy);
assert.deepEqual(migrated.world,m.fresh().world);
const hall=migrated.checkpoint.rooms[0];
assert.deepEqual(hall.spawnIds,['hall.west','hall.east']);
hall.spawnIds.reverse();hall.hp.reverse();
assert.deepEqual(read(migrated).checkpoint.rooms[0].hp,[10,20]);
for(const list of [['hall.east','hall.east'],['bad','hall.east'],[],null]){
 hall.spawnIds=list;assert.equal(read(migrated),null);
}
const land=m.fresh();
land.world.removed.push('hall.case');land.world.materials.wood=2;
assert.deepEqual(read(land),land);
for(const change of [{version:2},{removed:['unknown']},{removed:['hall.case','hall.case']},
 {materials:{wood:-1,metal:2}},{materials:{wood:1,metal:1.1}}]){
 assert.equal(read({...land,world:{...land.world,...change}}),null);
}
console.log('PASS world data, stable identities, migration, enemy order and invalid references');
