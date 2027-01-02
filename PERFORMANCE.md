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

## PERF-001 · elen 破壊と描画の計測（2026-12-19）

基準 `9d93f203ff04f63ad0cee42ded45a3455570cb9d`、候補 `73966e5c586baa04273a89745959c46a5a4c766c`。生データは [基準](benchmarks/elen/before.json) と [候補](benchmarks/elen/after.json)。以降の比較用テストの追加でゲーム本体の変更はない。

Linux x64、CPU 割当 2 コア相当、Node 24.22.3、環境にある Playwright 1.62.1 と Chromium 156.0.8078.79、headless、1280×800、DPR 1。オフィスは粒子 2 倍、遠征は従来の 1 倍。両版とも Canvas 経路。同じ `tests/profile.cjs` の各シーンを 2.2 秒準備し、5 秒測定。基準側は p99 集計のみ追加。粒子密度、破壊半径、4 段の伝播、発射間隔、物質の寿命、物理の時間予算は変えていない。実行時刻で瓦礫・水・着火の経過は変わる。各 1 試行で、**スマートフォン実機、実 GPU、長時間連続負荷の結果はない**。

### 画面更新と入力

表は基準 → 候補。p95、p99、最大は requestAnimationFrame 間隔の ms。長時間処理は主スレッドの PerformanceObserver が記録した 50 ms 以上の件数。通常は平均 55 FPS 以上かつ p95 18.5 ms 以下、負荷時は 30 FPS 以上かつ 34 ms 以下。炎と水は通常時の条件も満たした。

|条件|平均 FPS|p95|p99|最大|長時間処理|候補|
|---|---:|---:|---:|---:|---:|---|
| idle | 59.8 → 60.0 | 16.8 → 16.8 | 16.8 → 16.8 | 33.4 → 16.8 | 0 → 0 | 合格 |
| impacts | 44.4 → 46.0 | 50.0 → 50.0 | 100.0 → 83.4 | 100.1 → 116.7 | 13 → 7 | 未達 |
| debris | 39.7 → 40.6 | 66.7 → 50.0 | 100.0 → 66.7 | 100.1 → 99.9 | 19 → 7 | 未達 |
| fire | 58.4 → 58.4 | 16.8 → 16.8 | 33.4 → 33.3 | 99.9 → 100.0 | 0 → 0 | 合格 |
| water | 58.4 → 59.0 | 16.8 → 16.8 | 33.4 → 33.4 | 50.0 → 33.4 | 0 → 0 | 合格 |
| adventure | 50.4 → 56.4 | 33.4 → 16.8 | 83.2 → 50.0 | 216.7 → 100.1 | 7 → 3 | 合格 |

800 ms 間隔で 6 回、400 ms 間隔で 12 回の着弾を両版とも処理し、各終了時の未処理は 0。主スレッドで 50 ms 以上の停止が残る。800 ms 間隔の最長フレームも悪化した。**両負荷の p95 は未達で、npm run test:perf は終了コード 1**。単独の短い試行を性能保証に使わない。

遠征で左右交互のキー押下から移動を反映した draw 完了まで 6 回。中央値 13.5 → 19.3 ms、最大 22.9 → 43.6 ms と悪化。タッチから実画面までの遅延は未測定。

### CPU とメモリ

|条件|主スレッド CPU 合計 ms|draw 平均 ms|JS ヒープ開始/終了 MiB|sim 呼出回数|同期 rebuild 合計 ms|
|---|---:|---:|---:|---:|---:|
| idle | 795.2 → 781.3 | 1.3 → 1.3 | 18.6/17.2 → 21.1/17.4 | 300 → 300 | 0.0 → 0.0 |
| impacts | 3286.5 → 3272.3 | 5.9 → 6.1 | 24.1/89.1 → 38.8/43.1 | 252 → 256 | 447.7 → 241.6 |
| debris | 3656.8 → 3682.8 | 7.7 → 8.0 | 35.1/55.4 → 57.0/73.7 | 231 → 249 | 590.5 → 183.8 |
| fire | 1737.4 → 1717.8 | 1.7 → 1.9 | 67.1/99.9 → 33.8/57.0 | 302 → 302 | 28.8 → 4.8 |
| water | 1900.3 → 2127.2 | 2.6 → 2.9 | 109.2/45.8 → 32.5/52.4 | 302 → 302 | 33.5 → 24.7 |
| adventure | 2191.9 → 1927.5 | 2.2 → 2.7 | 51.5/33.2 → 22.6/29.3 | 290 → 293 | 654.4 → 184.6 |

CPU は CDP ThreadTime の差分、draw は JS 側の所要時間。Worker の CPU、GPU 時間、プロセス全体や GPU のメモリは含まない。GC の時点が異なり、メモリの一律削減は確認できない。同期 rebuild の外に移した処理があるため、この列だけでは総コストを比較できない。水の CPU 増加と描画時間の再検証も必要。

### 変更ごとの観測と制約

- 部分再構築で候補を 1 本に連結するコピーを廃止。全再構築では訪問済み判定を所有者の読み出しより先に行い、所有配列のスナップショットを省略。回転・拡大は元の剛体結合を使用。位置インデックスは同じ姿勢の衝撃・熱・破片間で再利用。接続が変わり得る物体の内部は到達性を確定するため全体を探索する。地形編集、保持中の物体などは保守的に全再構築する。中間版 `db7a57e` の遠征は再構築 266.8 ms、53.4 FPS、連続破壊は 36.8 FPS・p95 66.7 ms。
- `f2f82b6` でオフィスの着弾と熱から、対象中最大の格子整列した 8,192 セル以上の物体を単一 Worker に渡す。セル列・切断辺だけを TypedArray で転送。幅優先探索の方向と順序を固定。メイン側が所有する生の材質、所有者、結合、速度は転送しない。進行中の物理ステップを止め、結果を受けてから同じ順序で残りの処理へ進む。初期化時は破棄、エラーやタイムアウト時は同期再計算。中間試行は連続破壊 41.2 FPS・p95 50.0 ms。全再構築、回転体、衝突破砕や水の緩和計算は依然として同期。
- `5a855fd` で既存の地域境界・近傍判定に 32 列単位の占有ビットを使用。大きな剛体の質量・重心と下面の候補だけをキャッシュし、支持相手の有無は毎回確認。待機中の姿勢を移動や持ち上げで無効化する。連続破壊時の荷重収集は 33 回で 64.1 ms → 30 回で 44.9 ms。遠方の建築・掘削差分や熱・水による退避保留、接近・射撃時の復元、世界時計は従来どおり。全地域を生成・退避する MAP-026 は MAP-027 統合待ち。
- `5a6c076` の WebGL2 は地形の画素層、オフィスの回転する瓦礫・煙・炎・水面の塗りと粒子を合成。16 行ごとの変更範囲を転送。輪郭、微細な灰、遠征の細部と UI は Canvas に残す。地形の色計算と水面メッシュ生成も CPU 側。SwiftShader を強制した試行で待機 49.4 FPS・p95 33.4 ms、水 50.2 FPS・33.4 ms。同じ版の Canvas は 60.0・16.7 ms、58.4・16.8 ms。自動選択でソフトウェア WebGL や MSAA 非対応を避け、コンテキスト喪失時は Canvas に戻す。候補の画素テストで待機の平均絶対差 0、漏水・煙を含む場面で約 0.006（各成分 0～255）。静止時の転送 0 バイト、1 画素変更時 64 バイト。実 GPU での速度と全端末での画質は未確認。
- `a033c7f` で Worker 受信時に再開する版は連続破壊 37.1 FPS・p95 83.3 ms。そこで `73966e5` は 4,096 セル以上の子剛体の生成も分割し、兄弟の準備後にまとめて公開。約 3 ms ごとに制御を返す設計だが、1 区間の実測最大は 800/400 ms 間隔で 36.3/21.1 ms。GC や不可分なループがあり上限保証はない。

### Worker の費用

|間隔|依頼数|往復の転送バイト|準備 ms|Worker 探索 ms|往復経過 ms|子剛体の分割処理 ms|
|---|---:|---:|---:|---:|---:|---:|
|800 ms|14|2,661,752|29.1|39.5|274.7|185.8|
|400 ms|16|3,045,208|36.1|24.8|194.9|173.4|

往復は postMessage 直前から受信まで。探索とメイン側の描画・イベント待ちを含むため、CPU 時間との単純加算はできない。子剛体列はメイン側で実際に生成処理を実行した各区間の経過時間の和。

同じ本体の追加比較（`ca3ac77`、[同期](benchmarks/elen/sync.json) → [Worker](benchmarks/elen/parallel.json)）。順に各 1 試行。800 ms 間隔は 46.8 → 48.8 FPS、p95 はともに 50.0 ms、長時間処理 10 → 6 件。400 ms 間隔は 37.1 → 42.4 FPS、p95 66.6 → 50.0 ms、長時間処理 20 → 3 件。後者の sim 呼出回数は 226 → 260、主スレッド CPU は 3,552 → 3,798 ms。通信を含むフレームの改善は観測したが、総計算量の削減や全端末での優位性は確認できない。特に小さな部材にまで転送を広げる根拠はない。

### 地形の退避と再訪

`tests/perf-chunks.cjs` は既存の `frontier-stream-runtime.cjs` を計測付きで実行する。390×844、シード 1423022631、同じ採掘・建築・退避・再読込・再訪経路。地域または深部の常駐状態が切り替わった 7 回の sim 単体の最大は 56.8 → 45.5 ms。うち退避 2 回は 56.8/39.8 → 40.8/28.8 ms、復元 2 回は 25.3/45.8 → 41.2/45.5 ms。復元の初回は悪化し、停止解消は未達。描画込みのフレーム間隔はこの試験には含めていない。

### 再現と残課題

```sh
npm run test:perf
SCENARIOS=impacts,debris PW_SYNC_PHYSICS=1 node tests/profile.cjs sync
SCENARIOS=impacts,debris node tests/profile.cjs parallel
SCENARIOS=idle,water RENDERER=webgl node tests/profile.cjs gl
SCENARIOS=idle,water RENDERER=canvas node tests/profile.cjs canvas
node tests/perf-topology.cjs
node tests/perf-render.cjs
node tests/perf-chunks.cjs
```

- 基準の再測定には基準コミットの別ツリーで候補の `tests/profile.cjs` を使う。SOURCE_REV は HTML のみを差し替え、遠征を省くためこの比較には使わない。WebGL の強制試験は WebGL2 と MSAA が必要。実際の経路はレポートの state.renderer を確認する。
- 実際の着弾で同期版と Worker 版の粒子数・所有順、材質、疲労、結合、質量、角度、速度を照合。処理途中、初期化、Worker 起動不可・通信失敗、チャンクの穴、WebGL 喪失を検査。9,600 セルの回転分割は基準と候補で各 2 分割、材質・角度・部分損傷を維持。中央値 21.1 → 19.8 ms、p95 30.1 → 51.8 ms とばらつき、改善判定は保留。
- 回帰試験は `npm run test:keys`、`npm run test:playthrough`（seed 117 で勝利）、rotated、load-contact、cascade、footing、debris、movement-combat-collapse、terrain-save、map026-west-underlay-parity、frontier-touch（320/390 px）、touch-layout、replay-determinism、thermal-render、map026-upper-edited-topology、release-consistency などが通過。全件の npm test は統合前に別途必要。
- 次は回転体の参照格子・全地形再構築と大きな破片の最長処理、入力遅延を分けて追う。遠方地形の全区画への拡張は MAP-027 後に保存互換と再訪を検証する。PERF-002 は実機の連続破壊、発熱、音声、入力、GPU、メモリを含め未実施。
- PR #140 の統合前レビューで Worker 待機中の切断を追加検査。旧版では移動後の空セル（材質 0、所有者 0）に所有者 100 が復活した。切断時も変更世代を進め、古い結果を破棄して現状から再構築する。修正後は同じ空セルが 0 / 0 のままで、`tests/perf-topology.cjs` の全ケースが通過した。競合時の再構築は同期処理で、上記ベンチマークはこの修正前の値。
- PR #140 統合前の追試（Playwright 1.65.2 / Chromium 159）。遠征で通常攻撃後にも部分再構築を適用した版は、`tests/field-loop.cjs` の seed 117 で西側の建築区画に障害物が残った。基準 `9d93f20` と同じく、戦闘で接続が変化した場合は全体の走査順で再構築する。熱だけの変更とオフィス着弾の部分更新は維持。修正後は同じ試験で西側の床設置、帰還、再読込まで通過。上表の遠征と入力値は部分更新を試した中間版の記録で、統合版の性能を示さない。
- `tests/touch-stick.cjs` は基準でも CDP が移動を受理してから実際の pointermove が届くまでの間に状態を読んで失敗した。実際のタッチ移動を受信したことを確認してから元の全アサーションを実行し、320/390 px と横画面で通過。追撃試験も基準と候補で最初に失敗し、候補の再実行で全ケースが通過した。実時間入力のばらつきに注意。

## PERF-001 遠征の武器を振ったときの停止（2026-12-20）

公開版 `f291a67` ではガンブレードが床や物体を横切るたびに全体を再構築した。敵に命中しなくても、1 回の攻撃で複数の更新にまたがって起きる。オフィスの Worker とは別の同期経路。

- 通常の再構築後に固定地形が支持されていることを利用する。攻撃時は移動可能な物体のセルと、切れた結合の両端・地形編集の近傍から見つけた浮遊成分の最小セル番号を再利用する Int32Array に集める。昇順で従来の探索に渡し、瓦礫の採番、衝突順、回転、疲労と建築判定を維持する。無関係な剛体には傷を再適用しない。
- 支持探索が 16,384 セルを超えたとき、地形の一括復元後や物体を保持した状態などでは従来の全域処理に戻す。探索中に所有者は書き換えない。全域分の作業配列の初期化と移動物体の処理は残る。
- 軌跡の根元と破片の色を再利用。攻撃中に物理更新が 10 ms を超えた場合は描画を挟み、残り時間を最大 5 ステップ分まで繰り越す。武器の軌道の分割数、物理刻み、粒子密度は変更していない。

### 初期武器 1 回の実時間計測

Linux x64、2 コア相当、Playwright 1.62.1、headless Chromium 156、1280×800、Canvas。新しいページで seed 117 を設定し、1.4 秒準備後に F を 1 回入力して 2 秒間計測。各版で同じブラウザ内のページを開き直して 3 回測定。下表のスラッシュ区切りは試行順。再構築と音声は各試行の関数内累計、長時間処理は PerformanceObserver が観測した 50 ms 以上の件数。

| 指標 | 公開版 | 修正版 |
|---|---:|---:|
| 平均 FPS | 12.8 / 30.5 / 38.5 | 35.7 / 41.5 / 43.6 |
| p95 ms | 400.0 / 100.0 / 100.1 | 83.4 / 66.7 / 49.9 |
| p99 ms | 483.3 / 383.3 / 416.6 | 150.0 / 100.1 / 166.7 |
| 最大 ms | 483.3 / 383.3 / 416.6 | 150.0 / 100.1 / 166.7 |
| 長時間処理 | 7 / 4 / 4 | 10 / 5 / 3 |
| 再構築回数 | 14 / 11 / 11 | 11 / 12 / 12 |
| 再構築 ms | 1123.4 / 759.7 / 489.3 | 86.1 / 72.5 / 90.4 |
| 音声開始 ms | 91.3 / 2.5 / 4.0 | 114.0 / 1.9 / 3.3 |

全試行で攻撃は 26 ステップ。実時間で接触する瓦礫や回数は変動する。最長フレームの中央値は 416.6 → 150.0 ms。長時間処理の件数は改善せず、初回の音声開始や描画の負荷も残る。通常時・高負荷時の p95 目標はこの試験では未達。スマートフォン実機・実 GPU は未測定。

`node tests/perf-swing.cjs --live` で実時間を測定。比較元では同じ試験ファイルを比較元の tests ディレクトリから標準入力で実行できる。`node tests/perf-swing.cjs` は物理予算の時計を固定し、元の全域探索と候補を絞った探索を同一入力で比較する。11 回の再構築で候補は 813,440 セル中最大 7,879 セル。物体順と所有者、材質、運動、結合の検査と保存用地形の照合を行う。

追加の 3 試行でも、修正版は毎回 26 ステップで攻撃を完了した（最長 133.4 / 100.0 / 83.3 ms）。先の比較表とは別の再試行。固定時計での試験は Chromium 156 と 159 で、削除した支持面からの分離、実際の地形復元後の全域処理も確認。Playwright 1.65.2 / Chromium 159 で perf-swing、field-loop、movement-combat-collapse、chain-sword、burst-arm-chain、replay-determinism、terrain-save、map026-west-underlay-parity、map026-upper-edited-topology、perf-topology、perf-render、keyboard、playthrough を実行し全 13 件通過。共有ファイルの統合前には全件試験が必要。

## 2026-12-26 · チャンク切替の保存検証による停止（#165）

報告「チャンク生成でfps0になる」に対し、`d31cef4` の生成世界 seed 456、390×844 CSS px、Linux headless Chromium 143、CDP CPU 4倍スロットル（スマホ実機ではない）で右端から実キー入力で移動・落下。`tools/perf-chunk-stall.cjs` はネイティブ rAF 間隔、チャンク読込・記録・保存・描画を個別に計測する。各試行は約9.5秒、2回の読込・2回の保存、終了位置は全試行 (1316,108)。同じ入力でも実時間更新数・ホスト負荷が変わるため全体FPSの合格判定に用いない。

| 比較 | 保存1回の平均時間（3試行） | 最長rAF間隔（3試行） | rAF p95（3試行） |
|---|---|---|---|
| 変更前 | 632.3 / 541.6 / 730.9 ms | 866.6 / 1083.3 / 1333.3 ms | 50 / 50 / 50 ms |
| 修正版 | 8.5 / 8.9 / 14.6 ms | 233.3 / 250.0 / 383.3 ms | 49.9 / 50 / 66.7 ms |

`writeSave` が直前のバックアップを検証するために毎回 `readSave` → `generateProcgenWorld` を実行していた。seedから導出したチェックポイント照合用の独立した敵・キャッシュ定義だけを最大4 seed分保持。地形計画そのもの、保存項目、検証条件、物質量、物理・描画は変更しない。seed跨ぎ、キャッシュ退避、返却された計画・保存オブジェクトへの変更、不正な敵IDを `tests/chunk-save-validation.cjs` で確認。列ごとの地形高さを再利用する試作は全体負荷の改善が明確でなく撤回した。

最大停止はこの試験の中央値で1083→250msになったが、残るチャンク読込・レンダリングの停止、p95目標、長期間の巨大セーブ、スマホ実機のFPS・メモリは未解決。上表はテスト用CPU制限付きPCでの比較であり実機改善を保証しない。
固定セーブ3 seed×5回（Node.js、スロットルなし）の検証結果JSONを全15件照合し、SHA-256 `5acfe59b411e79e6276acd4eaa66ec48280cd6c5ab21811da384d32502e99f0b` で一致。待ち時間平均76.96→0.50ms（p95 248.80→4.79ms）。

### 追加検証：落下粒子とチャンク生成の負荷が重なる場合

ユーザーの指摘を受け、同じseed 456の外部縦坑 x=1307、y=96から、実際の重力で y>=430 まで落下。石のルーズ粒子1,600個と、木の剛体584セル（実際の `rebuild` で1剛体）を配置。20～24回の連続切替をネイティブrAFで計測。測定は `tools/perf-chunk-descent.cjs`。実際の終了位置・tickは壁時計のポーリングにより異なるので、同一物理ステップの比較は下の固定試験で別途実施した。

| 条件 | 公開版の平均FPS | 最終試作の平均FPS | p95 フレーム時間（公開版→最終試作） | 最長フレーム（公開版→最終試作） |
|---|---|---|---|---|
| PC/Linux Chromium 143, 390×844、CPU制限なし | 6.8 / 6.2 | 56.8 / 56.8 | 316.6 / 416.7 → 16.8 / 16.8 ms | 383.2 / 433.3 → 66.6 / 66.7 ms |
| 同環境・CPU4倍制限、別試行 | 1.1 / 1.0 | 28.2 / 13.1 / 14.4 | 1833.3 / 1999.9 → 66.6 / 150.0 / 133.3 ms | 1899.9 / 2016.6 → 200.0 / 433.3 / 350.0 ms |

CPU制限なしの保存処理平均131.7/153.6→2.2/4.0ms、地形読込平均4.0/4.9→2.1/3.3ms、差分記録平均4.8/5.1→0.5/0.6ms、描画平均5.8/4.9→1.5/2.1ms。4倍制限の公開版1試行は20秒の到達待ちを超えた。端末・ホスト負荷でばらつきが大きく、4倍制限は高負荷の合格条件未達。スマートフォン実機またはGPUの測定ではない。

採用候補：保存検証キャッシュ、座標軸と矩形単位の地形生成、変更セルの疎な追跡と昇順記録（大量更新時には従来の完全走査へ戻る）、ストリーミング専用の行順CPU描画。粒子密度・材質・物理ルール・保存形式は削減していない。`tests/chunk-raster-fill.cjs` で3,037,000セル一致、`tests/chunk-window-parity.cjs` で11窓の粒子・所有・疲労・地形・差分・結合・生態サイトSHA一致、成長する変更セル配列と完全走査との一致を確認。`tests/chunk-draw-parity.cjs` の固定5地点では元の地形バッファ・CanvasのRGBAハッシュが全一致、25描画中央値5.5→2.5ms。新規配列は窓内の203,360フラグと初期4,096整数リスト、最大窓サイズに制限。

別フレームに切替を分離する試作は、落下中の物理更新と同じフレームに集中することを避けられるが、実際の最大停止/P95改善が一貫せず撤回。既存の剛体→ルーズ粒子変換と物理更新順は改変していない。残件は初回剛体処理、CPU制限時の長時間フレーム、長期セーブのサイズ、実機確認。ユーザー指定によりローカルのみ、PR/公開なし。

### 液体の退避フラグに含まれていた巨大な参照（自然洞窟試験で発見）

`ecoRestore` の `(... && (s || ...))` が真偽値ではなく常駐チャンクオブジェクト `s` を16滴それぞれの `active` に格納。切替直後の直接保存により、自然洞窟seed456の深部で保存JSONが156,889,418文字となりQuotaExceededError。真偽値へ修正、旧小型保存に残ったオブジェクトフラグも読込時に真偽値へ修復。`tests/chunk-fluid-save.cjs` は実際のストリーム再配置直後に16滴を同じ数・材質で保存し、2,502文字、警告なしを確認。粒子を減らさず、シリアライズする不正な参照のみ除去。

### 自然洞窟の切替コスト（別生成規則のためFPS比較ではない）

seed456、Linux Chromium 143、実ゲームの同一座標列へ32回ずつ `streamRecord` / `streamLoad` / `commitProfileSnapshot` を固定呼出。保存スロットを分離した4試行。CPU制限なし旧生成の中央値1.4–2.3ms / p95 5.4–11.7ms、新自然生成の中央値3.5–4.1ms / p95 7.0–8.3ms、警告・例外なし。地形自体を変更したため同じ物理負荷・実際の表示FPSではなく、生成規則2の再配置処理だけの確認。実機での落下・破壊時FPSは未測定。


### 2026-12-26 local — finer natural cave planning

Keep the resident stream size, original material/cell density and physics. The 248×115 main cave search grid now has a secondary 82×58 grid; region-varying density determines pocket candidates and optional cross-links. Local per-call parent cache and conservative path/pocket bounds avoid rerasterizing irrelevant geometry. Raw terrain-only benchmark on Linux/Node, seed 456, 160 fixed 155×132 rectangles across ±x/depth, alternating earlier local generator and candidate: warmed median 0.711→0.755 ms, p95 1.028→1.136 ms (single paired warmed pass, not whole-game FPS). Air ratio changes 48.6%→56.4% because the map topology changes, not because particle resolution or rules were reduced. A real mobile measurement remains required. No remote publication.


### 2026-12-26 local — surface contact and hard-stop melee

Original actual gunblade strike against a 36×52 stone wall: 373 direct contact cells, 340 buried, 351 occluded (old sweep footprint). The surface-only candidate: 12 direct contact cells, zero buried/occluded. Contact-constrained candidate: 1 direct cell, zero buried. Changes intentionally change strike behavior, not just performance: a surviving solid stops the attack rather than counting every covered interior cell. The sparse/full rebuild parity test now uses three actual separate F presses to preserve the repeated-contact gate, rather than requiring one swing to continue through retained matter; identical topology and save results, two regroups with max one seed in the targeted run. This is not a whole-game FPS result. Real phones remain untested.
現行候補は拘束停止・最大3回の再接触待機と、戦闘時の露出段差を避ける姿勢補正を備える。前段階の全npm testは合格したが通しプレイが敗北したため、段差補正と接触直前の敵判定まで修正し、関連11試験と通しプレイを再実行して合格。改修後の端末実測はまだない。

追加のLinux Chromium PC native rAF初回攻撃サンプル3回（同じ開始操作、表面限定版→接触停止版）：平均FPS 57.1/55.6/51.6→57.1/59.0/53.3、p95 16.8/33.3/33.4→16.8/16.8/33.4ms、最大 50.0/50.1/100.1→66.7/33.4/116.7ms。攻撃が26tick・3〜5接触から12tick・1接触で止まるため負荷そのものが異なり、同一物理結果での高速化を示す値ではない。重い端末の長時間停止やスマホ実機FPSは未検証。

**CBT-020 振り抜き試作（2026-12-26 ローカル）**：柔らかい接触面を有限の結合仕事で開く。追加の動く破片再構築は1 tick最大2件・各128セル以下・有限延期、静止地形は既存の再構築へまとめる。薄い軟質壁・硬質壁・厚い軟質壁の実入力比較、直接操作の粒子数と所有権の検証を追加。計測テストは固定フレームのinstrumentationであり、端末のFPSや全面高速化の根拠ではない。PCの診断でも長いフレームがあり、重負荷およびスマホ実機を引き続き検証する。

### 2026-12-26 local — geological material variety and city baseline

Natural generation v3 preserves the v2 solid/air cave geometry and original v1/v2 data. Across seven seeds and six regions (1,990,116 solid cells), actual stone share is 91.49% → 73.75%; soil 9.18%, sand 11.29%, iron 5.05%, ice 0.73%. 2,890,440 shared cells match at window boundaries. Shallow 0–32 cells are 83.18% soil/sand, while at depth 300–600 these are 0.61%; below 600 there are only competent stone and iron seams. The existing stone/iron IDs are proxies for consolidated rock/ore rather than added geological chemistry. Original home structural columns, carves, and pipe footprints keep their existing materials; new versions change only unstructured ground.
PC headless Chromium, simulated cave traversal (seed 42 254 steps and seed 456 415 steps), same paths and solid counts, no spontaneous loose particles at 20-step samples, edits to actual non-stone cells retained on reload. Sim-only p95 v2→v3: 3.5→3.8ms and 2.7→2.9ms; maxima 33.4→24.6ms and 28.3→42.0ms. One instrumented run, drawing excluded; not gameplay FPS or phone evidence. Natural v3/urban v4 generation versions preserve existing save baselines. Full performance overhaul and smartphone verification remain open.
Urban generation v4: eight seeds, 78 planned parcels in the test extent, 54 complete building cutaways checked for connected structure, 8,171 supported road columns, 1,865 unpaved unsupported/cave columns, 139,500 protected cave-mouth cells, 2,728,000 coincident cells unchanged across raster origins. District plan occupancy sampling is bounded and cached (32 districts); surface roads are cut/filled to actual bearing terrain rather than floating over caves. In a Linux Node.js PC-only 24-seed raster benchmark (1,240×164, same seed and extent, natural fill+landscape vs city fill+landscape), median/p95 respectively: v3 natural 3.47/6.54ms, v4 city cold 10.23/19.14ms, city warmed 4.85/10.11ms. This adds cold planning cost, not an FPS gain. The actual city entry and stair/roof traversal, real keyboard attack on a generated support wall, rebase and reload preservation also pass. Real mobile FPS, longer city traversal and repeated destruction remain to be measured.

### 2026-12-26 local — human-scale buildings and rooted vegetation

The character's 16-cell height corresponds to approximately 1.7m. Residential/office/workshop floor heights are 28/32/36 cells, stairs are 2-cell rise and 3-cell tread, entry recess 20 cells high and 10 wide, desks and benches are 7/9 cells. The rear facade/window/door decoration remains non-collidable; actual stair treads, beams, desks, legs, floors and rails are real particles. Tested 804 treads with standing clearance, 50 supported building cutaways and furniture positions; real movement through upper floors and roof and a normal attack on a wall retained its damage on reload.
New v3/v4 exterior plants are distinct mature trees, shrubs and grass. Sampled 1,096 plants (148 trees, 208 shrubs, 740 grass), 190,765 wood/leaf cells connected to actual ground; tree height 44–110 cells, 21 larger trees; 8,716,960 shared boundary cells match with old gen2 hashes unchanged. City omits whole plants conflicting with building/road envelopes (26 retained, 56 excluded trees in nine seeds; 60,412 crown cells checked), preventing orphaned crowns or severed roots. Actual game seed456 held 1,192 cells fixed with zero loose grains after 180 idle simulation steps and rebuild. One ordinary strike separated 1,049 cells into a moving rigid body; 404 shifted, and damage survived reload. PC instrumented sim only p95 idle 1.8ms, strike 13.5ms (maximum 45.5ms); v3 fill+landscape p95 6.60ms versus old v2 2.80ms. Not frame timing or actual mobile data; destruction and dense grove performance still need real-device measurement. Existing natural v2/v3 traversal endpoints remain equal; one v3 route takes six extra sim ticks with intentional vegetation. New plants add real solids rather than reducing density.
Integrated retest (same candidate, single PC run): v2/v3 raster p95 5.93/10.40ms; idle sim p95/max 0.8/4.4ms, strike p95/max 21.4/56.2ms, with 1,049 detached cells and continued damage persistence. This confirms a >50ms strike processing sample under instrumentation; optimization remains open and no smartphone FPS claim is made.

### 2026-12-26 local — city structural collapse and rear cutaway

Generation 4 only: actual structural cells above each parcel/terrace ground datum are no longer treated as fixed terrain anchors. The existing bond/component solver finds support through the footing instead; no global new simulation step. The backdrop draws only runs whose current floor and ceiling support samples retain their exact fixed original material; the plan's intact distant silhouettes are removed. Saved exterior sparse deltas provide the same support check for cells outside the resident window. Across eight seeds, 50 intact building cutaways and 5,300 anchor-classified columns matched. Removing five actual slab columns eliminated only adjacent floor/ceiling backdrop strips; the third floor and neighboring house remained. In a controlled test, cutting the supporting base and excavating a 13-cell trench detached 177 former fixed beam cells; 35 sim ticks moved the body group mean world Y 48.83→62.49 (13.66 cells downward). The backing window pixel changed to the sky pixel and all unsupported background runs stayed absent after rebase/reload. Ordinary input and saved wall damage separately passed the city runtime gate. Backdrop-only PC headless Chromium timing (80 calls, 264 visible columns): median/p95 0.10/0.60ms in integrated run (separate run 0.2/2.7ms), 1,466 bounded fixed support lookups per call. No full raster scan or claim of actual mobile/gameplay FPS. Actual rear panels are rendering of the cutaway, not independent simulated rear-wall mass.

### 2026-12-26 local — gradual city collapse dust reveal

A render-only world-coordinate transition observes actual fixed-support runs in consecutive visible frames. Local losses retain the previous backing briefly; major loss takes approximately 12–16 sim ticks to billow upward and switches only under dense dust at about 18 ticks. Adjacent same-collapse dust volumes combine for rendering and dissipate over a bounded lifetime; at most 32 events/clouds, with deterministic visual hash and no game RNG, physical writes, collision delay or serialized flags. First view/re-entry/reload uses current supports without replaying old dust. Verified exact local/intermediate/settled actual canvas pixels, adjacent unaffected panel, full detached body motion and stored edits, resident/revisited support lookup, city geometry and entry/runtime, and release consistency. PC headless 264-column backdrop-only p95 0.3–0.5ms; peak collapse drawBackdropDust p95 1.2ms (80 calls, 4 events merged into one cloud). Not FPS or phone proof.

### 2026-12-26 local — actual city foundation impact dust (replaces artificial cloud)

The previous full-building synthetic dust curtain was rejected on visual review and removed. Existing `collapseDust` particles now receive a city-only emitter on actual downward terrain contact of released rubble (speed >=1.4, body >=12 cells). It uses the strongest actual downward terrain contact even when angular contact overwrites the general collision record. Powder is emitted at real friable bearing material and neighboring actual fixed support contacts, with deterministic lateral impulse, collision-constrained gas movement and wind, drag, size growth and finite age. The original building-demo emitter and step branch are unchanged. At most 64 puffs per qualifying collision, 240 total, with an eight-tick per-body refractory interval. No material mass is created/deleted by this cosmetic powder. Detached backdrop strips retain a stable body-object token, actual mass-center and interpolated rotation; they fade at real impact/rest, not an arbitrary synthetic cloud timer. A split during the same impact uses the actual recorded impact pose for at most seven ticks before fading completely. Exact local tests: no particles at initial or immediately after base cut, first actual emission 18 sim ticks after cut, all origins at world Y114 below base Y102, maximum 80 live puffs and one sample spread 50.30 cells horizontally; all expired by the end of the observation; saved reload does not replay dust. The physical backdrop test separately verifies 177 detached beam cells, actual fall (~14.46 world cells in one run), local window pixels and stable neighbors/reload. PC backdrop-only p95 0.4ms (1,466 fixed reads per 264-column viewport), not real gameplay FPS. Mobile/FPS remain unmeasured.

### 2026-12-26 local — event-driven progressive rear-panel damage

City v4 rear cutaways now cache each visible building floor/entry's structural column runs and a sparse reverse lookup from resident support cells to their affected columns. Existing material/owner writes invalidate these columns; existing material fatigue only invalidates when its .25/.55 visual band changes. Initial view/rebase or bulk replacement resets/rebuilds the relevant cache once. Normal frames render cached segments without checking structural cells. Actual fatigue draws shallow/deeper cracks, loss of one of three support particles while two remain creates a local notch, and support loss opens only the corresponding panel; actual detached fragments and landing dust retain the prior physics. No new physics state, full-world support scan, or save flags. Test: 1,398 dependencies for the visible fixture; 1,466 fixed-support checks per old 264-column draw → 0 per unchanged draw; one fatigue boundary updates two columns/11 checks and within-band updates 0. Partial support, full local gap, detachment, adjacent intact house and rebase/reload support masks match the direct solver; actual 177 detached former fixed cells and ground impact dust remain. PC Chromium backdrop-only p95 baseline 0.4ms → 0.2ms (80 calls); two alternating instrumented 70-tick calls per condition: baseline idle sim+draw p95 11.6/3.1ms vs candidate 4.1/6.7ms; baseline collapse p95 134.7/60.2ms vs candidate 63.4/47.9ms. During collapse candidate support probes averaged approximately 110/tick, compared with 1,466 per baseline draw in the static fixture. Host timing variability and existing time-budget scheduler produced different final group counts (4/5); these are not exact physical-state paired FPS measurements, do not establish full-game speedup, and are not smartphone evidence. The local crack/no-change/readback/collision tests are deterministic; real mobile FPS remains unmeasured.

Initial full-gate run encountered the existing timing-sensitive `debris-yield` wall-gravel assertion. Isolated alternating runs on exact pre-cache base and candidate reproduced failure on base 2/2 and passed on candidate 2/2 (no test changes); full gate rerun required. City runtime, city entry, release cache consistency, backlash/dust and local cache tests passed separately.

Full gate retry on the same implementation: `npm test`, `npm run test:keys`, and `npm run test:playthrough` all exited 0; 68 PASS lines, actor-input playthrough win HP52. The exact user-facing city preview uses controlled local damage edits followed by actual solver/collision. No smartphone hardware tested.

### 2026-12-26 local — irregular, edge-origin rear-wall fractures

The initial event-cache visualization cut a full-height rectangular strip when either the floor or ceiling support in that column vanished. User visual feedback rejected that shape. Cache now retains the independent upper/lower support edge state (same physical support probes), builds a deterministic pixel contour on dirty updates only, and retains a noncolliding wall remnant on the opposite actual supported edge. Partial loss creates a shallow irregular notch; one-side loss tapers outward from the missing slab with 0–3 neighbouring shoulder columns; losing both edges removes that column entirely and chips immediate supported side edges. Shapes are anchored to world coordinates. The original strict structural support runs remain identical to the direct solver; no collision, material, mass, save schema or actual physics changes. Moving rear panels copy their existing torn mask at real body detachment; no intact rectangular replacement. Test fixture: for five lost adjacent slab columns, upper and lower opposing contours have varying 11–16-cell notch depths; remaining opposite edges are visible, untouched third floor and neighbour are identical, dual-edge void contains no static backing, torn shapes survive rebase, detached mask retains its prior tear, actual dust is only from physical landing. Ordinary game input/stair/attack/entry/restore and warm cache release tests also pass. PC Chromium alternating two tests on exact previous event-cache version and candidate, 80 backdrop-only steady frames each: both p95 0.2ms in both runs, zero support probes; other isolated host samples ranged p95 0.4–1.5ms. Fatigue crossing still updates 2 columns/11 reads. Not whole-game FPS or phone hardware evidence.

### 2026-12-26 local — native fictional city service cascades

Each procedural city building gets independent game service nodes (power, purifier, water supply, stylized gas/energy). The cases and intervening colored links are ordinary material cells, not a real utility-engineering simulation. A missing/detached original game device cell invalidates just its node, power/purifier dependency changes display/status, and existing sparse game particle effects handle bounded sparks, finite water discharge, ordinary fuel fire, heat, smoke, vapor and cooling. A severed game link uses the actual local material/owner state; idle uses zero service-support probes. Resource counters are optional validated ecology records; no replay/refill after rebase/reload, no changes to legacy generation 1–3. Only visual indication (not a full purification simulator); water contacts the existing cooling model. Two exact native scenario runs passed: ordinary KeyF game input caused actual building damage and service failures; controlled tests verified a severed power link deprives its same-building purifier/water supply while the other building stays on, native fire spreads and consumes material (smoke up to 180), finite existing water drops 24, three vapor effects and fire quenched, record/rebase/reload and invalid stock rejected. An actual normal-input recording had 24 water drops, 17 burning game cells, 246 smoke particles, six vapor effects, and unaffected neighbouring building. Device layout geometry, backdrop and dust regressions, city streaming, vegetation, movement, release and legacy generation checks passed. PC Chromium 100 sim+draw idle frames, alternating two baseline/candidate runs (seed456 same starting view, candidate adds real device cells): baseline p95 7.1/2.2ms vs candidate 2.9/3.7ms; candidate max31.7/44.4ms, zero support probes throughout, 12 resident nodes. Variable host and extra material prevent general FPS or speedup claims; actual smartphone hardware remains untested. This branch still has the rejected inferred city backdrop; native rear physical layer and shared support are separate proof branches, not integrated here. The previous irregular backdrop local full gate passed 68 PASS, actor-input win HP36. No remote publication.

Full utility candidate standard gate passed: `npm test`, `npm run test:keys`, `npm run test:playthrough`, 68 PASS lines with successful actor-input playthrough.

### 2026-12-26 final local direction — omit near-city decorative backing

User directed omission of close building backgrounds for now; distant scenery is acceptable if distinct from the physical play plane. The former inferred cutaway/window/tear/attachment renderer, cache, per-cell invalidation and artificial lamp backing are removed from this candidate. Only the actual gameplay foreground and existing sky/horizon remain, and existing distant/non-city ambience is not changed. Actual column/ground anchor checks, material geometry, vegetation, devices and native destruction/leak/fire/cooling/impact powder remain. `city-backdrop` now asserts the original physical anchor classifications for 53 buildings, no artificial renderer/cache, an actual empty bay showing sky (104,138,152), unchanged absence after native slab damage, real services and rebase/reload. Controlled actual landing and city service cascade tests retained. The alternate real rear-plane/shared-support/performance experiments remain separate local commits; not enabled or part of this candidate. User explicitly deferred near backing; no claims of full rear-plane or phone FPS.

No-near-background final local gate: city geometry, stream/vegetation/runtime/entry/version, service cascade, actual impact dust, warm-cache release, standard npm test/keys/playthrough all exited 0 (68 PASS lines, actual actor-input victory).

### 2026-12-26 local — actual ground material colour in the city

The old expedition floor tint (`y>=112` in resident coordinates) hid the actual materials of streamed city terrain under grey. Generation 4 now uses its real material palette in the dense and fallback renderer paths. No physical cell/terrain/placement change and no change to old worlds. Actual visible samples in test: soil [115,81,51], sand [216,179,107], stone [107,117,122] (minor per-cell shading), while original 5-case chunk draw parity and release checks pass. This also removes the abrupt legacy grey tint when city coordinates rebase. Not a performance/FPS claim.

### 2026-12-26 local — independent movable city furniture

Generation 4 foreground now has seeded, human-scale desks, barrels, crates and chairs past the stair/entry clearance zones. The deterministic material descriptors spawn as actual native rigid bodies with independent positive owners, no foundations or floor bonds. Existing contact impulses, friction, rolling, damage, bond fracture, heat and combustion remain authoritative. A bounded companion save registry records surviving body fragments (world-coordinate cells, reference geometry, pose, motion, fatigue/heat/fire and native bond scars) alongside ordinary stream edits; absent bodies leave a tombstone so they cannot respawn. Window-edge fragments park until fully resident; immutable record bounds are cached so parked cells are not scanned on every rebase. Existing generation 1–3 slots remain unchanged. The optional generation-4 registry rejects invalid or duplicate cells/IDs, unrealistic pose parameters, invalid links and cross-generation injection.

Tests: 139 connected furniture descriptors across eight seeds, no structural overlap, actual supporting slab and exact 2.728M overlapping raster checks; eight native resident props in seed456, actual normal player movement pushed the 66-cell barrel by 3.78 cells and rotated it 0.398 rad in one 45-tick run (another 4.50 cells / 0.316 rad), with all cells conserved. Ordinary KeyF caused native fatigue. Native controlled cut of another barrel yielded 19+26 rigid fragment cells (66 original minus 21 cut), all remaining cells conserved, neighboring fixed floor unchanged. Far rebase, partial window parking, moved/damaged/fragmented rigid pose and identity, reload and invalid save records passed. Existing city entry, stair/roof/home routes, vegetation, service cascade, actual impact dust, backdrop omission, chunk validation/window/fluid and release tests passed. PC Chromium full out-and-back city rebase includes terrain and actors, five warm/cold samples 68.1/47.7/31.3/30.1/30.3ms (another run 104.9/48.6/37.5/34.8/24.4ms); not a paired pre/post FPS claim. Long-world save growth and smartphone hardware performance unmeasured. Foreground only; close decorative backing remains absent.

### 2026-12-26 local — temperate urban strata and combined verification

Generation 4 now selects a separate urban soil/bedrock model: coherent weathered cover, buried tapering sediment lenses limited to lowland basins, continuous deeper rock and iron ore; ordinary shallow ice is excluded. The cave mask, legacy generation 1–3, discrete resources, and structural grading remain unchanged. Across nine seeds and three windows, 3,415,500 cells retain gen3 cave occupancy and exact overlapping generation; gen3 ice remains (32,326 cells), urban sand appears in 2,500 columns across eight seeds. Actual city soil, stone and sand palette checks passed. PC raw raster medians 6.65 ms (natural) and 4.98 ms (urban), p95 11.06 and 9.88 ms; not gameplay FPS or a phone measurement.

The combined furniture/strata integration exposed host-clock variance in the existing collapse-dust fixture: the original 12-cell excavation could land below the native 1.4 impact-speed threshold, or emit into a blocked recess. Use the deterministic scheduler clock and a 20-cell controlled excavation to test a real impact above threshold, rather than changing runtime dust or weakening assertions. Furniture uses existing native physics; seed456 ordinary player push moved the 66-cell barrel 4.50 cells, rotated .316 rad; native cut conserved 45 surviving cells in two fragments and preserved the fixed floor. Close decorative background is still absent.

### 2026-12-26 local — real room partitions and fixed human-scale city weapons

Generation 4 now uses smaller fixed weapon cell geometry, independent of entering a room: gunblade length 24→14, boost hammer 23→17, chain blade 23→17. The user explicitly preferred the original motion, so the trial alternate compact stroke and room-specific chain spread were removed. Original intended body motion/idle/attack paths are unchanged, native links and collision share actual size; no pass-through-wall behavior. A/B actual controls against a game scout in the generated city: open street all three completed/hit; gunblade authored duration 24 ticks, hammer 7; chain five links, first link 3→2.16 cells and native gap cap 5.4→3.888. In a cramped actual ground room, small gunblade advanced 7/24 vs 5/24, but missed this fixture while original hit; hammer 2/7 vs 1/7, both hit; smaller chain started (old could not) and reached 22/29 before obstruction, no hit. Visible accepted weapon overlap with solid was zero. This is a handling/scale change, not a promise every original large motion fits a confined room; old natural worlds retain their existing size and poses.

City frames now have genuine room walls and timber panels, actual street porch/entry, reinforced beams and roof, rather than nonphysical backing. New geometry 71 buildings, 50 supported porch frames, 25 actual closed rooms, 804 staircase clearances, 139 furniture descriptors, exact 2.728M overlapping cells. Native ordinary movement blocked by 120 actual wood cells; controlled material removal permitted passage, persisted across rebase/reload. Ordinary gameplay wall and service damage independently exercised. A qualifying seed0 ground impact produced native dust; the older seed456 controlled collapse fell below the existing 12-cell contact-body criterion after structural changes, so the fixture now uses real seed0 falling debris instead of changing thresholds. No near decorative backing. Smartphone FPS not measured.

### 2026-12-27 local — wall-only terrain trial

User feedback: the two-dimensional building arrangement reads as obstructive walls rather than a useful building. A reversible, separate generation-5 `?scene=adventure&terrain=walls` mode replaces building shells with native, grounded free-standing walls and no building-only furniture/services, while retaining supported street grading and the urban geology/cave generator. Experimental walls are 9-cell low stone obstacles, 15-cell timber panels and 18-cell masonry walls separated by open ground. Old generation-4 city and natural save slots retain their original generators and bytes. Original motion and city weapon physical scaling remain unchanged. The existing topology, movement, damage and persistence code drives all wall interactions.

Targeted geometry: 65 wall descriptors across eight seeds; 528,000 exact overlapping cells; genuine road bearing, clear areas between walls, no building raster above the street. Actual UI selected the independent trial; ordinary ArrowRight stopped at the low wall and jump passed it; normal F attack on the timber panel changed all 90 cells and removed 28 in that run, wall damage persisted after reload and the original city's saved bytes remained identical. Images are captures of the existing game renderer, not illustrations. No main merge or deployment. Smartphone hardware performance not measured.

### 2026-12-27 local — breach-to-progress wall terrain

User requested thicker/higher walls that must be destroyed to advance, then cancelled an experimental darkness/visibility change. Separate generation-6 `?scene=adventure&terrain=breach` retains the original camera, brightness, resident dimensions, motion and native damage/rigid solver. Wooden barriers now measure 14×80 cells and masonry 18×82 (player height 16). The entire barrier is resident in the existing 164-cell stream window during a ground-level attack. Recessed timber joints and stacked material sections are genuine cells with real bond paths; they allow upper matter to detach and fragment under existing physics instead of an invisible health gate or increased attack power. The open intervals and prior city/natural/small-wall versions remain unchanged.

Eight seeds: 65 walls, 880,000 overlapping absolute-world cells exact; intact walls have native grounded footings and no building shells. Seed456 ordinary walking blocked, normal double jump at intervals 5/10/15/20/25/30 ticks could not pass. Six ordinary F attacks released a native 789-cell body; the full wall footprint changed from 953 occupied cells to 117 remaining. The character walked to the other side at x1588, y86, grounded, HP88. Entire wall array and position match on reload; both earlier city and small-wall save bytes unchanged. Seed42 continuous physical progression in the AI-isolated fixture: first timber wall eight ordinary F swings, then masonry wall three native charged F swings; ordinary walking reached the far side alive, HP100, no player repositioning. Earlier very tall and unfragmented rubble variants were rejected because of clipped residency or stalled progression. Targeted old wall, city entry, terrain generation/version, city geometry and release fingerprint regressions passed. Browser mobile viewport verified; actual smartphone performance unmeasured. No remote writes.

### 2026-12-27 · v2.0.2 自動生成時の停止

粒子数・居住窓のサイズ・既存地形の生成規則・物理更新順・保存形式は維持。生成を予測して immutable な次の常駐窓だけを Web Worker に任せる。1つの進行中ジョブと1つの完成バッファを上限にし、間に合わない場合、Worker非対応、ホーム区画と重なる場合、新生成世代の未対応時は同じ同期パス。保存は従来通り同期的に記録し、readSave が同じJSON・同じstream差分を2回解析/検証する処理を1回にする。実際の全画面/実機の測定ではない。

固定34窓の作成・記録・保存・描画（Linux headless Chromium、同じ seed・座標列・各窓近傍に最大400実粒子を変更。先行生成の待ちを測定区間の外に置く準備済みケース、全体FPSではない）：

| 種類 | 同期時 p95 / 最大ms | 準備済み p95 / 最大ms |
|---|---:|---:|
| 厚壁 | 64.5 / 93.0 | 25.9 / 27.8 |
| 自然 | 49.0 / 72.0 | 37.3 / 43.5 |
| 都市 | 66.6 / 116.9 | 35.8 / 58.0 |

別途同じ有効保存（184～261KB、各30回、交互実行）のNode検証平均は厚壁9.82→4.07ms、自然9.87→4.90ms、都市9.30→4.78ms。正規化した結果はdeep equal、異常セルの拒否も同一。tests/stream-save-reuse.cjs、tests/chunk-save-validation.cjs。

ネイティブrAF・実重力で厚壁生成領域の空中 x5000,y-350 から y>=-40 まで落下、石ルーズ1600粒子・木剛体600セルを全試行で配置。CPU制限なし一試行の最大間隔100→66.6ms、p95 16.8ms同じ、平均54.3→57.1FPS。PCのCPU4倍スロットル別試行（実機スマホではない）最大333.3/250.0/300.1→166.6/183.4/133.3ms、p95 183.3/116.7/150.1→83.2/150.0/66.7ms、50ms以上18/18/21→7/10/7件、平均9.8/16.5/10.1→34.7/28.9/41.2FPS。終了位置やホスト負荷のばらつきがありp95は1試行悪化、スマホ目標未達・全面改修完了の根拠ではない。実ルートの最長停止は低下、先読みヒット13/12/13件、非同期ジョブが間に合わない時は同期fallback。

tests/stream-prefetch.cjs で6生成モードの203,360セル、地面行、サイト記述の完全一致とWorker非対応fallbackを確認。旧生成のテストを引き続き実施。

Gen7の深い水域追加後の負荷（\`tools/perf-biome-lake.cjs\`、seed42、実液体384滴の水域・周辺を含む最大400滴、PC/Linux Chromium 390×844、4秒ネイティブrAF）。CPU制限なし平均約54FPS/p95 16.8ms/最大250ms（3件≥50ms）。CPU4倍ストレス試験は一時5FPS、長時間フレーム残存、液体の実体化・再配置・初回高負荷が混在し定常のスマホ実測ではない。既存の密度・物理演算を変えず、新生成世代は独立した試作選択とする。深水域や低速端末の処理最適化は未完。

同じ液体の位置で密度計算と圧力補正が連続するため、128滴以上では前者の順序・距離・方向をTypedArrayへ保持し、後者で再利用。上限16,384ペアで超過時は従来の全ペア走査へ戻る。全液体粒子・近傍・サブステップ・材質を保持。tests/water-pair-reuse.cjs で64/384/512滴、極端な密集も含め全液体の座標/速度/全状態JSON完全一致。PC同条件の短い交互試験中央値、384滴の非圧縮2.0→1.3ms、512滴1.7→1.4ms（密集384滴は同じ1.7ms）。ネイティブ湖の全体FPSは有意な改善をまだ確認できず、スマホ実機未検証。従来の液体保存・材質反応・生成水域再読込の回帰テスト合格。

Gen7地質の再調整：5seed × 4位置 × 90セル深度窓の地下石率はY110 38→33%、Y180 79→47%、Y300 92→40%、Y440 92→41%、Y600/800 92→39%、Y1000 92→48%。空洞/固体マスク781.2万セル一致、境界177.8万セル一致。自然岩と鉱脈はレンガ/人工鉄と別のキャッシュテクスチャ。地質fillのみのPC交互40試行中央値8.01→14.53ms、p95 11.78→18.91ms、最大12.33→21.73ms。新地層の計算費用は増えるため、先読みと実機評価が重要。

Gen7植生強化（湿潤洞窟）：苔地面接触42,654セル、根付きツタ2,110本、従来6,304/338。広域の空洞/固体マスクを一度作成し、基材の地層データだけ必要位置で評価する。PC Node、5seed×6窓（1240×164）、旧新を交互に各30試行した landscapeNatural の中央値15.55→12.95ms、p95 26.27→26.02ms、最大46.94→37.40ms。旧新の地形・植生の差を含む処理単体であり全体FPSと実機性能は未計測。密度を削らず植生を増やした。

Gen7地下水域・多様植生追加：水域13→42（地下25）、溶岩14、地面接触苔53,824・ツタ2,664。共通占有マスク、候補水域の不変結果256件上限LRU、深度run長再利用、候補だけdetail nodeを列挙する最適化で増加を緩和。PC Node、3seed×20近接窓（同順序、1240×164、旧新交互）landscapeNatural中央値12.67→17.32ms、p95 27.20→44.80ms、最大58.42→73.96ms。別30窓の分散試験はホスト負荷差大、中央値33.66→65.08ms、p95 85.35→101.33ms。追加内容の同期fallback負荷増は残る。Worker先読み範囲・既存gen1〜6は変更なし。スマホの実測・全面最適化の合格を主張しない。

追加植物の色はgen7のみ。203,360セルの再生成可能なUint8Arrayを使用し、WorkerのTransferableに含めて同期パスと一致。旧生成世代は追加配列なし。物理粒子や保存データの別管理を導入しない。

背景寄りの植生判定：gen7既存203,360Bの色ラスタの上位ビットを使用し新規バッファなし。キャラ移動・接地・ジャンプ・敵の移動からは原位置の固定植生を除外。武器・熱・流体・物理は実素材を維持し、基礎土壌を置換した根は接地を保持。PC実ゲームの歩行・ジャンプ・攻撃、保存再読込および旧モード回帰を確認。スマホ実測未確認。


## MAP-035 大湖・火山環境（2026-12-27）

新規水域は供給口から降らせず、実際の水底と水平な水位から同じ流体粒子を初期配置する。以前訪れた水域は既存の残量までしか追加せず、流出・枯渇した湖の再生成は行わない。gen7の地形は保持。独立gen8（terrain=lakes）では5seedの15大湖/7小池、実際の水面幅116〜128セル、1451〜1679滴。seed42 x=-1107は初表示1575滴・幅126.5セル、通常物理演算120回後も1575滴・幅124.6セル。16溶岩域の火山岩・鉱脈・乾燥地熱を実素材と物理熱で表現。seed777 x4171の溶岩317滴の初期配置、1062火山岩セル、直近植生0、45岩セルの実伝熱。612560境界セル・色一致、gen7の2436942境界セル・旧地質/植生件数一致、v2.0.3本体との32850000セル・色完全一致、先読み7モード203360セルの完全一致。

gen8の未攪乱の大湖だけ静止状態として全滴を保持（海面描画もtick依存で再作成しない）；完全な常駐・未編集の盆地に限定し、物理接触、熱、他の液体、地形変化で全粒子を既存の流体処理に戻す。休眠状態はセーブに保存し、目覚めた湖の再休眠・補水をしない。初期静止は意図的な静水近似で、休眠中の従来ソルバーとの状態一致は主張しない。1575滴の湖底7×7セル破壊で74滴の床下流出、全量維持、保存と再読込み後も動的。溶岩は休眠しない。

能動流体の近傍処理は物理式・順序・サブステップを変えず、粘性/密度計算のみ専用化。旧実装と新実装の10条件×4ステップ（64〜1800滴、混合、密集overflow、実湖）全状態JSON完全一致。PC Chromiumの1453滴実湖の短い交互比較中央値15.0→9.4ms（p95 27.5→20.4ms）。別のネイティブrAF 390×844 PC計測4秒で静止湖約58.7FPS/p95 16.7ms、覚醒後約39.8FPS/p95 50ms、CPU4倍ストレス静止約21FPS・覚醒約2FPS（ホスト競合あり）。スマホ実機未検証、高負荷p95目標未達。大湖の性能は独立試作として留保し、粒子削減・ステップ削減は行わない。

参考資料を見て修正した火山版：5seedの9か所の火口で、両側の火口縁が溶岩面より34〜60セル高く、溶岩湖幅78〜95セル、暗色固化溶岩流の範囲299〜316セル。火口377100境界セル・色一致、淡水大湖15/小池7保持、旧gen7地形不変。実際の火口（seed42 x=-867）は初期598滴、73冷却皮膜列・高温の裂け目2列、54通常液体ステップ後598滴、307岩セルの伝熱、実表面からガス4粒、皮膜状態のセーブ復元。皮膜は露出・相対速度・再沈下に基づく簡易状態で、皮膜の粘性補正はgen8溶岩のみ。Nodeの同じ27窓の地形生成PC中央値28.41→35.81ms、p95 56.29→98.82ms（火口追加前のgen8との比較、ホスト競合あり）。Worker先読み適用、スマホ実機未検証。

## MAP-036 資料に基づく自然環境と物質反応（2026-12-27）

新規gen9独立スロットは6気候帯（森林、針葉樹林、草原、湿地、乾燥地、寒冷地）。5seed×32,000列で帯の連続幅中央値356〜572セル、595,200列/層境界一致。森林の実樹木68本（40〜88セル）、実根2918セル・腐葉土3858セル、308770セル色/材質境界一致。湖岸の礫→泥→腐葉土と根付き植物（seed42大湖は1575滴の領域をすべて確保）、実湿地浅水域17か所/5seed×20,000幅の試料。カルストの実体石灰岩23497セル・87形成物/1439セル、中央24セルの通路維持、730760セル境界一致。統合gen9は544000境界セル・色完全一致。旧gen7/8の地形とセーブを保持する。新素材7種を実物理パラメータ・保存に接続、10反応の実ゲームソルバーテスト、石灰岩への実Fキー攻撃で336→331セル、泥/腐葉土/酸化途中の保存復元、旧gen8保存バイト不変。現象ラボ実験を追加。実寒冷湖seed456 x=-11848：859滴→798滴＋氷59セル＋吸水泥2セル、全量保存、深部水維持。

PC Nodeの同じ18窓交互測定、初期gen9同期(raster+landscape)中央値235.72ms/p95 701.35ms→列判定と道路情報のキャッシュ、必要領域の固定ネイティブ岩石タイル再利用により最終中央値123.80ms/p95 283.83ms（同一最終試行のgen8中央値78.32ms/p95 203.97ms、他処理負荷も影響）。8モードのWorker先読みと同期の203360セル/地面行/色/サイト一致。生成内容の増加に伴う同期fallback負荷は残るため、新gen9は独立試作。スマホ実機FPS・高負荷目標・全面パフォーマンス改修は未達/未検証。物質量やゲーム仕様の削減はしない。


## MAP-037 物理植生の破断・多様性（2026-12-27）

同一の実生成蔦 seed42/nature：攻撃後90tickの固体重なり19→0、粉化した葉11→0、脱落の最大1→6セル。木葉量維持、2回のF攻撃と実KeyDで10セル脱出、390×844 Chromiumで実タッチ攻撃+方向同時操作・10セル移動、チャンク再訪と保存後6セルのタグ・位置・材質一致。汎用落下塊の結合・運動の保存は既存と同じ制限がある。人工木壁の固体判定、既存熱反応は保持。

gen10では温帯林の単独試験60,293→64,970木葉セル、湿地群落117→212、実湖1,575滴維持。12広域窓で旧gen9材質・色・サイト195万セル同一、gen10の境界598,400セル一致。9モードWorkerの全203,360セル比較。PC Node 12窓の同期生成初回中央値104.4→132.9ms/p95 241.8→380.1ms（増量に伴う未解決の同期停止）。同条件ウォーム24窓の中央値43.8→45.4ms/p95 82.2→60.6ms、最大82.8→101.2ms。Worker先読みで同期生成を避けるが、端末実測なし。スマホの実機FPSや破壊連続負荷60FPS目標は未達・未測定であり、改善済みとしない。


## PHY-015 実破片の保存と連続操作（2026-12-27）

同一のゲームfixture、非反応の土・石・砂・木・鉄：狭い粒子移動、疲労破片、固定支持圧壊で失うセル1/2/1→全0。実F3回と移動後の全域材質別セル数完全一致、砂堆積160セルで36セル歩行。石/木の固体破片・既存弱線/落下破断試験、木壁→石壁（7・6打撃）連続突破、素材依存の反発・振り切り、実植生の保持を検証。局所押し出し予約は最大128元セル・距離7・有限の仕事、表面剥離候補は最大8起点・最大8セル程度。PC回帰のみ、スマホ実機のFPS未測定。

連続移動攻撃の読込境界で描画変化1→14、active 1→16tick、実移動4→39セル、実スイープ0→114角度、390×844 Chromiumの同時タッチ試験合格。初期全8武器UI、既存装備・レベル、ラボ回帰、保存再読込を検証。

既存の扉瓦礫テストは総面積8セル以下の代理条件から、実際の既存乗り越え高さ9セル以下、実残留瓦礫、通路を55ステップ・停止0で通過という条件に変更（面積が大きい低い連結片も残すため）。弱線・落下分裂・壁の大きな破片・砂礫条件は維持。固定乱数による回帰PASS。PC headlessの既存軽負荷live攻撃プローブ3試行は旧59/57.5/56 FPS、候補59/60/58.5 FPS、p95旧16.8/16.8/33.2ms、候補全16.8ms。ただし各12step/1hitの短い試行で高負荷やスマホ性能を証明しない。


## MAP-038 深度・微細地層・実液体池（2026-12-27）

深度35–80 / 80–180 / 180–340 / 340–650で土砂泥礫の比率が24.7%→5.8%→0.11%→0%、深層には石灰岩・鉄脈・硬岩が分布。緑葉は深部に出現せず、暗部菌類が生育可能な条件のみ追加。微細地層の同一660,000セル比較で約3,714セルの実素材変更（0.56%）、1〜3セル程度の筋・材質境界+25%、空洞形状と水サイト不変。微細オフ/オンPC生成単独中央値173.5→184.9ms（+6.6%）、生成後フレームの改善主張なし。

3seed×広域に酸35・油22・溶岩14、合計41,650実液体配置点、2,007,525境界セル一致、既存大淡水湖維持。新最大241セル火口の実初期液体1,079、24tick後および再primeでも同量。PC headless水＋熱p95は個別試作で溶岩21.2ms、酸20.7ms、油20.7ms。並行実行条件差があり完全な前後FPS比較ではない。9地形Worker各203,360セル一致・fallback、旧生成世代の回帰合格。スマホ実機と高負荷連続破壊の性能目標は未測定・未達。画面より大きい深い溶岩湖は負荷改善課題。

mega gen11：seed42で幅458・深さ45セル、初期10,995滴、実シミュレーション後と保存復元も10,995滴。PC Chromium同一状態の描画3視点中央値旧41.4/34.8/36.2→30.6/19.1/23.7ms、RGBA差は最大1/255、49/46/54チャネルだけ。別の全活動負荷試行は合計p95 147.5ms・最大325.4ms（物理p95 84ms、熱58.3ms、描画41.8ms、相互に重なる処理時間）。休眠候補の画面外18タイル中0が静止のため強制停止は採用しない。巨大版は標準wildと分離、高負荷30FPS条件は未達、スマホ実機未測定。通常wild最大241セル、今回の3種液体p95は20.5/14.8/15.8ms（PC、物理＋熱のみ）。megaの1,866,150境界セル一致、10モードWorker一致。気体は実ラボ浮沈・壁遮蔽・熱・反応・72上限・寿命と自然火山2種を確認、60ステップ2.1ms（PC、この処理単体）。

## MAP-039 通常ゲームプレイへの統合

旧巨大湖は通常gen11の探索世界へ統合し、通常の開始地点を使う。現時点で巨大湖の高負荷30FPS条件、スマホ実機は未達・未測定。既存の世代3/10の回帰fixtureは明示的に旧世代のURLを指定する。新規試験は本編メニューの実クリックからgen11の稼働、巨大湖10995粒、旧保存保持・最新保存再読込を検証する。

巨大液体の追加最適化：Fluid pair / density SoA scratch、同順序の接触mask、異材質接触のみの候補化、描画scratch再利用。低負荷PC同一ページ交互比較10,995粒の28tick全JSON一致、物理中央値32.0→30.1ms/p95 35.1→34.7ms、混合風43.1→33.3ms、圧縮overflow4200粒169.1→121.2ms、異材質3813接触順・幾何一致、化学処理中央値8.0→1.6ms。高負荷別試行は物理中央値49.1→42.1ms、p95 65.5→61.9ms。5視点RGBA完全一致。計測はPCであり、全フレーム30FPS・スマホ実機目標は未達/未測定。粒子数/更新順/ステップ/物理結果維持。

### MAP-040 世代12候補（PCのみ）
標準開始地点の画面内葉セル0→824。5シードの開始画面480–1514葉セル、地面埋まりなし。124実液体池（大型溶岩21）と3,506,100セルの狭窓/広窓材質・植生一致。標準シード大型溶岩4624粒実充填、PC固定30ステップsim+draw中央値17.4ms、p95 39.4ms、最大63.6ms。高負荷目標p95 34msは未達、スマホ実機未測定。粒子数・物理更新を削減していない。

### MAP-041 地下湖・植生（gen13、PC検証）
- 地下湖の候補は絶対座標で決定し、生成済み候補を有限キャッシュ、未計算の候補は共有の地形マスクで判定する。プレイヤー近傍に出現するまでは従来の流体登録を使う。新粒子数に合わせて物理の解像度や更新回数を落とすことはしない。
- PC Node、1240×164の15窓の地形生成（5シード×3深度、初回/再生成）ではgen12より追加の生成負荷がある。既存の非同期prefetchをgen13に対応させ、生成済み窓を再利用する。スマートフォン実機FPS・チャンク停止は未測定。
- 標準地下溶岩湖は2501粒。PC Chromium固定sim+draw（35回、通常本編の岸に配置した試験）中央値26.9ms/p95 88.0ms/最大100.7msの試行があり、既定の高負荷p95 34ms目標には未達。これは実FPSやiPhone実測ではない。

### MAP-042 地下の負荷退行・実水しぶき・繁茂洞窟
- gen13で未接触の水辺でも水域全体を動かしていた。実水粒子と移動するプレイヤー/敵の接触範囲を確認してから全湖を起動する。地形改変・熱・風・他液体の既存起動条件を保持。着水時は既存の最大32滴に実運動を与え、滴を増やさない。
- ネイティブ地形および等方シルエットを有限キャッシュ（各スレッド約2.27MB上限）。候補の局所除外と同じシルエットを再利用。固定gen13の21窓と比較し、地形・色・全サイト記述同一。45窓の比較では同一条件PC中央値は冷242.4→190.3ms、再生成136.9→59.8ms、横移動150.6→77.4ms。CPU競合のある試行で冷p95は改善せず。
- 中規模の流体も既存の高速な接触経路を使用。ペア順序・倍精度・ステップ数維持。圧力補正の連続配列と液面再構成の連続バッファを再利用。1707/2501粒、風・圧縮の全滴JSON一致。元の液面形状とサブピクセル縁の最大3/255チャンネル差のみ。
- 固定PC sim+draw、同じgen13座標・粒数。対策前後2回の水岸中央値49.8/59.9→31.4/25.4ms、溶岩岸19.5/19.6→13.1/13.7ms（乾いた水岸の休眠改善前、CPU競合あり）。スマホ実機FPSや全面性能目標は未確認。
- 世代14の湿潤洞窟の植生は実粒子のまま増加。旧世代13は `terrain=gameplay-v3` で維持。
- MAP-042追補：湿潤地下の床を実腐葉土（素材14）の層へ変換し、緑の苔と褐色の下層を静的色で表現。既存固体だけを置換し衝突形状・湖・鉱物を保護。5シードで葉51,583、根付き床7,081、腐葉土43,271（緑30,269）セル。直前の未公開gen14候補から追加した場合の同条件PC 15窓生成中央値は初回96.3→78.8ms、再生成34.5→35.9ms、最大57.5→82.9ms（再生成）。毎フレーム処理増加なし、実機は未測定。

### PHY-042 プレイヤーと倒壊瓦礫の接触
- 実本編で144セル石塊の落下を再現。旧版は純粋なプレイヤー接触を固定壁衝突として扱い124+5+5+5+5セルに分裂。修正後は144セル連結保持、質量・速度に応じてプレイヤーに運動と被弾を渡す。壁/床の実衝突は従来の破壊波を使う。
- チャンク再配置の旧デルタは剛体を全て独立粒子に戻していた。完全に新旧範囲に収まる生きた瓦礫は既存デルタの材質一致を確認して所有権・剛体姿勢・速度・回転・結合損傷・温度を復元する。通常フレームに追加全域走査なし。範囲外に切れる物体やアプリ再起動時の従来保存形式は変更しない。PCの定量的な高負荷FPS・実機は未測定。
- 旧壁地形（gen6）で歩行到達点が瓦礫上に変わる回帰を検出したため、変更は現行本編（gen14以降）の動的瓦礫に限定。旧壁の6撃突破・地面への到達・セーブ復元・スマホ寸法の回帰試験と、本編の接触・再配置試験を再実行し合格。

### MAP-043 本編 gen15: 深い液体・地下の地質と探索場所
- 同一5シードで既存地下湖87箇所を維持、76箇所を深掘り。実液体点186,952→271,673（選定全池の総ストック+45%）。水深最大62、溶岩49、酸57セル、標準開始地点から3種への7×16セル空間連結。標準本編の水位から実底は淡水36・溶岩47・酸52セル、初期粒数1,916/4,145/2,669、全量一致。旧地形の水位・岸を維持し中央深部の追加量を制限。地表の浅い湿地は維持する。
- 5シード31箇所の自然湧水。既存岩盤の開口から12tickごと1滴、240–384滴の有限水源、在住液体8,192滴以上では新規放出を保留する。標準泉の326→323、実液体の落下約14セル、再読込・残量保存を検証。旧世代では動作変更なし。
- 赤鉄鉱/銅鉱石/石炭/含金石英のID19–22を固体として追加。岩相・深度・鉱脈が連続、掘削/疲労・熱演算/保存実体。石炭は既存灰へ燃焼。5シード、243,600セル境界一致、通常探索で4素材の打撃と保存復元確認。純地形生成は新鉱物場で増加し、別の最適化案は実測改善なしのため不採用。
- 新規鍾乳石・石筍は実石灰岩の根元に限り、中心24セルの通路と液体池を保護。5シード86→312本、1,932→7,139実セル、1,074,395セル窓一致、標準本編画面の新規石灰岩181セル。PC resident 純karst中央値6.12→12.00ms（15試行）、毎フレーム処理でなく生成時の追加。
- 旧gen14本編は `terrain=gameplay-v4` の別セーブ領域に維持。gen15 workerと同期生成の実ランタイム一致試験を含む。深掘りにより負荷は増加する候補。PC実sim+drawの小標本（同時試験のCPU競合あり）は水/溶岩/酸で約88/109/61ms中央値の試行があり、目標未達。スマホ実機FPSは未測定。
- 廃坑と遺跡: 4シードの対象地下範囲で廃坑10・遺跡8、物理掘削6,067セル、木797・鉄370・石灰岩329セル。2,380,800セルの窓一致、湖底と液体空間への非侵入。通常本編4地点で7×16セルの主体が通れる182位置（占有0）、支持床206列、セーブ有効。小型の残存坑道/部分遺構と大型の支保梁・枕木・レール・石積み終端を生成。現実の坑道・岩窟遺構を参考にしたゲーム用の簡略構造。
- MAP-043追補（液体テクスチャ）：gen15のみ128×256の不透明な材質別顔料タイルを一度生成・キャッシュし、既存粒子密度輪郭のfillStyleに使用。水は青緑の深度と柔らかな波紋、酸は黄緑の濁り、油は暗い光沢、溶岩は実冷却skin分類を残して赤熱の濃淡。溶岩の色別Path2Dで切替を最大6回に集約。4種の通常本編実池（1,916/4,145/2,669/590粒）、dense/sparse全8比較で輪郭アルファ全ピクセル差0、外部漏れ・固体への追加被覆0、粒子と地形完全一致、旧gen14ピクセル完全一致、色数92–128。PC描画中央値（12反復、同時実行負荷あり）は水4.8→6.5ms、溶岩10.1→12.3ms、酸5.2→4.5ms、油1.1→1.0ms。強制sparseの大溶岩は16.6→22.8ms（最初の候補32.3msをバッチ化で削減）。スマホ実機未検証。

- 統合ゲートで旧classicの瓦礫通過試験が実行の負荷によって2回停止。一方同一SHAの単独・先行全試験では合格。既存の固定tick/RNG物理試験で壁時計に依存して剛体更新順が変わるのを避けるため、該当試験だけ単調な固定計測時計（0.1ms/呼出）を使用。現行mainと候補の3回の出力は完全一致。物理実装・判定・アサーション・実時間性能試験は変更なし。

### CBT-019 羊角の鉄棍（高解像度キャラ）
- 専用96pxキャラクターの小型透明描画面を使い、本編の物理解像度は変更しない。描画準備前または非対応環境のフォールバックをプレイヤー足元座標へ修正し、実Chromiumで左右両方向の描画・装備・44tickの攻撃モーション・元の武器への復元を検証。スマホ実機・描画性能未測定。

### CBT-023 羊角の走行・足元影
- 同じ通常本編seed42の実操作72tickで前回試作（6歩/秒）と今回（3.33歩/秒）の位置・接地が全tick一致。通常44tickの走行ポーズ切替17→10。移動速度・物理は保持し、羊角のみ足元の固定楕円影を非表示。壁・停止・切り返し・低速・ダッシュ・Chromiumタッチ・跳躍・攻撃・旧武器の影を確認。スマホ実機・性能計測は未実施。

### CBT-024 通常本編の初期装備
- 新規の通常本編に羊角の鉄棍を選択する。既存の武器選択と所持装備、旧保存の暗黙のガンブレード、現象ラボ・旧地形の装備は変更しない。Chromium 390×844の初回、再読込、旧セーブのインポート、全9種の装備変更を検証。スマホ実機未検証。

## VIS-401：地形2倍描画とカメラ
- seed 42、PC Chromiumの静止draw 60回：1倍中央値3.4ms/p95 5.8ms、2倍4.0ms/p95 6.7ms（初期試作、カメラ変更前）。5セルスクロールで内部の重複28,188セルのRGBA一致。キャッシュ再描画、素材境界、4倍/2倍/1倍の移動履歴を検証。PC描画単体の短い計測であり、スマホ実機・高負荷の実測ではない。

## MAP-044：池底・倒壊・瓦礫・羊角
- gen16：6シード142湖、湿潤17,453列すべて天然固体16セル以上、335,200セルの継ぎ目一致。旧gen15は12セル未満7,968列。薄床候補を除外したため池数175→142、液体点466,423→355,360（人為的充填・描画粒子削減ではない）。標準/seed42から水・酸・溶岩への7×16通路、巨大溶岩13,177粒維持。通常ゲームの水4322、溶岩4131、酸2249粒全量・湧水・着水しぶき・流体保存・鉱石・廃坑/遺跡173通路占有0。PC高負荷固定試行中央値 水119.7ms、溶岩48.9ms、酸21.5ms（高負荷目標未達、実機スマホ未測定）。
- 392セル石の狭い支えで最大塊392→148、下端11セル沈下。20セル落下で最大塊367→142、幅14→34。7条件全材質・粒子数/所有維持、広い支持・木と鉄の材質差。400セル固体粉状瓦礫は不透明・接地した堆積時のみ衝突、武器で59セル移動、400保存。砂/植物/空中粉塵非衝突。羊角可視最大15.27→18.97セル（+24.2%）、20セル先HP100→87/チャージ82、25セル空振り、硬壁遮蔽維持。

- 統合ゲートで旧壁マップの突破回帰を検出したため、増強した粉状固体判定・自重破壊・不透明化はgen16以降の通常探索に限定。旧壁突破2試験、新設3試験、残りのテスト列すべてローカル合格。

## PERF-005：未接触・沈静後の水域の休止（gen16、PC検証）
- 原因：深い水域は「全体が読み込み窓に入ること」が休止条件で、上から近づくと一部が窓外のまま満水になり、以後ずっと未接触でも全滴を計算していた。既定seedの範囲内の深い水域13か所のうち10か所で再現。また一度触れた水域は休止へ戻らなかった。
- 変更：窓外の保存差分に編集がない未接触の水域は、窓をまたいでも休止を維持。触れた水域は、全域が窓内・未編集・熱/風/主体の接触なし・水位安定・残留微動のみの状態が240tick続いた時だけ休止へ戻す。粒数・位置を保持し、残留速度だけ0にする。既存の起動条件は同じ。溶岩・酸・油と生成世代15以前は変更なし。
- `tools/perf-lake-active.cjs`（PC/Linux Chromium、844×390、固定sim+draw 60tick、変更前後を交互に2回）。水4,322滴と同じ窓の溶岩4,131滴。描画を含む中央値は岸 24.1/20.7→12.0/12.3ms、接触の600tick後 21.7/21.8→11.3/11.4ms。接触直後は 20.7/20.9→20.8/21.3msで改善なし。残りは主に常時計算の溶岩。
- [回帰試験](tests/lake-rest-settle.cjs)：窓外678滴を含む2,543滴の保持、接触中の継続計算、離れて264tickで休止（休止時の移動量は最大0.02セル）、湖底の掘削後は休止しないこと、旧gen15の動作維持を確認。
- 近傍走査の連続配列化は結果が完全一致したが、単体で0.90→0.82msと効果が小さく不採用。接触中の水と溶岩の高負荷目標、スマホ実機は未達・未測定。

## PERF-006：沈静した溶岩湖の運動の休止と粘度（gen16、PC検証）
- gen16以降の溶岩湖は、全域が窓内・主体や他液体の接触なし・粒数と水位が安定・残留微動のみの状態が240tick続くと運動計算だけを休止する。周囲の加熱、着火や反応、冷却皮膜、煙、描画は毎回継続。接触、地形変更、風、他液体、反応による滴の消費で全体が再開する。
- 休止状態は保存しない（保存形式は変更なし）。再読込後は再び沈静を待つ。窓の移動では維持する。
- 溶岩の粘度0.24→0.40、減衰0.83→0.60（全世代共通）。粘度だけでは広がりが変わらなかった。1,080滴のダム崩壊試験で240tick後の広がり72→53セル、60tickの単滴落下20.3→8.9セル。
- `tools/perf-lake-active.cjs`（PC/Linux Chromium、844×390、60tick、前後交互2回、4,131滴）。900tick後の中央値：sim 9.5/9.3→0.7/0.6ms、sim+draw 12.8/12.0→4.9/3.2ms。初回の沈静前は計測の揺れの範囲を超える改善を主張しない。
- 既定seedの溶岩湖20か所が減衰変更前に全て沈静し休止（270〜750tick）。減衰変更後は14か所を再確認し270〜810tick。[回帰試験](tests/lava-rest-settle.cjs)は熱と皮膜の継続、窓移動、接触・滴の消費・水・掘削での再開、細い漏れの間は休止しないこと、旧gen15では休止しないことを確認。スマホ実機は未測定。

## 溶岩による周囲の焼成（gen16、PC検証）
- 溶岩の近くで熱せられた土・石・砂・礫・石灰岩を、素材ID23「焼け岩」へ接触面から徐々に置換する。固体の占有・所有・損傷は変えず、休止中の溶岩は起こさない。焼け岩は熱を通しやすく保ちやすいため、変化域が奥へ進む。炎や武器だけの加熱、旧世代では起きない。
- 4,131滴の湖の900tick後（各1回、PC/Linux Chromium、60tick）：sim中央値0.8→1.0ms、sim+draw 5.2→6.0ms。加熱セルが増える分の費用がある。スマホ実機は未測定。
- [回帰試験](tests/lava-bake.cjs)：約9分相当で到達10セル、固体数の一致、保存と再読込、採掘、溶岩なしの加熱と旧gen15で変化しないことを確認。

## PERF-007 浸かったままの湖の休止（gen16、PC検証）
- （当時の前提。PERF-011で体が粒を押しのけるようになった）体は水の粒を押しのけず、水を動かすのは入水時のしぶきだけである。「体が触れている間は湖全体を計算する」条件を「しぶきが実際に粒を動かしたら起こす」に変えた。動いている間の計算、粒数、溶岩と旧世代の条件は変えていない。
- 4,420滴の窓で飛び込み後に潜り続けた場合（PC/Linux Chromium、前後を交互に2回、sim中央値）：601〜900tick 25.9/27.4→11.4/11.8ms、901〜1200tick 25.9/40.5→11.6/11.8ms。沈静は570tick。沈静までは改善しない。水面の高低差は前後とも0.2セル。
- 残る約12msは、上端が窓外で休止条件を満たさない隣の溶岩湖。スマホ実機は未測定。
- 不採用：8セル区画だけを動かす方式。飛び込みで湖の大半へ広がり、8秒後も半数が動き、水面に1.6セルの段差が残った。
- [回帰試験](tests/lake-rest-settle.cjs)：入水で起床、潜ったまま沈静、遊泳中も静止、再入水で再起床、底の破壊・保存・旧世代を確認。

## PERF-008 画面の端で切れた溶岩湖の休止（gen16、PC検証）
- 溶岩は、全域が窓内に無くても、窓内の分が沈静したら休止する。窓外の分は保存側にあり計算されないため。水の条件は変えていない。窓移動で動いたままの粒が戻れば起きて、沈静し直す。
- 水中で潜り続けた場面（4,420滴の水と、上端が切れた溶岩湖。PC/Linux Chromium、各1回、sim中央値）：601〜900tick 12.6→1.3ms、901〜1200tick 12.4→1.3ms。
- [回帰試験](tests/lava-rest-settle.cjs)：切れた湖の沈静、窓移動後の粒数保持、岩を掘ると起床を追加。

## PERF-009 開始地点周辺の地形先読み（PC検証）
- 駐車中の開始地点（home）に重なる窓は、先読み（Worker）を使わず毎回同期生成していた。先読みした地形の上へhomeの行を重ねるようにし、同期生成と同じ結果にした。
- 歩行相当の14回の読み込み（PC/Linux Chromium、各1回）：home付近の5回は50〜100ms→4〜8ms。最初の1回は先読み前なので65msのまま。home外は変更前後とも3〜6ms。瞬間移動やWorkerが間に合わない場合は従来どおり同期生成。
- [回帰試験](tests/stream-prefetch.cjs)：home付近の4か所で、地形・地面の高さ・植物色・サイトが同期生成と一致。

## PERF-010 つながり直しの固定判定を省略（PC検証）
- 全地形のつながり直しで、塊が地面に固定されていると分かった後も全マスで固定判定を繰り返していた。判定は読み取りだけなので、分かった後は省く。結果は変わらない。
- 約7万マスの地形で60回破壊した場合（PC/Linux Chromium、前後3回ずつ、各回の中央値）：7.1〜8.7→4.4〜5.8ms。
- 実際のフレーム区切りで破壊を続けた場合の最大は、変更前でもつながり直し21〜32ms、sim 37〜48ms（4回）。以前報告した100ms超は、多数のフレームを一度に回す計測方法による見かけの値だった。

## PERF-011 体が液体を密度に応じて押しのける（PC検証）
- 動いている液体では、体の丸めた形の中の粒を横へ出す。押し出す量は体の密度1と液体の密度の比で決める（油が最も動きやすく、水、酸、溶岩の順）。
- 静まった水の湖は計算を起こさない。体が覆った粒だけを水面へ移し、体が離れたら元の位置へ戻す（3tickに1回）。粒数と保存内容は変わらない。
- 泳ぎ続けても休止できるよう、体の周り（左右14、上下8セル）の乱れは休止の判定から外す。その分の乱れは止まった形で残ることがある。
- 不採用：体が動くたびに湖全体を起こす方式。泳ぐ間`waterRelax`が約10.5msのまま続いた。
- 深い湖で飛び込んでから泳ぎ続けた場合（約2,500滴、844×390、PC/Linux Chromium、各1回、`waterRelax`の中央値）：変更前もこの版も約600tickで休止し、以後は0.4ms→0.5ms。休止するまでは9.3ms→10.4ms。スマホ実機は未測定。
- [回帰試験](tests/lake-rest-settle.cjs)：密度ごとの押し出し量、泳いでも休止のまま、体の中に粒が残らない、離れると元の位置へ正確に戻る、粒数と保存を確認。

## PERF-012 水が画面に映っているだけで重い状態を減らす（PC検証）
- 小さな池は一度も休止せず、地形を一部でも削った湖は以後ずっと計算していた。静まった水は池でも削った湖でも休止する。地形の変化は、休止した粒の周りまで監視して起こす。生成直後の休止は従来どおり、未編集の大きな湖だけ。
- 水に歩いて入るだけでは湖を起こさない。しぶきは落ちて入った時だけ出る。
- 描画は静まった水と動く水を別の層にし、見た目が変わる時だけ描き直す。画面より下の水は描かない。
- 開始地点付近の湖（約2,400滴、窓内の水は約5,500滴）。PC/Linux ChromiumのCPU 4倍減速、844×390、各1回、1tickあたり平均の「水の計算／水の描画」。立ったまま：変更前9.7／7.3ms→4.2／2.1ms。歩き回る：38.6／19.2ms→4.3／5.9ms。
- 飛び込んだ直後の約600tickは変更前と同じく湖全体を計算する（4倍減速で約10ms）。スマホ実機は未測定。
- [回帰試験](tests/lake-rest-settle.cjs)：削った湖の休止と再掘削での起床、小さな池の休止と歩いて入っても起きないことを確認。

## PERF-013 溶岩が映っているだけで重い状態を減らす（PC検証）
- 溶岩湖は生成直後の静止の対象外で、見えるたびに全滴を計算し、約600tick静まるのを待っていた。地形が手つかずの湖は、水と同じく静止した状態で始める。読み込み直後も、滴の速度がすべて0なら静止のままにする（保存形式は変えない）。
- 敵や体が触れた瞬間に湖全体が起き、触れている間は静まらなかった。gen16以降は接触では起こさず、静まる判定の理由にもしない。体が覆った滴だけを移し、接触ダメージは変わらない。熱のセルは静止した溶岩を起こさないので、他に静止した湖がなければ走査を省く。
- 開始地点に最も近い溶岩湖（約4,100滴）。PC/Linux ChromiumのCPU 4倍減速、844×390、各1回、`waterRelax`の1tickあたり平均：見えてから300tickで41.1→1.7ms、静まった後2.3→1.6ms。
- 酸の池はPERF-014で対象にした。スマホ実機は未測定。
- [回帰試験](tests/lava-rest-settle.cjs)：静止で開始、敵と自分の接触で起きない、再読み込み後も静止、掘削・滴の消費・水で起きることを確認。

## PERF-014 酸と油の池も静止して始める（PC検証）
- PERF-013と同じ扱いを酸と油へ広げた。反応は静止中の滴にも働き、壁を溶かす・滴が減ると池全体が起きる。休止は保存しない。
- 開始地点の近くの酸の池（約2,250滴）で、CPU 4倍減速の1tickあたりの更新（`sim`）が31.7→4.2ms。
- [回帰試験](tests/lava-rest-settle.cjs)：酸が静止で始まり、接した岩を溶かして起きる。油の池は開始地点の周辺に無く、個別には未確認。

## PERF-015 背景の木や遺跡の参照を軽くする（PC検証）
- 背景を引く`sceneryWorld`が空気のピクセルごとに文字列キーを作り、1フレームの約2〜3割を占めていた。数値キーと少数のチャンクの保持へ変えた。
- CPU 4倍減速、844×390の`draw`平均：液体のない地点27.9→17.9ms、溶岩湖28.9→16.9ms、酸の池29.2→19.2ms。6地点の地形の画素は修正前と一致。

## PHY-17 地盤の支持力（v2.0.42、2027-01-01）

クラウドコンテナの headless Chromium、390x844、CDP の CPU 4倍スロットル。`sim()` を毎回、`draw()` を1回おきに呼んだ1回あたりのms。`origin/main`（v2.0.41）と同じ手順を各3回実行し、最小〜最大を示す。RAF による FPS とスマホ実機は未測定。実行ごとの揺れが大きい。

| 場面 | 区間 | 変更前 平均 / p95 | 変更後 平均 / p95 |
|---|---|---|---|
| 平らな土（地盤を動かす物体なし） | 最初の600回 | 8.1〜8.7 / 13.4〜14.1 | 8.9〜12.3 / 14.6〜22.6 |
| 同上 | 1800回後の600回 | 6.9〜8.1 / 12.7〜20.1 | 7.5〜8.4 / 13.6〜22.6 |
| 5装置（泥の上で崩れる） | 最初の600回 | 13.2〜16.3 / 19.3〜28.2 | 17.1〜17.7 / 30.4〜39.8 |
| 同上 | 1800回後の600回 | 13.0〜20.5 / 18.6〜29.4 | 15.1〜20.3 / 24.4〜30.0 |

平らな土では地盤の移動処理は一度も呼ばれず、中央の値は近いが、上限は変更後が高い回があった。この計測では揺れと区別できない。崩れる場面の最初の600回は明確に悪化し、平均が約1〜4ms、p95が約2〜20ms増える。主な要因は泥に沈んで割れた瓦礫の剛体の増加（16→28〜29体）と、地盤を動かす処理（1場面で合計約400〜520ms、1300〜2000回）。p95 は 16.7ms を超える。最大値は変更前も後も約0.4〜0.7秒で、主に構築直後の再グループ化。

## BLD-16 建築が重い（v2.0.46）

- 条件：headless Chromium、390×844、CPU 4倍スロットル、実ゲームループ。40×32の部材を8個置いて崩し、20秒待ってから8秒測定。修正前後を交互に2回。
- 修正前 → 後：FPS 5.1/7.8 → 12.3/10.4、p95 416/316ms → 100/166ms、物体数 83/95 → 40/42。
- 原因：欠けた小片まで建築部材として残っていたこと。切り株を1段ずつ折って地形全体を作り直す不具合も直した。
- 残る負荷：大きな傾いた部材の毎回の判定と描画、地形全体の作り直し（4倍で最大約250ms）、建築が水に落ちて湖が起きた場合の水計算。実機は未計測。
