# チェーンブレードの通常攻撃
通常は細い直剣。攻撃ボタン・F・Jを一度押すと、手を腰の高さへ引き、斜め後ろに倒してから前へ振る。金属の五節は手元から離れず、前へしなり、手の中で直剣に戻る。長押しや攻撃中の連打で追加の攻撃を予約しない。Gでも同じ振りを出せる。

[任天堂公式のベレト／べレス紹介](https://www.nintendo.com/jp/topics/article/2543a449-372c-11ea-b641-063b7ac45a6d)に掲載された『スマブラSP』の百裂攻撃の実画面では、武器が手に残り、その低い位置を起点に開いた節が幅広く弧を描く。ここから「体の近くで引く」「前で弧が広がる」を参考にした。[公式紹介映像](https://www.youtube.com/watch?v=xAssd5p6LZM)は照合先。フレームや素材は転用せず、このゲームの横視点に合わせて独自に作った。

今回は腕や胴体だけでなく、実際の手元と柄の角度を変更した。Blender上の編集可能な `CTRL - Held hilt / physics input` を身体の腕と連動させる。身体は描画用、`ChainSwordMotion.driver(phase,t)` の握りと角度はゲームの物理入力。剛体五節の長さ・接続・慣性・地形との接触は既存のシミュレーションで計算し、刃の形は書き出さない。刃の位置に描画と当たり判定の両方が従う。

## 共通素体から再現
```sh
blender -b tools/weapon-motion-rig/templates/StickFigure.blend -t 2 \
  --python-exit-code 1 --python tools/weapon-motion-rig/chain_swing.py -- \
  /tmp/ChainSword_StickFigure.blend chain-sword-motion.js
node tools/weapon-motion-rig/check-chain-sword.cjs
node tests/chain-sword-physics.cjs
node tests/chain-sword.cjs
```

原本は上書きしない。ゲームが読むのは生成したJSだけ。フェーズは `wind/uncoil/sweep/reseat`、各区間の進捗は0〜1。過去の `chain_sword.py` と `emit-chain-sword.cjs` は旧モーションの再現用。

## 2026-12-17: Chain Whip body study (ChatGPT)
- Canonical 18-bone StickFigure reused without mutation. Editable `ChainWhip.blend` stores the new 97-frame body / hilt action; generated runtime data remains `chain-sword-motion.js`. No extra runtime dependencies.
- Reference candidates: Soulcalibur III Ivy sword whip https://www.youtube.com/watch?v=oiC2votlSmg and God of War Ragnarok Blades of Chaos light attacks https://www.youtube.com/watch?v=Ug-t3txKmcg&t=899s . Video listings and descriptions were checked; no footage frame capture or copied motion data. Original pose design: rear-leg load, torso counter-rotation, continuous hilt acceleration, lowered forward follow-through and controlled recovery.
- AUTO_CLAMPED handles preserve continuous velocities between intermediate keys rather than forcing a stop at every key. Blender 5.2 layered-action F-curves supported (legacy API fallback retained).
- Keep the existing fixed-step five rigid sections / hinge inertia / collision solver: only the wrist and hilt input changed. In the browser right-facing run, at sweep t=0.08 the first link was -1.09 rad and the tip -2.89 rad; by t=0.83 they were +0.10 and -0.22 rad. This is simulated lag, not a baked blade curve.
- Evidence: Blender 5.2 saved the editable blend and exported 97 samples; max grip IK error 0.000598 cells. Motion 404-sample continuity check, independent physics probe, browser f/left/tap/cover/floor/rear passed. No assertion or terrain collision limits relaxed.
- Additional browser j/g/hold/rapid cases passed; all ten chain-sword cases passed.
