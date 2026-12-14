// No dependencies beyond Node, Git and authenticated gh. Run from the target repo.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmdirSync } from 'node:fs';
import { tmpdir, homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const REPO = 'maki11-la/particle-world';
export const LOCK = 'coordination/integration';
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
function claim(id,cwd) {
  const branch=taskBranch(id), dest=path.join(homedir(),'particle-world-workers',branch.slice(7));
  if(existsSync(dest)) throw Error('Local destination exists; preserve it: '+dest);
  if(git(['branch','--list',branch],cwd)) throw Error('Local task branch exists; resume it instead.');
  if(prList(branch,cwd).length) throw Error('Task ID already has PR history; do not duplicate or reuse it.');
  const base=fetchBranch('main',cwd);
  // Preflight is advisory; the POST below is the actual cross-machine lock.
  if(remoteSha(branch,cwd)) throw Error('Task already claimed: '+branch);
  mkdirSync(path.dirname(dest),{recursive:true});
  reserve(a=>gh(a,cwd),branch,base);
  console.log('Claimed '+branch+' at '+base+'; if setup fails, retain claim and recover explicitly.');
  fetchBranch(branch,cwd);
  git(['worktree','add','-b',branch,dest,'refs/remotes/origin/'+branch],cwd);
  console.log('WORKTREE '+dest);
}
function publish(title,cwd) {
  if(!title?.trim()) throw Error('Provide a PR title.');
  const branch=git(['branch','--show-current'],cwd);
  if(!/^worker\/[a-z0-9][a-z0-9-]{0,79}$/.test(branch)) throw Error('Not a claimed worker branch.');
  if(git(['status','--porcelain'],cwd)) throw Error('Commit only the relevant changes first; working tree must be clean.');
  const head=git(['rev-parse','HEAD'],cwd);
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
function integrate(number,sha,cwd) {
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
    const merged=git(['rev-parse','HEAD'],work);
    // Fresh checkout needs its declared dependencies. Existing NODE_PATH may provide
    // a compatible Playwright install; npm ci otherwise uses the lockfile.
    try { run(process.execPath,['-e','require.resolve("playwright")'],work); }
    catch { run(process.platform==='win32'?'cmd.exe':'npm',process.platform==='win32'?['/d','/c','npm ci']:['ci'],work,{live:true}); }
    run(process.platform==='win32'?'cmd.exe':'npm',process.platform==='win32'?['/d','/c','npm test']:['test'],work,{live:true});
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
    try {
      if(remoteSha(LOCK,cwd)!==base) throw Error('Lock changed; do not delete.');
      gh(['api','--method','DELETE','repos/'+REPO+'/git/refs/heads/'+LOCK],cwd);
    } catch(e) { console.error('Lock release unverified; manual recovery required: '+e.message); process.exitCode=1; }
  }
}
function main() {
  const [command,...args]=process.argv.slice(2), cwd=process.cwd();
  if(!['claim','publish','integrate'].includes(command)) {
    console.log('node tools/worker-coordination.mjs claim TASK-ID | publish "PR title" | integrate PR-NUMBER APPROVED-HEAD-SHA');
    return;
  }
  assertRepo(cwd);
  if(command==='claim') claim(args[0],cwd);
  if(command==='publish') publish(args[0],cwd);
  if(command==='integrate') integrate(args[0],args[1],cwd);
}
if(process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try{main()}catch(e){console.error(e.message);process.exitCode=1;}
}
