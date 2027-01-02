const assert=require('node:assert/strict');
const m=require('../expedition.js');
const slots=['weapon','head','armor','arms','feet','charm'];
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
assert.deepEqual(m.readSave(JSON.stringify(old)).equipped,{weapon:null,head:null,armor:'coat',arms:null,feet:null,charm:null});
// A piece cannot be loaded into another slot.
assert.equal(m.restore(JSON.stringify({...old,inventory:[gear('helm')],equipped:{feet:'helm'}})).equipped.feet,null);
// Non-weapon drops can be any of the new pieces.
const drops=new Set();
for(let i=0;i<5;i++){const values=[.9,(i+.5)/5,0];drops.add(m.roll(1,()=>values.shift()??0).base)}
assert.deepEqual([...drops].sort(),['boots','charm','coat','gloves','helm']);
console.log('PASS RPG-017: six equipment slots, new pieces, drops and old save compatibility');
