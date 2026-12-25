// Conservative, path-based integration test selection. Unknown/shared paths
// retain the complete gate. Release verification always uses the full gate.
export const FULL_GATE=[['npm','test'],['npm','run','test:keys'],['npm','run','test:playthrough']];
const rig='tools/weapon-motion-rig/';
const groups=[
 {files:['chain-sword-motion.js','chain-sword-physics.js',...['CHAIN-SWORD.md','ChainWhip.blend','chain_swing.py','chain_sword.py','check-chain-sword.cjs','emit-chain-sword.cjs'].map(f=>rig+f),'tests/chain-sword.cjs','tests/chain-sword-physics.cjs'],
  tests:[rig+'check-chain-sword.cjs','tests/chain-sword-physics.cjs','tests/chain-sword.cjs']},
 {files:['burst-arm-motion.js',...['BURST-ARM.md','burst_arm.py','emit-burst-runtime.cjs'].map(f=>rig+f),'tests/burst-arm-attack.cjs'],
  tests:['tests/burst-arm-attack.cjs','tests/expedition-action-poses.cjs']},
 {files:['parkour-vault-motion.js',rig+'MANTLE.md',rig+'mantle.py','tests/mantle-motion.cjs'],
  tests:['tests/mantle-motion.cjs','tests/terrain-traverse.cjs']},
 {files:['gunblade-body-motion.js'],tests:['tests/expedition-action-poses.cjs','tests/combat-posture.cjs']},
 {files:['expedition-combat.js'],tests:['tests/combat-cues.cjs','tests/combat-damage-labels.cjs','tests/combat-parry-hud.cjs','tests/combat-posture.cjs','tests/continuous-combat-flow.cjs','tests/chain-sword.cjs','tests/burst-arm-attack.cjs','tests/movement-combat-collapse.cjs','tests/elite-encounter.cjs','tests/parry-returns.cjs']},
 {files:['tools/integration-tests.mjs','tools/worker-coordination.mjs','tests/worker-coordination.test.mjs','AGENTS.md'],tests:['tests/worker-coordination.test.mjs']}
];
export function integrationTests(paths, forceFull=false){
 if(forceFull||!paths.length)return FULL_GATE;
 const selected=new Set();
 for(const file of paths){
  const match=groups.filter(g=>g.files.includes(file));
  if(!match.length)return FULL_GATE;
  for(const group of match)for(const test of group.tests)selected.add(test);
 }
 return [...selected].map(file=>['node',...(file.endsWith('.test.mjs')?['--test']:[]),file]);
}
