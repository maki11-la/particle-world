# 一本の直剣が五節に開く
通常時は一つの刃に見える。構えで手を頭の後ろへ引き、五つの金属部がつながったまま開く。前にしなった刃を広く振り、手の中で一本に戻す。武器を手から飛ばさず、離れた先端だけで斬る武器にもしない。

参考は [任天堂公式のベレト／ベレス紹介](https://www.nintendo.com/jp/topics/article/2543a449-372c-11ea-b641-063b7ac45a6d) の実プレイ画像。通常時の連続した刃、分節時に金属の節と接続が両方見える弧、身体の近くに残る根元を観察した。[YouTubeの公式紹介](https://www.youtube.com/watch?v=xAssd5p6LZM) も確認先。フォーム、形、軌道はParticle World用に作り、画像・映像やモーションを転用していない。

通常攻撃版の身体モーションは [ベレトの下強・ゲーム動作記録](https://www.ssbwiki.com/File:BylethDTiltSSBU.gif) をコマ送りで観察。記録の9コマ目で胸が開き、14コマ目には前膝に重心を乗せ、19〜23コマ目で低い姿勢を残し、34コマ目で体を起こす。観察映像の接触表示は刃の形そのものとは区別した。Particle Worldでは短いタメ、前足を踏ん張った体重移動、逆腕の引き、低い残心という順番だけを反映し、姿勢や素材は独自制作。手元の軌道と地形への判定は従来の物理斬りを維持する。

Blenderの `blade_0_base` から `blade_4_tip` は編集でき、金属部とその接続はそれぞれのコントロールについていく。ゲーム用 `ChainSwordMotion.sample(phase,t)` は身体と手首だけを動かし、`shape` はこのBlenderデータの正規化した隙間、根元角、節あたりの曲がりの見本を読む。実ゲーム中の節の位置・地形制限・ダメージはシミュレーションが決める。区間は `wind/uncoil/sweep/reseat`、時間は0〜1。

```sh
python3 tools/weapon-motion-rig/chain_sword.py authoring.json 3850ff6919177d2ade0da4eed96a07808a249a11
blender -b -t 2 --python tools/weapon-motion-rig/build.py -- authoring.json chain-sword.blend frames
blender -b chain-sword.blend -t 2 --python tools/weapon-motion-rig/export.py -- export.json --verify-roundtrip
node tools/weapon-motion-rig/emit-chain-sword.cjs export.json chain-sword-motion.js
node tools/weapon-motion-rig/check-chain-sword.cjs
```
