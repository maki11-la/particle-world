# Particle World　永続世界に向けた再監査

対象は [main の f10f5f5](https://github.com/maki11-la/particle-world/tree/f10f5f512019b6686cdac9887676ae272eea0007)。[現行要件](IMPLEMENTATION_REQUIREMENTS.md) と [改善台帳](BACKLOG.md) を照合し、完了した作業も含めて再評価した。ここでの設計・着手順は提案。台帳の完了記録、要件の原文、ゲーム本体は変更していない。

[観察結果](#観察結果) ・ [15件の再確認](#15件の再確認) ・ [熟練度への移行](#熟練度への移行) ・ [再設計案](#再設計案) ・ [実装順序](#実装順序) ・ [検証範囲](#検証範囲) ・ [要件別判定](#要件別判定) ・ [作業別方針](#作業別方針)

## 結論

**今のままでは、自分が作った場所に別の人生で戻り、前の人物の行動が残した歴史の中で暮らすところまで届かない。** 一方、戦闘で家具を壊してアジトに床を作る遊びと、火災が数時間後の物価に響く仕組みは実際につながっている。次の判断基準を「地形を広げ、遠くへ行き、操作人物が変わっても、その場所と変化が一度だけ正しく復元されるか」に置く。

- **先に見直す15件はすべて完了済み。** 現行の小規模な遠征では成立した保存・座標・人物・時間の前提が、永続世界では制約になる。全件を作り直す必要はない。最初は地形の保存先を全体幅から切り離す。
- **手触りに直結する処理は残す。** 実操作の戦闘、移動、建築、物理、価格計算を比較基準にする。アクションの爽快さ、見た目への愛着と実機での操作感は自動試験だけでは判定できない。
- **世界と遠征の終わりを分ける。** クリア・帰還・敗北で変えてよい対象を限定する。既訪地の自動並べ替え（MAP-002）は本世界の標準動作から外す候補。旧配置の読込と任意の挑戦には残す。

### 改善台帳の再評価

[冒頭集計](BACKLOG.md#L13)は過去時点の148件。以下は対象コミットのチェック行を再集計した値。「済」は元の作業範囲を達成した記録。方針は今後その成果をどう使うかを示す。

| 方針 | 件数 | 完了行 | 未完了行 | 判定の意味 |
|---|---:|---:|---:|---|
| 維持 | 49 | 49 | 0 | 現行の挙動と試験を基準に残す。 |
| 拡張 | 56 | 52 | 4 | 中核を残し、入力・対象・適用範囲を広げる。 |
| 再設計 | 15 | 15 | 0 | 保存単位・参照先・寿命のいずれかを先に変える。 |
| 試作 | 10 | 9 | 1 | 比較用または局所実装として保持。本編の一般仕様は未確定。 |
| 統合 | 14 | 7 | 7 | 別の作業の入口や計算を共用。個別の回帰試験は残す。 |
| 廃止 | 1 | 1 | 0 | 現行前提を標準動作から外す提案。既存データは削除しない。 |
| 保留 | 22 | 0 | 22 | 依存関係・方針が決まるまで新規着手を待つ。 |
| **合計** | **167** | **133** | **34** | |

### 現行要件の達成状況

依頼当初の136項目から増えた分も含め、現行の2桁IDを全件採用。優先度は原文どおり。3桁IDの作業数とは母数が異なる。P0の17件が部分実装、1件が確認不能。件数をゲームの完成率には換算しない。

| 判定 | P0 | P1 | P2 | 計 |
|---|---:|---:|---:|---:|
| 実装済み | 36 | 36 | 6 | 78 |
| 部分実装 | 17 | 34 | 13 | 64 |
| 未実装 | 0 | 0 | 4 | 4 |
| 実装不良 | 0 | 0 | 0 | 0 |
| 他の実装で代替可能 | 0 | 1 | 2 | 3 |
| 不要 | 0 | 0 | 0 | 0 |
| 確認不能 | 1 | 0 | 0 | 1 |
| 合計 | 54 | 71 | 25 | 150 |

### 追加方針と進行中の変更

[PR #101](https://github.com/maki11-la/particle-world/pull/101) のMAP-024〜026と [PR #102](https://github.com/maki11-la/particle-world/pull/102) の設計追記は集計外。[生死の設計方針](https://github.com/maki11-la/particle-world/blob/60821c16f0a3570885758fd8414183e4e7ce28d0/IMPLEMENTATION_REQUIREMENTS.md#L20) は4通りを世界全体で採用する。[追加指定](https://github.com/maki11-la/particle-world/blob/4f0409f66b03bb09049bcf4c9e1d3c8ead625141/IMPLEMENTATION_REQUIREMENTS.md#L64) では死亡時の詳細は未決。各地の選択肢・代償・境界判定を保留し、今の復帰処理を維持する。

| 追加目標 | main での判定 | 別途確認した範囲と残り |
|---|---|---|
| MAP-024　実面積の拡張 | 部分実装 | 共有座標と横断あり。#101 で右へ2,480セル増えた。上下・負座標・全幅に依存しない保存が残る。 |
| MAP-025　地形生成 | 部分実装 | main は試験線の生成。#101 は種から8区画を生成。[自然環境→文明→歴史→現地の建物や廃墟](https://github.com/maki11-la/particle-world/blob/4f0409f66b03bb09049bcf4c9e1d3c8ead625141/IMPLEMENTATION_REQUIREMENTS.md#L18) の因果生成は未実装。隣接境界と複数の種での実踏破も要検証。 |
| MAP-026　近傍読込と退避 | 未実装 | #101 も全域を確保。変更を保存して再起動できても、遠隔地をメモリから外し再訪できる証拠にはならない。 |
| 同じ世界で無限に暮らす | 部分実装 | 地形・一部資産・地域状態は残る。探索可能範囲、所有主体、歴史の保存には固定上限がある。 |
| 地域ごとの復活・死亡 | 未実装 | 通行などの法域あり。致死判定と地域の法則は未接続。 |
| 新規作成・子孫や仲間の操作・別地域への転生・本人の蘇生 | 未実装 | 現状の再開からは元の人物と次の人物の関係を表せない。4経路それぞれの検証条件を後述。 |

## 観察結果

### 今の遊びで成立する範囲

| 経路 | 実測と根拠 | 判定上の限界 |
|---|---|---|
| 自分の姿を作って冒険する | [外見編集](tests/browser.cjs)と[通常操作](tests/playthrough.cjs)を確認。後者は種117で5体撃破、装備5個、残HP67で帰還。 | 外見の編集と、世界内で別の人物を作り分ける機能は別。装備や動作中の見え方は要試遊。 |
| 戦闘から建築へ | [QA-003](tests/field-loop.cjs)で木5・金属5を回収し、木5・金属4で床を施工。再開後の床・倉庫・撤去物を確認。荷物画面0回、現地パネル2回、誤発動0回。 | 建築可能な場所には制約がある。新地形でも同じ操作で成立するかを次の合否条件にする。 |
| 歩いて暮らす | [一続きの往復](tests/map018-single-journey.cjs)でホール、工房、遺失物庫、工場、研究所、庁舎を横断。[狭い画面](tests/map023-east-touch.cjs)も確認。 | 本編6地域と試験線の範囲。手続き生成した無限の地形や実機の性能は含まない。 |
| 環境から経済へ | [QA-004](tests/ecology-replay.cjs)で同じ種の植生焼失量だけを変え、下表の差を確認。途中再読込でも決済は重複せず、回復後の土壌は全例100。 | この条件での因果は再現できた。すべての地域・商品の価格へ一般化できるかは未確認。 |
| 政治から行動へ | [QA-005](tests/succession-field-audit.cjs)では警備重視で通行不可、復興重視で可。扉と徒歩の両方で一致し、指導者交代は各1回。**警備の反応はどちらも同じ**。 | 試験は未接続の状態も検出して通過する。反応を変えるべき場面を定めてから期待値を変える。 |
| 操作外の世界 | [研究所の防衛](tests/lab-defense.cjs)では自律的な損傷とプレイヤーへの報酬抑止を確認。 | 住民の復興、輸送、政変までが単一の出来事から連続することは未確認。 |

| 焼失量 | 土壌 | 初回配送（千分単位） | 3時間後の食料（千分単位） | 同時点の価格 |
|---:|---:|---:|---:|---:|
| 0 | 100 | 1,560 | 6,680 | 11 |
| 3 | 106 | 1,743 | 7,046 | 10 |
| 18 | 36 | 0 | 3,500 | 14 |

### 追加検証で分かった制約

**敗北と保存。** [試験用ブラウザー](tests/harness.cjs)で描画ループを止め、冒険シーンのホールと工房でそれぞれHPを1に設定。無敵と受け流しを解除し、セル (91,113) を空にして保存後、[通常の被害処理](index.html#L5589) を1回呼んだ。両方とも `lose`、保存データは読込可能、チェックポイントは消失。再読込するとホールでHP100、通貨37、木11、空セルは維持された。これは内部状態を用いた敗北試験で、復活や永久死亡の証明にはならない。

[recordCheckpoint](index.html#L3037) は地形の取得後にチェックポイントを削除し、決着時は再作成しない。敵の状態、床の未回収品、壁のひび等の扱いが、中断と決着で変わる。[次の遠征](index.html#L3797) の経路やイベント更新も別処理。世界に残す損傷、人物の持ち物、挑戦限定の仕掛けを分けないと、死亡処理の追加で状態を失う。

**所有と互換。** [fresh](expedition.js#L1407) の `world.home` をホールの (92,96) に置き、[readSave](expedition.js#L1623) でJSONを往復させた。`homeOwner` が `player` なら自分の拠点、`security` なら他者の拠点として読める。`person-001` や未知の地域 `new-region` は保存全体が拒否された。新規データに試しに置いた `world.regionRules` と `activePerson` は読込時に消えた。[所有者の検証](expedition.js#L1317) と [地域一覧の検証](expedition.js#L200) を残し、新版への変換と書き戻しの試験を先行する。

**経過時間。** [通常の決済順](index.html#L5136) に合わせてモデルの4処理を呼ぶと、同じ21,600 tickでも次の差が出た。[住民の処理](expedition.js#L949) は経過時間分の欲求を加算し、行動は最後の1回だけ判定する設計。現行の通常プレイで時間が飛ぶ不具合とは判定していない。このまま遠隔更新に使うと、同じ移動時間でも更新頻度で生活が変わる。

| 進め方 | 住民1人あたりの勤務時間 | 各人の空腹値 | ホール食料 |
|---|---:|---:|---:|
| 1時間を6回 | 3 | 16 | 17.360 |
| 6時間を1回 | 0 | 52 | 17.860 |

<details>
<summary>時間差を再現する最小コード（リポジトリ直下で Node.js を使用）</summary>

```js
const M = require('./expedition.js')
for (const n of [1, 6]) {
  const w = M.fresh().world
  const run = {
    states: new Map([['hall', {cleared:true}], ['workshop', {cleared:true}]]),
    archiveOpen: true
  }
  for (let k = 0; k < 6; k += n) {
    M.advanceClock(w.clock, 'hall', M.vegetationPeriod * n)
    M.settleSupply(w, run)
    M.settleResidents(w, run)
    M.settleLeadership(w, run)
    M.settleAssembly(w, false)
  }
  const r = w.ecology.regions[0]
  console.log(n, w.clock.ticks, w.residents.people.map(p => [p.workHours, p.hunger]),
    r.food + r.foodCarry / 1000)
}
```

</details>

## 15件の再確認

main（f10f5f5）と [#101 の 7cfad48](https://github.com/maki11-la/particle-world/tree/7cfad48cca9da09e83a63a4d15bee9d3647fd7a7) を隔離して比較した。後続の4f0409fは要件文書のみの変更。以下の既存試験は両版とも16本すべて通過。#101 は追加で `frontier-world` も通過した。試験のリンクは[作業別方針](#作業別方針)にある。右列は現行の試験が通っても判断できない範囲。

| 作業 | 既存試験で確認したこと | 次の確認点 |
|---|---|---|
| MAP-007 | `survey` で階別の踏破、未発見地の非表示、中断復元、新しい遠征での初期化。 | 人物交代後に既知の土地をどこまで共有するか。 |
| MAP-009 | `run-events` で連続抽選の重複回避、二重取得防止、保存失敗時の取消。 | 帰還で再抽選してよい挑戦と、現地で継続する出来事を分ける。 |
| MAP-017 | `continuous-archive-roof` と `continuous-underpass` で屋根・床下の往復、通行制限を確認。 | 高さ132の外や計算範囲を入れ替えた直後にも、移動が途切れないか。 |
| SAVE-001 | `save` でHP・戦利品の再開、書き出し、復旧、敗北。 | 決着と中断で残るデータが違う。下の比較を参照。 |
| SAVE-002 | `wall-save` で壁の損傷を区画別に保存し、再読込後の次の一撃で開通。 | 敗北で消えるひびを、地形と同じく残す対象にするか。 |
| SAVE-003 | `model` で旧データ移行、敵の並び替え、不正参照の拒否。 | 世界内に二人目の操作人物を格納する経路がない。 |
| SIM-004 | `remote-regions` で遠方の水量、再訪、重複処理の防止。 | 住民の時間差は両版で再現。アプリを閉じている間の進行は別途決定。 |
| TRADE-003 | `logistics` で通行不能時の停止、再開、在庫不足時の部分配送。 | [経路](expedition.js#L854)はホール発・旧遺失物庫着。生成地には路線が増えない。 |
| LIFE-001 | `residents` で商人と整備士の就労、食事、避難、帰還。 | 役職差はある。同じ役職と条件で性格だけが違うと行動が変わるかは未確認。 |
| CIV-002 | `jurisdiction` で人物・住民の通行、取引、仕事と退路。 | 負傷後に地域を移った場合の生死には適用されない。 |
| CIV-003 | `reputation` で所属・会話が敵の反応と履歴に反映。 | 個人の評判と、所属先が変わっても残る組織の評判の区別。 |
| CIV-005 | `organization` で自治会の結成、独立、対立、講和、解散。 | 現行の[一つの自治会](expedition.js#L1176)で代表者が交代しても構成員・領地が残るか。 |
| HOME-005 | `outposts` で拠点別倉庫、建物、所有制限、防衛を確認。 | 旗を立てられる条件と床を置ける条件に差がある。 |
| PHY-010 | `terrain-save` で穴、移動した家具、破損・結合、旧形式を復元。 | 全域を展開せず、隣接する一部だけを退避・復元できるか。 |
| RPG-001 | `legendary-gear` で固有品の再取得抑止、装備効果、保存復元。 | [判定](expedition.js#L1424)は現在の図鑑・荷物・各拠点・市場を参照。別人の荷物にある場合は扱えない。 |

### 通常の再読込と敗北後の差

試験用ブラウザーで描画ループを止め、ホールで踏破列を増やし、背面壁 (35,42) に1回損傷を与え、地面 (91,113) を空にした。固有品を取得し、main は工房、#101 は最遠の `frontier7` に移って旗と木の床を設置。保存・再読込後にホールで敵から致死ダメージを受けて再読込した。部屋の移動、建材の用意、損傷、設置は内部関数を使用。UI操作全体の試験とは区別する。

| 両版の結果 | 通常の再読込後 | 敗北後の再読込 |
|---|---|---|
| アジト・床・地面の穴 | 維持 | 維持 |
| 固有品 | 保持 | 保持。もう一度取得しようとすると `already` |
| ホールの背面壁 | ひびあり、残り耐久1 | 損傷記録なし |
| ホールの踏破記録 | 2列分（ビット値17） | 開始地点の1列分（値1） |
| 操作位置 | 保存した拠点の地域 | ホール |

**生成地での建築。** #101 の種1423022631で追加8区画の各横位置を調べた。人物の左端を0〜303に置き、足元112から障害物を避けて上げた位置で `homeOptions().place` を確認。旗を仮置きし、左右の `buildOptions` のどちらかで木の床を置けるか判定した。旗を置ける1,180候補のうち床も置けるのは648候補。これは単一シード、整地前、各横位置で一つの高さに限る。全世界の建築可能率ではない。

最遠部の (38,78) は旗を置けても、右は平らな足場不足、左は障害物等の制約で床を置けなかった。(0,96) では `placeHome` と `changePart` に成功し、上記の再開後も床が残った。まず旗の設置前に床の設置可否と理由を表示すれば、地形を変えずに失敗を減らせる。支柱を先に作れるようにするか、整地を必要とするかは未決。

## 熟練度への移行

[成長と個体差の追加指定](https://github.com/maki11-la/particle-world/blob/4f0409f66b03bb09049bcf4c9e1d3c8ead625141/IMPLEMENTATION_REQUIREMENTS.md#L64)で熟練度を基本とする方向が示された。現状は[撃破報酬](index.html#L3881)5回ごとに人物レベルが1上がる。これを変更すると次の4点に影響する。

| 接続先 | 今の動作 | 移行時の注意 |
|---|---|---|
| [敵の生成](index.html#L3576) | 人物Lvが1上がるごとに生成時の敵HP倍率が0.04増え、最大1.8倍。 | 建築や製作を練習しただけで敵まで強くなる連動を避ける。 |
| [入手品](index.html#L3889)・[製作品](expedition.js#L1532) | 同じ抽選条件で人物Lv1・3・5・7・21を比較。抽選装備と製作品はともに同じLvで生成された。 | 品物自体の性能と使う人物の熟練を分ける。 |
| [スキル](expedition.js#L1366)・[保存検査](expedition.js#L1629) | 人物Lv3・5・7で各1点。Lv7で3技能を取得した保存を、Lvだけ1に下げると読込拒否。Lv欄の削除も拒否。 | 既存の習得履歴を先に移行する。過去の行動頻度は保存されていないため、一律に各分野の熟練度に換算しない。 |
| [装備強化](expedition.js#L1542)・[常時効果](expedition.js#L1474) | 強化は資材で個体Lvを上げる。装備・セット・技能の補正は同じ経路で加算。 | 既存の個体ID、希少度、特性、固有効果は再利用し、熟練補正と同じ効果を二重加算しない。 |

**最小の比較案**　現行の人物Lvは旧保存の読込用に維持し、まず一つの行動で、成功時にだけ本人の熟練が増える場合を試す。人物レベルを残す役割、熟練の単位・効果・上限は未決。種族の共通特性と個体の能力、希少性の分布も未確定で、現行の外見設定だけから決めない。

## 未決の判断と影響範囲

1. **建築**　斜面で先に支柱を作れるか、整地を求めるか。旗・床・支持の設置順に影響する。
2. **成長**　熟練度導入後も人物Lvに何を担わせるか。技能習得、敵HP、入手品、製作品、旧保存の移行に影響する。
3. **不在時間**　ゲームを閉じている間も時刻を進めるか。進める場合は期間上限と、拠点や住民に起こり得る変化を決める。
4. **記録**　地図・図鑑・年表のどれがプレイヤー共通で、どれが本人の知識か。世界に残る事実と画面で見える範囲を区別する。
5. **操作人物**　本人の生存中に仲間や他の自作人物を操作できるか。交代後のAIと所持品の扱いに影響する。
6. **地域の境界**　負傷地と致死地点が違うときの優先順と例外。危険を事前に知らせる内容に影響する。
7. **権利**　既に相続された物や家を蘇生時にどう扱うか。所有・利用・代表権と固有品の所在に影響する。

上記は未確定。既存の保存を復元できること、同じ物を二重に生成しないこと、設置できない理由を表示することは、回答前でも独立に検証できる。

## 再設計案

### 1　保存する場所と物理計算の範囲

**対象　MAP-007・017、PHY-010、SAVE-001・002・003。** [地形寸法](expedition.js#L360) は310×7×132で286,440セル。[captureTerrain](index.html#L2630) は圧縮していても全域を走査する。[writeSave](index.html#L3071) は前回分と全体JSONを順に localStorage へ書く。[格子の添字上限](world-layout.js#L13) もあり、横幅を増やし続けると保存・物理の両方に響く。

- **座標**　[既存の変換](world-layout.js#L48)を生かす。世界ID、面ID、符号付きの区画座標、区画内位置を保存する。負座標は切り捨て除算を使い、幅を S とすると x = −1 は区画 −1 の S−1。旧地形は [旧セル変換](world-layout.js#L23) で取り込む。政治・生態・死生観の地域境界は保存区画と独立に引けるようにする。
- **生成**　世界の種、生成器の版、面と座標で再現する。隣接地の共通辺は両側から同じ値になるよう生成し、踏破順に依存させない。既存の駅や作品は位置を固定する。未訪問、生成済み、撤去済みを区別し、生成器の更新で建物や採取物を復活させない。
- **物理**　[createWindow](world-layout.js#L100) で近傍を既存ソルバーの添字に変換する。境界をまたぐ部材には記録元を一つだけ持たせ、他方は参照する。移動中の部材は速度・結合・熱・水量を引き継ぎ、引渡しが済むまで元の区画を退避しない。近傍外の全セルを毎フレーム調べない。
- **保存**　最初に旧データ→局所記録→復元の照合を作る。保存量が増える段階でブラウザー標準の IndexedDB を候補とし、変更区画・人物・所有権・処理済みイベントを同じトランザクションで確定する。容量超過・中断時は前の成功世代を開けるようにする。旧データは移行成功を確認するまで保持。無限探索でも端末容量は有限なので、未変更域は再生成、履歴は要約、ユーザーの作品は保護する。容量不足時の通知と書き出しも必要。

### 2　人物と地域のルール

**対象　MAP-009、LIFE-001、CIV-002・003・005、HOME-005、RPG-001。** [プロフィール](expedition.js#L1407) は一人分の外見、装備、技能を世界と一緒に持ち、[拠点](expedition.js#L357) は固定所有者と予備2件に依存する。次の三つを別々に参照できれば、死亡と相続のたびに世界を複製せずに済む。

| 参照 | 引き受ける状態 | 受入条件 |
|---|---|---|
| 世界・場所 | 時刻、地形、建物、地域の法則とその版、歴史 | 操作人物を替えても、改装や政変を巻き戻さない。 |
| 人物・組織 | 生死、記憶、技能、評判、所属、個体ごとの所有・利用権 | 同一の品は一箇所にだけ存在。拠点の利用と譲渡を区別する。 |
| 操作対象・遠征 | 現在の人物ID、入力、再開位置、挑戦の一時状態 | 同じ人物をAIとプレイヤーが同時に動かさない。再開で報酬を再発行しない。 |

[lawDecision](expedition.js#L1276) の通行・就労・取引判定は政治の処理として残す。地域ごとに「場所と時刻から適用される法則を取得 → その法則で可能な結果を判定 → 確定した結果を保存」の順を共有する。自然法則、制度、個人の例外を別々に評価し、制度変更で生死まで変わるのは明示された地域だけにする案。UI表示、徒歩、扉、NPCが同じ判定を参照し、境界を越える前に致死リスクと利用可能な救済を伝える。

致死時は出来事ID、人物ID、発生時刻、位置、適用した地域と規則版、確定済みの結果を記録する。即時復活が許されれば同じ人物を復帰させる。死亡した場合には、死亡の事実を残し、地域ごとに次の経路を許可する。読込や選択の再送で代償を二度徴収しない。

| 死亡後の経路 | 最小の検証 |
|---|---|
| 同じ世界で新規作成 | 新しい人物IDで開始。故人の拠点が世界に残り、利用可否は権利から判定される。 |
| 子孫・仲間の操作 | 存在する人物に操作を移す。その人の履歴と荷物を維持し、元のAIを停止する。 |
| 別地域への転生 | 転生元と先の関係を記録。到着先の許可を確認し、許された記憶・能力だけを引き継ぐ。 |
| 本人の蘇生 | 元の人物IDを復帰させる。死亡から蘇生までの時刻、移動した財産、他人の行動は巻き戻さない。 |

**必須の組合せ試験**　Aが死亡 → 仲間Bを操作 → BがAの家を修繕し固有品を移す → Aを蘇生。各段階で再読込しても、家の修繕は1回、固有品は1個、操作対象は1人、死亡と蘇生は各1件。蘇生後に誰を操作するか、品を誰が持つかはルールに従う。

**まだ固定しない仕様**　境界上や遅延被害で発生地・致死地点・出身地のどれを優先するか、例外の競合、復活の代償と待ち時間、記憶・能力・負債・相続、候補者も転生先もない場合の継続方法。開発用の対照地域で判定を試し、全地域に共通の相続率や復活地点を先に埋め込まない。

### 3　遠方の時間と歴史

**対象　SIM-004、TRADE-003。** 配送元・先を固定の組から地域参照へ移す。近傍は現行の物理、遠方は最終処理時刻と次の配送・収穫・政策変更等の時刻で必要な地域だけを更新する。経過時間を一括で渡したときの差は前述の通り。まず在庫・勤務・所有・死亡・政変について時刻を分割しても結果が一致することを試す。描画外でどの程度の近似を許すか、ゲームを閉じている間も進めるかは未決。

[施設128件](expedition.js#L454)、[地域履歴は各8件](expedition.js#L1003)、[勢力32件](expedition.js#L1123) の直近記録は表示に使える。長期には出来事ID、原因ID、時刻、土地、行為者、結果を残し、集約後も重要事件の由来をたどれるようにする。全粒子の履歴保存は避ける。NPCとプレイヤーの行為から同じ施設・物流処理を呼び、報酬の受取人だけを分ける。

**最終的な通し試験案**　自分で作った人物が生成地に家を建てる。戦闘中の火災で収量が落ち、輸送不足、価格、住民、指導者、通行や現場の反応が変わる。本人が死亡し別人で戻っても、家と政策が残り、現地で原因を追える。無介入の同一シードと比較し、途中再開でも同じ結果になること。現在は経済までと政治以降の個別試験があり、この一連の成立は未確認。

### 要件の不足と優先度の見直し

- **所有と履歴**　BLD-10 と SYS-11 は現行P1。別人で戻る遊びには、誰が建てたか、いつ誰に移ったかを判別できる最小部分をP0相当に上げる。登記制度や全年代の閲覧画面は後回しにできる。
- **生成と再現性**　ENG-11 は現行P1。生成済みの場所を同じ位置に戻せることはMAP-025の前提なので、種・版・座標の再現性だけ先に扱う。WLD-01の成功だけでは地図の広さを評価できない。
- **自由建築と地域差**　BLD-01の「任意の場所」と地域の建築規制が衝突し得る。物理的に設置可能か、法的に許されるか、違反した場合に何が起こるかを分けて試す。設置禁止と違法建築のどちらを採るかは地域ごとの未決事項。
- **設定と生成**　[追加回答](https://github.com/maki11-la/particle-world/blob/4f0409f66b03bb09049bcf4c9e1d3c8ead625141/IMPLEMENTATION_REQUIREMENTS.md#L60)で人間の創造に特別な条件は不要と確定。何が創造に当たり、異なる解釈がどう競合するかは未決。自動生成地、NPCの建造物、人物の作品の由来を追えるようにしておき、由来から実在性や消滅条件を決めつけない。
- **重複**　ACT-01・13・14の入力試験、BLD-14とWLD-11の建築処理、SYS-04〜07と各分野の決済はそれぞれ共有できる。機能の存在、別システムへの波及、再読込後の持続は別々に合否を記録する。

## 実装順序

[台帳先頭](BACKLOG.md#L5) のCBT-005に先行して、#101 の地形拡張を優先する。下表は依存順であり、追加の作業IDを発行しない。各段階で動作する状態を残す。

| 順 | 既存作業と共通化 | 次へ進める条件 |
|---|---|---|
| 1 | **MAP-024 の残り**。#101 の横拡張を再利用し、旧地形と生成地に共通する局所座標の保存・読込を1境界で試す。 | 旧セーブを開き、既存の外側と上下に移動。負座標や境界で破壊・施工し、再起動後も旧建物と変更箇所が一致。 |
| 2 | MAP-025。生成器の版、種、隣接境界、到達判定を共用。 | 左右・上下で生成順を反転しても接続。複数の種で実際に移動し、建築できる。 |
| 3 | MAP-026、PHY-010、SIM-004。近傍の入替、変更分の保存、遠方の時間を接続。 | 離れてから帰る。境界の部材・水・倉庫に欠損や複製がない。中断復旧に成功し、訪問数に比例して常駐セル数が増えない。 |
| 4 | SAVE-003、LIFE-001、HOME-005、RPG-001。既存の1人と仲間1人で人物・権利の参照を導入。 | 旧所有者を移行し、AIと操作を交代。拠点、評判、固有品の帰属を区別できる。 |
| 5 | CIV-002、MAP-009。対照的な2地域で致死時の処理を試し、死亡後の4経路を1本ずつ接続。 | 境界・ルール変更・再開を挟み、上のAとBの試験を通す。 |
| 6 | TRADE-003、CIV-003・005、QA-004・005。遠方の物流、住民、政変、警備の反応を接続。 | 火災から別人の再訪まで通る。通行制限を画面で理解でき、安全に引き返せる。 |

**工数の抑え方**　座標変換、既存物理、地形圧縮、入力、Playwright試験を流用する。現時点で物理エンジンや汎用ルールエンジンの置換を正当化する比較結果はない。保存層に複数ストアの移行処理が増えたときだけ、標準APIとOSSの [idb](https://github.com/jakearchibald/idb) の保守コストを比較する。UI上の予告と実行時判定は共通化し、デモ専用の姿勢や荷台を本編へ一括移植しない。CHRの12件は指示どおり保留。性能改善は既存の別枠と重複させず、各段階で測定する。

## 検証範囲

**main の機能試験は重複を除いた87本中86本通過。** 全スイートは未実行。Linux x64、Node.js 24.22.3、Playwrightから環境の Chromium 156.0.8078.79 をヘッドレスで起動した。外観の品質、スマホ実機、長期間の運用、公開環境での再現は評価外。

[guard-restore](tests/guard-restore.cjs#L53) は保存を仕込むURLが404となり、検証前に `ERR_HTTP_RESPONSE_CODE_FAILURE` で停止。作業場所の外に複製し、読込先のパスを調整、準備用の2箇所を同一オリジンで200を返す `/README.md` に変更すると同じ検証内容が通った。元の試験は未通過のまま。試験用サーバーに空のHTMLを返す経路を用意し、元の環境でも再確認する。

<details>
<summary>main で実行した87本（各行の名前を node tests/名前.cjs で実行）</summary>

```text
affix-reroll
agriculture
archive
browser
cascade
climate
combat-posture
construction
context-input
context-preview
continuous-archive-roof
continuous-combat-flow
continuous-underpass
crafting
debris
ecology-replay
economy
enemy-terrain-route
equipment
expansion
expedition-input
extraction
facility-ledger
factions
factory-boss
field-cache
field-loop
field-market
field-membership
field-services
field-workbench
footing
fracture-fx
gear-sets
guard-restore
home
inventory-flags
jurisdiction
keyboard
lab-defense
legendary-gear
lifestyle
load-contact
logistics
map018-lab-ruin-combat
map018-single-journey
map023-east-touch
market
materials
model
movement-combat-collapse
organization
outposts
overflow
passive-skills
playthrough
regional-culture
regional-journey
remote-regions
renovation
replay-determinism
reputation
residents
rotated
ruin-cellar
ruin-stairs
run-events
salvage
save
settlements
skill-tree
soil
sprinkler
steam
storage
succession
succession-field-audit
survey
terrain-save
terrain-traverse
trial-course
utilities
vegetation
wall-save
wildlife
world-clock
world-layout
```

</details>

**#101 の初回確認は6本通過。** [8addfdd](https://github.com/maki11-la/particle-world/tree/8addfddc056f59bc10e8b5c37a3837d0d0e0c3d6) を隔離して `frontier-world`、`world-layout`、`terrain-save`、`continuous-underpass`、`continuous-archive-roof`、`map018-single-journey` を実行。[追加試験](https://github.com/maki11-la/particle-world/blob/8addfddc056f59bc10e8b5c37a3837d0d0e0c3d6/tests/frontier-world.cjs) は旧7地域相当のデータから試験線を出発し、右の8区画をキー入力で横断。最遠部で直接 `put` したセルと種、現在地が再読込後も一致した。この試験では攻撃・施工は対象外。床の施工は[追加検証](#通常の再読込と敗北後の差)で確認した。[生成器](https://github.com/maki11-la/particle-world/blob/8addfddc056f59bc10e8b5c37a3837d0d0e0c3d6/expedition.js#L185) は8区画限定で、[初期化](https://github.com/maki11-la/particle-world/blob/8addfddc056f59bc10e8b5c37a3837d0d0e0c3d6/index.html#L3822) 時に全区画を生成する。格子は4,650×132の613,800セル。mainの約2.14倍で、同じ率の処理時間増を意味しない。

### 性能

main で別途 [`node tests/profile.cjs reaudit`](tests/profile.cjs) を実行。1280×800、各場面2.2秒の準備と5秒の計測。idle・adventure は55 FPS以上、フレーム時間の95パーセンタイル（p95）18.5 ms以下、残りは30 FPS以上、p95が34 ms以下。**3場面で未達、終了コード1**。

| 場面 | FPS | p95 (ms) | 最大 (ms) | 結果 |
|---|---:|---:|---:|---|
| idle | 60.0 | 16.7 | 16.8 | 達成 |
| impacts | 31.6 | 83.2 | 250.0 | p95超過 |
| debris | 30.3 | 83.3 | 133.3 | p95超過 |
| fire | 57.8 | 16.8 | 66.7 | 達成 |
| water | 58.8 | 16.7 | 33.4 | 達成 |
| adventure | 53.6 | 16.8 | 150.0 | FPS不足 |

移動キーから描画処理まで6標本で最大35.2 ms。ディスプレイへの表示時間は含まない。単一環境の短い計測なので劣化原因は特定できない。次回は同一環境で境界通過、崩落、保存を分け、p95・最大停止時間・JSヒープ・保存量を旧版と比較する。平均FPSだけでは破壊時の停止を見落とす。

## 要件別判定

「実装済み」は現行要件の範囲で操作結果・状態変化・試験記録を照合できたもの。「部分実装」は対象が限定されるか必要な接続が残るもの。「未実装」は目的の動作が見当たらないもの。「実装不良」は要件に直接反する動作を再現した場合。性能未達と試験準備の失敗は上に明記した。「他の実装で代替可能」は目的を限定して既存処理を使う提案。「不要」は目的自体を外す場合。「確認不能」は判定基準や証拠が不足する場合。未実装行のリンクは拡張候補。問題のない行は現行動作を維持する。


### ACT 戦闘と移動

| 要件ID | 優先 | 内容 | 判定 | 主な実装箇所・関連作業 | 根拠・必要な対応 |
|---|---|---|---|---|---|
| ACT-01 | P0 | 移動・ジャンプ・ダッシュ（3系統入力に統合） | 実装済み | [`expeditionMoveTap`](index.html#L7144) ・ [INPUT-001](BACKLOG.md#L61) | 方向二度押しと状況入力。旧キーも併用可。 |
| ACT-02 | P0 | 銃撃と照準操作 | 実装済み | [`setRangedAim`](index.html#L3147) ・ [CBT-013](BACKLOG.md#L114) | 手動角と自動復帰を実射試験で照合。 |
| ACT-03 | P0 | 近接攻撃 | 実装済み | [`sweptActorContact`](index.html#L5797) ・ [QA-003](BACKLOG.md#L80) | 近接で命中、撃破、回収まで到達。 |
| ACT-04 | P0 | パリィと自動反撃 | 実装済み | [`automaticParryCounter`](index.html#L5576) ・ [RPG-005](BACKLOG.md#L242) | 成功時の反撃と装備補正を確認。 |
| ACT-05 | P0 | 武器ごとに異なる戦闘モーション | 部分実装 | [`swingPose`](index.html#L1015) ・ [CBT-014](BACKLOG.md#L42) | 構えの差はある。試遊の姿勢を本編で比較してから採否判断。 |
| ACT-06 | P0 | 衝撃・反動・ノックバック | 実装済み | [`actorImpactDamage`](index.html#L5878) ・ [PHY-002](BACKLOG.md#L195) | 接触と反作用が既存の人物処理へ届く。 |
| ACT-07 | P0 | 撃破後のラグドール物理演算 | 実装済み | [`createRagdoll`](expedition-combat.js#L8) ・ [PHY-003](BACKLOG.md#L196) | 撃破後の身体が地形に衝突。永続遺体とは別。 |
| ACT-08 | P1 | 遠近両対応の特殊武器 | 実装済み | [`stepWeaponSpecials`](index.html#L3218) ・ [CBT-013](BACKLOG.md#L114) | 距離と操作の異なる特殊動作を確認。 |
| ACT-09 | P1 | 敵の行動・戦闘スタイルの多様化 | 実装済み | [`combatStep`](index.html#L5900) ・ [CBT-010](BACKLOG.md#L217) | 通常敵に加えて任意の強敵とボス。地域差は別途。 |
| ACT-10 | P0 | 戦闘中のシームレスな装備取得 | 実装済み | [`collectDrop`](index.html#L3898) ・ [LOOT-001](BACKLOG.md#L179) | 自動回収と満杯時の保留を維持。 |
| ACT-11 | P1 | 敵同士・勢力同士の自律戦闘 | 部分実装 | [`stepLabDefense`](index.html#L5191) ・ [CIV-007](BACKLOG.md#L79) | 研究所だけで成立。勢力間と住民は未接続。 |
| ACT-12 | P0 | 地形や物質を利用した戦闘 | 実装済み | [`damageFromDebris`](index.html#L5863) ・ [PHY-003](BACKLOG.md#L196) | 落下物と地面の挟圧が撃破に届く。 |
| ACT-13 | P0 | 移動・攻撃・状況アクションの3系統の共通入力 | 実装済み | [`action`](index.html#L7152) ・ [INPUT-001](BACKLOG.md#L61) | 3系統で通常操作。入力機器ごとの旧割当も保持。 |
| ACT-14 | P0 | 状況アクション候補の判定・選択・事前表示・誤発動防止 | 実装済み | [`chooseContextOnPress`](index.html#L5054) ・ [INPUT-002](BACKLOG.md#L62) | 候補予告、押下時の再評価、誤発動防止。 |
| ACT-15 | P0 | 地形に応じたパルクール（個別の技は暫定） | 部分実装 | [`expeditionLedge`](index.html#L528) ・ [MOVE-001](BACKLOG.md#L65) | 段差越えは本編、低い道と移動床は試遊。選択する経路を比較。 |
| ACT-16 | P0 | 破壊・瓦礫・建築で変わる移動経路と物理判定の連動 | 実装済み | [`stableLedgeFooting`](index.html#L504) ・ [MOVE-001](BACKLOG.md#L65) | 瓦礫と自作床の支持消失に反応。 |
| ACT-17 | P1 | パルクールと戦闘の共存・移動の連続性 | 部分実装 | [`refreshExpeditionContext`](index.html#L5048) ・ [MOVE-002](BACKLOG.md#L76) | 崩落中の入力と表示は確認。試作技との連続性は未確認。 |

### PHY 物理と環境

| 要件ID | 優先 | 内容 | 判定 | 主な実装箇所・関連作業 | 根拠・必要な対応 |
|---|---|---|---|---|---|
| PHY-01 | P0 | 粒子単位の物質管理 | 実装済み | [`put`](index.html#L281) ・ [QA-003](BACKLOG.md#L80) | 格子の材質と所有を更新。局所座標でも保つ。 |
| PHY-02 | P0 | 物質ごとの密度・強度・摩擦 | 実装済み | [`strengthAt`](index.html#L669) ・ [PHY-001](BACKLOG.md#L194) | 材質別の質量と強度、[接触面の摩擦](index.html#L6366)を維持。 |
| PHY-03 | P0 | 衝撃伝播 | 実装済み | [`waveDamage`](index.html#L716) ・ [PHY-002](BACKLOG.md#L195) | 結合グラフで伝播。領域の境界をまたぐ場合は未試験。 |
| PHY-04 | P0 | 亀裂・破断・変形 | 部分実装 | [`supportFracture`](index.html#L6245) ・ [PHY-013](BACKLOG.md#L115) | 破断と荷重表現あり。変形後の衝突形状は別に確認。 |
| PHY-05 | P0 | 建築物の構造強度・支持関係 | 実装済み | [`collectStackLoads`](index.html#L6444) ・ [PHY-001](BACKLOG.md#L194) | 上段から支持点へ荷重が届く。 |
| PHY-06 | P0 | 部分崩壊・連鎖倒壊 | 実装済み | [`groupStep`](index.html#L6975) ・ [PHY-001](BACKLOG.md#L194) | 支持を切ると上段が落ち、非燃焼の総量を維持。 |
| PHY-07 | P0 | 燃焼・延焼・熱伝導 | 実装済み | [`burnStep`](index.html#L6696) ・ [QA-004](BACKLOG.md#L81) | 接触発火と植生焼失まで確認。 |
| PHY-08 | P1 | 水・液体の流体演算 | 部分実装 | [`waterRelax`](index.html#L2408) ・ [HOME-004](BACKLOG.md#L133) | 局所の水滴と遠隔の量を併用。境界を越える流量未検証。 |
| PHY-09 | P1 | 煙・気体・風圧 | 部分実装 | [`oxygenStep`](index.html#L6546) ・ [SIM-005](BACKLOG.md#L142) | 換気・酸素・煙を近似。一般の気圧系はない。 |
| PHY-10 | P0 | 爆発・圧力伝播 | 実装済み | [`advanceShock`](index.html#L6728) ・ [PHY-003](BACKLOG.md#L196) | 衝撃波による分割と移動を利用。 |
| PHY-11 | P1 | 配管・電線・設備の機能と破損 | 実装済み | [`utilityNetwork`](index.html#L4292) ・ [HOME-004](BACKLOG.md#L133) | 給水と給電の停止・復旧。端子間の局所接続に限定。 |
| PHY-12 | P1 | 外装・内装・設備のレイヤー分離 | 部分実装 | [`toggleUtilitySection`](index.html#L4479) ・ [HOME-004](BACKLOG.md#L133) | 断面表示あり。外壁、室内と設備の独立した編集層は不足。 |
| PHY-13 | P1 | 瓦礫の堆積・移動・再利用 | 部分実装 | [`recoverFurniture`](index.html#L4629) ・ [PHY-011](BACKLOG.md#L127) | 家具由来を回収。任意の破片への一般化は未確認。 |
| PHY-14 | P2 | 物質間の化学反応 | 他の実装で代替可能 | [`thermalStep`](index.html#L6953) ・ [SIM-005](BACKLOG.md#L142) | まず既存の燃焼・冷却・融解を利用。追加反応は遊びから定義。 |
| PHY-15 | P0 | 物理現象から自然発生する演出 | 実装済み | [`emitRubbleDust`](index.html#L7077) ・ [PHY-006](BACKLOG.md#L199) | 実際の破断に付随して破片と粉塵が出る。 |
| PHY-16 | P0 | 人物・物体・建築物への衝撃処理の共通化 | 部分実装 | [`contactImpulse`](index.html#L871) ・ [PHY-013](BACKLOG.md#L115) | 入力を共有しても対象別に計算が残る。共通化は単位と検証まで。 |

### CHR キャラクター

| 要件ID | 優先 | 内容 | 判定 | 主な実装箇所・関連作業 | 根拠・必要な対応 |
|---|---|---|---|---|---|
| CHR-01 | P0 | 顔・髪型・髪色の変更 | 実装済み | [`editor`](expedition-ui.js#L1243) ・ [外見試験](tests/browser.cjs) | パーツと色を選び再描画。 |
| CHR-02 | P1 | 身長・体格の変更 | 部分実装 | [`editor`](expedition-ui.js#L1243) ・ [CHR-004](BACKLOG.md#L257) | 体型3種。独立した身長設定なし。 |
| CHR-03 | P1 | 衣服・装飾品の変更 | 実装済み | [`editor`](expedition-ui.js#L1243) ・ [CHR-005](BACKLOG.md#L258) | 服、装飾の位置・角度・色を設定可能。 |
| CHR-04 | P1 | 装備の外見反映 | 部分実装 | [`index.html L1900`](index.html#L1900) ・ [CHR-010](BACKLOG.md#L263) | 手持ち表現はある。防具等を含む外見の網羅は未確認。 |
| CHR-05 | P0 | ドットキャラクターへの設定反映 | 部分実装 | [`index.html L1900`](index.html#L1900) ・ [CHR-010](BACKLOG.md#L263) | 肌、髪や装飾の一部を描画。全設定の一致は未確認。 |
| CHR-06 | P0 | 高品質な2D立ち絵 | 確認不能 | [`character-portrait.js L78`](character-portrait.js#L78) ・ [CHR-012](BACKLOG.md#L265) | 読み込み可能でも品質の基準・目視承認がない。 |
| CHR-07 | P0 | 立ち絵とゲーム内キャラの設定同期 | 部分実装 | [`editor`](expedition-ui.js#L1243) ・ [CHR-010](BACKLOG.md#L263) | 同じ外見データを参照。部位ごとの反映範囲が異なる。 |
| CHR-08 | P0 | キャラクター設定の保存・再編集 | 実装済み | [`restore`](expedition.js#L1594) ・ [SAVE-001](BACKLOG.md#L180) | 保存・復元と再編集。複数人物は別課題。 |
| CHR-09 | P2 | 表情・状態の立ち絵反映 | 未実装 | [`editor`](expedition-ui.js#L1243) ・ [CHR-011](BACKLOG.md#L264) | 手動の表情選択のみ。状態連動を確認できず。 |
| CHR-10 | P2 | NPCとの外見生成システム共通化 | 実装済み | [`residentPanel`](expedition-ui.js#L735) ・ [LIFE-001](BACKLOG.md#L152) | 住民にも共通の立ち絵描画を利用。 |

### BLD 拠点

| 要件ID | 優先 | 内容 | 判定 | 主な実装箇所・関連作業 | 根拠・必要な対応 |
|---|---|---|---|---|---|
| BLD-01 | P0 | 任意の場所への建築 | 部分実装 | [`homeOptions`](index.html#L3957) ・ [MAP-012](BACKLOG.md#L128) | 安全・法域・クリア条件と旗の制約。任意地形への拡張は残る。 |
| BLD-02 | P0 | 壁・床・天井・柱の設置 | 実装済み | [`changePart`](index.html#L4115) ・ [HOME-002](BACKLOG.md#L130) | 4種を設置、撤去、再破壊。配置枠は限定。 |
| BLD-03 | P0 | 既存建築物の改装 | 部分実装 | [`renovateStation`](index.html#L3771) ・ [HOME-006](BACKLOG.md#L131) | 既存の駅舎の補修・補強まで。任意の構造編集は未確認。 |
| BLD-04 | P1 | 地形掘削・地下建築 | 部分実装 | [`generateCellar`](index.html#L3612) ・ [MAP-016](BACKLOG.md#L77) | 特定の地下室で掘削・施工。新規生成域は未対応。 |
| BLD-05 | P1 | 家具・内装の配置 | 部分実装 | [`furnitureCells`](expedition.js#L328) ・ [HOME-003](BACKLOG.md#L132) | 家具配置と撤去あり。旗との距離と個数に制約。 |
| BLD-06 | P1 | 電力・水道などの設備設置 | 実装済み | [`operateUtility`](index.html#L4341) ・ [HOME-004](BACKLOG.md#L133) | 設置・接続・資材による修理。 |
| BLD-07 | P0 | アイテム・武器・資材の保管 | 実装済み | [`transfer`](expedition.js#L1515) ・ [HOME-001](BACKLOG.md#L129) | 携帯品と倉庫を往復、建材は共通残高。相続時は分離が必要。 |
| BLD-08 | P1 | 瓦礫・建材の回収と再利用 | 部分実装 | [`furnitureSalvagePlan`](index.html#L4609) ・ [FIELD-002](BACKLOG.md#L64) | 残骸から床へ再利用。対象は主に家具。 |
| BLD-09 | P1 | 武器・アイテムの製作設備 | 実装済み | [`commitFieldCraft`](index.html#L4542) ・ [FIELD-004](BACKLOG.md#L74) | 作業台から費用確認と確定。 |
| BLD-10 | P1 | 土地・建物の所有権 | 部分実装 | [`ownedBase`](expedition.js#L359) ・ [HOME-005](BACKLOG.md#L134) | 固定の所有区分。土地境界・人物別の譲渡がない。 |
| BLD-11 | P2 | NPCの居住・雇用 | 部分実装 | [`residentReport`](expedition.js#L935) ・ [LIFE-001](BACKLOG.md#L152) | 住居・職場は設定済み。拠点への雇用は未確認。 |
| BLD-12 | P1 | 防衛設備 | 実装済み | [`fireHomeDefense`](index.html#L4351) ・ [HOME-005](BACKLOG.md#L134) | 所有・電力状態に応じた拠点防衛。 |
| BLD-13 | P1 | アジトの複数所有 | 実装済み | [`allBases`](expedition.js#L358) ・ [HOME-005](BACKLOG.md#L134) | 現在は主拠点と予備2件まで。 |
| BLD-14 | P2 | アジトから集落への発展 | 未実装 | [`settleResidents`](expedition.js#L949) ・ [LIFE-004](BACKLOG.md#L86) | 移住と定住はするが新規の建設・集落生成は未接続。 |
| BLD-15 | P0 | 建築物の物理法則の共通化 | 実装済み | [`installPart`](index.html#L4055) ・ [HOME-002](BACKLOG.md#L130) | 同じ格子と支持・破断処理へ接続。 |

### WLD 探索

| 要件ID | 優先 | 内容 | 判定 | 主な実装箇所・関連作業 | 根拠・必要な対応 |
|---|---|---|---|---|---|
| WLD-01 | P0 | 複数マップ間の移動 | 実装済み | [`switchExpeditionRoom`](index.html#L3580) ・ [MAP-018](BACKLOG.md#L34) | 通常6地域と例外入口。無限生成とは別の到達点。 |
| WLD-02 | P0 | 奥行き方向へのエリア移動 | 実装済み | [`expNearestDoor`](index.html#L3427) ・ [MAP-008](BACKLOG.md#L231) | 別面への明示入口を保持。 |
| WLD-03 | P1 | 都市・農村・森林・荒野・地下 | 部分実装 | [`generateCellar`](index.html#L3612) ・ [MAP-016](BACKLOG.md#L77) | 駅・工場・地下等。農村・森林・荒野までの連続生成なし。 |
| WLD-04 | P0 | 建物内部への進入 | 実装済み | [`expEnter`](index.html#L3596) ・ [MAP-013](BACKLOG.md#L226) | 建物内の区画へ進入・退出。 |
| WLD-05 | P1 | 複数階層の建築物 | 実装済み | [`stepFloorLift`](index.html#L3487) ・ [MAP-015](BACKLOG.md#L67) | 階段と昇降機で上下移動。 |
| WLD-06 | P1 | 時間経過・昼夜 | 実装済み | [`advanceClock`](expedition.js#L428) ・ [SIM-003](BACKLOG.md#L140) | 共通時計の進行、昼夜、再開。 |
| WLD-07 | P2 | 天候・気温 | 部分実装 | [`regionalClimate`](expedition.js#L216) ・ [SIM-005](BACKLOG.md#L142) | 気温と換気。降雨等は未実装。 |
| WLD-08 | P1 | 地域ごとの資源分布 | 部分実装 | [`freshEcology`](expedition.js#L506) ・ [LAND-001](BACKLOG.md#L146) | 地域ごとの植生・食料。新地域の資源分布は未定。 |
| WLD-09 | P0 | 破壊・建築結果の永続化 | 実装済み | [`captureTerrain`](index.html#L2630) ・ [PHY-010](BACKLOG.md#L202) | 固定領域内で穴・破断・建築を復元。熱や速度は対象外。 |
| WLD-10 | P1 | プレイヤー不在地域の状態更新 | 部分実装 | [`settleEcology`](expedition.js#L739) ・ [SIM-004](BACKLOG.md#L141) | 生産と水は更新。遠方の剛体・戦闘は停止。 |
| WLD-11 | P2 | NPCによる建築・復興・開拓 | 未実装 | [`settleResidents`](expedition.js#L949) ・ [LIFE-004](BACKLOG.md#L86) | 自律的な建設・開拓は確認できず。 |
| WLD-12 | P1 | 多様な文明・地形・社会・資源・戦闘環境の共存と地域間の相互作用 | 部分実装 | [`regionalCulture`](expedition.js#L803) ・ [SIM-006](BACKLOG.md#L78) | 差異と配送は確認。異なる文明の相互発展は未接続。 |

### ECO 生態系

| 要件ID | 優先 | 内容 | 判定 | 主な実装箇所・関連作業 | 根拠・必要な対応 |
|---|---|---|---|---|---|
| ECO-01 | P1 | 植物の成長・繁殖 | 部分実装 | [`vegetationRate`](expedition.js#L534) ・ [LAND-001](BACKLOG.md#L146) | 再生量はある。個体の繁殖・分布は集計で近似。 |
| ECO-02 | P1 | 土壌の肥沃度 | 実装済み | [`soilFertility`](expedition.js#L542) ・ [LAND-002](BACKLOG.md#L147) | 灰の増減と劣化を肥沃度に反映。 |
| ECO-03 | P1 | 燃焼後の灰と土壌変化 | 実装済み | [`burnVegetation`](expedition.js#L547) ・ [QA-004](BACKLOG.md#L81) | 実際の炎から土壌まで到達。 |
| ECO-04 | P2 | 水分・気温による成長変化 | 実装済み | [`farmYield`](expedition.js#L576) ・ [LAND-003](BACKLOG.md#L148) | 給水・気温・稼働率が時間収量を変える。 |
| ECO-05 | P1 | 農業生産 | 実装済み | [`settleEcology`](expedition.js#L739) ・ [QA-004](BACKLOG.md#L81) | 農地と収量、在庫を時間で接続。 |
| ECO-06 | P2 | 動物の生息・繁殖 | 部分実装 | [`wildlifeDay`](expedition.js#L703) ・ [LAND-004](BACKLOG.md#L155) | 地域個体数の採食と繁殖まで。空間移動なし。 |
| ECO-07 | P2 | 食物連鎖 | 部分実装 | [`growWithWildlife`](expedition.js#L714) ・ [LAND-004](BACKLOG.md#L155) | 植生・草食・捕食の集計。個体間相互作用は未確認。 |
| ECO-08 | P1 | 森林の自然再生 | 他の実装で代替可能 | [`changeVegetation`](expedition.js#L528) ・ [LAND-001](BACKLOG.md#L146) | 回復量の目的には地域植生を流用。個々の樹木再建は別。 |
| ECO-09 | P2 | 土壌劣化・砂漠化 | 部分実装 | [`soilGrowth`](expedition.js#L543) ・ [LAND-002](BACKLOG.md#L147) | 過剰焼失で再生低下。砂漠への地形遷移はなし。 |
| ECO-10 | P1 | 生態系による資源量の変動 | 実装済み | [`harvestVegetation`](expedition.js#L780) ・ [LAND-001](BACKLOG.md#L146) | 採取、消費と再生が同じ資源残高を使う。 |

### ECN 経済

| 要件ID | 優先 | 内容 | 判定 | 主な実装箇所・関連作業 | 根拠・必要な対応 |
|---|---|---|---|---|---|
| ECN-01 | P1 | 資源の生産・消費 | 実装済み | [`consumeDailyFood`](expedition.js#L619) ・ [TRADE-001](BACKLOG.md#L149) | 食料の生産・需要・不足を集計。 |
| ECN-02 | P1 | 地域ごとの物資在庫 | 実装済み | [`economyReport`](expedition.js#L680) ・ [TRADE-001](BACKLOG.md#L149) | 地域別に食料を保持。複数品目は未対応。 |
| ECN-03 | P1 | 需要・供給による価格変動 | 実装済み | [`marketQuote`](expedition.js#L820) ・ [QA-004](BACKLOG.md#L81) | 需給により提示額が変動。売買成立は別。 |
| ECN-04 | P1 | 地域間交易・物流 | 部分実装 | [`settleSupply`](expedition.js#L880) ・ [TRADE-003](BACKLOG.md#L151) | 1路線・1品目。多拠点の経路選択が残る。 |
| ECN-05 | P1 | 店舗・市場 | 実装済み | [`marketTrade`](expedition.js#L839) ・ [TRADE-002](BACKLOG.md#L150) | 固定店の売買と拒否・復元。補充は限定。 |
| ECN-06 | P2 | NPCの職業・労働 | 部分実装 | [`settleResidents`](expedition.js#L949) ・ [LIFE-001](BACKLOG.md#L152) | 職業と勤務時間あり。生産量への寄与は未確認。 |
| ECN-07 | P1 | 建築物・設備による生産能力 | 実装済み | [`facilityRates`](expedition.js#L484) ・ [LAND-003](BACKLOG.md#L148) | 稼働率と給水が農業に影響。 |
| ECN-08 | P1 | 物流寸断による物資不足 | 実装済み | [`supplyState`](expedition.js#L863) ・ [TRADE-003](BACKLOG.md#L151) | 遮断時に便停止、再開時の繰越なし。 |
| ECN-09 | P2 | 技術水準による生産性の変化 | 他の実装で代替可能 | [`regionalRecipe`](expedition.js#L804) ・ [CIV-006](BACKLOG.md#L164) | 地域別の投入量割引で代替。技術発展は別。 |
| ECN-10 | P2 | 経済状況による人口移動 | 実装済み | [`settlementReport`](expedition.js#L941) ・ [LIFE-002](BACKLOG.md#L153) | 不足から定住・帰還まで。対象2名。 |

### POL 政治

| 要件ID | 優先 | 内容 | 判定 | 主な実装箇所・関連作業 | 根拠・必要な対応 |
|---|---|---|---|---|---|
| POL-01 | P1 | 複数の国家・組織 | 実装済み | [`freshPolity`](expedition.js#L1238) ・ [CIV-001](BACKLOG.md#L159) | 2勢力を区別し指標を保持。 |
| POL-02 | P1 | 領土・支配地域 | 実装済み | [`territoryOwner`](expedition.js#L1230) ・ [CIV-005](BACKLOG.md#L163) | 所属地域と自治変更を参照。 |
| POL-03 | P1 | 指導者・統治機構 | 実装済み | [`leaderName`](expedition.js#L1084) ・ [CIV-004](BACKLOG.md#L162) | 支配者名と後継者を反映。 |
| POL-04 | P1 | 統治力・軍事力・経済力 | 部分実装 | [`factionReport`](expedition.js#L1287) ・ [CIV-001](BACKLOG.md#L159) | 指標を計算・表示。軍事力から勢力行動への接続は限定。 |
| POL-05 | P1 | 勢力間の友好・敵対関係 | 部分実装 | [`factionStance`](expedition.js#L1133) ・ [CIV-003](BACKLOG.md#L161) | 関係値と反応あり。自律外交は未確認。 |
| POL-06 | P1 | 法律・犯罪判定 | 部分実装 | [`lawDecision`](expedition.js#L1276) ・ [CIV-002](BACKLOG.md#L160) | 入域・仕事・取引を制限。違反履歴・処罰は未実装。 |
| POL-07 | P1 | 指導者死亡時の継承・権力変動 | 部分実装 | [`settleLeadership`](expedition.js#L1103) ・ [QA-005](BACKLOG.md#L82) | 初代の交代と政策変更まで。再継承と警備への直接反映が残る。 |
| POL-08 | P2 | 内乱・独立・国家分裂 | 部分実装 | [`settleAssembly`](expedition.js#L1213) ・ [CIV-005](BACKLOG.md#L163) | 自治会の独立・対立。既存国家の分裂は未対応。 |
| POL-09 | P2 | 国家間の戦争 | 未実装 | [`organizationState`](expedition.js#L1196) ・ [CIV-009](BACKLOG.md#L88) | 対立状態のみ。国家間の戦争の進行は確認できず。 |
| POL-10 | P2 | 国家の成立・滅亡 | 部分実装 | [`assemblyAction`](expedition.js#L1202) ・ [CIV-005](BACKLOG.md#L163) | 一自治会の成立と消滅。一般の国家には未展開。 |
| POL-11 | P1 | 領土変化に伴う法律の変更 | 実装済み | [`lawDecision`](expedition.js#L1276) ・ [CIV-002](BACKLOG.md#L160) | 所有勢力と政策による通行変化を確認。 |
| POL-12 | P1 | プレイヤーによる勢力への所属 | 実装済み | [`joinFaction`](expedition.js#L1155) ・ [FIELD-003](BACKLOG.md#L73) | 現地で加入・辞退。操作人物別の所属は未対応。 |
| POL-13 | P2 | プレイヤーによる新勢力の形成 | 部分実装 | [`assemblyAction`](expedition.js#L1202) ・ [CIV-005](BACKLOG.md#L163) | 一組織の形成と独立。複数世代・複数組織は未確認。 |
| POL-14 | P2 | 技術・文化・思想の地域差 | 部分実装 | [`regionalCulture`](expedition.js#L803) ・ [CIV-006](BACKLOG.md#L164) | 製作費と評価額に地域差。思想の伝播は構想。 |

### NPC 住民

| 要件ID | 優先 | 内容 | 判定 | 主な実装箇所・関連作業 | 根拠・必要な対応 |
|---|---|---|---|---|---|
| NPC-01 | P1 | 個体ごとの所属・役割 | 実装済み | [`freshResidents`](expedition.js#L911) ・ [LIFE-001](BACKLOG.md#L152) | 固定ID・所属・職場を持つ。 |
| NPC-02 | P1 | 食料・安全・住居などの欲求 | 部分実装 | [`settleResidents`](expedition.js#L949) ・ [LIFE-001](BACKLOG.md#L152) | 危険・空腹・疲労を判定。住居取得の自律選択は限定。 |
| NPC-03 | P1 | 欲求に基づく行動選択 | 実装済み | [`settleResidents`](expedition.js#L949) ・ [LIFE-001](BACKLOG.md#L152) | 食事・待避・勤務を条件別に選択。 |
| NPC-04 | P1 | 労働・交易・生活 | 部分実装 | [`residentReport`](expedition.js#L935) ・ [LIFE-001](BACKLOG.md#L152) | 行動記録まで。住民が自主的に市場を動かす接続は未確認。 |
| NPC-05 | P1 | 危険からの逃避・避難 | 実装済み | [`settleResidents`](expedition.js#L949) ・ [LIFE-002](BACKLOG.md#L153) | 危険で移住、復旧後は帰還。 |
| NPC-06 | P1 | 戦闘・防衛への参加 | 部分実装 | [`stepLabDefense`](index.html#L5191) ・ [CIV-007](BACKLOG.md#L79) | 装置同士は動く。住民本人の防衛参加は未確認。 |
| NPC-07 | P1 | プレイヤーへの個別評価 | 部分実装 | [`greetResident`](expedition.js#L1162) ・ [CIV-003](BACKLOG.md#L161) | 会話と勢力別評判。個人ごとの関係は不足。 |
| NPC-08 | P2 | 移住・定住 | 実装済み | [`settlementReport`](expedition.js#L941) ・ [LIFE-002](BACKLOG.md#L153) | 受入・移住・再訪を保存。 |
| NPC-09 | P2 | 人間関係・派閥 | 部分実装 | [`factionStance`](expedition.js#L1133) ・ [CIV-008](BACKLOG.md#L87) | 所属と評判のみ。個人間の関係網は未対応。 |
| NPC-10 | P2 | 死亡・出生・世代交代 | 部分実装 | [`settleLeadership`](expedition.js#L1103) ・ [CIV-004](BACKLOG.md#L162) | 指導者交代あり。出生・継続的な世代交代はない。 |
| NPC-11 | P1 | 環境変化への適応 | 部分実装 | [`settleResidents`](expedition.js#L949) ・ [LIFE-002](BACKLOG.md#L153) | 食料と安全への適応。多様な気候への適応は未確認。 |

### SYS 連鎖反応

| 要件ID | 優先 | 内容 | 判定 | 主な実装箇所・関連作業 | 根拠・必要な対応 |
|---|---|---|---|---|---|
| SYS-01 | P0 | 各システム間の共通状態管理 | 部分実装 | [`freshWorld`](expedition.js#L1316) ・ [SAVE-003](BACKLOG.md#L121) | 共通の世界あり。人物・操作主体・一時状態が混在。 |
| SYS-02 | P0 | 状態変化の通知・伝播 | 実装済み | [`observeFacility`](index.html#L2801) ・ [SIM-001](BACKLOG.md#L123) | 破壊や補修から稼働率と履歴へ到達。 |
| SYS-03 | P0 | 物理現象から地域状態への集約 | 実装済み | [`facilityRates`](expedition.js#L484) ・ [SIM-001](BACKLOG.md#L123) | 物理損傷を地域の生産条件に反映。 |
| SYS-04 | P1 | 生態系と経済の接続 | 実装済み | [`farmYield`](expedition.js#L576) ・ [QA-004](BACKLOG.md#L81) | 灰と収量の変化が価格に到達。 |
| SYS-05 | P1 | 経済と人口の接続 | 実装済み | [`settleResidents`](expedition.js#L949) ・ [LIFE-002](BACKLOG.md#L153) | 不足から人口移動に到達。 |
| SYS-06 | P1 | 経済と政治の接続 | 実装済み | [`settleLeadership`](expedition.js#L1103) ・ [CIV-004](BACKLOG.md#L162) | 食料不足で継承が起き得る。 |
| SYS-07 | P1 | 政治とNPC行動の接続 | 部分実装 | [`policyFor`](expedition.js#L1078) ・ [QA-005](BACKLOG.md#L82) | 仕事の可否には接続。政策から警備反応へは未接続。 |
| SYS-08 | P0 | 世界状態によるゲームルール変更 | 部分実装 | [`lawDecision`](expedition.js#L1276) ・ [CIV-002](BACKLOG.md#L160) | 世界状態が通行等を変更。地域別の生死判定は未接続。 |
| SYS-09 | P1 | 連鎖反応の時間差・持続性 | 部分実装 | [`settleResidentHour`](index.html#L5136) ・ [SIM-003](BACKLOG.md#L140) | 通常は時差を保持。一括更新では住民の行動回数が異なる。 |
| SYS-10 | P1 | 正負両方向のフィードバック | 実装済み | [`soilFertility`](expedition.js#L542) ・ [QA-004](BACKLOG.md#L81) | 小規模焼失による増収と過剰焼失による減収。 |
| SYS-11 | P1 | 世界の変化と因果関係の記録 | 部分実装 | [`appendRegionalHistory`](expedition.js#L1006) ・ [SIM-006](BACKLOG.md#L78) | 短期履歴あり。由来が不明な変化と履歴の上限あり。 |
| SYS-12 | P1 | NPCの行動からも同じ連鎖を発生させる | 部分実装 | [`commitLabDefense`](index.html#L5176) ・ [CIV-007](BACKLOG.md#L79) | 操作外の損傷を保存。住民の生産や復興までの波及は未接続。 |

### RPG 所持品・生活

| 要件ID | 優先 | 内容 | 判定 | 主な実装箇所・関連作業 | 根拠・必要な対応 |
|---|---|---|---|---|---|
| RPG-01 | P0 | インベントリ | 実装済み | [`pack`](expedition-ui.js#L1145) ・ [LOOT-001](BACKLOG.md#L179) | 携帯上限と個体別の保護を確認。 |
| RPG-02 | P0 | 装備管理 | 実装済み | [`equip`](expedition.js#L1490) ・ [FIX-001](BACKLOG.md#L177) | 装備・能力再計算と保存。 |
| RPG-03 | P0 | アイテムドロップ | 実装済み | [`rewardEnemy`](index.html#L3881) ・ [QA-003](BACKLOG.md#L80) | 実際の撃破と拾得。帰属は旅単位。 |
| RPG-04 | P1 | アイテムの売買 | 実装済み | [`marketTrade`](expedition.js#L839) ・ [TRADE-002](BACKLOG.md#L150) | 個体と価格の確定、失敗時の保護。 |
| RPG-05 | P1 | 武器・防具・素材の分類 | 実装済み | [`itemStats`](expedition.js#L1438) ・ [RPG-002](BACKLOG.md#L239) | 装備部位と共有建材を区別。 |
| RPG-06 | P1 | アイテム製作 | 実装済み | [`craft`](expedition.js#L1532) ・ [HOME-003](BACKLOG.md#L132) | 作業台で材料と引換えに生成。 |
| RPG-07 | P2 | 装備の改造 | 実装済み | [`rerollAffix`](expedition.js#L1560) ・ [RPG-003](BACKLOG.md#L240) | 強化と特性1枠の再抽選。 |
| RPG-08 | P2 | 食事・睡眠などの生活行動 | 実装済み | [`interactExpeditionCare`](index.html#L5009) ・ [FIELD-005](BACKLOG.md#L75) | 生活行動は任意。 |
| RPG-09 | P1 | NPCとの会話・交流 | 部分実装 | [`greetResident`](expedition.js#L1162) ・ [LIFE-003](BACKLOG.md#L154) | 状況別の会話。長期の個人関係は未確認。 |
| RPG-10 | P2 | 自由な職業・生き方の選択 | 部分実装 | [`playerFaction`](expedition.js#L1234) ・ [CIV-003](BACKLOG.md#L161) | 所属・生産・交易は任意。職業選択の体系は未決。 |

### ENG 基盤

| 要件ID | 優先 | 内容 | 判定 | 主な実装箇所・関連作業 | 根拠・必要な対応 |
|---|---|---|---|---|---|
| ENG-01 | P0 | プレイヤー周辺の高精度物理演算 | 実装済み | [`groupStep`](index.html#L6975) ・ [SIM-004](BACKLOG.md#L141) | 近傍の物体を詳細に更新。 |
| ENG-02 | P0 | 遠隔地域の抽象シミュレーション | 部分実装 | [`settleRemoteWater`](index.html#L4429) ・ [SIM-004](BACKLOG.md#L141) | 水・収量等を集計。全地域を無制限に列挙できない。 |
| ENG-03 | P0 | 距離・重要度に応じた更新頻度 | 部分実装 | [`groupStep`](index.html#L6975) ・ [SIM-004](BACKLOG.md#L141) | 所在・休止・計算予算で切替。距離別の地形入替が残る。 |
| ENG-04 | P0 | 静止物体の演算停止 | 実装済み | [`groupStep`](index.html#L6975) ・ [PHY-009](BACKLOG.md#L108) | 休止と支持消失時の復帰。 |
| ENG-05 | P0 | 粒子・部材・地域単位のLOD | 部分実装 | [`settleRemoteWater`](index.html#L4429) ・ [SIM-004](BACKLOG.md#L141) | 遠方の集計まで。境界をまたぐ部材の引渡しは未検証。 |
| ENG-06 | P0 | 変更があった状態だけを更新 | 部分実装 | [`rebuild`](index.html#L308) ・ [PERF-001](BACKLOG.md#L176) | 差分候補あり。保存時は全格子走査。 |
| ENG-07 | P0 | ワールド全体のセーブ・ロード | 部分実装 | [`readSave`](expedition.js#L1623) ・ [SAVE-001](BACKLOG.md#L180) | 固定世界と旧版を復元。死亡・操作人物・未知地域は不足。 |
| ENG-08 | P1 | 武器・物質・勢力などのデータ駆動化 | 部分実装 | [`freshPolity`](expedition.js#L1238) ・ [SAVE-003](BACKLOG.md#L121) | 定義表あり。人物、物資、既知地域への固定参照が残る。 |
| ENG-09 | P0 | 共通シミュレーションルールの再利用 | 部分実装 | [`groupStep`](index.html#L6975) ・ [PHY-013](BACKLOG.md#L115) | 物理と施設は共通。異なる生死法則への適用は未実装。 |
| ENG-10 | P0 | FPS・CPU・メモリの計測 | 実装済み | [`resources`](tests/profile.cjs#L7) ・ [PERF-004](BACKLOG.md#L110) | 描画側CPUとJSヒープを測定。端末全体やGPUは対象外。 |
| ENG-11 | P1 | 乱数シードと検証時の再現性 | 部分実装 | [`generateTrialCourse`](expedition.js#L143) ・ [QA-002](BACKLOG.md#L113) | 試験時の乱数注入と試験線の種あり。世界全域の再生成は未保証。 |
| ENG-12 | P1 | システム間の連鎖反応の自動テスト | 実装済み | [`settleResidentHour`](index.html#L5136) ・ [QA-004](BACKLOG.md#L81) | 生態・価格・継承試験が接続の有無を検出。 |
| ENG-13 | P0 | 無限連鎖・異常値・処理負荷の抑制 | 部分実装 | [`groupStep`](index.html#L6975) ・ [PERF-001](BACKLOG.md#L176) | 予算や履歴上限はあるが連続破壊の遅延が基準超過。 |

## 作業別方針

IDは元の完了条件と記録へリンクする。関連資料の「通過」は今回のmainで当該試験を実行し成功、「参照」は既存試験の参照のみ、「試遊」は独立した実験の資料、「計測」は上の性能結果、「要確認」は起動準備で停止した試験。関数やファイルだけの表示は関連箇所を示す。試験の成功から将来の拡張まで検証済みとはみなさない。

### 地域と探索

| 作業ID | 対象 | 台帳 | 方針 | 根拠・次にすること | 関連資料 |
|---|---|---|---|---|---|
| [MAP-001](BACKLOG.md#L223) | 試験線生成 | 済 | 拡張 | 種と到達判定を再利用。固定の一室から隣接境界を共有する生成へ。 | [通過・trial-course](tests/trial-course.cjs) |
| [MAP-002](BACKLOG.md#L224) | 周回の並べ替え | 済 | 廃止 | 本世界の既訪地を周回で並べ替える既定動作を外す。旧経路と試験線の互換は残す。 | [参照・wing-layout](tests/wing-layout.cjs) |
| [MAP-003](BACKLOG.md#L225) | 工場への往復 | 済 | 維持 | 旧3区画の読み替えと工場往復を移行テストに残す。 | [参照・factory](tests/factory.cjs) |
| [MAP-004](BACKLOG.md#L227) | 旧庁舎の階切替 | 済 | 統合 | 通常の階移動はMAP-015へ。旧セーブの着地確認を残す。 | [参照・floors](tests/floors.cjs) |
| [MAP-005](BACKLOG.md#L228) | 荷物用昇降機 | 済 | 拡張 | 呼出・中止を残し、停止位置を世界座標と照合。 | [参照・lift](tests/lift.cjs) |
| [MAP-006](BACKLOG.md#L229) | 地図と退路 | 済 | 拡張 | 発見した入口と法域を使い、未生成域は経路探索から外す。 | [参照・minimap](tests/minimap.cjs) |
| [MAP-007](BACKLOG.md#L230) | 踏破範囲 | 済 | 再設計 | 区画ごとの固定列を面と局所領域の記録に移す。全探索ビットを人物間で共有するかは未決。 | [通過・survey](tests/survey.cjs) |
| [MAP-008](BACKLOG.md#L231) | 隠し通路と箱 | 済 | 統合 | 通路はPHY-004、開封はFIELD-001へ。取得済みの判定元を一つにする。 | [通過・archive](tests/archive.cjs) |
| [MAP-009](BACKLOG.md#L232) | 周回イベント | 済 | 再設計 | 遠征ごとの抽選を、世界上の出来事と任意の挑戦の報酬に分ける。 | [通過・run-events](tests/run-events.cjs) |
| [MAP-010](BACKLOG.md#L233) | 経路事故 | 済 | 拡張 | 停止・復旧判定を保存された地域の変化に結び、再入場だけでは再抽選しない。 | [参照・service-routes](tests/service-routes.cjs) |
| [MAP-011](BACKLOG.md#L234) | 出口 | 済 | 拡張 | 既存の帰還経路は残す。帰還で旅を区切っても世界を初期化しない。 | [参照・extraction-routes](tests/extraction-routes.cjs) |
| [MAP-012](BACKLOG.md#L128) | 旗と帰還 | 済 | 拡張 | 安全な代替着地は再利用。復活先・アジト・帰還先が同一とは仮定しない。 | [通過・home](tests/home.cjs) |
| [MAP-013](BACKLOG.md#L226) | 研究所と旧庁舎 | 済 | 維持 | 既存の素材・地形と4地域からの移行例を基準にする。 | [通過・expansion](tests/expansion.cjs) |
| [MAP-014](BACKLOG.md#L66) | 最初の地続き | 済 | 統合 | 通常経路をMAP-018に一本化し、旧境界を回帰ケースにする。 | [参照・main-seam-travel](tests/main-seam-travel.cjs) |
| [MAP-015](BACKLOG.md#L67) | 物理階段 | 済 | 拡張 | 旧庁舎の実段差と頭上判定を生成した階段にも適用。 | [通過・ruin-stairs](tests/ruin-stairs.cjs) |
| [MAP-016](BACKLOG.md#L77) | 地下室 | 済 | 拡張 | 掘削と帰路を再利用。固定地下室から下方向の領域をまたぐ検証へ。 | [通過・ruin-cellar](tests/ruin-cellar.cjs) |
| [MAP-017](BACKLOG.md#L30) | 空間の定義 | 済 | 再設計 | 座標変換は残す。LEGACY_ANCHORSへの物理配置の依存を移行時に限定。 | [通過・continuous-archive-roof](tests/continuous-archive-roof.cjs)、[通過・continuous-underpass](tests/continuous-underpass.cjs) |
| [MAP-018](BACKLOG.md#L34) | 通常6地域 | 済 | 拡張 | 5境界往復を基準に、未知域を1か所だけ足して比較。 | [通過・map018-single-journey](tests/map018-single-journey.cjs)、[通過・map023-east-touch](tests/map023-east-touch.cjs)、[参照・minimap-seam-hints](tests/minimap-seam-hints.cjs) |
| [MAP-019](BACKLOG.md#L31) | 境界の戦闘 | 済 | 維持 | 位置・戦利品の帰属・再訪時の一意性を維持。 | [参照・continuous-plane-runtime](tests/continuous-plane-runtime.cjs)、[通過・continuous-combat-flow](tests/continuous-combat-flow.cjs) |
| [MAP-020](BACKLOG.md#L32) | 復元中の履歴 | 済 | 維持 | 復元と訪問を区別。404依存の試験準備は修正候補。 | [要確認・guard-restore](tests/guard-restore.cjs) |
| [MAP-021](BACKLOG.md#L33) | 遺失物庫の屋根 | 済 | 維持 | 未発見・通行不可を越境で迂回させない。 | [通過・continuous-archive-roof](tests/continuous-archive-roof.cjs) |
| [MAP-022](BACKLOG.md#L35) | 工場の屋根 | 済 | 維持 | 境界越しの行動と報酬を発生した地域に一度だけ帰属。 | [参照・continuous-factory-roof](tests/continuous-factory-roof.cjs)、[参照・map018-roof-combat](tests/map018-roof-combat.cjs) |
| [MAP-023](BACKLOG.md#L36) | 東側の横断 | 済 | 維持 | 通常経路と例外入口の区別、保存済み地形を維持。 | [参照・continuous-lab-ruin](tests/continuous-lab-ruin.cjs)、[通過・map018-lab-ruin-combat](tests/map018-lab-ruin-combat.cjs) |

### セーブ・時間・地域処理

| 作業ID | 対象 | 台帳 | 方針 | 根拠・次にすること | 関連資料 |
|---|---|---|---|---|---|
| [SAVE-001](BACKLOG.md#L180) | 中断と復元 | 済 | 再設計 | 一括JSONと前回控えは旧版の入口に限定。世代付きで世界・人物・領域を一緒に確定。 | [通過・save](tests/save.cjs) |
| [SAVE-002](BACKLOG.md#L120) | 背面壁 | 済 | 再設計 | checkpoint内のひびを永続する建物損傷と遠征限定の仕掛けに分類。 | [通過・wall-save](tests/wall-save.cjs) |
| [SAVE-003](BACKLOG.md#L121) | 固定IDと土地 | 済 | 再設計 | 地域・家具IDは残す。操作人物、所有主体、現在の旅を別の参照にする。 | [通過・model](tests/model.cjs)、[通過・save](tests/save.cjs)、[通過・browser](tests/browser.cjs) |
| [SIM-001](BACKLOG.md#L123) | 施設台帳 | 済 | 拡張 | 損傷確定を流用し、行為者・原因・対象と時刻を地域を越えて追えるようにする。 | [通過・facility-ledger](tests/facility-ledger.cjs) |
| [SIM-002](BACKLOG.md#L139) | 遠隔散水 | 済 | 統合 | 工房の個別処理をSIM-004の経過時間精算に寄せ、残量を照合。 | [通過・sprinkler](tests/sprinkler.cjs) |
| [SIM-003](BACKLOG.md#L140) | 共通時計 | 済 | 維持 | 既存の整数時刻を順序の基準にする。終了中の進行は未決。 | [通過・world-clock](tests/world-clock.cjs) |
| [SIM-004](BACKLOG.md#L141) | 遠隔更新 | 済 | 再設計 | 既知の全地域への巡回をやめ、未処理時刻と再訪対象で絞る。水量保存を維持。 | [通過・remote-regions](tests/remote-regions.cjs) |
| [SIM-005](BACKLOG.md#L142) | 気候 | 済 | 拡張 | 通風・気温係数を地域定義から取得。物理演算そのものの複製は避ける。 | [通過・climate](tests/climate.cjs) |
| [SIM-006](BACKLOG.md#L78) | 産地と価格履歴 | 済 | 拡張 | 実配送と観測価格の区別を維持。短期表示を長期の歴史の唯一の根拠にしない。 | [通過・regional-journey](tests/regional-journey.cjs) |

### 生活・経済・政治

| 作業ID | 対象 | 台帳 | 方針 | 根拠・次にすること | 関連資料 |
|---|---|---|---|---|---|
| [LAND-001](BACKLOG.md#L146) | 植生 | 済 | 拡張 | 上限と再生を使い、未訪問地に毎刻データを作らない。 | [通過・vegetation](tests/vegetation.cjs) |
| [LAND-002](BACKLOG.md#L147) | 灰と土壌 | 済 | 維持 | 焼失量による正負の効果を対照試験で維持。 | [通過・soil](tests/soil.cjs) |
| [LAND-003](BACKLOG.md#L148) | 農業 | 済 | 拡張 | 千分単位の収量を利用。水源と畑が異なる地域の場合の帰属を定義。 | [通過・agriculture](tests/agriculture.cjs) |
| [LAND-004](BACKLOG.md#L155) | 動物 | 済 | 拡張 | 地域個体数を遠方の表現に使い、近傍の個体との重複を防ぐ。 | [通過・wildlife](tests/wildlife.cjs) |
| [TRADE-001](BACKLOG.md#L149) | 需要と在庫 | 済 | 拡張 | 食料の収支を基準に品目IDを導入。総量を地域別に照合。 | [通過・economy](tests/economy.cjs)、[参照・economy-ui](tests/economy-ui.cjs) |
| [TRADE-002](BACKLOG.md#L150) | 店頭取引 | 済 | 拡張 | 見積・残高再確認を流用し、店ごとに在庫と取引相手を識別。 | [通過・market](tests/market.cjs) |
| [TRADE-003](BACKLOG.md#L151) | 配送 | 済 | 再設計 | ホールから旧遺失物庫の固定路線を出発地・行先・経路の参照にする。 | [通過・logistics](tests/logistics.cjs) |
| [LIFE-001](BACKLOG.md#L152) | 住民 | 済 | 再設計 | 固定2人の職場と住居を人物台帳に移す。操作の移譲後に旧AIを重複実行しない。 | [通過・residents](tests/residents.cjs) |
| [LIFE-002](BACKLOG.md#L153) | 定住 | 済 | 拡張 | 閉鎖と不足による転居を保持。人物ごとの住居・所有権と照合。 | [通過・settlements](tests/settlements.cjs) |
| [LIFE-003](BACKLOG.md#L154) | 食事・休息 | 済 | 統合 | 行動の入口はFIELD-005に集約し、消費と時間の処理は一つに保つ。 | [通過・lifestyle](tests/lifestyle.cjs) |
| [LIFE-004](BACKLOG.md#L86) | 集落化 | 未 | 保留 | 住民が他人の資材を使える条件と、建物を修復する権限の決定待ち。 | [通過・settlements](tests/settlements.cjs) |
| [CIV-001](BACKLOG.md#L159) | 勢力 | 済 | 拡張 | 勢力と地域の参照を維持し、新しい地域を全世界の固定リストに要求しない。 | [通過・factions](tests/factions.cjs) |
| [CIV-002](BACKLOG.md#L160) | 法域 | 済 | 再設計 | 通行等の権限を地域の自然法則と分離。領有者の変更だけで生死が変わらないか試す。 | [通過・jurisdiction](tests/jurisdiction.cjs) |
| [CIV-003](BACKLOG.md#L161) | 所属・評判 | 済 | 再設計 | 現在一組だけの評判を人物単位に。組織単位の関係とは区別。 | [通過・reputation](tests/reputation.cjs) |
| [CIV-004](BACKLOG.md#L162) | 指導者交代 | 済 | 拡張 | 初代から代行への交代を拡張し、死亡済み人物への二重発令を防ぐ。 | [通過・succession](tests/succession.cjs) |
| [CIV-005](BACKLOG.md#L163) | 自治会 | 済 | 再設計 | 一つのプレイヤー勢力と代表者を分離。交代だけで所有物が消えないこと。 | [通過・organization](tests/organization.cjs) |
| [CIV-006](BACKLOG.md#L164) | 地域文化 | 済 | 拡張 | 得意品・店頭評価を定義から引き、地名の条件分岐を増やさない。 | [通過・regional-culture](tests/regional-culture.cjs) |
| [CIV-007](BACKLOG.md#L79) | 自律防衛 | 未 | 試作 | 研究所内の装置のみ。介入しない場合の無報酬を守り、住民の参加は別途検証。 | [通過・lab-defense](tests/lab-defense.cjs) |
| [CIV-008](BACKLOG.md#L87) | 世代交代 | 未 | 保留 | 生死と操作人物の切替、血縁・後継者の参照を先に確定。 | [通過・succession](tests/succession.cjs) |
| [CIV-009](BACKLOG.md#L88) | 勢力紛争 | 未 | 保留 | 自律行動と法域変更が再現できてから領土変動を扱う。 | [通過・organization](tests/organization.cjs) |

### アジト・建築

| 作業ID | 対象 | 台帳 | 方針 | 根拠・次にすること | 関連資料 |
|---|---|---|---|---|---|
| [HOME-001](BACKLOG.md#L129) | 収納 | 済 | 拡張 | 移動時の重複拒否を活用。死亡時の所持品と倉庫の帰属を別に判定。 | [通過・storage](tests/storage.cjs) |
| [HOME-002](BACKLOG.md#L130) | 増築 | 済 | 拡張 | 支持・破断は残す。旗の左右の定型枠から独立した位置へ。 | [通過・construction](tests/construction.cjs) |
| [HOME-003](BACKLOG.md#L132) | 家具と製作 | 済 | 拡張 | 作業台の健全性と費用確認を維持し、人物の利用権と接続。 | [通過・crafting](tests/crafting.cjs) |
| [HOME-004](BACKLOG.md#L133) | 水道・電力 | 済 | 拡張 | 端子と破損判定を再利用。境界外を未接続と誤認しない。 | [通過・utilities](tests/utilities.cjs) |
| [HOME-005](BACKLOG.md#L134) | 複数拠点 | 済 | 再設計 | 主拠点＋予備2件の入替と固定所有者を、拠点ID・所有者・利用者の参照へ。 | [通過・outposts](tests/outposts.cjs) |
| [HOME-006](BACKLOG.md#L131) | 改装 | 済 | 拡張 | 駅舎の元形状との比較を、生成時の建物IDと形状にも適用。 | [通過・renovation](tests/renovation.cjs) |

### フィールド操作・移動

| 作業ID | 対象 | 台帳 | 方針 | 根拠・次にすること | 関連資料 |
|---|---|---|---|---|---|
| [INPUT-001](BACKLOG.md#L61) | 共通入力 | 済 | 維持 | 3系統と旧割当の互換を維持し、死後の選択を常設操作に増やさない。 | [通過・expedition-input](tests/expedition-input.cjs)、[参照・keyboard-remap](tests/keyboard-remap.cjs)、[参照・gamepad-input](tests/gamepad-input.cjs)、[通過・context-input](tests/context-input.cjs) |
| [INPUT-002](BACKLOG.md#L62) | 状況予告 | 済 | 拡張 | 予告と確定時の再判定を、地域境界や操作人物の変更でも行う。 | [通過・context-preview](tests/context-preview.cjs) |
| [FIELD-001](BACKLOG.md#L63) | 箱の開封 | 済 | 拡張 | 命中と取得を分けたまま、箱ごとに取得済み範囲を決める。 | [通過・archive](tests/archive.cjs)、[通過・legendary-gear](tests/legendary-gear.cjs)、[通過・field-cache](tests/field-cache.cjs) |
| [FIELD-002](BACKLOG.md#L64) | 残骸回収 | 済 | 維持 | 見えている対象の確定と保存失敗時の保護を維持。 | [通過・salvage](tests/salvage.cjs) |
| [FIELD-003](BACKLOG.md#L73) | 現地加入 | 済 | 拡張 | 代表者の交代と加入する人物の変更時に古い許可を失効させる。 | [通過・reputation](tests/reputation.cjs)、[通過・field-membership](tests/field-membership.cjs) |
| [FIELD-004](BACKLOG.md#L74) | 現地サービス | 済 | 拡張 | 売買・補修の確定時に主体と価格を再確認。新規の処理系を作らない。 | [通過・field-services](tests/field-services.cjs) |
| [FIELD-005](BACKLOG.md#L75) | 生活操作 | 済 | 維持 | 任意の食事・休息を維持。義務化しない。 | [通過・lifestyle](tests/lifestyle.cjs) |
| [MOVE-001](BACKLOG.md#L65) | 段差越え | 済 | 維持 | 支持・頭上空間からの判定を新地形でも使う。 | [通過・terrain-traverse](tests/terrain-traverse.cjs) |
| [MOVE-002](BACKLOG.md#L76) | 崩落時の操作 | 済 | 維持 | 移動・着地中の入力と表示の整合を維持。 | [通過・movement-combat-collapse](tests/movement-combat-collapse.cjs) |
| [MOVE-003](BACKLOG.md#L45) | 低い道 | 済 | 試作 | 地形の選択肢を比較する実験。既存経路の代替が残るか検証。 | [試遊・low-route](experiments/low-route/README.md) |
| [MOVE-004](BACKLOG.md#L47) | 動く荷台 | 済 | 試作 | 固定桟橋との比較を残す。常設化は試遊評価後。 | [試遊・moving-fulcrum](experiments/moving-fulcrum/README.md) |
| [MOVE-005](BACKLOG.md#L49) | 荷台の試遊 | 済 | 試作 | タッチ向け独立ページ。実機と本編の保存を混同しない。 | [試遊・moving-fulcrum-play](experiments/moving-fulcrum-play/README.md) |

### 物理・演出

| 作業ID | 対象 | 台帳 | 方針 | 根拠・次にすること | 関連資料 |
|---|---|---|---|---|---|
| [PHY-001](BACKLOG.md#L194) | 荷重伝達 | 済 | 維持 | 支柱から上段まで荷重を伝える実例を境界試験にも使う。 | [通過・cascade](tests/cascade.cjs) |
| [PHY-002](BACKLOG.md#L195) | 落下接触 | 済 | 維持 | 質量・速度・再接触の判定を継続。 | [通過・debris](tests/debris.cjs) |
| [PHY-003](BACKLOG.md#L196) | 挟圧 | 済 | 維持 | 撃破と報酬の一意性を再現する。 | [通過・debris](tests/debris.cjs) |
| [PHY-004](BACKLOG.md#L197) | 遺失物庫の開通 | 済 | 拡張 | 通路の発見と物理開口を区別し、開通状態を世界に保存。 | [通過・archive](tests/archive.cjs) |
| [PHY-005](BACKLOG.md#L198) | 換気口 | 済 | 拡張 | 恒久的な破壊と一時通行の期限を分ける。 | [参照・shortcut](tests/shortcut.cjs) |
| [PHY-006](BACKLOG.md#L199) | 素材別破片 | 済 | 維持 | 描画用破片と実体の総量を分けたまま扱う。 | [通過・fracture-fx](tests/fracture-fx.cjs) |
| [PHY-007](BACKLOG.md#L200) | 散水と通電 | 済 | 維持 | 残量と接地条件を引き継ぐ。 | [通過・sprinkler](tests/sprinkler.cjs) |
| [PHY-008](BACKLOG.md#L201) | 蒸気 | 済 | 維持 | 発生数と寿命の上限を維持。 | [通過・steam](tests/steam.cjs) |
| [PHY-009](BACKLOG.md#L108) | 瓦礫の足場 | 済 | 維持 | 支えが消えると再び落ちる挙動を守る。 | [通過・footing](tests/footing.cjs) |
| [PHY-010](BACKLOG.md#L202) | 地形永続化 | 済 | 再設計 | 圧縮形式を生かし、全体幅に依存する添字を保存時だけ局所化。 | [通過・terrain-save](tests/terrain-save.cjs) |
| [PHY-011](BACKLOG.md#L127) | 資材化 | 済 | 拡張 | 家具IDでの一回性を、新しい地域の家具でも保証。 | [通過・salvage](tests/salvage.cjs) |
| [PHY-012](BACKLOG.md#L203) | 崩壊の伝達 | 未 | 統合 | FX-008・009を共用し、連鎖の終わりを識別できるか比較。 | [参照・fracture-audio](tests/fracture-audio.cjs) |
| [PHY-013](BACKLOG.md#L115) | 変形と接触 | 済 | 拡張 | 接触入力は共通化済み。表示上の圧縮と形状変化を区別。 | [通過・load-contact](tests/load-contact.cjs) |
| [FX-001](BACKLOG.md#L269) | 動的光源 | 未 | 保留 | 近傍描画の時間予算を測定後に選ぶ。 | [`draw`](index.html#L7498) |
| [FX-002](BACKLOG.md#L270) | 炎の発光 | 未 | 統合 | 熱場をFX-001の光源に使い、専用の照明処理を増やさない。 | [`draw`](index.html#L7498) |
| [FX-003](BACKLOG.md#L271) | 粒子の影 | 未 | 保留 | 負荷時の視認性とコストを先に比較。 | [`draw`](index.html#L7498) |
| [FX-004](BACKLOG.md#L272) | 背景視差 | 済 | 拡張 | カメラを局所化したときの背景の飛びを防ぐ。 | [参照・expedition-parallax](tests/expedition-parallax.cjs) |
| [FX-005](BACKLOG.md#L273) | 粉塵の反射 | 未 | 統合 | FX-001と既存粉塵を共用する。 | [`draw`](index.html#L7498) |
| [FX-006](BACKLOG.md#L274) | カメラ追従 | 済 | 維持 | 表示と物理・照準座標を分けたまま窓移動を検証。 | [参照・camera-follow](tests/camera-follow.cjs) |
| [FX-007](BACKLOG.md#L275) | ズーム | 未 | 保留 | 読み込む範囲と操作精度の上限を決めてから。 | [`draw`](index.html#L7498) |
| [FX-008](BACKLOG.md#L276) | 画面揺れ | 済 | 維持 | 強度設定を人物やセーブの切替で上書きしない。 | [参照・screen-shake](tests/screen-shake.cjs) |
| [FX-009](BACKLOG.md#L277) | 破断音 | 済 | 維持 | 同時発音上限と消音を守る。聴感は別途確認。 | [参照・fracture-audio](tests/fracture-audio.cjs) |
| [FX-010](BACKLOG.md#L278) | 環境音・音楽 | 済 | 拡張 | 地域移動時の切替を動的な地域定義へ。 | [参照・expedition-soundscape](tests/expedition-soundscape.cjs) |
| [FX-011](BACKLOG.md#L279) | 帰還集計 | 済 | 拡張 | 世界での活動記録と一旅の集計を区別。再表示で再付与しない。 | [参照・expedition-results](tests/expedition-results.cjs) |

### 戦闘・制作

| 作業ID | 対象 | 台帳 | 方針 | 根拠・次にすること | 関連資料 |
|---|---|---|---|---|---|
| [CBT-001](BACKLOG.md#L207) | 攻撃予告 | 済 | 維持 | 姿勢と色を利用し、見え方は実機で確認。 | [参照・combat-cues](tests/combat-cues.cjs) |
| [CBT-002](BACKLOG.md#L208) | 自動反撃 | 済 | 維持 | 防御成功と効果発生を同じ時点で検証。 | [通過・passive-skills](tests/passive-skills.cjs) |
| [CBT-003](BACKLOG.md#L209) | 防御ゲージ | 済 | 維持 | 表示と受付時間の同期を維持。 | [参照・combat-parry-hud](tests/combat-parry-hud.cjs) |
| [CBT-004](BACKLOG.md#L210) | 体勢 | 済 | 維持 | 蓄積と復帰を既存の戦闘状態で管理。 | [通過・combat-posture](tests/combat-posture.cjs) |
| [CBT-005](BACKLOG.md#L211) | 命中の重み | 未 | 拡張 | 既存音・停止時間だけを変えた比較試遊。入力遅延も測る。 | [参照・context-defense-commitment](tests/context-defense-commitment.cjs) |
| [CBT-006](BACKLOG.md#L213) | 敵の経路 | 済 | 拡張 | 地形変更を契機に再評価。未読込域を永久の壁にしない。 | [通過・enemy-terrain-route](tests/enemy-terrain-route.cjs) |
| [CBT-007](BACKLOG.md#L214) | 敵の連携 | 済 | 拡張 | 境界移動で同じ個体を二重に数えない。 | [参照・enemy-coordination](tests/enemy-coordination.cjs) |
| [CBT-008](BACKLOG.md#L215) | 部位状態 | 済 | 拡張 | 戦闘中の変化は活用し、再訪後に戻す範囲を決める。 | [参照・enemy-part-break](tests/enemy-part-break.cjs) |
| [CBT-009](BACKLOG.md#L216) | 任意の強敵 | 済 | 拡張 | 発見・撃破の保存対象を遭遇IDに紐付ける。 | [参照・elite-encounter](tests/elite-encounter.cjs) |
| [CBT-010](BACKLOG.md#L217) | 工場ボス | 済 | 拡張 | 地域が更新されても同じ遭遇に報酬を再発行しない。 | [通過・factory-boss](tests/factory-boss.cjs) |
| [CBT-011](BACKLOG.md#L218) | 環境による報酬 | 未 | 統合 | PHY-002・003とCIV-007の原因判定を共有。観戦時の加算を避ける。 | [通過・debris](tests/debris.cjs) |
| [CBT-012](BACKLOG.md#L219) | 数値表示 | 済 | 維持 | 連続命中時の重なり回避を維持。 | [参照・combat-damage-labels](tests/combat-damage-labels.cjs) |
| [CBT-013](BACKLOG.md#L114) | 構え・入力 | 済 | 統合 | 入力の入口はINPUT-001に統一し、旧割当と照準は互換用に残す。 | [通過・expedition-input](tests/expedition-input.cjs) |
| [CBT-014](BACKLOG.md#L42) | 反動支点 | 済 | 試作 | 比較用の一室。独自の操作感を確認してから採否判断。 | [試遊・recoil-retreat](experiments/recoil-retreat/README.md) |
| [CBT-015](BACKLOG.md#L212) | 防御待機 | 済 | 維持 | 入力可能になるまでの案内を実際の受付と同期。 | [参照・context-defense-commitment](tests/context-defense-commitment.cjs) |
| [CBT-016](BACKLOG.md#L51) | 可動遮蔽 | 済 | 試作 | 板の有無で進路が変わる比較用。通常遠征への導入は未判定。 | [試遊・slide-cover](experiments/slide-cover/README.md) |
| [CBT-017](BACKLOG.md#L53) | 仮止め | 済 | 試作 | 可逆な支えを試す一室。所有建築との違いを維持。 | [試遊・temporary-tack](experiments/temporary-tack/README.md) |
| [CBT-018](BACKLOG.md#L55) | 仮止め試遊 | 済 | 試作 | 独立したタッチ試験。公開本編の完了には数えない。 | [試遊・temporary-tack-play](experiments/temporary-tack-play/README.md) |
| [ART-001](BACKLOG.md#L43) | 関節出力 | 済 | 試作 | 同じリグの出力比較。物理の接触時刻を正とする。 | [試遊・motion-study](experiments/motion-study/README.md) |
| [ART-002](BACKLOG.md#L44) | 姿勢の接続 | 済 | 試作 | 練習場の任意表示。人物保存と独立して評価。 | [試遊・recoil-retreat](experiments/recoil-retreat/README.md) |

### 装備・成長

| 作業ID | 対象 | 台帳 | 方針 | 根拠・次にすること | 関連資料 |
|---|---|---|---|---|---|
| [FIX-001](BACKLOG.md#L177) | HP再計算 | 済 | 維持 | 装備の付替えで回復しない条件を人物交代にも使う。 | [通過・equipment](tests/equipment.cjs) |
| [BAL-001](BACKLOG.md#L178) | 防御軽減 | 済 | 維持 | 同条件の比較基準として保持。 | [通過・model](tests/model.cjs)、[通過・equipment](tests/equipment.cjs) |
| [LOOT-001](BACKLOG.md#L179) | 満杯時保留 | 済 | 拡張 | 地面に残す品を領域退避後も追跡。 | [通過・overflow](tests/overflow.cjs) |
| [LOOT-002](BACKLOG.md#L107) | 帰還確認 | 済 | 拡張 | 一時的な旅の放棄と世界に残る品を区別して案内。 | [通過・extraction](tests/extraction.cjs) |
| [RPG-001](BACKLOG.md#L238) | 希少・固有品 | 済 | 再設計 | 図鑑での取得済みと世界に一つの品を区別し、継承時の再発行を防ぐ。 | [通過・legendary-gear](tests/legendary-gear.cjs) |
| [RPG-002](BACKLOG.md#L239) | セット効果 | 済 | 維持 | 基底IDの組合せと装備中の人物から再計算。 | [通過・gear-sets](tests/gear-sets.cjs) |
| [RPG-003](BACKLOG.md#L240) | 強化・再抽選 | 済 | 維持 | 保護品の除外、素材と変更の一括取消を維持。 | [通過・affix-reroll](tests/affix-reroll.cjs) |
| [RPG-004](BACKLOG.md#L241) | スキル | 済 | 拡張 | 習得済みIDを各人物へ移行。記憶継承は別途決定。 | [通過・skill-tree](tests/skill-tree.cjs) |
| [RPG-005](BACKLOG.md#L242) | 常時効果 | 済 | 統合 | RPG-004の能力計算を継続使用。個別の実戦試験は残す。 | [通過・passive-skills](tests/passive-skills.cjs) |
| [RPG-006](BACKLOG.md#L243) | お気に入り | 済 | 維持 | 品物の保護を操作人物交代後にも確認。 | [通過・inventory-flags](tests/inventory-flags.cjs) |
| [RPG-007](BACKLOG.md#L244) | 一括分解 | 済 | 維持 | 装備中と保護中の除外、取消時の無変更を維持。 | [参照・inventory-bulk-salvage](tests/inventory-bulk-salvage.cjs) |
| [RPG-008](BACKLOG.md#L245) | 整列・絞込 | 済 | 維持 | 並び替えで所有や個体IDを変更しない。 | [参照・inventory-sort](tests/inventory-sort.cjs) |
| [RPG-009](BACKLOG.md#L246) | 装備構成の保存 | 未 | 保留 | 対象人物と所有権が決まるまで装備参照の保存を待つ。 | [通過・gear-sets](tests/gear-sets.cjs) |
| [RPG-010](BACKLOG.md#L247) | 図鑑 | 済 | 拡張 | 世界の発見と人物の知識の共有範囲を定義。 | [参照・gear-catalog](tests/gear-catalog.cjs) |
| [RPG-011](BACKLOG.md#L248) | 拾得比較 | 済 | 維持 | 操作中の人物から差を再計算。 | [参照・drop-comparison](tests/drop-comparison.cjs) |
| [RPG-012](BACKLOG.md#L249) | 希少率 | 未 | 保留 | 地域難度と再取得条件が決まってから調整。 | [通過・legendary-gear](tests/legendary-gear.cjs) |
| [RPG-013](BACKLOG.md#L250) | 周回解放 | 未 | 保留 | 遠征回数を人生の進行条件にするか未決。既存記録は残す。 | [参照・expedition-results](tests/expedition-results.cjs) |

### キャラクター（全件保留）

| 作業ID | 対象 | 台帳 | 方針 | 根拠・次にすること | 関連資料 |
|---|---|---|---|---|---|
| [CHR-001](BACKLOG.md#L254) | 表情・髪 | 未 | 保留 | 既存の外見定義を保存互換の基準にする。 | [`editor`](expedition-ui.js#L1243) |
| [CHR-002](BACKLOG.md#L255) | 前後髪 | 未 | 保留 | 前後の重なりと既存髪型の対応待ち。 | [`editor`](expedition-ui.js#L1243) |
| [CHR-003](BACKLOG.md#L256) | 左右の瞳 | 未 | 保留 | 旧単色を両目へ適用する移行方針を検討。 | [`editor`](expedition-ui.js#L1243) |
| [CHR-004](BACKLOG.md#L257) | 身長・体格 | 未 | 保留 | 見た目と当たり判定を連動させるか未決。 | [`editor`](expedition-ui.js#L1243) |
| [CHR-005](BACKLOG.md#L258) | 上下の服 | 未 | 保留 | 旧衣服と装備の描画順を決める。 | [`editor`](expedition-ui.js#L1243) |
| [CHR-006](BACKLOG.md#L259) | 複数装飾 | 未 | 保留 | 重なり順と旧1枠の復元を検討。 | [`editor`](expedition-ui.js#L1243) |
| [CHR-007](BACKLOG.md#L260) | 配色 | 未 | 保留 | 個人と編集環境のどちらに保存するか未決。 | [`editor`](expedition-ui.js#L1243) |
| [CHR-008](BACKLOG.md#L261) | 外見の保存枠 | 未 | 保留 | 人物IDと外見テンプレートを混同しない。 | [`editor`](expedition-ui.js#L1243) |
| [CHR-009](BACKLOG.md#L262) | 動きの確認 | 未 | 保留 | 本編と同じ姿勢データを使う方針を検討。 | [`editor`](expedition-ui.js#L1243) |
| [CHR-010](BACKLOG.md#L263) | ドット反映 | 未 | 保留 | 体型、衣服、装備の反映範囲を揃える。 | [`editor`](expedition-ui.js#L1243) |
| [CHR-011](BACKLOG.md#L264) | 状態表情 | 未 | 保留 | 保存する顔と一時的な表情を分ける。 | [`editor`](expedition-ui.js#L1243) |
| [CHR-012](BACKLOG.md#L265) | 立ち絵の品質 | 未 | 保留 | 比較基準、表示サイズと重なりの合意待ち。 | [`editor`](expedition-ui.js#L1243) |

### 画面・品質・性能

| 作業ID | 対象 | 台帳 | 方針 | 根拠・次にすること | 関連資料 |
|---|---|---|---|---|---|
| [UI-001](BACKLOG.md#L283) | タイトル | 未 | 拡張 | 同じ世界への復帰と別の人物の作成を区別。 | [`openPrimaryDemo`](index.html#L7523) |
| [UI-002](BACKLOG.md#L284) | デモ分離 | 未 | 統合 | UI-001の導線に集約し試遊データを本編から隔離。 | [`openPrimaryDemo`](index.html#L7523) |
| [UI-003](BACKLOG.md#L285) | 全画面 | 済 | 維持 | 拒否・解除後の入力復帰を維持。 | [参照・fullscreen-mode](tests/fullscreen-mode.cjs) |
| [UI-004](BACKLOG.md#L286) | パッド | 済 | 維持 | 切断で押下状態を残さない。 | [参照・gamepad-input](tests/gamepad-input.cjs) |
| [UI-005](BACKLOG.md#L287) | キー設定 | 済 | 維持 | 既存の割当を世界データと別に維持。 | [参照・keyboard-remap](tests/keyboard-remap.cjs) |
| [UI-006](BACKLOG.md#L288) | 仮想スティック | 済 | 維持 | 同時タッチと解放を維持。 | [参照・touch-stick](tests/touch-stick.cjs) |
| [UI-007](BACKLOG.md#L289) | タッチ配置 | 済 | 維持 | 画面回転時も設定を表示範囲内に収める。 | [参照・touch-layout](tests/touch-layout.cjs) |
| [UI-008](BACKLOG.md#L290) | 一時停止 | 済 | 拡張 | 画面を閉じた間の世界時計とは別に停止条件を定義。 | [参照・pause-menu](tests/pause-menu.cjs) |
| [UI-009](BACKLOG.md#L291) | 序盤案内 | 済 | 拡張 | 新しい人物ごとに初回案内を繰り返すか選ぶ。 | [参照・first-expedition-guide](tests/first-expedition-guide.cjs) |
| [UI-010](BACKLOG.md#L292) | 画質 | 未 | 保留 | 低負荷化する演出を計測後に絞る。 | [`resources`](tests/profile.cjs#L7) |
| [UI-011](BACKLOG.md#L293) | 自動画質 | 未 | 統合 | UI-010の設定を共有し物理結果を端末性能で変えない。 | [`resources`](tests/profile.cjs#L7) |
| [UI-012](BACKLOG.md#L294) | 性能表示 | 未 | 統合 | PERF-003・004と測定の単位・期間を統一。 | [`resources`](tests/profile.cjs#L7) |
| [UI-013](BACKLOG.md#L295) | タッチの安定 | 済 | 維持 | 更新中の案内で指の位置と対象をずらさない。 | [参照・touch-menu-stability](tests/touch-menu-stability.cjs) |
| [PERF-001](BACKLOG.md#L176) | 大規模破壊 | 未 | 拡張 | 経路別の負荷を計測。局所化と物理結合の再構築を別々に比較する。 | [計測・profile](tests/profile.cjs) |
| [PERF-002](BACKLOG.md#L181) | 実機試験 | 未 | 拡張 | 端末・熱・音・操作遅延の記録が必要。幅の再現は代用不可。 | [参照・touch-stick](tests/touch-stick.cjs) |
| [PERF-003](BACKLOG.md#L109) | 計測環境 | 済 | 維持 | 実OS・ブラウザ・画面条件を残す。 | [計測・profile](tests/profile.cjs) |
| [PERF-004](BACKLOG.md#L110) | CPU・遅延 | 済 | 拡張 | 既存計測に読込領域数、保存バイト数、退避の最長時間を足す。 | [計測・profile](tests/profile.cjs) |
| [DEV-001](BACKLOG.md#L182) | 分割 | 済 | 拡張 | 新旧データの境界だけ切る。既存の物理やUIを一括で書き換えない。 | [物理](particle-physics.js) |
| [QA-001](BACKLOG.md#L106) | 散水 | 済 | 維持 | 初期配置ではなく露出した素材を使う試験を保持。 | [通過・sprinkler](tests/sprinkler.cjs)、[通過・steam](tests/steam.cjs) |
| [QA-002](BACKLOG.md#L113) | 再現性 | 済 | 拡張 | 地域を生成する順序が異なる場合も同じ地形になるか比較。 | [通過・replay-determinism](tests/replay-determinism.cjs) |
| [QA-003](BACKLOG.md#L80) | 建築と再開 | 済 | 維持 | 既存の通し試験を移行前後で同じ入力で実行。 | [通過・field-loop](tests/field-loop.cjs) |
| [QA-004](BACKLOG.md#L81) | 生態と価格 | 済 | 維持 | 無介入と大小の焼失、途中保存の比較を保持。 | [通過・replay-determinism](tests/replay-determinism.cjs)、[通過・ecology-replay](tests/ecology-replay.cjs) |
| [QA-005](BACKLOG.md#L82) | 継承と警備 | 済 | 拡張 | 未接続を検出した試験。警備反応まで変えるか仕様決定後に期待値を更新。 | [通過・succession-field-audit](tests/succession-field-audit.cjs) |
| [QA-006](BACKLOG.md#L29) | 公開版の照合 | 済 | 維持 | 配信物の照合を継続。本監査では配信作業を行わない。 | [参照・release-consistency](tests/release-consistency.cjs) |
