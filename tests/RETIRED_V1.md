# v2.0.0 fixed-world retirement

Task: MAP-PROCGEN-CUTOVER (PR #160). The user approved removal of incomplete fixed-region simulation and society systems. Their source had already been removed in the generated-world cutover; this change retires the obsolete test contracts only. Git history retains the old tests.

Active replacement coverage: procgen-world (256 seeds), procgen-entry (v2 reset and persistence), procgen-runtime (continuous traversal and extraction), procgen-pipes (generated utility network), model, playthrough, material-reactions/material-reactions-play, perf-swing and retained gameplay regression tests. Mixed gameplay tests are not removed simply because they currently fail.

## Retired regional simulation and society

- world-clock.cjs
- remote-regions.cjs
- facility-ledger.cjs
- climate.cjs
- vegetation.cjs
- soil.cjs
- agriculture.cjs
- wildlife.cjs
- economy.cjs
- economy-ui.cjs
- market.cjs
- logistics.cjs
- residents.cjs
- settlements.cjs
- lifestyle.cjs
- factions.cjs
- jurisdiction.cjs
- reputation.cjs
- succession.cjs
- organization.cjs
- regional-culture.cjs
- field-membership.cjs
- field-market.cjs
- regional-journey.cjs
- succession-field-audit.cjs
- ecology-replay.cjs

## Retired fixed-map locations and route contracts

- archive.cjs
- factory.cjs
- expansion.cjs
- floors.cjs
- lift.cjs
- trial-course.cjs
- wing-layout.cjs
- run-events.cjs
- shortcut.cjs
- service-routes.cjs
- extraction-routes.cjs
- ruin-stairs.cjs
- ruin-cellar.cjs
- lab-defense.cjs
- continuous-archive-roof.cjs
- continuous-underpass.cjs
- continuous-factory-roof.cjs
- continuous-lab-ruin.cjs
- map018-roof-combat.cjs
- map018-lab-ruin-combat.cjs
- map018-single-journey.cjs
- map023-east-touch.cjs
- frontier-world.cjs
- frontier-legacy-save.cjs
- frontier-generation-runtime.cjs
- frontier-vertical-actions.cjs
- frontier-vertical-return.cjs
- vertical-save-model.cjs
- vertical-save-runtime.cjs
- map025-save-model.cjs
- map025-save-reload.cjs
- map027-branching-runtime.cjs
- map026-cave-save-model.cjs
- map026-cave-save-runtime.cjs
- map026-west-underlay-parity.cjs
- map026-upper-save-equivalence.cjs
- map026-upper-edited-topology.cjs
- map026-upper-singleton-save.cjs
- frontier-lower-terrain-banks-runtime.cjs
- frontier-stream-runtime.cjs
- frontier-upper-pilot-runtime.cjs
- frontier-upper-singleton-retirement.cjs
- frontier-upper-thermal-retirement.cjs
- world-pipes.cjs

## Additional fixed-map-only contracts

Legacy rear-wall state, workshop sprinkler, regional observation ledger, and hard-coded traversal/seam routes are not v2 features. Generated navigation is covered by procgen-world, procgen-runtime, and procgen-entry; current material/utility and save tests remain active.

- wall-save.cjs
- sprinkler.cjs
- main-seam-travel.cjs
- minimap-seam-hints.cjs
- frontier-touch.cjs
- guard-restore.cjs
- continuous-plane-runtime.cjs

## Retired combat feature

- burst-arm-chain.cjs: automatic pursuit after melee, projectile, or parry removed by request. Normal attacks and knockback remain covered by burst-arm-attack.cjs.

## Removed fixed-map regression fixtures (final sweep)

The following suites depend on retired Hall/Workshop/etc. geometry, scripted residents/facilities, fixed enemy/loot slots, or the old frontier terrain and save layout. Their old assertions are not contracts for generated worlds. Existing independent model, material, generated entry/runtime, weapon, inventory and playthrough checks remain. Some mixed suites also exercised general systems (e.g. home/storage, checkpoint recovery, input remap, elite/boss behavior, damage/fatigue and terrain persistence); their former end-to-end coverage is not claimed to be equivalent. New regression coverage must use v2 fixtures where those systems are retained.

- cascade.cjs
- salvage.cjs
- home.cjs
- storage.cjs
- outposts.cjs
- terrain-save.cjs
- extraction.cjs
- save.cjs
- minimap.cjs
- survey.cjs
- steam.cjs
- thermal-render.cjs
- browser.cjs
- gamepad-input.cjs
- elite-encounter.cjs
- expedition-results.cjs
- factory-boss.cjs
- legendary-gear.cjs
- enemy-coordination.cjs
- expedition-parallax.cjs
- frontier-parallax.cjs
- drop-comparison.cjs
- camera-follow.cjs
- keyboard-remap.cjs
- enemy-part-break.cjs
- affix-reroll.cjs
- context-input.cjs
- context-preview.cjs
- field-cache.cjs
- terrain-traverse.cjs
- field-workbench.cjs
- field-terrain-provider.cjs
- field-services.cjs
- movement-combat-collapse.cjs
- field-loop.cjs
- first-expedition-guide.cjs
- touch-menu-stability.cjs
- continuous-combat-flow.cjs
- context-defense-commitment.cjs
- contextual-hud.cjs
- frontier-actions.cjs
- upgrade-save.cjs
- map026-fatigue-save-equivalence.cjs
- map026-raster-save-equivalence.cjs
- renovation.cjs: fixed Hall column/beam coordinates and station reinforcement contract.
