# Particle World v2.0.51

全画面中も Esc で一時停止メニューを開けます（Chrome・Edge は全画面のまま、長押しで全画面を終了。Firefox・Safari は全画面を抜けてメニューを表示）。一時停止メニューで画質（自動・高・低）と性能情報の表示を切り替えられます。操作説明は画面下の「操作方法」にあります。

本編とは別に [現象ラボ](PLAY_LAB.md) で、敵・粒子・水・火を同じゲームエンジンに自由配置できます。

Play: https://maki11-la.github.io/particle-world/?scene=adventure

メインメニューは戦闘・探索、キャラクリ、現象ラボの3つのみ。旧試作地形はタブから除き、既存の直接URLと保存データは維持する。

初期武器「羊角の鉄棍」選択時は専用の96pxキャラクターと走行・跳躍・振り抜き・弾かれモーション。既存8武器と物理解像度は維持。

現行本編の落下中の瓦礫はプレイヤーを固い壁として粉砕せず、質量と速度に応じて押し出し・被弾する。完全に読み込み範囲内にある瓦礫はチャンク切替時も連結と運動を維持。

通常ゲームプレイは最新自然地形（生成世代15）。 地下の淡水・溶岩・酸池は幅と水位を保った深い実液体盆地へ拡張。水・酸・油・溶岩は実液体の密度輪郭内に材質別の濃淡・艶・流れの質感を描き、元の粒子・反応と冷却皮膜を維持。有限の湧水、赤鉄鉱・銅鉱石・石炭・含金石英、実石灰岩の鍾乳石と石筍、自然洞窟につながる廃坑と遺跡を追加。深度別地層・植生、酸・油・淡水・大型溶岩湖、自然気体が同じ連続世界に発生する。巨大火口湖は通常進行で遭遇し、専用モードを選ぶ必要はない。世代14は床に茂る草・苔・シダ・広葉植物、キノコと花を追加。湿潤洞窟の床には実素材の腐葉土を厚く生成し、最上層を苔の緑、その下を褐色の有機土層にする。着水時は実水粒子に運動を伝える。世代13は既存の洞窟網につながる大型地下湖と、湿潤洞窟の苔・根・菌類を追加。世代12の自然地表と壁周辺のみの舗装も維持。火口湖は約350セル幅の大湖または約460セル幅の特大湖が生成条件に応じて成立する。開始地点は同じ生成世界の安全な自然地形を決定的に選ぶ。高負荷実湖の性能目標は未達。旧野外地形は保持し、新しい本編保存領域を使用。

旧版の保存済み世界は明示URLで開ける：直前の本編 `terrain=gameplay-v4`、旧世代13 `terrain=gameplay-v3`、旧世代12 `terrain=gameplay-v2`、旧世代11 `terrain=gameplay-v1`、旧本編 `terrain=classic`、旧自然環境 `terrain=wild-v2`、旧巨大湖試作 `terrain=mega`。旧保存は削除しない。従来の別地形と現象ラボは既存機能の検証用に維持。

A dependency-free Canvas 2D destruction/action loot game. The world is generated from a seed and uses a continuous surface, caves, slopes, balcony branches, enemy posts and a return point rather than the old fixed rooms.

- Expedition controls: A/D or arrows to move, Space/W/up for double jump, Shift/K for a timed frontal parry (hold for partial guard), F/J for immediate melee combos, G for a weapon-specific ranged/special attack. Gunblade firing uses aim, discharge, recoil and recovery poses, with muzzle flash attached to the barrel. Charged melee attacks stay physical rather than releasing flying blades. Fast bullets use instant hitscan and square impact marks; slow rockets retain a visible moving projectile and explosion. The starter gunblade combines melee and shooting without changing weapons; hold F then release to shoot after the first slash. E interacts, I opens equipment, R resets. Attack direction is automatic in both combat modes; manual angle controls remain only in the separate material/destruction demos. Floor strikes chip exposed concrete locally without cutting deep foundation bonds. Other demos retain the original dodge/dash and weapon selection; the office destruction demo retains Z/X floor changes, C layer switch and its launcher. Touch controls remain available.
- Sliding and wall actions (no extra buttons): while moving or dashing, hold S/down, swipe the held movement control down and keep holding, or hold the pad down to slide under gaps too low to stand in; the slide lasts only while down is held and coasts on its momentum, even after a slope ends; letting go stands up and skids on briefly, and the body stays low until it is released and there is room. Downhill keeps the slide going and speeds it up; uphill cuts it short. In the air, hold toward a wall to slide down it slowly, or catch a lip within reach and hang. From a held ledge, jump leaps up over it; with no jump the body climbs in place after a short beat (holding away keeps the hang). Jump while sliding a wall (or holding away from a ledge) kicks off; down lets go. A kicked wall cannot be held again until landing or kicking off another wall, and the kick spends the double jump. The same down input still drops through one-way footings.
Walk over glowing drops. Open the equipment/materials panel to compare, equip or salvage items. Defeat the generated guard posts and travel to the return point to extract.
- **アジト** — Clear a room and stand on a flat, cool surface. Open **装備・所持品** and choose **ここに設置**. A mint flag marks your site. You can move it or return between cleared rooms. New expeditions keep the site, but its room must be cleared again and the landing area safe before travel. At the flag, open **装備・所持品** to store up to 120 unequipped items (**預ける**) or retrieve them (**取り出す**). Storage survives relocation and new expeditions. Recovered building materials are saved separately.
- **増築** — Break furniture and recover materials from the wreckage nearby in **装備・所持品**. At the flag choose a side and wood or metal. Place a floor, wall and post before adding a ceiling. Both sides share the usual collision and fracture simulation. Only whole parts in their original positions persist or return materials on removal or relocation. Loose fragments reset.
- **家具・製作** — At the hideout, choose a furniture shape (bench, crate, workbench, cabinet), side, material and distance. Place or dismantle it using the same support and fracture physics as extensions. An intact placed workbench enables crafting common equipment from wood/metal and upgrading carried gear by one level. Damaged furniture cannot be refunded; crafting stops if the workbench breaks.
- **設備** — Place a tank, pipe, outlet, generator, cable terminal and lamp using metal. Intact nearby relays (within 22 cells per connection) supply water or power. Open the outlet to emit physical liquid particles from a finite 60-unit tank, refill for one shard, and repair damaged devices with metal. Damaged tanks and fed pipes leak; broken cables disconnect lamps. The utility section view shows rear-layer connections and device status. Damage, remaining water and valve state persist; loose water resets on reload. This is a local connection graph, not continuous routed pipes or a fuel/power-capacity model.
- **Outposts** ? In a cleared different generated terrain segment, place another base instead of relocating. Each base has independent storage, physical parts and utilities.
- **永続地形** — Physical terrain survives room changes, reloads and new expeditions. Fixed-ground differences and rigid bodies use compact run-length encoded cells, with supports, fixture identity, damage and adjacent bond scars. Intact hideout components use their existing save records; detached rubble remains. Physics restarts from saved grid positions, not saved velocities or subpixel poses. Heat, liquid particles and run-specific rear-wall passage flags reset for a new expedition.
- **Structural repair** ? Physical construction and repair use the same support and fracture physics as terrain.
- **World clock** ? Counts actual expedition simulation steps, with a day/time HUD.
- Twelve equipment slots (weapon, head, neck, body, back, arms, waist, feet, two rings, two charms), three rarities, scaled bases and random affixes. Armor, health, critical damage, hit healing and terrain heating support different builds. Salvage unequipped gear for shards; spend six shards to heal.
- **キャラクリ** (`?scene=character`) combines illustrated portraits and transparent parts in the browser. Select a base, expression, hair, clothing, and accessories, then customize colors and positioning. The expedition actor uses the saved cosmetic settings. Appearance never changes stats. See [character asset production](tools/character-art/README.md) for the ComfyUI workflows.
- Items, equipment, level, shards, victories, appearance and terrain are saved locally in a version-2 slot per world seed. The old version-1 campaign is not migrated. The normal game and wild alias share the latest save revision; historical worlds retain their original slots.

Serve this folder with any static HTTP server; no build required. `?scene=adventure&seed=117` selects a generated world; the plain adventure URL uses the default seed. `?scene=play-lab` opens isolated material and combat experiments. The old destruction and combat demos are hidden from the menu.

### Source layout

- [particle-physics.js](particle-physics.js) maps rigid poses to the grid, tracks local bonds and creates separated fragments.
- [expedition-view.js](expedition-view.js) draws the room backdrop, doors, furnishings and drops.
- [expedition-combat.js](expedition-combat.js) advances enemy states and movement using collision callbacks from `index.html`.
- [expedition.js](expedition.js) contains seed-based generation, progression and save validation. [expedition-ui.js](expedition-ui.js) contains equipment, backup and appearance controls.
- [index.html](index.html) loads these scripts and coordinates the simulation, rendering and input. Serve the directory together.

Development checks (Node 22+):

```sh
npm ci
npx playwright install chromium
npm test
npm run test:perf
```

Playwright is development-only. Active tests cover the generated-world contract, input and combat, physical materials, save separation, UI and performance regressions. See [retired v1 contracts](tests/RETIRED_V1.md) for removed fixed-map and unfinished regional-system tests.

See `TASKS.md` and `PERFORMANCE.md` for measured performance and limits. Desktop Chromium and a phone-sized viewport are **not actual phone verification**. Audible continuity and mobile GPU/thermal behavior require a connected real device.


- Expedition loot has eight weapon types (gunblade plus seven special weapons), with ordinary weapons retired from expedition drops. The first defeated enemy guarantees a weapon; subsequent drops are 80% weapons, prioritizing unowned specials. Existing retired gear converts into its normal salvage value on load; prior special gear stays. The visual equipment panel uses gameplay weapon sprites, separate slot tabs, an equipped-item summary and one selected-item comparison. No free starter grants beyond the default gunblade.

- Flamethrower: hold F or G to emit bounded moving fire packets. They stop at terrain/enemies, transfer heat into the existing combustion solver, and build up burning damage on constructs. Release or parry stops emission; existing environmental fires remain. Available through the same loot pool and visual equipment panel.

- Flame aiming: manual ±90° slider, Z/X adjustment, Q auto, and direct touch drag on the playfield to aim and spray. Shorter nozzle retracts at obstacles; contact flashes remain visible at blocked surfaces.

- Close-range flame contact uses exposed neighboring faces and seeds the shared flame field; ignition is evaluated at the contact before thermal diffusion. Loose debris no longer blocks the stream.

- Combat retains ordinary melee motion and full recovery; hit links, aerial launch/juggle/slam and air recoil boosts are removed. Timed parry automatically performs a short counter pose, damage and knockback, with visible shock rings and impact flashes. Enemy collision damage from v1.28 remains.

- Flame pressure uses five bounded directional rays against the same occupied grid, pushes enemies and loose or detached fragments, and deflects nearby existing dust, embers and smoke. Walls stop the pressure; no global wind or additional simulated particles are added.

地盤の支持力と沈下の比較場面：[`index.html?scene=adventure&groundLab=1`](index.html?scene=adventure&groundLab=1)（保存されない。詳細は [実装要件](IMPLEMENTATION_REQUIREMENTS.md)）。

探索中は左上の「建築」（キーボードは B）で、画面をなぞって木・石・鉄・砂利を置けます（「撤去」は自分で置いた部材だけ）。建築中もジャンプできます。
