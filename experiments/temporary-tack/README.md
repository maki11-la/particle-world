# 仮止め打ち：PCローカル試験

外れている棚板を普通の打撃で受けに仮止めし、荷物を支えたまま下の点検口へ進む。
邪魔なら同じ棚をもう一度打って外し、左へ退く。右手の地形も設備も、開始後は既存の物理で動く。
本編や他の部屋にこの道具は追加していない。

## 遊ぶ

リポジトリのルートで Node.js 20 以上を使う（試験の起動に追加パッケージは不要）。

```sh
node experiments/temporary-tack/serve.cjs
```

表示された `http://127.0.0.1:<port>/temporary-tack/` をPCのブラウザで開く。
「試す」の後は最初の操作まで部屋全体が止まる。右向きのまま **F** で打つ。
**D / →** で緑の点検印まで進むか、その場でもう一度 **F** を打って **A / ←** で退く。
「もう一度」で盤面を初期化、「終了」でゲームを閉じる。最初の一打の前に動いてもゲームは始まるので、
比較するなら開始位置を変えずに打つ。

「通常ハンマー」では同じ棚を打つが、留め具は付かない。「受けを外した地形」では棚の
支える先がない。「既存の建築」では左の所有旗に寄り、**E** で工事を開ける。
建築は一木材を消費して新しい床を作る。外れた現物をその場所に留める操作ではない。

## 範囲と隔離

- 元の通常打撃を処理したあと、棚板由来の実在する二つの隣接セルだけを固定する。
  下にある固定鋼材が条件。棚に上から載っている荷物は別の実物体。
  二打目は留まった棚に実際に当たって初めて固定を解除。既存の重力で棚が下がる。
  強さ・速度・射程・操作・報酬を変更しておらず、床を生成したり、破片を持ち歩いたりしない。
- この試験室の棚・受けに限る。任意の地形、セーブ移行、キャンペーンの装備には未対応。
  受けなし・実打撃による解除は試験済み。端点の消失を検知して固定を解除するが、ここでは
  物理的に破断した全トポロジーを検証したわけではない。iPhone実機・Safari・ゲームパッド未検証。
- ローカルのみ。試験の iframe はオリジンを共有しない。直接フレームを開いても応答自体を
  sandbox 化し、キャンペーンの保存を読み書きできない。試験室の保存操作は文書ごとのメモリのみ。
  通常の `/index.html` には元のバイト列をそのまま返し、そこから試験を始める導線はない。
- 元コードを複製せず、#98 の `1958cae5866597bd7f60eddc4cfeea92e6c8f945` の
  `index.html` と依存するゲーム用スクリプトの組合せを照合して使う。
  該当ファイルが今後変わった場合は起動を拒否する。試験ファイルは手元に置いたまま、
  `PW_BASE=/path/to/archived-98 node experiments/temporary-tack/serve.cjs` で #98 を指せる。
- 将来別の入口を追加する場合の境界は `render-frame.cjs` の
  `prepare(stockRoot).renderFrame(mode, {assetBase})`。配布用の生成・公開はこの試験にはない。
  別の入口でも iframe 側と直接応答の両方に `allow-scripts` のみの sandbox を必須とし、
  `allow-same-origin` は付けない。これは静的な公開サイトを安全にホストする手順ではない。

## 再現テスト

実ブラウザ用にリポジトリの依存を導入し、Playwright の Chromium を用意する。

```sh
npm ci
npx playwright install chromium

node experiments/temporary-tack/verify.cjs tack idle
node experiments/temporary-tack/verify.cjs tack leave
node experiments/temporary-tack/verify.cjs tack release
node experiments/temporary-tack/verify.cjs stock leave
node experiments/temporary-tack/verify.cjs no-seat leave
node experiments/temporary-tack/verify.cjs owned build
node experiments/temporary-tack/verify-live.cjs
```

前六件は実キー入力と固定刻みの比較。最後は通常のアニメーションフレームでの
キーボード操作、390pxタッチでの試行・再試行、終了と保存の隔離を検証する。

発想の対比：[任天堂のバナンザ Direct](https://www.nintendo.com/us/nintendo-direct/6-18-2025/) では
ちぎった地形を持ち運んで振るのに対し、ここでは現物をその場に留めるか、重力に任せるかを選ぶ。
素材・映像の転用はない。
