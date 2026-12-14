import test from 'node:test';
import assert from 'node:assert/strict';
import { taskBranch, approvedPr, reserve, verifyRefs, LOCK } from '../tools/worker-coordination.mjs';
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
