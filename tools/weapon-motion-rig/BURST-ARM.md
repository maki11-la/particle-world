# バーストアーム：連撃の側面モーション

ユーザー指定は「自分が敵を追って連撃する」。まず足を踏ん張って初撃を出し、プレイヤーが実際に移動して追いつく時間は低く構えて足を交互に送り、次の打撃は低い溜めから身体を起こして当てる。動作の区別を分かりやすくするため、初撃の伸び方を水平寄り、次撃を上向きの輪郭にした。大きな光や尾を描くことには頼らない。

## 映像参考と扱い

- Riot公式の[Vi能力デモ](https://www.leagueoflegends.com/en-us/champions/vi/)で実映像を確認。Vault Breakerでは約2.75–3.25秒の溜めと身体移動の切れ目、Cease and Desistでは約1.25–1.75秒の低く縮んだ追走と約2.0–2.5秒の縦方向の姿勢差を観察した。
- YouTubeでは公式[Vi Champion Spotlight](https://www.youtube.com/watch?v=vp3ZrRJz-ZY)を検索。設計に使った実映像の確認先は、上記Riot公式能力デモ。
- 取り入れたのは、ゲーム画面で「溜め・距離を詰める・決着」が区別できるシルエットの考え方のみ。モーションデータ・映像・画像はコピーせず、キーはこのゲーム用に原作成。追走の無敵化・敵の吸引・瞬間移動・自動命中は参照先から持ち込まない。

## ビルドと境界

```sh
python3 tools/weapon-motion-rig/burst_arm.py authoring-poses.json 3527c4fe3299601d8cf72057781f705f2d6c6fc4
blender -b -t 2 --python tools/weapon-motion-rig/build.py -- authoring-poses.json burst-arm.blend frames
blender -b burst-arm.blend -t 2 --python tools/weapon-motion-rig/export.py -- blender-body-poses.json --verify-roundtrip
node tools/weapon-motion-rig/emit-burst-runtime.cjs blender-body-poses.json burst-arm-motion.js
```

Blenderの素体は通常のX/Z点編集と同じ。4フェーズに `strike / pursuit / followup / recover` のマーカー。各フェーズ25フレームは編集用の物差しで、ゲーム内で同じ長さに固定しない。本編側は実際のアクション状態から各フェーズの進み具合（0～1）を渡す。ゲーム制御側が決める手先の位置、判定の角度・位置、追走、地形への接触、実際の命中や攻撃可能時間は触らない。Blender内の道具軸と対象位置は比較用で、命中検証ではない。

実装で利用するのは約4KBの身体姿勢モジュールだけ。Blender本体・元動画・スクリーンショット等はゲーム側に含めない。

**Current runtime:** automatic pursuit was retired. Only strike/recover are used; pursuit/followup source clips are historical and not selected by gameplay.
