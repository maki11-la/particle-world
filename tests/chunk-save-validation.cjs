const assert=require('node:assert/strict');
const Expedition=require('../expedition.js');
function fixture(seed){
 const plan=Expedition.generateProcgenWorld(seed);
 const entries=Expedition.procgenRoomEntries(plan);
 const room=Expedition.frontierRooms.find(r=>entries.enemiesByRoom[r.id]?.length);
 assert.ok(room,'seed includes at least one encounter');
 const enemies=entries.enemiesByRoom[room.id];
 const p=Expedition.fresh();p.world.seed=seed;
 p.checkpoint={room:room.id,hp:100,rooms:[{id:room.id,hp:enemies.map(()=>1),spawnIds:enemies.map(e=>e[2]),drops:[],wall:[]}]};
 const raw=JSON.stringify(p);
 // A caller may mutate its own generated plan; validation must use
 // independent placement data rather than references to that plan.
 plan.enemies[0].id='malicious-mutation';
 return {seed,raw,p};
}
const records=[456,0,42,123,777,0xffffffff].map(fixture);
for(const rec of [...records,records[0],records[1]]){
 const loaded=Expedition.readSave(rec.raw);assert.ok(loaded);assert.equal(loaded.world.seed,rec.seed);
 assert.deepEqual(loaded.checkpoint.rooms[0].spawnIds,rec.p.checkpoint.rooms[0].spawnIds);
 const bad=JSON.parse(rec.raw);bad.checkpoint.rooms[0].spawnIds[0]='not-a-generated-enemy';
 assert.equal(Expedition.readSave(JSON.stringify(bad)),null,'reject invalid placement even when seed cached');
 const ret=Expedition.readSave(rec.raw);assert.ok(ret);ret.checkpoint.rooms[0].spawnIds[0]='changed-return-value';
 assert.ok(Expedition.readSave(rec.raw),'returned object must not mutate cache');
}
console.log('PASS chunk save validation: six seeds, eviction, mutable plans, malformed IDs and independent returned saves');
