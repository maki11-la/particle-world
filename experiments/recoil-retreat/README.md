# 反動支点・ローカル試験

試験のファイルを含むチェックアウトで、アプリが #90 と同じなら次で起動できます。Node.js は必要ですが、試験場を開くだけなら npm の依存関係は不要です。

```sh
node experiments/recoil-retreat/serve.cjs
```

アプリが更新された後は、通常の作業ツリーを変えずに試験ファイルだけを #90 の別作業ツリーへ持っていきます。

```sh
trial_rev=$(git rev-parse HEAD)  # この試験を含むコミットで実行
git worktree add --detach ../pw-retreat-90 28e301e8c21f85f41fd26bedc3ac5b906e692c46
git -C ../pw-retreat-90 checkout "$trial_rev" -- experiments/recoil-retreat
node ../pw-retreat-90/experiments/recoil-retreat/serve.cjs
```

ターミナルに表示される `http://127.0.0.1:…/trial` を開きます。通常版からは入れません。条件を選び「試す」。赤いなぎ払いの予告が出たら、黄印から **F**（タッチは「攻撃」）。A/D は移動、**E**（タッチは状況アクション）は元の状況操作。ジャンプ、段差の移動、防御に使えます。「もう一度」で初期状態、「試験を終了」で閉じます。

この試験は、固定された板を打った反動で低い足場へ退く場面だけです。固定なし・普通の壁・標準の打撃と比較でき、外れた板を特別に飛ばす処理はありません。遠征の移動・再開は試験内から実行されず、通常版のセーブや設定は読み書きしません。試験フレームを直接開いても同じ制限です。

#90 のアプリ HTML・JS・CSS と異なると起動しません。ブラウザ回帰は、Playwright と Chromium がセットアップ済みの試験用チェックアウトで `node experiments/recoil-retreat/verify.cjs` を実行してください。
