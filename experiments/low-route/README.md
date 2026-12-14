# 低い抜け道・PCローカル試験

試験ファイルのある #91 のチェックアウトで起動します。起動に必要なのは Node.js のみです。

```sh
node experiments/low-route/serve.cjs
```

ターミナルに出る `http://127.0.0.1:…/low-route` を開きます。サーバーは起動したPCからのみ開けます。通常のキャンペーンには入口がなく、ブラウザーの通常セーブ・設定は読み書きしません。「もう一度」で盤面を初期化、「試験を終了」で試験画面を閉じます。

- 通常・崩落：移動しながら **E** で天井の低い道に入り、床の拾得品に触れます。**Space** で上段に跳べば別の拾得品を取れます。
- 境界：低い道を出て、立てる場所から立入境界と引き返す操作を試せます。
- **F/J** は元の攻撃、**G** は元の武器の補助操作。タッチは方向ボタンと「アクション」を併用できます。戻るには、立てる場所から来た方向へ進み、必要なら **E** や通常ジャンプを使います。

奥には天井のない退避スペースがあります。この一部屋の配置で調べた結果で、任意の崩壊・地形やキャンペーン全体の安全を保証するものではありません。

アプリの HTML・JS・CSS が #91 と異なると起動を拒否します。アプリ更新後は、試験を含むコミットから、別の #91 作業ツリーへ試験ファイルだけを持っていきます。

```sh
trial_rev=$(git rev-parse HEAD)
git worktree add --detach ../pw-low-route-91 0b9724514d6ee91bf2e288815bc26004a165296a
git -C ../pw-low-route-91 checkout "$trial_rev" -- experiments/low-route
node ../pw-low-route-91/experiments/low-route/serve.cjs
```

検証は Playwright と Chromium が利用できる同じチェックアウトで `node experiments/low-route/verify.cjs` を実行します。
