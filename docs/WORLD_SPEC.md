# WORLD_SPEC.md — 世界仕様（固定マップ正本）

## 0. 本書の位置づけ

- 本書は、現行の固定マップ（手書き16室）の実装を正本として、「世界が満たすべき仕様」を確定させた文書である。
- 目的は、将来の生成ワールドが再現すべき世界の仕様を、現在動いている実装から先に固定することにある。生成側の受入条件は第3章に集約する。
- 数値は全て現行コードの実測である。出典は `expedition.js`（2,335行、データ定義と検証）、`index.html`（9,613行、実行時）、`world-layout.js`（座標幾何）、`expedition-view.js`（描画）を指す。推測で作った数字は無い。
- コードから決められない点は第5章「未決定事項」に分離し、本書では決めない。
- 基準コミット：main `4b4d512`（PR #149／#151 マージ済み）。

---

## 1. 世界の構成要素

### 1.1 全体寸法

| 項目 | 値 | 出典 |
|---|---|---|
| 部屋の基本幅 | 310 セル | `expedition.js` `map.width` |
| 部屋数 | 16 室 | `map.allRooms` |
| 地形ラスタ全体 | 幅 4,960（＝310×16）× 高さ 164 行 | `terrainWidth`／`terrainHeight` |
| 画面（ビュー）高さ | 132 行 | `expeditionViewHeight` |
| 地面の基準行（datum） | 行 112 | `LEGACY_GRID.groundY` |
| 旧形式ラスタ | 高さ 132 行、幅 930〜4,650（3〜15室ぶん、310の倍数） | `readTerrain` の legacy 判定 |
| frontier シード | `0x54d19a27`（固定） | `frontierSeed` |
| frontier 生成世代 | 現行 3（1／2／3 を読込可） | `frontierGenerationCurrent` |

### 1.2 区画（部屋）一覧

`map.allRooms` の順序がそのまま世界の並びであり、セーブ検証の「地域ロスター」はこの列の prefix である（4.3参照）。`depth` は物理的な層ではなく**進行順序**である点に注意（1.3参照）。

| # | id | 名前 | depth | 種別 | 主な内容 |
|---|---|---|---|---|---|
| 0 | hall | 旅客ホール | 0 | 開始点・拠点候補・市場 | spawn 28、抽出 x289、隠し通路→archive、住人（商人）配置、supply 送出元 |
| 1 | workshop | 保守工房 | 1 | 整備（配管・設備） | 配管 floodDrain、作業台、スプリンクラー、近道 passage、住人（整備士）配置 |
| 2 | archive | 旧遺失物庫 | **決定（2026-12-22）：小さめを正とする。** procgen 寸法（1,240幅級）を基準にし、固定マップ級へは広げない  保管（任意区画） | キャッシュ（固有品）、supply 送付先。抽出条件に影響しない |
| 3 | factory | 旧組立工場 | **決定（2026-12-22）：残さない。** 連続地形のみとし、部屋・扉・プレーンの概念は生成側へ持ち込まない  工場・昇降 | リフト（floorStops）、ボス1体、runEvent 配置先 |
| 4 | lab | 旧環境研究所 | **決定（2026-12-22）：廃止。** リフト・階段・地下室・防衛・スプリンクラーの固定ギミックは生成側へ持ち込まない  研究・防衛 | キャッシュ、防衛対象（defense）、runEvent 配置先 |
| 5 | ruin | 崩落した旧庁舎 | **決定（2026-12-22）：任意。** シードで有無が変わる。必須にはしない  廃墟・階段・地下室 | 非常階段、地下室（cellar）、エリート1体、runEvent 配置先 |
| 6 | trial | 増設試験線 | **決定（2026-12-22）：現行の絶対数をそのまま基準にする。** 密度基準は新設しない  試験線・抽出 | 検証付き生成の障害物、抽出 x233、runEvent 配置先 |
| 7〜15 | frontier0〜8 | 開拓地×9 | 7〜15 | 生成地形 | バイオーム9種。frontier7／8 に抽出。frontier8 は深度室（1.4） |

frontier のバイオーム（`frontierTypes` の順）：grassland／forest／settlement／cliffs／wetland／mine／desert／plateau／terrace。

### 1.3 層構造の実態

- 物理的な「層」は存在しない。世界は 1 枚のラスタ（高さ164行）であり、上下の移動は区画内の構造物で表現される。
  - `upperDeck`：hall／factory／lab／ruin が持つ中二階・架台の矩形群（部屋ローカル座標の矩形リスト）。
  - `floorStops`：factory のリフトと ruin の非常階段の停止階（2.9）。
  - ruin の地下室（cellar）：surface 行106、bed 行130 の局所的な窪地。
  - frontier8 の terrace addon：竪坑（幅12）＋小部屋（床行は生成で 110〜112 付近、詳細は生成パラメータ依存）を持つ唯一の「地下」表現。
- 生成スライス（procgen）だけが層の概念を持つ：layer 0（地上）／layer −1（地下、床行130）。ノード11個・エッジ12本の固定レイアウトで、シードで変わるのは座標パラメータのみ（3.1）。
- したがって「層をいくつにするか」は現行実装からは決まらない（未決定事項 #1）。

### 1.4 プレーンと継ぎ目

`index.html` の `expeditionPlaneRooms` が物理的な連続地形を定義する。部屋の保存スロット順とプレーン所属は一致しない。

| プレーン | 所属部屋 | 継ぎ目の条件 |
|---|---|---|
| station-surface | hall／workshop／archive／factory／lab／ruin | hall‐workshop は mount（地続き）。hall‐archive／workshop‐factory は屋根継ぎ目で `archiveOpen` の発見が前提。factory‐lab は routeVariant 0 のときのみ屋根で接続。lab‐ruin は屋根で接続 |
| trial | trial／frontier0〜8 | trial‐frontier0 は mount（看板あり）。frontier 間は無条件で地続き |

- 深度室：frontier8 のみ、地域の縦範囲が 164 行全体（他は 132 行）。カメラの縦追従も深度室だけに有効。
- `world-layout.js` の `LEGACY_GRID` は {roomWidth:310, height:132, groundY:112, minRooms:3}。旧パック座標の解釈専用であり、新規配置の根拠にはしない（同ファイル冒頭コメント）。

### 1.5 ノード種別への読み替え（生成側の語彙）

現行区画を役割で読み替えると、生成が再現すべきノード種別は次の通りになる。実在しない種別は作らない。

| 種別 | 現行の対応 | 必須要素 |
|---|---|---|
| 開始点 | hall（spawn 28） | 平坦な clearing（3.1 の検証値：開始点の前後 −16〜+44 セルが基準行） |
| 拠点 | home（プレイヤー設置、任意の部屋） | 10セル幅のベイ×両側（2.6）。設置可能な平坦地 |
| 整備（配管） | workshop | 配管系統・作業台・スプリンクラー（2.7、2.9） |
| 保管 | archive | キャッシュ（固有品）。任意区画で抽出条件外 |
| 抽出 | hall／trial／frontier7／frontier8 | 2.3 |
| 竪坑 | frontier8 terrace addon の shaft（幅12）、procgen の shaft（幅14） | 上下層の接続。procgen では単独到達の検証対象（3.1） |
| 行き止まり | archive、procgen の towerTop／vault | キャッシュ配置先（2.4） |
| 防衛 | lab | 防衛対象1件（2.9） |

---

## 2. 必須システムの仕様

### 2.1 移動・到達の基礎数値（アクター）

| 項目 | 値 | 出典 |
|---|---|---|
| プレイヤー寸法 | 幅 7 × 高さ 16 セル | `index.html` `p={w:7,h:16}` |
| 歩行の段差上限 | 6 セル（`floor(h×.375)`） | `index.html` 移動処理 |
| 静止した破片の上を越える場合 | 9 セル（`floor(h×.5625)`、PR #148） | `debrisStepFooting` |
| ジャンプ初速 | −3.8（通常）／−3.45（空中ジャンプ） | `index.html` |
| 実ジャンプの上昇量 | 約 40 行（検証コメントによる実測） | `validateProcgenWorld` コメント |
| 落下ダメージ | 無し | procgen 竪坑の設計コメント（落差33行を許容） |

### 2.2 扉と通路

- 扉は部屋ローカル x 座標で定義され、到着側の x（arrival）を持つ。hall⇔workshop は x76／x245 の 2 本。
- 隠し通路（passage）は 2 件のみで、発見フラグがセーブ（checkpoint）に残る。
  - hall → archive：x135、フラグ `archiveOpen`、到着 60。壁を攻撃して開く。
  - workshop → hall 東端：x115、フラグ `shortcutOpen`、到着 273。
- 近道（serviceRoute）の扉は別系統（2.8）。

### 2.3 抽出

| 場所 | x | 半径 | 条件 |
|---|---|---|---|
| hall | 289 | 14（既定値） | なし |
| trial | 233 | 6 | 足元行 ≥99 |
| frontier7 | 280 | 14（既定値） | なし |
| frontier8 | 303 | 14（既定値） | なし |
| procgen | plan.extract.x | 14 | 足元行 99〜116 |

- 遠征成功の帰還報酬は **破片 +10** 固定（`returnRewardShards`）。
- 判定は「プレイヤー中心と抽出 x の距離 < 半径」。

### 2.4 キャッシュ配置ルール

現行の配置（固定）：

| 場所 | x | 破片 | 備考 |
|---|---|---|---|
| archive | 152 | 6 | 固有品 `archiveEcho`（残響の護符、1回限り）を含む |
| lab | 63 | 2 | |
| procgen towerTop | plan 依存 | 6 | 行き止まりノード |
| procgen vault | plan 依存 | 8 | 行き止まりノード |

- 生成側のルール（`validateProcgenWorld` が強制）：**キャッシュは次数1（行き止まり）ノードにのみ置ける**。
- 状態は checkpoint の `cacheStates`（open／taken）に残る。archive のみ `cacheTaken` フラグと併用。

### 2.5 敵配置ルール

固定マップの配置（部屋定義の `enemies`、spawnId 付き）：

| 部屋 | 配置 |
|---|---|
| hall | scout（117）、gunner（211） |
| workshop | charger（119）、guard（189）、shield（270） |
| factory | boss（192） |
| lab | gunner（158）※防衛イベントの侵入者 `lab.mid` と同一 |
| ruin | elite（213） |
| archive／trial／frontier | 定義上は 0 体 |

敵種別の基礎値（`index.html` `enemyKinds`）：

| 種別 | HP | 幅×高さ | 速度 | 射程 | 威力 |
|---|---|---|---|---|---|
| scout | 34 | 8×15 | .55 | 12 | 12 |
| gunner | 30 | 8×15 | .60 | 72 | 11 |
| charger | 43 | 10×15 | .60 | 44（突進速度 3.4） | 16 |
| guard | 64 | 11×19 | .33 | 16 | 21 |
| shield | 47 | 10×18 | .36 | 12 | 15 |
| elite | 34 | 8×15 | .55 | 12（パルス射程 30） | 12 |
| boss | 126 | 22×28 | .40 | 46（踏みつけ範囲あり） | 18 |

- HP はプレイヤーレベルでスケールする：×（1＋min(.8, (level−1)×.04)）。
- 生成側のルール（`validateProcgenWorld` が強制）：**敵は開始点からグラフ距離 ≥2 のノードにのみ**置け、開始点・抽出ノードには置けない。実配置は 5 体（guard／charger／shield／scout／gunner 各1、ノード固定割当）。
- ボス／エリートを生成側で必須とするかは未決定（#5）。

### 2.6 拠点と設備（utilities）

拠点（home）の検証条件（`readBase`）：

- 部屋は `allRooms` のいずれか。`0 ≤ x`、`x+7 ≤ 310`、`0 ≤ y`、`y+16 < 132`。
- 拠点は 1 つ＋前哨（outposts）最大 2（`maxOutposts`）。前哨は拠点と別の部屋にのみ置ける。
- 設置物（parts）は 1 拠点あたり最大 30 件。部屋幅 310・行 0〜112 の範囲内（`readParts`）。
- 拠点のベイは左右各 10 セル幅（`homeParts` の床は w10）。設置物はベイ座標系（side −1／+1、offset 0〜48）で検証される。
- 保管（storage）は最大 120 件（`inventoryLimit`）。素材（wood／metal）は各 0〜999,999。

設備 7 種（`utilities` 定義。全て金属製・素材番号 6 の実体セル）：

| kind | 名前 | 寸法 | ネットワーク | 役割 |
|---|---|---|---|---|
| tank | 給水タンク | 6×8 | water | source（容量 60） |
| pipe | 配管 | 6×3 | water | relay |
| outlet | 散水口 | 4×6 | water | load（enabled フラグ） |
| generator | 発電機 | 6×6 | power | source |
| cable | 配線端子 | 5×3 | power | relay |
| lamp | 照明 | 4×8 | power | load |
| turret | 防衛タレット | 5×8 | power | load |

接続ルール（`utilityNetwork`、`index.html`）：

- 同一拠点内でのみ接続する。距離判定は中心間 **|dx| ≤ 22 かつ |dy| ≤ 12**。
- relay は source に直接届く場合のみ有効。load は source 直結、または **中継最大 1 段**（load→relay→source）でのみ接続される。2 段中継は不可。
- 破損している設備、または実体セルが完全な形で残っていない設備（`intactBody` 不一致）は接続から外れる。
- タンクの水は 1 パルスで各散水口が 1 消費する。水パルスは世界の水時計で **4 tick に 1 回**（`takeWaterPulses`）。詳細表示中の水滴は最大 96 個で打ち切る。
- タレット：射程 64 セル未満、視線（LoS）必須、クールダウン 44 tick、固定ダメージ 9（プレイヤーの装備補正なし）。同一部屋の敵のみ対象。
- 修理は全交換（素材は金属、コストは設置セルの総数 ÷10 の切り上げ）。破損品の廃棄も可能。

### 2.7 配管（floodDrain）

世界側配管は現行 1 系統のみ。保守工房の天井を横切る排水管で、浸水した近道トンネル（2.8 の flood）の排水を担う。管路はグラフ（メタデータ）であり、管壁は通常の金属地形（素材 6）、管内は粒子で満たさない。

管路構成（`pipeNetworks`、workshop ローカル座標 [x,y,w,h]、セル数は実測の合計）：

| edge | 形状 | セル矩形 | セル数 |
|---|---|---|---|
| feed | run（給水） | [126,86,15,3]＋[126,89,3,5] | 60 |
| rise | riser（立上り） | [140,77,3,12] | 36 |
| apex | cap（∩頂部） | [140,74,29,3]＋[150,77,2,29] | 145 |
| fall | riser（落し） | [166,77,3,35] | 105 |
| drain | run（排水口） | [169,109,9,3] | 27 |
| 合計 | | | 373 |

相互作用点（部屋ローカル、足元行 ≥99 で操作可能）：

| 点 | 座標 | 範囲 | 役割 |
|---|---|---|---|
| 元栓（supplyValve） | x127, y103 | 13 | 開閉。閉めると漏水は止まるが排水も止まる |
| 空気抜きバルブ（apexValve） | x134, y100 | 15 | 調べると状態表示。エアロック時はエアを抜く |
| ∩頂部（apexTop） | x154, y68 | — | 叩く／破断でエアが抜ける対象 |
| 排水口の脚元（footX） | x166〜168 | — | fall の着地点 |

状態（`profile.world.pipeState`、version 1、疎に保存）：

- `air`／`flood`／`leak` は各 0〜1 の実数、`supplyOpen` は真偽、`ruptured` は edge id の重複なしリスト。
- 初期状態（`freshPipeState`）：flood ルートが未復旧の場合のみ `air=1, flood=1`。それ以外は全て 0。`supplyOpen` は初期 true。
- 流量（`pipeFlow`、圧力計算はしない 3 段階）：元栓が閉 or `air ≥ .5` → `none`／破断あり → `weak`／それ以外 → `full`。

更新（`stepPipeNetwork`、4 tick に 1 回）：

- 排水：ルート未復旧かつ `flood > 0` かつ流量ありのとき、`full` で .06／step、`weak` で .025／step ずつ減少。`flood` が 0 になった時点で `serviceRoute.restored = true` になる。目安：full で約 17 step（68 tick）、weak で 40 step（160 tick）。
- 漏水：元栓が開いていて破断がある場合 `leak` が +.04／step（上限 1）。条件が外れると −.01／step で減衰。漏水の水滴は最大 90 個、最初の破断 edge から 3 個／step。
- 破断検出：プレイヤーが workshop にいる間だけ、ブループリントのセルを走査し、素材 6 の残存率が **85% 未満** の edge を破断とする。床に接した管は切断しても破片が残るため検出できない場合がある（実装上の既知の挙動）。
- エアロックの解消手段は 3 つ（いずれも `air = 0`）：
  1. 空気抜きバルブを開ける（apexValve で操作）。
  2. ∩頂部を叩く（apex の損傷シグネチャが前回より増えたら抜ける）。渾身の一撃では頂部が破断して抜けることが多い（その場合は漏水と引き換え）。
  3. ポンプ始動（2.8 の flood 解消操作。`air = 0, flood = 0` を即時に行う）。
- 浸水の見た目（`expedition-view.js`）：flood の扉前に幅 68 の水面帯、深さは `max(2, round(flood×13))` 行。`flood > 0` の間、近道は通行不可（扉自体が開かない）。

検証（`readPipeState`）：version 1 必須、各値は範囲内、`ruptured` は実在する edge id のみ・重複なし・総数以下。不正値はセーブ全体を弾く。

### 2.8 近道（serviceRoute）

- 常時 1 本だけが有効。種別は `outage`（停電）／`flood`（浸水）／`fire`（火災）の 3 種で、遠征ごとに `nextServiceRoute` がこの順で循環させる。
- 扉は両端とも x59、到着 x59。1〜2 駅ぶんを飛ばす近道であり、必須部屋は飛ばさない（定義コメント）。
- レイアウト variant（`routeVariant` 0／1）で中間・遠端の割当が入れ替わる：

| 種別 | variant 0 | variant 1 | 解消操作（control 側の扉で実行） |
|---|---|---|---|
| outage | factory ⇔ trial | factory ⇔ trial | 「予備電源を入れる」 |
| flood | lab ⇔ trial | ruin ⇔ trial | 「排水ポンプを始動」（配管の加圧として再定義済み、2.7） |
| fire | ruin ⇔ factory | lab ⇔ factory | 「消火設備を作動」 |

- 解消の前提（`serviceBlock`）：control 側の部屋にいること、その区画の警備装置を停止済み（cleared）であること、その法域で `work` が許可されていること。条件を満たさない場合は理由が表示され解消できない。
- 状態は `serviceRoute = {id, restored}` のみを保存する（`readServiceRoute` で検証）。

### 2.9 その他の区画ギミック

| ギミック | 場所 | 仕様 |
|---|---|---|
| リフト | factory | floorStops：{x96, foot 112}／{x96, foot 68, span [89,107]}。支持柱 x72〜74／127〜129 |
| 非常階段 | ruin | floorStops：{x124, foot 112}／{x158, foot 72, span [143,174]}。階段デッキと踊り場は独立した剛体 |
| 地下室 | ruin | west 38／east 66／surface 106／bed 130。入口 [46,53]、脱出範囲 [55,65]、封板あり |
| 防衛 | lab | defense {x172, y101, integrity 3}。侵入者は lab の gunner（lab.mid）。状態は checkpoint の `labDefense {wear, stopped}` |
| スプリンクラー | workshop | {x156, radius 25}。噴霧カウンタは checkpoint の `spray`（−1〜180） |
| runEvent | factory／lab／ruin／trial | 遠征ごとに 1 件だけ、前回と違うものから選出。supply（factory x183：木4・金属2）／signal（lab x242：金属1で復旧→破片+7）／records（ruin x232：破片+5）／salvage（trial x253：木2・金属4） |
| 試験線の障害物 | trial | 検証付き生成（3.2）。固定シード `0x394a17`、障害物 4 件 |

世界の時計：1 分 = 60 tick、開始は Day 1 の 08:00（480 分）。昼は 06:00〜18:00（`worldTime` の phase）。水パルスは 4 tick 周期（2.6）。

---

## 3. 到達可能性・検証の仕様（生成ワールドの受入条件）

生成ワールドは、以下の検証を全て満たす場合にのみ採用される。不合格のシードは再生成する（procgen は最大 48 試行）。

### 3.1 `validateProcgenWorld`（生成世界の検証）

対象：幅 1,240 セル（frontier 4 スロットぶん）、地上行 112、地下床行 130、固体グリッドは高さ 132 行。

グラフ構造の条件：

1. plan の幅が 1,240、`heights` が 1,240 本で、全て整数かつ **60〜112** の範囲。
2. ノード数は 8〜12、id は一意。`start` と `extract` を必ず含む。
3. sealed 以外のエッジでグラフが連結し、自然エッジ数 ≥ ノード数（＝ループが存在する。直線状は不合格）。
4. 層をまたぐエッジが **2 本以上**。
5. 次数 1 のノード（行き止まり）が、start と extract 以外に **1 つ以上**ある。
6. 開始点と抽出点の平坦地：開始点は x の −16〜+44、抽出点は −16〜+36 の範囲が全て地上行 112。

ラスタ到達可能性（近似アクターによる BFS）：

- 立てるセル（standable）の定義：足元行 f が 17〜131、足元が固体、f−1／f−8／f−15 が空（高さ 16 の身体が収まること）。
- 遷移：横移動で段差 **+1 まで**／落下は最初の着地点までで **44 行以内**／ジャンプは **18 行上まで・横 2〜6 セル**／ギャップ横断は横 7〜15 セル・着地は出発点から **6 行下まで**、通過する全列の身体帯域が空であること。
- sealed hatch の栓（plug）は固体として扱う。つまり**破壊なしで全ノードに到達できる**ことが必須であり、栓は近道にしかならない。
- 全ノードが開始点から到達可能であること。
- 竪坑の単独接続：竪坑の列の範囲だけに絞った BFS でも、坑底ノードに到達できること（斜面やトンネル経由の迂回では代替できない）。

配置の条件：

- 敵：開始点からのグラフ距離 ≥2、start／extract ノード以外、実在する地面の上（3.1 の standable）。
- キャッシュ：次数 1 のノードのみ。
- 支持（supports）：2 本以上が登録され、いずれも地上行の固体セルの上にあること（坑道上の地表スラブが 1 つの遊離剛体になって沈むのを防ぐ）。

現行の生成レイアウト（`buildProcgenWorld`、参考）：ノード 11 個（start／shaftTop／tower／towerTop／shaftBottom／vault／tunnelMid／hatchTop／slopeBottom／slopeTop／extract）、エッジ 12 本（うち sealed 1 本）。竪坑は幅 14、坑内に踊り場 1 枚（行 113、幅 6）。斜面は 20 行の帯で掘削する。

### 3.2 `validateTrialCourse`（試験線の検証）

- 障害物は最大 5 件、各 [x,y,w,h,material] は整数 5 要素。
- 障害物間（および入口・戻り口との間）の間隔は **24 セル以上**。
- 幅 5〜11、高さ 3〜7、底面は行 112 に接する（y+h = 112）。
- 素材は {2, 4, 6} のいずれか。
- 現行コースは固定シードで 4 件（配置ベイ x72／118／164／210）。

### 3.3 frontier 生成の到達に関わる数値（参考）

- `generateBranchingFrontier`（世代 3、frontier0〜1 を跨ぐ幅 620）：開口幅 32、坑道天井行 94、坑道は 7×16 のアクターが通れる前提で設計されている。
- `generateTerraceAddon`（frontier8）：竪坑は幅 12・屋根行 82、小部屋は床行 110〜112 付近。

---

## 4. セーブが世界に要求するもの

プロフィール全体は version 1。世界は `profile.world`（version 1）に集約される。各テーブルの前提は次の通り。

### 4.1 `profile.world` のテーブル一覧

| テーブル | 内容 | 世界への前提 |
|---|---|---|
| terrain | 地形ラスタ全体（fixed／loose／bodies／damage／bonds の RLE、version 1） | 寸法は 4,960×164（現行）または旧形式（高さ 132・幅は 310 の倍数で 930〜4,650）。bodies の fixture／part 参照は保存範囲の部屋に属すること |
| home／outposts／parts／storage | 拠点・前哨・設置物・保管 | 2.6 の検証条件。前哨は最大 2、拠点と同室不可 |
| materials | wood／metal（各 0〜999,999） | — |
| removed | 破壊済み fixture の id リスト | `fixtureIds`（全室の objects から作る集合）の部分集合であること |
| clock | 世界時計と地域ごとの local／waterAt 等 | 地域ロスター前提（4.3） |
| ecology | 地域ごとの biomass・農地・食料・動物数 | 地域ロスター前提。容量上限は `habitats` の部屋別定義に依存 |
| facility | 施設台帳（objects 最大 160 件、events 最大 128 件） | object の id は「部屋id:」で始まり、部屋は `allRooms` 内 |
| market | 商人の在庫（最大 12 件） | **市場は hall 固定**（`marketRoom='hall'`） |
| supply | hall → archive の輸送実績 | **送出元・送付先が固定**。1 時間あたり最大 2,000（ミリ食料単位） |
| residents | 住人 2 名の状態 | 定義が固定（hall の商人・workshop の整備士）。所在部屋は `allRooms` 内 |
| polity | 勢力・領有・指導者・自治会 | owners は地域ロスター前提。領有の初期値は hall=station／workshop=maintenance |
| regionalHistory | 輸送・市場・住人の観測履歴（各最大 8 件） | 不正でもセーブ全体は落とさない（任意記録） |
| serviceRoute | 近道の種別と復旧状態 | 2.8 |
| pipeState | 配管の状態 | 2.7。floodDrain の edge id を正本として検証 |
| routeVariant | 0／1 | 近道レイアウトと wing の扉差し替えに使う |
| runEvent | 遠征イベント 1 件 | 定義は固定 4 件（2.9） |
| frontierSeed／frontierGeneration／procgenSeed | 生成シードと世代 | 世代は 1〜3。世代 ≥2 では地形ラスタが現行寸法であること |

### 4.2 checkpoint（遠征中の一時保存）

- 部屋ごとの敵 HP 配列は、その部屋の敵定義（生成世界では plan 由来の配置）と**件数が一致**しなければならず、`spawnIds` で並び替えに耐える。
- 部屋数は最大 16。現在部屋（`cp.room`）が rooms に含まれること。
- 部屋ごとに wall（10 セル幅タイル×行 0〜7、hp 0／1）、survey ビットマスク（10 列 ×（floorStops のある部屋は 2 倍））を持つ。
- 任意項目：`labDefense`、`cacheStates`、`loot`（遠征中の取得物、最大 120 件）。
- 通路の発見フラグ（`archiveOpen`／`shortcutOpen`）はここに残り、破壊済みの通路タイルと矛盾する保存は弾かれる。

### 4.3 部屋ロスター前提の明示リスト

次はすべて「16 室の固定ロスター」を正本として検証・生成される。生成ワールド化の際に一般化が必要な箇所である。

- `validRegionRoster`：地域 id の集合は `allRooms` の **先頭からの prefix**（3〜16 件）でなければならない。これが clock／ecology／polity の検証の土台。
- `climates`／`habitats`／`regionalTech`：16 室全てに部屋 id キーの固定テーブルがある（気候・植生容量・地域技術）。
- `freshClock`／`freshEcology`／`freshPolity` は `allRooms` の全室ぶんの初期行を生成する。
- market（hall 固定）、supply（hall→archive 固定）、residentDefinitions（hall／workshop 固定）。
- `frontierCaveChunk`：frontier8 の固定矩形（キー `frontier8:235:80`、x 4885〜4923、y 80〜119）を前提にした地形の部分退避機構。
- minimap 等の表示側も地域名を `allRooms` から引く（`clockReport` 等）。

---

## 5. 未決定事項リスト

コードからは決められない点。いずれも現行の実態と選択肢のみを記し、本書では決めない。

| # | 論点 | 現行の実態 | 選択肢 |
|---|---|---|---|
| 1 | 層の数と意味 | 固定マップに物理層は無い（depth は進行順）。procgen は 2 層（0／−1） | **決定（2026-12-22）：まず地上のみ。** 地下・高所の層は当面作らない。区画内の上下構造（デッキ・階段・地下室）は地上内の表現として扱う |
| 2 | 生成世界の寸法 | 固定 4,960×164 に対し procgen は 1,240 幅・132 行グリッド | procgen 寸法を正とする／固定マップ級まで広げる／シードで可変にする |
| 3 | 部屋・プレーン概念の存続 | 扉遷移・部屋単位 checkpoint・プレーン継ぎ目が現行の基盤 | 部屋単位を残す（生成は部屋の中身を作る）／連続地形のみにして部屋概念を捨てる |
| 4 | ギミックの必須／任意 | リフト・階段・地下室・防衛・スプリンクラーは各 1 件ずつ固定配置 | 全て必須テンプレート／一部を任意（シードで有無）／防衛などは任意区画扱い |
| 5 | ボス／エリートの要否 | factory にボス 1、ruin にエリート 1 が固定。procgen にはいない | 生成でも必須（配置ルール追加）／任意／置かない |
| 6 | 敵の総数・密度の基準 | station 7 体＋procgen 5 体。検証は「距離 ≥2」のみで総数の基準は無い | 世界サイズ比例の密度基準を新設／現行の絶対数を基準にする |
| 7 | 近道の本数 | 常時 1 本（3 種から循環） | **決定（2026-12-22）：廃止。** 近道（serviceRoute）の仕組み自体を生成側へ持ち込まない。配管の浸水は通常経路上のギミックとして扱う 
| 8 | 配管の系統数と種類 | 排水 1 系統のみ。給水側の加圧配管は無い | **決定（2026-12-22）：給水系を追加する。** 排水1系統に加え、給水側の配管も仕様に含める 
| 9 | 拠点・市場等の固定配置の一般化先 | market は hall、supply は hall→archive、住人は hall／workshop に固定 | **決定（2026-12-22）：廃止。** 市場・補給・住人の固定配置は生成側へ持ち込まない 
| 10 | 地域データの一般化方法 | climate／habitat／regionalTech は 16 室固定表 | **決定（2026-12-22）：廃止。** 地域データ（気候・生態・地域技術）の固定表は生成側へ持ち込まない 
| 11 | 抽出地点の数 | 固定 4 箇所、procgen 検証は 1 箇所を前提 | **決定（2026-12-22）：1箇所必須。** 抽出地点は生成ワールドに1箇所だけ置く 
| 12 | 旧セーブの扱い | world version 1、procgen は専用スロット＋`procgenSeed` で相乗り中 | **決定（2026-12-22）：初期化する。** 旧セーブは引き継がず、新形式で開始する（凍結保持はしない） 
| 13 | 試験線のような固定コンテンツの扱い | 検証付き固定シードの障害物コースが 1 件ある | **決定（2026-12-22）：廃止。** 試験線のような検証付き固定コースは生成側へ持ち込まない 
| 14 | routeVariant（逆順レイアウト）の存続 | 近道と wing の扉が variant で入れ替わる | **決定（2026-12-22）：廃止。** 逆順レイアウト（routeVariant）は生成側へ持ち込まない 
| 15 | 水の有限性 | 拠点タンクは容量 60 で有限、世界側配管の水源は無限（循環）前提で実装されている | **決定（2026-12-22）：両方有限。** 世界側配管の水源も有限化し、拠点タンクと揃える 
| 16 | 浅い浸水での移動 | 現行は「扉が開かない」で通行不可を表現し、水中移動自体は無い | **決定（2026-12-22）：浅ければ通行可。** 一定水位までは通れるものとし、それを超える浸水は通行不可 

---

## 付記：本書が根拠とする主な検証テスト

- `tests/world-pipes.cjs` — 配管の受入条件（2.7）
- `tests/procgen-world.cjs`／`tests/procgen-runtime.cjs`／`tests/procgen-entry.cjs` — 生成世界と検証（3.1）
- `tests/service-routes.cjs` — 近道（2.8）
- 棚卸し調査（2026-12-22）：テスト 186 件中約 125 件が旧マップ依存


### Tunnel bearing (MAP-030)
The playable longitudinal section has a slightly crowned roof, continuous rear rock extending to bedrock, and a clear walkable floor. Rear rock is rendered as background and has no actor collision. Geometric checks require intact roof contacts, minimum rock cover and a grounded column at generation. Rear contact extends through the roof depth, so local surface loss does not undermine the intact roof above. A contact requires intact stone bonds on both raster axes; disconnected flakes are handled by the existing rigid-body solver. This is an analytical depth approximation, not a 3D stress or rear-wall fracture simulation.

### MAP-027 exterior terrain

The initial expedition remains the home region. Walking outward at either side, climbing through the top or digging through the floor activates a signed world-coordinate window. The extraction prompt remains optional. The first shafts are centered at X -70 and 1310, with climbing shelves at X -130 and 1370. Further surface entrances and climbing routes recur every 600 cells. Gallery spacing is 48 cells. The seed varies the ground profile and gallery ceilings.

The resident physics raster stays at 1240 by 164. A rebase copies overlapping baseline rows and generates incoming strips. Exterior edits use 155 by 32 chunks, with cell material, loose state, fatigue and world-space bond damage in the seed-specific v2 save. There is no fixed exploration boundary within safe integer coordinates. Browser storage and the number of edits limit persistence. Unmodified exterior terrain is regenerated from the seed.

The home simulation is parked while outside. Construction, the original utility networks and extraction remain in the home region. Exterior transitions clear transient attacks and effects and settle moving fragments to loose cells. The home and exterior camera frames can shift at the seam. Mobile frame timing and extended play under storage pressure are unverified.

## Landscape and encounters

The seed and world coordinates determine temperature, moisture, geothermal activity, organic matter, geology and light. These fields select strata, plants and resource sites. Surface vegetation uses destructible cells. Natural deposits and abandoned pipe runs can contain water, oil, acid, lava or solid ice.

A damaged tank or pipe can release up to 32 drops through a breach. Natural liquid deposits supply up to 16 drops. Ice occupies solid cells. The simulation activates nearby sources and limits active drops to 96. Distant sites wait for the player to return.

Exterior resource sites select nearby enemies by resource type. Site records keep remaining supply, enemy health, defeat and uncollected gear. The world save also tracks fluid particles and exterior heat and fire in world coordinates. Parked areas do not simulate elapsed time.

## 連続した自然洞窟（2026-12-26 のローカル改修）

無限に同じ縦坑・足場・水平層を並べない。地上はシード由来の複数尺度の起伏で連続し、地下は世界座標上の不規則な洞室と幅・斜度の変化する曲がった通路で構成する。地上入口は自然な斜路になり、地下の各深さはシードで選ぶ下降経路と横方向の分岐・合流でつながる。内部の論理座標格子は決定論的な検索用であり、同一の構造を表面に並べるためのテンプレートではない。鉱脈・資源槽・廃配管・植生はシードと環境条件により間隔や有無を変える。粒子の密度、既存の材質と流体・破壊処理、遠征の初期エリアは維持する。

- 生成区画を二層化する。従来の248×115セル格子は大洞窟・主経路の骨格にのみ使い、その下に82×58セルの詳細格子（同面積で約6倍の候補）を設ける。実際の描画・物理用ストリーム窓は変更しない。広域の連続密度場（440×250セル基準）で細洞・小空洞の出現確率を調整し、周囲の主洞窟に斜路でつなぐ。一定割合は近隣の細洞と再接続し、分岐・行き止まり・近道・大小の空洞を混在させる。開始地点近傍には最初の洞窟への歩行経路を確保する。既存の材質・物理・保存形式は維持。
- 二層生成の検証では旧骨格256地点と追加細洞464地点が7×16セルの当たり判定空間で地表から接続。重力・ジャンプを含めた全地点の移動可能性を保証するものではない。

- 新規の外部探索は `streamGeneration: 2`。既に外部探索を保存していた旧データは生成規則1を保持し、変更差分を別の基準地形へ上書きしない。`?terrain=natural` は同一seedでも独立した新規スロット、`?terrain=legacy` は旧規則を明示する検証用入口。既存の新規規則保存を旧規則へ切り替えない。
- 境界12,452,800セル一致、同じ範囲の別seedと600セルずれた範囲の差異、16 seed×16洞室の7×16セル当たり判定の空間接続を検証。空間接続は重力による到達可能性そのものではないため、seed42/456で初期エリア端から実際の移動・ジャンプで洞窟を進む試験を追加。seed456はy=369まで移動し、地形編集・位置・流体の保存と再開に成功。旧規則は従来の試験で明示的に検証する。
- 液体の再読込時に常駐オブジェクトを `active` フラグへ誤代入していた不具合を是正。16滴で保存が約157MBに膨れ上がる現象を3.4KBに短縮し、滴の数と位置を変えずに保存警告を解消。
- 残件：地上と地下の全方向の実操作、全seedでの重力・ジャンプによる往復保証、外部での建築・配管システムの拡張、自然地形でのスマホ実機性能。現在はローカル版であり本番未公開。


### チャンク境界の敵と操作の連続性（MAP-032）

外部ストリームの原点再配置は部屋の切替でも入力の解放でもない。既存窓と新規窓の重複内の敵は同一実体を座標変換して保持し、HP・運動量・攻撃予兆・撃破演出を継続する。範囲外へ出た敵は世界座標、HP、種類、速度と向きを保存し、元の生成地点ではなく最後の位置のチャンクに索引し、プレイヤーが近づいたら再実体化する。休眠中の敵に攻撃判断や移動はさせず、復帰時は安全な接近状態から開始。撃破個体を復活させず、移動した報酬も別座標に保持し重複生成しない。旧保存の敵種は元の資源槽から解決する。

再配置時に長押し入力を解放せず、チャージ進行・待機チャージ・照準・放射入力を維持する。座標／セル所有ID依存の実行中の攻撃・テザー・飛翔体は従来通り再配置時に破棄し、この修正では継続保証しない。ページ再読み込みでは物理入力を再現せず、意図しない攻撃を開始しない。

[連続性回帰試験](../tests/stream-actor-continuity.cjs)：消失していた敵HP21の同一実体が重複窓で全項目一致、遠方退避・再訪・再読込後に1体だけ復帰、撃破後の移動報酬が1個だけ復帰。実際のF長押しと落下でガンブレード照準13回連続切替、ブーストハンマーのチャージ中23回連続切替と60/60→最大チャージ攻撃を確認。PCのヘッドレス試験、スマートフォン実機未検証。
