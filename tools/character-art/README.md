# キャラクター立ち絵の素材制作

ゲームは `assets/characters/` の透過 WebP と着色マスクを読み、ブラウザの Canvas で合成する。キャラクリは `index.html?scene=character` から開く。

## ComfyUI での再生成

使用環境は ComfyUI 0.40.0、既設の ComfyUI-GGUF、6 GB の GTX 1660 Ti。GPU 用の `--lowvram` で、バッチサイズ 1、DMD2 の2ステップを使用した。チェックポイント名とシードは各 `*.api.json` に記録している。モデルは ComfyUI の既設モデルディレクトリに置く。ComfyUI-GGUF の使用リビジョンは `6ea2651e7df66d7585f6ffee804b20e92fb38b8a`。

以下はローカル ComfyUI の標準 API への投入例。

```powershell
$graph = Get-Content tools/character-art/bases.api.json -Raw | ConvertFrom-Json -AsHashtable
$job = Invoke-RestMethod http://127.0.0.1:8188/prompt -Method Post -ContentType application/json -Body (@{prompt=$graph} | ConvertTo-Json -Depth 30)
Invoke-RestMethod "http://127.0.0.1:8188/history/$($job.prompt_id)"
```

出力は ComfyUI の `output/particle-world/` に保存される。再パック用の名前は `cuts.json` の `source` に合わせる。

1. `bases.api.json` を実行し、結果を `pw-bases.png` とする。左の男性を座標 `(0, 0, 464, 640)` で切り出し、ComfyUI入力の `particle-world/male-reference.png` に保存する。
2. `female.api.json` を実行し、結果を `pw-female.png` とする。女性を Lanczos で 464×640 にリサイズし、左に男性、右に女性を連結した 928×640 の参照画像を ComfyUI入力の `particle-world/bases.png` に保存する。
3. `variants-a.api.json`、`variants-b.api.json` と `accessories.api.json` を実行する。各出力の目・襟・肩を素体と照合したうえで、切り出し座標と着色領域を指定する。
4. Pillow と NumPy のある制作環境で WebP に変換する。

```sh
python tools/character-art/pack.py path/to/renders tools/character-art/cuts.json assets/characters
```

## パーツを追加する

- 顔を正面に固定し、視線、目の高さ、頭部の中心、肩幅、左上からの光を参照画像に合わせる。まず1枚を生成し、既存パーツと重ねてから追加する。
- `cuts.json` の `crop` はソース座標。出力は各レイヤーで共通の 464×640。 `alpha` は描画するポリゴン、 `chroma` は緑背景を抜く強度範囲、 `dye` はゲーム色を乗せる領域をチャンネル順に定義する。縁は合成結果を見て `feather` で調整する。`warm` は金色の繊維、`shadowDye` は髪や眉の暗部にマスクを絞る。
- カタログの各配列はセーブデータの数値と対応する。新しい選択肢を末尾に追加し、保存時の許容範囲とブラウザテストを更新する。アクセサリーはピンとゴーグルで基準点を共有し、男女別の取り付け位置を持つ。
- 髪の生え際と襟に透けや二重線がないこと、肌と装備に染色境界が出ていないことをキャラクリで確認する。

[ComfyUI Server Routes](https://docs.comfy.org/development/comfyui-server/comms_routes)
