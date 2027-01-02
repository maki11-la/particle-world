const assert=require('node:assert/strict');
const m=require('../expedition.js');
const slots=['weapon','head','neck','armor','back','arms','waist','feet','ring','ring2','charm','charm2'];
assert.deepEqual(Object.keys(m.fresh().equipped),slots);
const gear=base=>({id:base,base,rarity:0,level:1,affixes:[]});
const s=m.fresh();
s.inventory=['coat','charm','helm','gloves','boots'].map(gear);
for(const item of s.inventory)assert.ok(m.equip(s,item.id));
assert.deepEqual([m.stats(s).damage,m.stats(s).armor,m.stats(s).health],[2,7,28]);
for(const base of ['helm','gloves','boots']){
 assert.equal(m.salvage(s,base),false,'worn pieces are protected');
 assert.ok(m.recipe(s,base));
}
const loaded=m.readSave(JSON.stringify(s));
assert.deepEqual(loaded.equipped,s.equipped,'new slots survive save and load');
// Saves written before the new slots existed keep their gear and start with empty slots.
const old={...m.fresh(),inventory:[gear('coat')],equipped:{weapon:null,armor:'coat',charm:null}};
assert.deepEqual(m.readSave(JSON.stringify(old)).equipped,{...m.fresh().equipped,armor:'coat'});
// A piece cannot be loaded into another slot.
assert.equal(m.restore(JSON.stringify({...old,inventory:[gear('helm')],equipped:{feet:'helm'}})).equipped.feet,null);
// Non-weapon drops can be any of the new pieces.
const drops=new Set();
for(let i=0;i<9;i++){const values=[.9,(i+.5)/9,0];drops.add(m.roll(1,()=>values.shift()??0).base)}
assert.deepEqual([...drops].sort(),['belt','boots','charm','cloak','coat','gloves','helm','pendant','ring']);
// Two rings and two charms can be worn at once, but one item only once.
const pairs=m.fresh();
pairs.inventory=['a','b','c'].map(id=>({...gear('ring'),id}));
assert.ok(m.equip(pairs,'a'));assert.ok(m.equip(pairs,'b'));
assert.deepEqual([pairs.equipped.ring,pairs.equipped.ring2,m.stats(pairs).damage],['a','b',2]);
assert.equal(m.freeSlot(pairs,'ring'),null);
assert.equal(m.compareGear(pairs,pairs.inventory[2]).slot,'ring');
assert.equal(m.compareGear(pairs,pairs.inventory[2],'ring2').current.base,'ring');
assert.ok(m.equip(pairs,'a','ring2'),'a worn item moves instead of being duplicated');
assert.deepEqual([pairs.equipped.ring,pairs.equipped.ring2],[null,'a']);
assert.equal(m.equip(pairs,'c','charm'),false);
assert.equal(m.restore(JSON.stringify({...pairs,equipped:{ring:'a',ring2:'a'}})).equipped.ring2,null);
const relic=m.fresh();relic.inventory=[gear('charm'),{...gear('archiveEcho'),rarity:m.legendaryRarity}];
m.equip(relic,'charm');m.equip(relic,'archiveEcho');
assert.equal(m.uniqueParryHeal(relic),3,'the relic works in the second charm position');
console.log('PASS RPG-017: twelve equipment slots, new pieces, drops and old save compatibility');
