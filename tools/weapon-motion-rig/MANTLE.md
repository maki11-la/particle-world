# 段差を上る：低い足場のモーション

共通の [StickFigure.blend](templates/StickFigure.blend) を複製し、既存のアクションの体の動きだけを作る。
[乗り越えの参考映像](https://commons.wikimedia.org/wiki/File:KongVault.gif) のコマ送りでは、手が台に届く28〜33コマと、膝を引きつける33〜38コマ、前から足が接地する50コマ前後に形が切り替わる。ゲーム内の低い段は相手側へ飛び降りる技ではないので、着地を台の上で立つ動きに置き換えた。元の映像やモデルは組み込まない。

```sh
blender -b tools/weapon-motion-rig/templates/StickFigure.blend -t 2 \
  --python tools/weapon-motion-rig/mantle.py -- /tmp/Mantle.blend parkour-vault-motion.js
```

既存の実際に移動できた位置だけでアニメーションを進める。空いた手が段の縁に触れる間は実際の足場へ固定し、持っている道具の位置は変えない。壁が壊れる・逆入力などで移動が終われば表示も戻る。ゲームの当たり判定、段差の高さと操作を追加・変更しない。ラボの「パルクール：段差を上る」で確認できる。
