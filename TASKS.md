# Particle World playable slice

Goal: explore -> fight using destructible terrain -> collect -> compare/equip/salvage -> replay, with persistent cosmetic customization.

## Priority and acceptance
- P0 performance: profile v1.07 in real desktop Chromium; idle, repeated impact, fire, water and debris frame intervals, p95, long tasks and function costs. Keep default destruction detail 2. Target normal 60fps and load >=30fps; report failures and hardware limits, never label desktop/mobile viewport as phone evidence. Preserve solid material counts in non-burning physics tests.
- P1 integrated slice: existing combat and separate launcher-only office demo remain accessible; replayable expedition with exploration gates, enemies, rewards, equipment and save/load. No dead-end after victory/death.
- P1 appearance: original reusable layered portrait left of gameplay, separate colored pixel actor; face/eyes/brows/hair/body/clothes/accessory edits, accessory transform, presets, persistence; cosmetic stats separation.
- P1 loot: data-driven slots, rarity/affixes, world drops, pickup, compare/equip/salvage, build effects and progression; touch-friendly controls.
- P2 objective iteration: browser smoke, complete loop, persistence/corruption handling, material conservation, performance gate, safe fast-forward publish and remote SHA match.

## Progress / verification
- Baseline b60e3ed, clean main matching origin/main. Existing dependency-free Canvas simulation and combat reused; feature branch feature/playable-loot-slice.
- Implemented: three office sectors with exploration exits; real combat, drops, automatic pickup, data-driven equipment/rarity/affixes, compare/equip/salvage, shard healing, levels, replay and versioned local save.
- Implemented: original locally composed SVG portrait with face/eyes/brows/hair/body/clothing/colors/accessory transforms, three presets, persistent edits and separate sprite colors. Cosmetic data does not affect stats.
- Performance: real baseline/current comparison archived in `benchmarks/`, method and limits in `PERFORMANCE.md`. Idle ~60fps, expedition ~59fps. Representative impacts 17.8 -> 36.1fps; extreme impacts/debris 12.1 -> 28.6fps. Impact tail latency and extreme-load gates remain FAIL. Easier preliminary probes are superseded.
- Tests passed: model invariants/save sanitization, real browser F attacks kill/drop/pickup, modal pause, saved appearance/items/reload, three-room reward path and replay, 390px viewport layout, separate combat/launcher demos; per-material solid conservation and unique occupancy for wood/stone/iron/rubber.
- Additional PASS: actor-input-only full expedition clears five enemies, collects five items and reaches the final exit; two simultaneous Chromium touch pointers move/attack and release correctly; audio lifecycle/voice cleanup/mute/context reuse; full/sparse topology equivalence after rotated fracture; sleeping solid wakes when its support is removed.
- Review PASS for the functional slice: expected-failure mutation catches broken equipped-item protection; storage quota denial leaves the game playable and displays a persistent warning; see REVIEW.md. Full P0 performance acceptance remains open.
- P0 next: time-slice or offload large-body fracture/connectivity work; retain per-material counts and original bonds; rerun existing failing impact/debris Quality Gates. Keep 2x office detail. Do not present the current slice as full performance completion.
- Publication gate pending: review tested feature branch, safe fast-forward to main, normal push and mechanical remote SHA match, Pages build/source and public browser smoke.
- Blockers: actual phone not connected; audio listening on phone unavailable. Continue independent work.
