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
- Performance: real baseline/current comparison archived in `benchmarks/`, method and limits in `PERFORMANCE.md`. Idle ~60fps, expedition ~59fps. Integrated representative impacts 17.8 -> 47.6fps, p95 33.4ms (gate PASS); extreme impacts/debris 12.1 -> 38.5fps, p95 83.4ms (tail-latency gate remains FAIL). Rare long impact frames remain. Easier preliminary probes are superseded.
- Tests passed: model invariants/save sanitization, real browser F attacks kill/drop/pickup, modal pause, saved appearance/items/reload, three-room reward path and replay, 390px viewport layout, separate combat/launcher demos; per-material solid conservation and unique occupancy for wood/stone/iron/rubber.
- Additional PASS: actor-input-only full expedition clears five enemies, collects five items and reaches the final exit; two simultaneous Chromium touch pointers move/attack and release correctly; audio lifecycle/voice cleanup/mute/context reuse; full/sparse topology equivalence after rotated fracture; sleeping solid wakes when its support is removed.
- Review PASS for the functional slice: expected-failure mutation catches broken equipped-item protection; storage quota denial leaves the game playable and displays a persistent warning; see REVIEW.md. Full P0 performance acceptance remains open.
- P0 next: time-slice or offload large-body fracture/connectivity work; retain per-material counts and original bonds; rerun existing failing impact/debris Quality Gates. Keep 2x office detail. Do not present the current slice as full performance completion.
- Published functional slice: code commit `ea45952aa518e330d06986828a2f6076a2e22de4` includes concurrent upstream `963ba2c`; main was pushed normally and its remote SHA matched local HEAD. Pages reports built at this code commit, public URL returns HTTP 200, and public-browser smoke confirms the expedition/editor (16 fields, 3 presets), absent test hooks, and separate launcher-only 2x office demo (528x240 canvas). Full P0 performance acceptance remains open.
- Limits: no actual-phone measurement or perceptual audio evidence in this run. Continue independent work.


## Concurrent upstream work retained (b925978 / 963ba2c)

Historical measurements below describe the separate upstream phase and its synchronous harness, not the combined slice. Revalidate after integration. The upstream tools/measure-performance.mjs is preserved.

# Particle World 開発課題

P0 は先に着手する課題、P1 はその計測・実装に続く課題。実機検証はデスクトップ計測と別に記録する。

| ID | 優先度 | 依存 | 達成条件 |
| --- | --- | --- | --- |
| P1-01 済（デスクトップ） | P0 | — | 破壊デモ既定の粒子2倍で通常・着弾・炎/煙/水負荷を再現し、修正前後を比較できる。 |
| P1-02 進行中 | P0 | P1-01 済（デスクトップ） | 着弾フレームで支配的な処理を軽くし、破壊・移動・階層切替の回帰を検証する。実機で画面停止・音切れを確認する。 |
| P1-03 進行中 | P1 | P1-01 済（デスクトップ） | 静止部材、再構築、描画・物理範囲の残る負荷を計測し、物理状態を維持しながら減らす。Worker/OffscreenCanvas は計測に基づいて判断する。 |
| P1-04 | P1 | P1-02, P1-03 | スマートフォン実機の通常60 FPS・高負荷30 FPSを目標に、端末、場面、フレーム間隔、音切れ有無を記録する。 |
| P2-01 | P1 | P1-01 済（デスクトップ） | 同じ結合・変形・分離規則で破壊を多様化し、炎・煙・水・破片、前後層、配管と設備の操作を検証する。破壊前後で移動・ジャンプ・攻撃が成立する。 |
| P3-01 | P1 | P2-01 | 既存の破壊・戦闘を一つの小ステージで動かす。行動・攻撃・回避・被弾・死亡を備え、複数の武器と環境利用で攻略が変わる。 |
| P4-01 | P1 | P3-01 | プレイ用ドットキャラと左側の鑑賞用2D立ち絵を別に持ち、顔・目・眉・髪・肌・体格・表情・衣服・靴・アクセサリーとその変形・配色を編集し、保存・復元できる。共通の画像レイヤーを合成し、性能装備を外見から分離する。 |
| P5-01 | P1 | P3-01 | 共通の装備定義と特性からドロップを生成する。レアリティ、特性、特殊効果、比較・装着・分解、成長・スキル・ビルド、難易度、セーブ・ロードを通じて攻略の循環が成立する。 |
| P6-01 | P1 | P2-01, P3-01, P4-01, P5-01, P1-04 | 公開デモの小ステージで探索から育成・キャラ編集・進行再開まで通して遊べ、主要機能の回帰テストが通る。その後コンテンツを追加する。 |

着手時点の既存実装は、`index.html` の破壊・戦闘・熱/流体デモと、`combine.html` の部材接続デモ。破壊デモには粒子2倍、前後レイヤー、フロア切替、配管・炎・煙・水、およびタッチ操作がある。戦闘デモは独立しており、敵ウェーブ・近接攻撃・回避がある。

計測と実装は [PERFORMANCE.md](PERFORMANCE.md) に記録。水面の描画バッチ、炎描画、着弾時の再構築を最適化し、比較ゲートを通過した。次は初回着弾の長い同期処理を切り分ける。着弾と複合負荷の実機検証は P1-04 で継続する。


## Current mapping of retained upstream IDs

- P1-01: desktop baseline/current measurement done; P1-02/P1-03 remain partial due large-body long tasks.
- P1-04: actual-phone verification remains open; viewport/touch emulation is not phone evidence.
- P3-01: initial three-sector integrated combat/exploration slice verified.
- P4-01: initial layered creator, transforms/presets/local persistence verified; additional expression/shoe/asset depth remains future content.
- P5-01: initial equipment/affix/rarity/compare/equip/salvage/progression loop verified; a separate skill tree is future scope.
- P6-01: browser playthrough verified; actual-phone gate and full performance acceptance remain open.
