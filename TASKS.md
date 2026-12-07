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
- Performance: sparse impacted-body rebuild preserves unrelated group identity; initial benchmark impact rebuild max 183.6ms -> 2.2ms in one desktop run. Generic support cache and office view culling under verification. Do not interpret this as full performance acceptance.
- Tests passed: model invariants/save sanitization, real browser F attacks kill/drop/pickup, modal pause, saved appearance/items/reload, three-room reward path and replay, 390px viewport layout, separate combat/launcher demos; per-material solid conservation and unique occupancy for wood/stone/iron/rubber.
- Remaining: authoritative visible fire/water fixtures and performance Quality Gate; first scene preparation still has long tasks; phone and audible continuity unverified; safe integration/publication and remote SHA evidence.
- Blockers: actual phone not connected; audio listening on phone unavailable. Continue independent work.
