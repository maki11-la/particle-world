// No dependencies beyond Node, Git and authenticated gh. Run from the target repo.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmdirSync, readFileSync, writeFileSync } from 'node:fs';
import { validatePlan, verifyScope, completeBacklog, registerTests } from './worker-policy.mjs';
import { integrationTests } from './integration-tests.mjs';
import { tmpdir, homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const REPO = 'maki11-la/particle-world';
export const LOCK = 'coordination/integration';
export const DISPATCH_LOCK = 'coordination/dispatch';
export const taskBranch = id => {
  if (!/^[a-z0-9][a-z0-9-]{0,79}$/i.test(id ?? '')) throw Error('Use a stable task ID (letters, digits, hyphens).');
  return 'worker/' + id.toLowerCase();
};
export function approvedPr(pr, sha) {
  if (!/^[0-9a-f]{40}$/.test(sha ?? '') || pr.headRefOid !== sha ||
      pr.state !== 'OPEN' || pr.isDraft || pr.baseRefName !== 'main' ||
      pr.isCrossRepository || !/^worker\/[a-z0-9][a-z0-9-]{0,79}$/.test(pr.headRefName))
    throw Error('PR is not an open, ready, same-repo worker PR at the explicitly approved SHA.');
  return pr;
}
// GitHub POST /git/refs is atomic: existing refs are rejected, never updated.
// A network failure is NOT proof of acquisition. Leave ambiguous refs for manual recovery.
export function reserve(api, branch, sha) {
  return api(['api', '--method', 'POST', 'repos/'+REPO+'/git/refs',
    '-f', 'ref=refs/heads/'+branch, '-f', 'sha='+sha]);
}
function run(program, args, cwd, { input, live = false } = {}) {
  const r = spawnSync(program,args,{cwd,input,encoding:'utf8',windowsHide:true,
    stdio:live?'inherit':undefined,maxBuffer:8*1024*1024});
  if(r.error || r.status !== 0) throw Error(program+' '+args.slice(0,3).join(' ')+': '+(r.error?.message || r.stderr?.trim() || 'exit '+r.status));
  return (r.stdout || '').trim();
}
const git = (args,cwd) => run('git',args,cwd);
const gh = (args,cwd) => run('gh',args,cwd);
function assertRepo(cwd) {
  const remote=git(['remote','get-url','origin'],cwd);
  if(!/^(?:https:\/\/github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)maki11-la\/particle-world(?:\.git)?\/?$/i.test(remote))
    throw Error('Unexpected origin; refusing to operate.');
}
function fetchBranch(branch,cwd) {
  git(['fetch','origin','refs/heads/'+branch+':refs/remotes/origin/'+branch],cwd);
  return git(['rev-parse','refs/remotes/origin/'+branch],cwd);
}
function remoteSha(branch,cwd) {
  const s=git(['ls-remote','--heads','origin','refs/heads/'+branch],cwd);
  return s ? s.split(/\s+/)[0] : '';
}
function prList(branch,cwd) {
  return JSON.parse(gh(['pr','list','--repo',REPO,'--head',branch,'--state','all','--limit','100','--json','number,state,url'],cwd));
}
const claimDir=()=>path.join(homedir(),'particle-world-workers','.claims');
function loadPlan(file,base,cwd){
 if(!file)throw Error('Provide the coordinator plan JSON.');
 return validatePlan(JSON.parse(readFileSync(path.resolve(cwd,file),'utf8')),git(['show',base+':BACKLOG.md'],cwd));
}
function releaseLock(lock,base,cwd){
 try{
  if(remoteSha(lock,cwd)!==base)throw Error('Lock changed; do not delete.');
  gh(['api','--method','DELETE','repos/'+REPO+'/git/refs/heads/'+lock],cwd);
 }catch(e){console.error('Lock release unverified; manual recovery required: '+e.message);process.exitCode=1;}
}
function claim(id,planFile,cwd) {
  const branch=taskBranch(id), dest=path.join(homedir(),'particle-world-workers',branch.slice(7));
  if(existsSync(dest)||existsSync(path.join(claimDir(),branch.slice(7)+'.json'))) throw Error('Local destination or claim exists; preserve it: '+dest);
  if(git(['branch','--list',branch],cwd)) throw Error('Local task branch exists; resume it instead.');
  if(prList(branch,cwd).length) throw Error('Task ID already has PR history; do not duplicate or reuse it.');
  const base=fetchBranch('main',cwd);
  const plan=loadPlan(planFile,base,cwd),assignment=plan.find(r=>r.id.toLowerCase()===id.toLowerCase());
  if(!assignment)throw Error('Task is not assigned in this plan.');
  reserve(a=>gh(a,cwd),DISPATCH_LOCK,base);
  try{
    if(remoteSha('main',cwd)!==base)throw Error('Main changed; revalidate plan.');
    const active=git(['ls-remote','--heads','origin','refs/heads/worker/*'],cwd).split('\n').filter(Boolean);
    // Only one coordinator may dispatch. Reject an active task outside the
    // current batch and any changed local scope; do not infer its ownership.
    for(const line of active){
     const other=line.split(/\s+/)[1].replace('refs/heads/worker/','');
     if(other===id.toLowerCase())throw Error('Task already claimed: '+branch);
     const history=prList('worker/'+other,cwd);
     if(history.some(p=>p.state==='MERGED'))continue;
     const row=plan.find(r=>r.id.toLowerCase()===other);
     const local=path.join(claimDir(),other+'.json');
     if(!row||!existsSync(local)||JSON.stringify(JSON.parse(readFileSync(local,'utf8')).paths)!==JSON.stringify(row.paths))throw Error('Unreconciled active worker: '+other);
    }
    // Preflight is advisory; the POST below is the actual cross-machine lock.
    if(remoteSha(branch,cwd)) throw Error('Task already claimed: '+branch);
    mkdirSync(path.dirname(dest),{recursive:true});
    reserve(a=>gh(a,cwd),branch,base);
    mkdirSync(claimDir(),{recursive:true});
    writeFileSync(path.join(claimDir(),branch.slice(7)+'.json'),JSON.stringify({base,branch,paths:assignment.paths}),{flag:'wx'});
    console.log('Claimed '+branch+' at '+base+'; if setup fails, retain claim and recover explicitly.');
    fetchBranch(branch,cwd);
    git(['worktree','add','-b',branch,dest,'refs/remotes/origin/'+branch],cwd);
    console.log('WORKTREE '+dest);
  }finally{releaseLock(DISPATCH_LOCK,base,cwd);}
}
function publish(title,cwd) {
  if(!title?.trim()) throw Error('Provide a PR title.');
  const branch=git(['branch','--show-current'],cwd);
  if(!/^worker\/[a-z0-9][a-z0-9-]{0,79}$/.test(branch)) throw Error('Not a claimed worker branch.');
  if(git(['status','--porcelain'],cwd)) throw Error('Commit only the relevant changes first; working tree must be clean.');
  const head=git(['rev-parse','HEAD'],cwd);
  const manifest=path.join(claimDir(),branch.slice(7)+'.json');
  if(!existsSync(manifest))throw Error('Missing local claim scope; reconcile explicitly.');
  const scope=JSON.parse(readFileSync(manifest,'utf8'));
  if(scope.branch!==branch)throw Error('Claim scope mismatch.');
  const base=fetchBranch('main',cwd);
  git(['merge-base','--is-ancestor',scope.base,head],cwd);
  const fork=git(['merge-base',base,head],cwd);
  // NUL-delimited paths and --no-renames cover both sides of a rename.
  verifyScope(git(['diff','--name-only','-z','--no-renames',fork,head],cwd).split('\0').filter(Boolean),scope.paths);
  const remote=fetchBranch(branch,cwd); // No silent creation of an unclaimed branch.
  git(['merge-base','--is-ancestor',remote,head],cwd);
  const history=prList(branch,cwd);
  if(history.some(p=>p.state!=='OPEN')) throw Error('Closed/merged task history; use a new task ID.');
  git(['push','-u','origin','HEAD:refs/heads/'+branch],cwd);
  if(remoteSha(branch,cwd)!==head) throw Error('Remote HEAD verification failed.');
  const open=history.find(p=>p.state==='OPEN') || prList(branch,cwd).find(p=>p.state==='OPEN');
  if(open) console.log(open.url);
  else console.log(gh(['pr','create','--repo',REPO,'--base','main','--head',branch,'--title',title,
    '--body','Worker implementation. Review the diff and test evidence before approving the exact head SHA. No automatic merge.'],cwd));
  console.log('Published '+head);
}
function getPr(number,cwd) {
  return JSON.parse(gh(['pr','view',number,'--repo',REPO,'--json','number,state,isDraft,baseRefName,headRefName,headRefOid,isCrossRepository,url'],cwd));
}
export function verifyRefs(read,base,branch,head) {
  if(read('main')!==base || read(branch)!==head) throw Error('Main or approved PR head changed; rerun integration with current state.');
}
function integrate(number,sha,recordFile,cwd) {
  if(!/^\d+$/.test(number ?? '')) throw Error('PR number required.');
  const pr=approvedPr(getPr(number,cwd),sha);
  const base=fetchBranch('main',cwd);
  // Only a user-approved integrator may invoke this command. A busy lock means stop.
  reserve(a=>gh(a,cwd),LOCK,base);
  let parent, work, added=false;
  try {
    const head=fetchBranch(pr.headRefName,cwd);
    if(head!==sha) throw Error('PR head changed before testing.');
    parent=mkdtempSync(path.join(tmpdir(),'pw-integrate-')); work=path.join(parent,'tree');
    git(['worktree','add','--detach',work,base],cwd); added=true;
    git(['merge','--no-ff','--no-edit',head],work);
    const id=pr.headRefName.slice(7).toUpperCase();
    const backlogFile=path.join(work,'BACKLOG.md'),pkgFile=path.join(work,'package.json');
    const record=recordFile?JSON.parse(readFileSync(path.resolve(cwd,recordFile),'utf8')):null;
    const before=readFileSync(backlogFile,'utf8'),after=completeBacklog(before,id,record);
    if(after!==before)writeFileSync(backlogFile,after);
    if(record?.tests){
      for(const file of record.tests)if(typeof file!=='string'||!/^tests\/[a-zA-Z0-9_-]+(?:\.test)?\.(?:cjs|mjs)$/.test(file)||!existsSync(path.join(work,file)))throw Error('Invalid or missing registered test: '+file);
      const pkg=JSON.parse(readFileSync(pkgFile,'utf8'));
      writeFileSync(pkgFile,JSON.stringify(registerTests(pkg,record.tests),null,2)+'\n');
    }
    if(git(['status','--porcelain','--untracked-files=no'],work)){
      git(['add','--','BACKLOG.md','package.json'],work);
      git(['commit','--amend','--no-edit'],work);
    }
    const merged=git(['rev-parse','HEAD'],work);
    // Fresh checkout needs its declared dependencies. Existing NODE_PATH may provide
    // a compatible Playwright install; npm ci otherwise uses the lockfile.
    try { run(process.execPath,['-e','require.resolve("playwright")'],work); }
    catch { run(process.platform==='win32'?'cmd.exe':'npm',process.platform==='win32'?['/d','/c','npm ci']:['ci'],work,{live:true}); }
    const changed=git(['diff','--no-renames','--name-only',base,merged],work).split(/\r?\n/).filter(Boolean);
    const gate=integrationTests(changed,process.env.PW_FULL_GATE==='1');
    console.log('Integration gate: '+JSON.stringify(gate));
    for(const [command,...args] of gate){
      if(command==='node')run(process.execPath,args,work,{live:true});
      else run(process.platform==='win32'?'cmd.exe':'npm',process.platform==='win32'?['/d','/c','npm '+args.join(' ')]:args,work,{live:true});
    }
    if(git(['rev-parse','HEAD'],work)!==merged || git(['status','--porcelain','--untracked-files=no'],work))
      throw Error('Tests changed tracked code or HEAD; not publishing.');
    if(remoteSha(LOCK,cwd)!==base) throw Error('Integration lock changed; stop.');
    approvedPr(getPr(number,cwd),sha);
    verifyRefs(b=>remoteSha(b,cwd),base,pr.headRefName,head);
    // Publish exactly the tested merge commit. Never force: concurrent unrelated
    // main updates are rejected by Git. Repository protection may also reject it.
    git(['push','origin',merged+':refs/heads/main'],work);
    if(remoteSha('main',cwd)!==merged) throw Error('Main advanced or remote verification failed; inspect history before retry.');
    console.log('Integrated tested commit '+merged+' for PR #'+number);
    console.log('PR state: '+getPr(number,cwd).state);
  } finally {
    if(added) {
      try { git(['worktree','remove',work],cwd); } catch(e) { console.error('Preserved integration worktree: '+work+' ('+e.message+')'); }
    }
    if(parent && !existsSync(work)) {try{rmdirSync(parent)}catch{}}
    releaseLock(LOCK,base,cwd);
  }
}
function main() {
  const [command,...args]=process.argv.slice(2), cwd=process.cwd();
  if(!['plan','claim','publish','integrate'].includes(command)) {
    console.log('node tools/worker-coordination.mjs plan PLAN.json | claim TASK-ID PLAN.json | publish "PR title" | integrate PR-NUMBER APPROVED-HEAD-SHA [RECORD.json]');
    return;
  }
  assertRepo(cwd);
  if(command==='plan') console.log(JSON.stringify(loadPlan(args[0],fetchBranch('main',cwd),cwd),null,2));
  if(command==='claim') claim(args[0],args[1],cwd);
  if(command==='publish') publish(args[0],cwd);
  if(command==='integrate') integrate(args[0],args[1],args[2],cwd);
}
if(process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try{main()}catch(e){console.error(e.message);process.exitCode=1;}
}
