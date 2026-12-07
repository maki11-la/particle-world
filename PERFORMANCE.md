# Performance evidence

Environment: Windows desktop, Intel Core i7-8700, headless Chromium 159, 1280x800, no CPU throttle, 2x office detail. Real `requestAnimationFrame` intervals and PerformanceObserver long tasks, **not phone evidence**. 2.2-second preparation is recorded separately, followed by five-second scenarios. Host load and contact/physics scheduling cause run-to-run variation; these are short samples, not a soak guarantee.

Authoritative same-fixture comparison (`benchmarks/v1.07-baseline.json` / `v1.08-desktop.json`):

| Scenario | v1.07 FPS / p95 ms | v1.08 FPS / p95 ms | v1.08 max frame ms / long tasks | Gate |
|---|---:|---:|---:|---|
| Idle | 60.0 / 16.7 | 60.0 / 16.7 | 16.8 / 0 | PASS |
| Repeated visible impacts, 800ms cadence | 17.8 / 200.0 | 36.1 / 100.0 | 166.7 / 17 | FAIL tail latency |
| Debris + impacts every 400ms | 12.1 / 349.9 | 28.6 / 116.7 | 316.7 / 21 | FAIL FPS and tail latency |
| Visible burning | 55.0 / 16.8 | 58.2 / 16.7 | 99.9 / 2 | PASS |
| Broken pipe, actual water emitted | 49.3 / 33.4 | 58.6 / 16.8 | 100.0 / 0 | PASS |
| Expedition with repeated actor attacks | No equivalent | 59.2 / 16.8 | 66.6 / 1 | PASS |

The 400ms probe deliberately exceeds the launcher's 42-tick cooldown (700ms at 60 simulation ticks/s). It is retained as a failing stress gate, not removed to obtain a pass. The gate requires mean >=55fps and p95 <=18.5ms for normal scenes, >=30fps and p95 <=34ms under load. `npm run test:perf` returns nonzero on these failures. Sample counts, preparation spikes, actual executed impact counts, burning/water state and function costs are in the JSON. A final cosmetic sprite followup measured the expedition at 59.6fps / 16.8ms p95 / 50ms max.

Changes: sparse impact/thermal rebuild; preserve original rigid bonds across rotation and untouched group identity; lazy adjacency and shared fragment indexes; local support/load cache with verified wake after support removal; office view culling; absent-grain fast path; round-robin debris updates with a 3ms soft budget; cached water surface reconstruction at 20Hz while liquid physics continues; bounded local game contact propagation; actual elapsed-time FPS display. Scheduling may slow debris simulation under overload; an indivisible large-body calculation can still exceed the soft budget. Solids are not deleted to meet it.

Audio: one reused AudioContext, bounded synthesized voices, ended-source cleanup, gesture resume and mute verified in Chromium. Headless tests do not establish audible continuity, Safari behavior or mobile audio interruptions. Hidden tabs and equipment/editor dialogs pause simulation.

Remaining P0: split/offload large-body topology/fracture work and reduce composite-load long tasks without losing bonds or material; repeat on a connected phone and run longer sustained load. Preliminary easier fixtures gave much smaller rebuild numbers (2.2ms) but are superseded by the representative data above. No claim of full performance acceptance.
