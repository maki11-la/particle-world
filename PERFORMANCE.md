# Performance evidence

Environment: Windows desktop, Intel Core i7-8700, headless Chromium 159, 1280x800, no CPU throttle, 2x office detail. Real `requestAnimationFrame` intervals and PerformanceObserver long tasks, **not phone evidence**. 2.2-second preparation is recorded separately, followed by five-second scenarios. Host load and contact/physics scheduling cause run-to-run variation; these are short samples, not a soak guarantee.

Authoritative same-fixture comparison (`benchmarks/v1.07-baseline.json` / `v1.08-integrated.json`):

| Scenario | v1.07 FPS / p95 ms | v1.08 FPS / p95 ms | v1.08 max frame ms / long tasks | Gate |
|---|---:|---:|---:|---|
| Idle | 60.0 / 16.7 | 60.0 / 16.7 | 16.8 / 0 | PASS |
| Repeated visible impacts, 800ms cadence | 17.8 / 200.0 | 47.6 / 33.4 | 200.0 / 9 | PASS (rare long frames remain) |
| Debris + impacts every 400ms | 12.1 / 349.9 | 38.5 / 83.4 | 133.4 / 19 | FAIL tail latency |
| Visible burning | 55.0 / 16.8 | 59.0 / 16.8 | 66.7 / 1 | PASS |
| Broken pipe, actual water emitted | 49.3 / 33.4 | 59.4 / 16.8 | 66.7 / 0 | PASS |
| Expedition with repeated actor attacks | No equivalent | 59.6 / 16.7 | 49.9 / 1 | PASS |

The 400ms probe deliberately exceeds the launcher's 42-tick cooldown (700ms at 60 simulation ticks/s). It is retained as a failing stress gate, not removed to obtain a pass. The gate requires mean >=55fps and p95 <=18.5ms for normal scenes, >=30fps and p95 <=34ms under load. `npm run test:perf` returns nonzero on the retained extreme-load tail-latency failure. Sample counts, preparation spikes, actual executed impact counts, burning/water state and function costs are in the JSON. The earlier pre-integration sample remains archived as v1.08-desktop.json; the table above supersedes it.

Changes: sparse impact/thermal rebuild; preserve original rigid bonds across rotation and untouched group identity; lazy adjacency and shared fragment indexes; local support/load cache with verified wake after support removal; office view culling; absent-grain fast path; round-robin debris updates with a 3ms soft budget; cached water surface reconstruction at 20Hz while liquid physics continues; bounded local game contact propagation; actual elapsed-time FPS display. Scheduling may slow debris simulation under overload; an indivisible large-body calculation can still exceed the soft budget. Solids are not deleted to meet it.

Audio: one reused AudioContext, bounded synthesized voices, ended-source cleanup, gesture resume and mute verified in Chromium. Headless tests do not establish audible continuity, Safari behavior or mobile audio interruptions. Hidden tabs and equipment/editor dialogs pause simulation.

Combined upstream work: retain the disconnected water-contour batches and pixel-buffer flame rendering from 963ba2c/b925978. For rebuilds, use direction-bit BFS only for grid-aligned bodies and original rigid connectivity for rotated/scaled bodies; pending terrain edits force a full rebuild. The retained upstream synchronous harness passed its internal firing, pending-edit, floor/layer/combat and 1x/2x/3x visible-water checks after copying the new local module dependencies. Its historical exact fingerprint baseline is not a current acceptance claim because the new scheduler/game contact tuning changes trajectories.

Remaining P0: split/offload large-body topology/fracture work and reduce composite-load long tasks without losing bonds or material; repeat on a connected phone and run longer sustained load. Preliminary easier fixtures gave much smaller rebuild numbers (2.2ms) but are superseded by the representative data above. No claim of full performance acceptance.


## Concurrent upstream work retained (b925978 / 963ba2c)

Historical measurements below describe the separate upstream phase and its synchronous harness, not the combined slice. Revalidate after integration. The upstream tools/measure-performance.mjs is preserved.

# パフォーマンス開発記録

## 2026-12-08 · フェーズ1の初回計測

比較元は `b60e3ed`。Windows 版 Chromium Headless Shell 159、横向き 844×390 CSS px、DPR 2、破壊デモの粒子2倍。各シナリオを24ステップ準備してから72ステップ測り、各3回の中央値を使った。各ステップはシミュレーション1回と Canvas 描画1回。ミリ秒は同期処理の時間で、実機の表示間隔や音声出力の測定値ではない。

| 指標（ms） | 変更前 | 変更後 |
| --- | ---: | ---: |
| 通常時のステップ p95 | 37.6 | 34.7 |
| 各試行の最長着弾ステップ | 77.7 | 61.4 |
| 着弾シナリオの再構築合計 | 149.4 | 77.7 |
| 複合負荷のステップ p95 | 171.0 | 176.1 |
| 複合負荷の炎・煙描画合計 | 787.7 | 180.3 |
| 複合負荷の水面描画合計 | 2168.6 | 2299.5 |

着弾は同じ部材テスト位置で3回。各試行の最長着弾ステップは変更前 297.3 / 77.7 / 69.0 ms、変更後 158.7 / 61.4 / 52.4 ms。最初の着弾には大きなばらつきがあり、停止解消の判定は保留。複合負荷には開始時点で炎セル1,820、煙282、水滴282を入れた。炎の描画は軽くなったが、複合負荷全体は改善を確認できず、水面の輪郭描画が最大の残存負荷。

### 実装と検証

- 再構築では、完全に切れた四近傍の結合を一度だけ方向ビットへ展開する。土台の所有IDは再書き込みせず、土台を変更する保留中の編集がない着弾では、土台の連結探索も省く。
- オフィスの炎セルを可視範囲内の画素バッファにまとめて合成する。既存の炎の位置、色、明度と粒子密度はそのまま使う。半透明画素の丸めには Canvas と ImageData の差があり得る。
- 水面用に別のソフトウェア Canvas を作る案は、同条件の水面描画中央値が約 2,043 ms から約 2,511 ms に悪化したため取り消した。
- 全3シナリオの粒子素材・所有ID・疲労・結合ダメージ・水滴座標のフィンガープリントが基準版と一致。発射入力から着弾、着弾による結合損傷、地形編集の保留がある場合の再構築、破壊後の移動、フロア・前後レイヤー切替、戦闘デモの敵出現を自動検証した。
- 再構築合計を基準版比85%以下、炎・煙描画合計を60%以下にする比較ゲートに合格。スマートフォンの実測FPS、着弾時の聴感、タッチでの遊びやすさは未検証。

### 再計測

Node.js 22 と Chromium 系の実行ファイルを使う。Windows では `npx playwright install chromium --only-shell` で入れた標準のキャッシュを自動検出する。その他の配置では `PARTICLE_BROWSER` に実行ファイルのパスを設定する。

比較元の `index.html` と `facility-art.js` を同じフォルダに取り出し、先に基準版を計測する。次に基準版の出力JSONパスを環境変数 `PARTICLE_BASELINE` に設定し、作業版を同じマシンで計測する。

```powershell
node tools/measure-performance.mjs 'C:/path/to/baseline/index.html' | Set-Content -Encoding utf8 baseline.json
$env:PARTICLE_BASELINE = (Resolve-Path baseline.json).Path
node tools/measure-performance.mjs
```

## 2026-12-08 · 水面の描画バッチ

水面の密度場、輪郭を作る三角形、色、物理更新を共用したまま、十分離れた水たまりを別々のパスで描く。隣接する輪郭をまとめる余白を設け、輪郭線の重なりを維持した。表示FPSは実際のフレーム間隔で計算し、シミュレーションの差分時間だけ80 msで制限する。タブ復帰時は計測を初期化する。

初回と同じ環境・シナリオによる最終比較。3回の中央値。

| 指標（ms） | 基準版 `b60e3ed` | 作業版 |
| --- | ---: | ---: |
| 通常時のステップ p95 | 31.8 | 33.0 |
| 各試行の最長着弾ステップ | 76.7 | 53.4 |
| 着弾シナリオの再構築合計 | 136.6 | 66.5 |
| 複合負荷のステップ p95 | 170.4 | 45.9 |
| 複合負荷の炎・煙描画合計 | 787.8 | 163.4 |
| 複合負荷の水面描画合計 | 2151.4 | 308.0 |

- 水面描画は実行順を逆にした再計測でも基準版 2291.5 ms、作業版 313.5 ms。最終計測の各試行で最長着弾は基準版 294.3 / 74.0 / 76.7 ms、作業版 144.0 / 51.2 / 53.4 ms。作業版の別試行で初回着弾の最大 688.4 ms を観測しており、停止解消は未達成。
- 再構築・炎煙描画・水面描画の比較ゲート（基準版比85%・60%・50%以下）に全て合格。物理状態のフィンガープリントが全ケース一致。粒子1・2・3倍別に水面の不透明度を36領域で比較し、基準差が各領域で3%または2画素相当以内であることを確認した。
- 800 msのフレーム停止を含む区間で 2 FPS と表示されることを確認した。実機の通常FPS・高負荷FPS・音切れ・操作感は未観測。次は初回着弾の再構築・破断処理を細分計測し、長い同期処理を特定する。

## Motion and impact update (2026-12-12)

Single paired desktop samples using tests/profile.cjs, with the same settings above.
The original build was 744d06e. FPS and p95 are measured independently.

| Scenario | Original FPS | Updated FPS | Original p95 ms | Updated p95 ms | Gate |
|---|---:|---:|---:|---:|---|
| Idle | 60.0 | 60.0 | 16.8 | 16.7 | PASS |
| 800 ms contacts | 27.6 | 28.2 | 116.7 | 83.4 | FAIL |
| 400 ms contacts | 21.0 | 23.1 | 133.3 | 133.3 | FAIL |
| Fire | 53.8 | 55.8 | 33.3 | 16.8 | PASS |
| Water | 48.9 | 59.0 | 33.4 | 16.8 | PASS |
| Adventure | 57.4 | 57.6 | 16.8 | 16.8 | PASS |

All 6 and 12 queued contacts finished their four propagation steps. Runs vary with
host load and evolving debris. The longest 800 ms contact frame increased from
283.3 to 433.3 ms, including a 386 ms rebuild. Do not infer smooth demolition
from average FPS. The next target is splitting individual large connected
components while preserving rotated links and material counts.

## PERF-001a 回転した物体の再構築（2026-12-13）

比較元は `0ea6f5e`。Linux、Chromium 156、Playwright、CPU割当2コア相当。実機スマホでの測定は未実施。
`node tests/rotated.cjs` で粒子9,600個の物体を30度回転し、元の座標系で中央の接続を切断した。
全体・部分再構築を交互に実行し、準備4回を除いた20回を集計した。各回で2分割、材質、粒子数、角度、所有関係、部分損傷の維持を確認した。

| 試行 | 中央値 (ms) | p95 (ms) | 最長 (ms) |
| --- | ---: | ---: | ---: |
| 変更前 | 44.9 | 246.2 | 247.8 |
| 変更後 | 38.2 | 143.7 | 217.2 |

`tests/profile.cjs` による粒子密度2倍の5秒間の測定。下表は完走した試行。各試行で破片の移動と処理負荷が異なる。

| 条件 | 変更前 FPS / p95 ms / 最長 ms | 変更後 FPS / p95 ms / 最長 ms |
| --- | --- | --- |
| 待機 | 58.2 / 16.8 / 100.0 | 58.8 / 16.8 / 33.4 |
| 800 ms間隔 | 31.7 / 100.0 / 150.0 | 24.7 / 183.3 / 299.9 |
| 400 ms間隔 | 処理待ちの検査で中断 | 13.3 / 283.4 / 416.7 |

変更前の別試行では800 ms間隔で19.2 FPS、変更後にも処理待ちによる中断があった。
回転の固定条件では短縮したが、連続破壊の改善は確認できず、負荷時30 FPS・p95 34 ms以下は未達。
次は大きな連結成分の走査をフレーム間で分割し、更新途中の所有状態を他の物理処理に公開しないようにする。

## 計測条件と読み方（2026-12-14）

`npm run test:perf` は実行時の OS・Chromium 版・画面幅・各シーンの粒子密度を `test-results/final.json` に記録する。特定の条件を再測定する例は `SCENARIOS=adventure node tests/profile.cjs expedition`。基準未達時も測定結果を書き出し、終了コード1を返す。

- 各条件の `usage` は準備運転後から測定終了までの Chromium レンダラー主スレッドの CPU 時間（CDP の ThreadTime 差分）、経過時間に対する割合、前後の JS ヒープ使用量（バイト）。プロセス全体の CPU や GPU メモリは含まない。GC のタイミングがあるため、1回の増加だけでリークとは判定できない。
- 遠征を含む場合は FPS 計測後に新しく遠征を開き、左右キーを交互に計6回入力する。`inputLatency.samplesMs` は keydown の時刻から、指定方向への移動を反映した最初の draw 完了まで。モニター表示や端末の物理的な入力遅延は含まない。旧版比較や遠征を含まない試行では null。

## MAP-026 深部の配列退避（2026-12-15）

基準は #112 の `7b97332`。Linux上の Chromium Headless 143、幅390 CSS px。同じ採掘・往復ルートを基準→候補→候補→基準で比較した。各回1,578更新のうち深部付近315更新。表の2つの値は各版の独立した2回分。FPSや端末全体のメモリは測っていない。

| 同期処理 | 基準 (ms) | 深部退避版 (ms) |
| --- | ---: | ---: |
| 全ルートの描画込み処理 p95 | 3.6 / 3.9 | 3.7 / 3.4 |
| 全ルートのシミュレーション p95 | 1.1 / 1.0 | 0.9 / 0.8 |
| 深部付近の描画込み処理 p95 | 5.7 / 6.5 | 6.6 / 7.5 |
| 深部付近のシミュレーション p95 | 2.0 / 1.9 | 1.8 / 2.1 |
| 保存の中央値 | 23.1 / 28.6 | 12.2 / 20.7 |
| 全再構築の中央値 | 55.3 / 72.7 | 61.8 / 53.9 |
| 退避が起きる西行き境界の経過時間 | 40.0 / 32.4 | 52.0 / 75.7 |

上132行は従来の配列を維持。実操作試験では下層を掘った7セルを保持しながら、段丘下層の材質・所属配列を49,600→513バイトに縮めた。材質・所属の合計は基準4,067,200バイト、深部を展開中3,323,209バイト、遠方に退避中3,274,122バイト（この試験の地形状態）。全体の処理時間に悪化は見えなかったが、深部の描画込みp95は約1 ms、退避する西行き境界は12–43 ms増えた。実機や全シードでの、体感の改善を示す結果ではない。

390pxの別のタッチ試行では、遠方の計測対象配列（地形・損傷・作業領域・描画用）の合計が18,092,932→17,299,755バイト。保存データと地形のハッシュは6地点ですべて一致した。深部が手前にある間の再構築用所有配列コピーは3,253,760→2,658,560バイト。JSオブジェクト・GPUは含まない。

## MAP-026 未使用の探索領域を削除（2026-12-15）

基準は #113 の `84cdb9a`。実行経路から参照されない探索関数と、そのために全域で確保していた2本の `Int32Array` を削除した。4,960×164セルの遠征で配列バッファが6,507,520バイト減る。比較デモでも各デモの格子サイズに応じて確保量が減る。実際に使われる押し出し・衝突・破壊の処理、地形の退避範囲、保存形式には変更なし。全プロセスのRAM減少やFPS向上を意味しない。

Chromium Headless 143上の320/390pxタッチ試験で、開始直後の計測対象配列は17,287,404→10,779,884バイト。移動・ジャンプの座標、画面サイズ、保存地形のハッシュは同一。深部の掘削・建築・退避状態からの再訪も既存の実操作試験で比較した。

## MAP-026 砂礫の平原・上層の展開範囲（2026-12-15）

幅390pxのChromium Headless 143、基準 #114、候補は保存時の地形ラン列を並び順のまま合成する版。シード123では1,731セルの物理格子への書込みを接近まで保留し、離れた未編集区画から再び取り除いた。生成計画の計算と上層配列の確保自体は従来どおり。

- 新規開始の中央値2試行は基準379.3 / 409.1ms、候補384.2 / 393.3ms。遠方から再開では412.5 / 409.6ms→404.6 / 395.0ms。各試行7回。起動高速化は確認できない。
- 同じタッチ経路で景観・姿勢・地形・保存の結果は一致。1,254更新の同期処理p95は3.3→3.0ms、最初の接近にかかった区間の経過は30.6→28.4ms（各1試行）。FPSや実機の改善を示すものではない。
- 地形の計測対象配列は3,273,960バイトで同じ。メモリ削減ではない。

## MAP-026 砂礫の平原・破壊差分の退避

通常の射撃で生じた岩のくぼみ1セルと静止した石片1個、通常の加熱で生じたひびを、別々の実操作で退避・復元した。1試行の遠方退避で損傷用のライブバッファは8,192バイト減った。退避には差分の記録が残り、上層の材質・所属配列の容量は不変。総メモリ・描画・FPS・実機の改善を示す数値ではない。

石片が静止している同一セッションでは形状、所属・順序、角度と速度を保つ。旧v1保存は従来どおり形状を保存し、速度は保存しない。再読込で静止扱いにできない剛体や建築、範囲外の地形を支える箇所、構造が不安定な瓦礫、熱・流体が残る箇所は退避しない。全体再構築または該当剛体の再構築は先に復元する。

## Rust/WASM pilot (2026-12-19)

An opt-in browser kernel, not a production FPS optimization. The default remains
JavaScript; append `&physics=wasm` to the scene URL to enable the experiment.
No dependency downloads are needed at runtime. The checked-in, versioned JS
contains the compiled WASM so deployment/cache behavior remains atomic.
Rebuild with `rustup target add wasm32-unknown-unknown` and
`npm run build:wasm`, then `node tools/release-consistency.mjs --sync`.
The Rust source and loader template remain editable; do not hand-edit the
generated JS. `npm run test:wasm` runs exact equality and browser fallback
tests; add `--bench` to either test script for timing.

- Ordered rigid connectivity, preserving BFS ordering and original floating
  velocity calculation in JS, partial scars and material state. Safe fallback
  for unsupported bodies, startup, or unavailable WASM; threshold 128 cells.
- Exact integer radius scans used by advanceShock and localShockFracture;
  nearest-cell tie order, source order, strict circle boundary preserved.
- i7-8700, Node and desktop Chromium: 9,600-cell seam warm JS 3.39 ms to
  WASM 0.44 ms (Node); Chromium 3.0 to 0.4 ms warm, 5.7 to 3.4 ms cold.
  48,000-cell radius scan 0.603 to 0.322 ms (Node). Timing includes packing,
  copying and output reconstruction. Neither kernel is a WebGPU compute pass.
- PASS: exact ordered components and velocities, partial/dense/reversed/aliased
  links, dynamic scars, small/partial fallback, ordered radii, browser test,
  rotated rebuild, cascade, footing, release-consistency. Full suite not run.
- Actual repeated impacts/debris, 5 seconds each, 2x detail, desktop Chromium:
  single final paired probe JS 46.76/36.92 FPS, WASM 46.40/31.30 FPS;
  p95 50/50 ms versus 49.9/83.3 ms. WASM connectivity calls 22/14;
  radius calls 85/144. Different evolving debris/water/fire states; no causal
  FPS regression or gain established, stress gate failed both. Keep opt-in.
  Earlier threshold 1024 never ran in normal impact workloads. Mobile not
  tested. Reproduce with `SCENARIOS=impacts,debris` and
  `PW_PHYSICS=wasm` for candidate (omit PW_PHYSICS for baseline).
- Next: instrument actual rebuild and split/offload large-body topology.
  Do not migrate the whole solver just because these isolated kernels are fast.

## Dense-world Rust rebuild pilot (2026-12-19)

Use `&physics=rebuild` as a separate opt-in (not combined with `physics=wasm`).
Default JS is unchanged. Dense building scene only: no terrain banks or
adventure world; at most 1,000,000 grid cells, scoped targets require at least
4,096 cells. WASM performs ordered seed and component traversal, including
rotated rigid reference links and bond scars. Material/owner writes, fragment
creation and velocity calculations remain JS. Unsupported states fall back.

Real Chromium rebuild benchmark: 9,600-particle two-fragment fixture, 24
alternating iterations per case, first 4 discarded. Each value is the median
in ms, including packing/copying, traversal and JS fragment reconstruction.
Three independent runs on the same desktop as the previous pilot:

| Case | Run 1 JS/WASM | Run 2 JS/WASM | Run 3 JS/WASM | Median of run medians JS/WASM |
| --- | --- | --- | --- | --- |
| Aligned, full | 14.2/11.1 | 15.1/12.3 | 15.4/12.2 | 15.1/12.2 |
| Aligned, scoped | 10.7/10.7 | 11.5/11.2 | 11.6/11.1 | 11.5/11.1 |
| Rotated, full | 19.4/13.1 | 20.9/14.0 | 21.0/14.6 | 20.9/14.0 |
| Rotated, scoped | 15.2/12.7 | 15.4/13.3 | 17.6/15.4 | 15.4/13.3 |

The full rotated rebuild improved by 33%; scoped aligned is effectively flat.
Reproduce using `node tests/wasm-rebuild.cjs --bench`. Exact snapshot checks
cover order, particle/material/owner, reference positions, angles, velocities
and partial bond damage; synthetic traversal tests cover raster/link masks,
rotation aliases, reverse order, scars, negative owners and ground anchoring.

Game stress: alternating JS, rebuild, rebuild, JS, 2.2s warm-up and 5s
measurement per scene, desktop Chromium, resolution 2. FPS and frame p95:

| Probe | Impacts FPS / p95 ms | Debris FPS / p95 ms |
| --- | --- | --- |
| JS 1 | 49.84 / 33.4 | 39.80 / 50.1 |
| Rust 1 | 46.60 / 50.0 | 40.34 / 50.0 |
| Rust 2 | 46.25 / 50.0 | 29.70 / 66.6 |
| JS 2 | 47.96 / 49.9 | 36.04 / 66.6 |

Rebuild calls with WASM: 15/14 and 15/15. Total rebuild time/count (ms):
JS1 434.7/34 and 610.9/66; Rust1 471.4/30 and 482.2/59; Rust2
454.2/32 and 1217.1/56 (one 571.2ms outlier); JS2 526.4/33 and 618.7/65.
These are evolving scenes with unequal debris/water/fire states. No causal
game-level FPS gain established; stress gate failed overall, so stay opt-in.
Reproduce with `SCENARIOS=impacts,debris`, `PW_PHYSICS=rebuild` for candidate
and unset PW_PHYSICS for control. Mobile device not tested. Next, isolate the
remaining JS fracture/rebuild work and frame costs in a repeatable workload
before deciding whether moving further code to Rust is worthwhile.
