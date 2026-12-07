# Performance evidence

All measurements so far: Windows desktop headless Chromium 159, 1280x800, no CPU throttle, 2x office detail. These are real browser frame intervals, not the prior mock timings and not real-phone evidence. Runs include scene warmup; they vary with host load.

Initial v1.07/b60e3ed 4.5-second samples:

| Scenario | Mean FPS | Frame p95 ms | Max frame ms | Long tasks >50ms |
|---|---:|---:|---:|---:|
| Idle | 55.6 | 16.8 | 150 | 4 |
| Repeated impacts, 800ms cadence | 48.5 | 33.3 | 200 | 7 |
| Repeated impacts/debris, 400ms cadence | 44.6 | 50.0 | 150 | 14 |

Largest impact rebuild in this run: 183.6ms; largest gameShock 198.7ms. The first sparse rebuild run reduced these to 2.2ms / 19.5ms; impacts/debris p95 became 16.8ms. Later runs varied; this is a hotspot comparison, not a claim that all targets pass.

Changes: sparse rebuild of fractured groups; preserve untouched group identity; bounded cold fixed-body maintenance; cache unchanged local supports and loads; cull inactive office floors; skip absent loose-grain scans; hidden-tab/editor pause; reuse audio context and bound effect voices.

Open measurement work: replace preliminary fire/water probes with fixtures that assert visible burning and actual leaking water. Those preliminary numbers are not acceptance evidence. Initial body preparation, global thermal rebuild and heavy water may still produce long tasks. The authoritative repeatable scenario runner and Quality Gate are in progress. Audio lifetime can be automated; perceptual continuity on a phone is unverified.

Raw local runs are written to ignored `test-results/`. `TASKS.md` tracks acceptance; no target is considered passed solely because instrumentation exists.
