# 仮止め打ち：スマホ操作ラボ

[一部屋の試遊](https://maki11-la.github.io/particle-world/experiments/temporary-tack-play/)を開き、「試験を開始」を押す。開始位置で **攻撃** を一度タップすると、外れた棚が元からある受けに留まる。**右** で荷物の下の緑の点検印まで行ける。別の試行で、棚が留まってから同じ場所でもう一度打つと留め具が外れる。**左** で退ける。PCは試験室へ Tab で移り、F・A/D を使う。「やり直す」は棚も位置も最初に戻す。「終了」は盤面を破棄する。

一振りの攻撃には複数の接触がある。棚を外した振りの残りの接触で棚が留め直されないよう、**実際に外れた打撃だけ**判定を済ませる。打撃の待ち時間、強さ、移動や既存物理は変えていない。別の振りで実際の受けが残っていれば再び留められる。通常ハンマーや受けなしの対照は [PC試験](../temporary-tack/README.md) に残す。

## 本編との分離

- 開始を押すまで試験のゲームデータを読まない。サーバーへ送るのは同じサイト内の素材の取得だけで、認証情報は付けない。
- 対象データ13点の SHA-256 を照合する。試験室は `sandbox="allow-scripts"` を設定した `srcdoc` にだけ作り、同じオリジンの権限や直接開けるルームURLを持たない。フレーム内の通信、フォーム、永続ストレージを許可しない。
- 本編ファイルを複製配布せず、その場で固定した本編ファイルを読み込む。今後本編のファイルが変わった場合は、適合性を再検証するまで試遊は開始しない。
- 一部屋の試験に限る。本編の装備やセーブには追加していない。実機iPhoneは未検証。

## 再現

Chromium と依存はリポジトリの既存テストと共通。ルートから実行。

```sh
node experiments/temporary-tack-play/make.cjs --check
node experiments/temporary-tack-play/verify.cjs
node experiments/temporary-tack-play/verify-layout.cjs
node experiments/temporary-tack/verify-retap.cjs
```

固定素材と保存の隔離、実タッチの画面サイズ・開始後の通過、実キーの連続打撃を確認する。配信素材を直した場合は `node experiments/temporary-tack-play/make.cjs` で生成し直し、比較テストをすべて実行する。
