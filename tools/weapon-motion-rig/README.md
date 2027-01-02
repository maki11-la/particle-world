# Particle World 側面モーション作業台

**新規のアクションは [棒人間の共通素体](templates/README.md) を複製して作る。** 既存のジェネレーターは再現用で、素体を毎回作り直すためには使わない。

既存本編から取得した手足とイベントを、Blender上の2D編集用の素体にする。本編の武器・機能・モーションはこの時点では変更していない。基準の試し振りは架空ゲーム内の既存挙動で、新しい武器解釈ではない。

## Blenderで編集する

1. `particle-world-side-rig.blend` を開く。側面カメラ、床、待機／予備動作／判定中／実命中／戻りマーカーを用意。36フレーム・60fps。
2. Outlinerの **01 • EDIT BODY** の点を選ぶ。例：`pelvis` は腰、`chest` は胸、`ankle_front` は手前の足。位置の **X/Z** を動かし **I → 位置** でキーを打つ。Y・回転・拡大はロック済み。身体の線は点に追従。
3. 金の線は実ゲームの道具の軸、赤の矩形は記録フレームで有効な当たり判定セルの外接範囲、くすんだ枠は対象位置。実命中マーカーは対象のHPが初めて減ったフレーム。これらは参考表示で、編集中は移動しない。フレーム間の全掃引範囲を示すものではない。
4. 脚が床に浮く／埋まる、手が道具の軸と離れる場合は各点を調整する。武器の用途・判定・時間を変える場合は本編の実装と再トレースが別途必要。

## 再現と書き出し

Playwright と Chromium を使える本リポジトリで実行。必要なら先に `npm ci` と `npx playwright install chromium`。

```sh
mkdir -p ../motion-output
node tools/weapon-motion-rig/capture.cjs ../motion-output
blender -b -t 2 --python tools/weapon-motion-rig/build.py -- \
  ../motion-output/game-capture.json ../motion-output/particle-world-side-rig.blend ../motion-output/rig-frames
blender -b ../motion-output/particle-world-side-rig.blend -t 2 \
  --python tools/weapon-motion-rig/export.py -- ../motion-output/body-motion.json --verify-roundtrip
ffmpeg -framerate 30 -i ../motion-output/rig-frames/%04d.png -c:v libx264 \
  -pix_fmt yuv420p ../motion-output/preview.mp4
```

編集した .blend では最後の `--verify-roundtrip` を外す。書き出されるのはリポジトリ外の確認用JSONで、本編ゲームは自動では読み込まない。オリジナルのゲームトレースは .blend のテキスト `GAME_CAPTURE.json` に保持。参照動画導入後も、動画から転記する対象は身体の造形を決める観察のみとし、第三者動画の転載は行わない。

## 3Dキャラクターの96px投影試作

[elen-projection](../elen-projection/README.md) に、共通18ボーンと既存攻撃モーションを使用した非出荷の3D投影試作・現行素材との比較・再生成手順を追加。本編描画や物理は変更しない。
