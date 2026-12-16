import test from 'node:test';
import assert from 'node:assert/strict';
import { taskBranch, approvedPr, reserve, verifyRefs, LOCK, DISPATCH_LOCK } from '../tools/worker-coordination.mjs';
const base='a'.repeat(40), head='b'.repeat(40);
const pr={headRefOid:head,state:'OPEN',isDraft:false,baseRefName:'main',headRefName:'worker/land-004',isCrossRepository:false};
test('task identifiers are stable, case-insensitive and safe',()=>{
 assert.equal(taskBranch('LAND-004'),'worker/land-004');
 for(const s of ['../main','a/b','a;echo','',undefined,'a b']) assert.throws(()=>taskBranch(s));
});
test('same task cannot be reserved twice; independent tasks can',()=>{
 const refs=new Map();
 const api=args=>{
  assert.equal(args[2],'POST');
  const ref=args[5].slice(4),sha=args[7].slice(4);
  if(refs.has(ref)) throw Error('422 Reference already exists');
  refs.set(ref,sha);
 };
 reserve(api,taskBranch('LAND-004'),base);
 assert.throws(()=>reserve(api,taskBranch('land-004'),head),/422/);
 reserve(api,taskBranch('LAND-005'),base);
 assert.equal(refs.size,2);
 assert.equal(refs.get('refs/heads/worker/land-004'),base);
});
test('only one integrator may hold the global lock',()=>{
 const refs=new Set();
 const api=args=>{const ref=args[5];if(refs.has(ref))throw Error('busy');refs.add(ref)};
 reserve(api,LOCK,base);
 assert.throws(()=>reserve(api,LOCK,head),/busy/);
 reserve(api,DISPATCH_LOCK,base);
 assert.throws(()=>reserve(api,DISPATCH_LOCK,head),/busy/);
});
test('merge approval binds to exact SHA and a ready same-repo worker PR',()=>{
 assert.equal(approvedPr(pr,head),pr);
 for(const change of [{headRefOid:base},{state:'CLOSED'},{isDraft:true},{baseRefName:'dev'},{isCrossRepository:true},{headRefName:'main'}])
  assert.throws(()=>approvedPr({...pr,...change},head));
 assert.throws(()=>approvedPr(pr,'yes'));
});
test('changed main or changed head invalidates integration',()=>{
 const refs={main:base,'worker/land-004':head};
 assert.doesNotThrow(()=>verifyRefs(b=>refs[b],base,'worker/land-004',head));
 assert.throws(()=>verifyRefs(b=>b==='main'?head:refs[b],base,'worker/land-004',head));
 assert.throws(()=>verifyRefs(b=>b==='main'?base:base,base,'worker/land-004',head));
});

import { backlogTasks, readyTask, validatePlan, verifyScope, scopesOverlap, completeBacklog, registerTests } from '../tools/worker-policy.mjs';
// Fixed fixture, so completing these real tasks later cannot break CI.
const backlog=[
 '- [x] LAND-003 done','- [x] LAND-004 done',
 '- [ ] TRADE-001 stock','- [ ] TRADE-002 shop','- [ ] TRADE-003 logistics',
 '- [ ] **CBT-001** cues','- [ ] CHR-012 portrait',
].join('\n');
const plan=[{id:'TRADE-001',paths:['expedition.js','expedition-ui.js','index.html','tests/economy.cjs']},{id:'CBT-001',paths:['expedition-combat.js','tests/combat-cues.cjs']},{id:'CHR-012',paths:['character-portrait.js','assets/characters/','tests/portrait-qa.cjs']}];
test('backlog parser: completed, blocked, missing tasks and duplicate IDs are rejected',()=>{
 assert.equal(backlogTasks(backlog).get('LAND-004'),true);
 assert.equal(readyTask('TRADE-001',backlog),'TRADE-001');
 for(const id of ['LAND-004','TRADE-002','TRADE-003','UNKNOWN-001'])assert.throws(()=>readyTask(id,backlog));
 assert.throws(()=>validatePlan([plan[0],plan[0]],backlog),/Duplicate/);
});
test('three disjoint scopes pass; shared entrypoint and nested directories fail',()=>{
 assert.equal(validatePlan(plan,backlog).length,3);
 assert.throws(()=>validatePlan([plan[0],{...plan[1],paths:['INDEX.HTML']}],backlog),/Overlapping/);
 assert.throws(()=>validatePlan([plan[2],{...plan[1],paths:['assets/characters/female/base.webp']}],backlog),/Overlapping/);
 assert.ok(scopesOverlap('assets/characters/','assets/characters'));
 assert.throws(()=>validatePlan([{...plan[0],paths:['../index.html']}],backlog),/Unsafe/);
});
test('publishing checks changed files against the assigned scope',()=>{
 assert.doesNotThrow(()=>verifyScope(['assets/characters/female/base.webp','character-portrait.js'],plan[2].paths));
 assert.throws(()=>verifyScope(['index.html'],plan[2].paths),/Outside/);
 assert.throws(()=>verifyScope([],plan[2].paths),/No implementation/);
});

test('serial completion record updates only the assigned checkbox and resume marker',()=>{
 const md='**次の1件　TRADE-001**\n'+backlog;
 assert.throws(()=>completeBacklog(md,'TRADE-001',null),/completion note/);
 const completed=completeBacklog(md,'TRADE-001',{note:'PASS economy test',next:'TRADE-002'});
 assert.ok(backlogTasks(completed).get('TRADE-001'));assert.equal(backlogTasks(completed).get('TRADE-002'),false);
 assert.ok(completed.includes('**次の1件　TRADE-002**'));assert.equal(readyTask('TRADE-002',completed),'TRADE-002');
 assert.equal(completeBacklog(completed,'TRADE-001',null),completed);
});
test('serial test registration is idempotent and rejects command injection',()=>{
 const pkg={scripts:{test:'node tests/model.cjs'}};
 registerTests(pkg,['tests/economy.cjs','tests/worker-policy.test.mjs','tests/economy.cjs']);
 assert.equal(pkg.scripts.test,'node tests/model.cjs && node tests/economy.cjs && node --test tests/worker-policy.test.mjs');
 assert.throws(()=>registerTests(pkg,['tests/x.cjs;echo']),/Invalid/);
});

import { integrationTests, FULL_GATE } from '../tools/integration-tests.mjs';
test('integration selects known motion/weapon checks, unions mixed scopes and defaults to full',()=>{
 const chain=integrationTests(['chain-sword-motion.js','tools/weapon-motion-rig/ChainWhip.blend']);
 assert.deepEqual(chain,[['node','tools/weapon-motion-rig/check-chain-sword.cjs'],['node','tests/chain-sword-physics.cjs'],['node','tests/chain-sword.cjs']]);
 assert.ok(integrationTests(['chain-sword-motion.js','parkour-vault-motion.js']).some(x=>x.includes('tests/mantle-motion.cjs')));
 for(const paths of [[],['index.html'],['particle-physics.js'],['package.json'],['chain-sword-motion.js','unknown.js']])assert.deepEqual(integrationTests(paths),FULL_GATE);
 assert.deepEqual(integrationTests(['chain-sword-motion.js'],true),FULL_GATE);
 assert.deepEqual(integrationTests(['AGENTS.md','tools/integration-tests.mjs']),[['node','--test','tests/worker-coordination.test.mjs']]);
});
