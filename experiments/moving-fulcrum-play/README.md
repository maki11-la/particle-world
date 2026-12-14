# 動く足場で折り返す：スマホ用・操作ラボ

既存のPC用 `experiments/moving-fulcrum/` と同じ一室を、Nodeサーバー不要のブラウザー試験として切り出した。本編を置き換えず、通常ページからはリンクもしない。

- 静的配信の入口は `/particle-world/experiments/moving-fulcrum-play/`（このフォルダーの `index.html`）。HTTPSで遊ぶ。[独立した操作ラボを開く](https://maki11-la.github.io/particle-world/experiments/moving-fulcrum-play/)。
- 手元で試す: `node experiments/moving-fulcrum-play/test-host.cjs` が出すループバックURLを、そのPCのブラウザーで開く。Nodeはローカル確認用で、静的配信には不要。
- 「試験を開く」→「スタート：荷台を動かす」。スタートまでは盤面全体が停止し、入力は貯めない。動き始めたら、既存の左右・アクション（E）だけを使う。荷台に乗って左へ折り返す短路と、右の固定桟橋を経由する時間制限なしの長路で、同じ荷物を回収する。やり直し・終了は試験画面を破棄する。
- 元のPC版と異なり、HTTPのCSP sandbox ヘッダーや同一オリジンの本編ファイルに依存しない。実行先は `sandbox="allow-scripts"` の `srcdoc` だけ。子は起動時にも不透明オリジン（かつ埋め込み）を確認し、ネットワーク接続を禁止する。直接開ける `arena.json` は、HTMLタグが1つも含まれない静的データであって、実行可能なフレームURLではない。
- ラボには本編セーブ・設定・履歴の入口がない。既存エンジンの保存関数には何もしない代替を渡し、ブラウザーAPIへの読み書き・親ページへのアクセスもsandboxが拒否する。準備完了の固定文字列だけを親へ通知する。データ不一致や隔離に失敗したときは起動しない。
- `node experiments/moving-fulcrum-play/build.cjs --check`: #96（`714955041778e74d4e97aaf6d1762251a3f034a7`）のGitオブジェクトから同じ成果物を再生成して照合。再生成にはこのコミットがあるcloneが必要、配信・プレイには不要。
- Chromium確認は `node experiments/moving-fulcrum-play/verify.cjs`。Linux WebKit確認は `PW_PHONE_WEBKIT=1 node experiments/moving-fulcrum-play/verify.cjs`（PlaywrightのWebKitが必要。標準外のバイナリなら `PW_WEBKIT_EXECUTABLE` 指定）。実際の出荷データ・RAFに対してブラウザーの時計と通常入力を使い、配置、両経路、sandbox、破損時の停止、初期化を検証。Chromiumで390/320幅のタッチ移動を確認。Linux WebKitの長押し移動は検証方法の制約でキー操作。実機iPhoneの確認ではない。

補足の実時間再生は `node experiments/moving-fulcrum-play/verify-live.cjs`。ブラウザーの時計は差し替えず、実際のRAFとキー操作で両経路を試す。負荷で着地と入力のタイミングが変わるため、安定した回帰確認には `verify.cjs` を使用する。
