// Lightweight coordinator policy: one approved plan per concurrent batch.
const idPattern=/^[A-Z]+-[0-9]{3}$/;
export const prerequisites=Object.freeze({
 'TRADE-001':['LAND-003'],'TRADE-002':['TRADE-001'],'TRADE-003':['TRADE-002'],
 'LIFE-001':['TRADE-001'],'LIFE-002':['LIFE-001','TRADE-003'],'LIFE-003':['LIFE-001'],
 'CIV-002':['CIV-001'],'CIV-003':['CIV-002','LIFE-001'],'CIV-004':['CIV-003','TRADE-001'],
 'CIV-005':['CIV-004'],'CIV-006':['CIV-001','TRADE-001']
});
export function backlogTasks(md){
 const out=new Map();
 for(const line of md.split(/\r?\n/)){
  const m=line.match(/^\s*-\s+\[([ xX])\]\s+(?:\*\*)?([A-Z]+-\d{3})(?=[\s·*])/);
  if(m){if(out.has(m[2]))throw Error('Duplicate task checkbox: '+m[2]);out.set(m[2],m[1].toLowerCase()==='x');}
 }
 return out;
}
export function readyTask(id,md){
 if(!idPattern.test(id))throw Error('Register a stable backlog task ID first.');
 const tasks=backlogTasks(md);
 if(!tasks.has(id))throw Error('Task not registered in BACKLOG.md: '+id);
 if(tasks.get(id))throw Error('Task already completed: '+id);
 const blocked=(prerequisites[id]||[]).filter(dep=>tasks.get(dep)!==true);
 if(blocked.length)throw Error(id+' waits for '+blocked.join(', '));
 return id;
}
export function scopePath(p){
 if(typeof p!=='string'||!p||p.length>240||/[\x00-\x1f\\:*?"<>|]/.test(p)||p.startsWith('/')||p.split('/').some((s,i,a)=>s==='.'||s==='..'||/[. ]$/.test(s)||s===''&&i!==a.length-1)||p.toLowerCase().startsWith('.git/')||p.toLowerCase()==='.git')throw Error('Unsafe repository scope: '+p);
 return p.toLowerCase();
}
export function scopesOverlap(a,b){
 a=scopePath(a);b=scopePath(b);
 return a===b||a.startsWith(b.endsWith('/')?b:b+'/')||b.startsWith(a.endsWith('/')?a:a+'/');
}
export function validatePlan(plan,md){
 if(!Array.isArray(plan)||!plan.length||plan.length>3)throw Error('Start with one to three workers.');
 const seen=new Set(),rows=[];
 for(const row of plan){
  const id=readyTask(row?.id,md);
  if(seen.has(id))throw Error('Duplicate task in plan: '+id);
  if(!Array.isArray(row.paths)||!row.paths.length)throw Error('Declare edit scope for '+id);
  const paths=[...new Set(row.paths.map(scopePath))];
  for(const prior of rows)for(const a of prior.paths)for(const b of paths)if(scopesOverlap(a,b))throw Error('Overlapping scope: '+prior.id+' / '+id+' ('+a+' / '+b+')');
  seen.add(id);rows.push({id,paths});
 }
 return rows;
}
export function verifyScope(paths,allowed){
 if(!paths.length)throw Error('No implementation diff.');
 for(const path of paths){
  const p=scopePath(path);
  if(!allowed.some(a=>p===a||a.endsWith('/')&&p.startsWith(a)))throw Error('Outside approved edit scope: '+path);
 }
}

// Integration-only bookkeeping; the approved record supplies test evidence
// and the next task when moving the existing resume pointer.
export function completeBacklog(md,id,record){
 const tasks=backlogTasks(md);
 if(!tasks.has(id))throw Error('Missing task checkbox: '+id);
 const alreadyDone=tasks.get(id);
 if(!alreadyDone&&(!record||typeof record.note!=='string'||!record.note.trim()||record.note.length>1000||/[\r\n]/.test(record.note)))throw Error('Provide one-line tested completion note.');
 let found=0;
 const result=alreadyDone?md:md.replace(/^(\s*-\s+\[) (\]\s+(?:\*\*)?([A-Z]+-\d{3})(?=[\s·*])[^\r\n]*)/gm,(all,a,b,task)=>{
  if(task!==id)return all;found++;return a+'x'+b+' — '+record.note.trim();
 });
 if(!alreadyDone&&found!==1)throw Error('Task completion checkbox not unique.');
 const marker='**次の1件　'+id+'**';
 if(!result.includes(marker))return result;
 if(typeof record?.next!=='string'||record.next===id||!tasks.has(record.next)||tasks.get(record.next))throw Error('Specify next incomplete task in completion record.');
 return result.replace(marker,'**次の1件　'+record.next+'**');
}
export function registerTests(pkg,paths){
 if(!Array.isArray(paths)||paths.length>12)throw Error('Specify up to 12 explicit new test files.');
 if(typeof pkg.scripts?.test!=='string')throw Error('Missing existing npm test command.');
 const commands=pkg.scripts.test.split(/\s*&&\s*/);
 for(const p of paths){
  if(typeof p!=='string'||!/^tests\/[a-zA-Z0-9_-]+(?:\.test)?\.(?:cjs|mjs)$/.test(p))throw Error('Invalid test registration: '+p);
  const command=p.endsWith('.test.mjs')?'node --test '+p:'node '+p;
  if(!commands.includes(command))commands.push(command);
 }
 pkg.scripts.test=commands.join(' && ');return pkg;
}
