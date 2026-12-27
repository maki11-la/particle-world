# Particle World v2.0.8

本編とは別に [現象ラボ](PLAY_LAB.md) で、敵・粒子・水・火を同じゲームエンジンに自由配置できます。

Play: https://maki11-la.github.io/particle-world/?scene=adventure

- [素材地形（新しい自然地層）](https://maki11-la.github.io/particle-world/?scene=adventure&terrain=materials)
- [都市マップ（都市戦闘）](https://maki11-la.github.io/particle-world/?scene=adventure&terrain=city)

- [大湖の自然地形（新規生成世代8）](https://maki11-la.github.io/particle-world/?scene=adventure&terrain=lakes) — 最初から溜まった広い湖、火山岩に囲まれた溶岩湖。

- [自然生態系（新規生成世代9）](https://maki11-la.github.io/particle-world/?scene=adventure&terrain=nature) — 実資料を参照した森林・草原・湿地・砂丘・寒冷地と石灰岩洞窟、新規の自然素材と物質反応。現象ラボ「自然素材・物質反応」でも試せる。

- [自然環境（最新版・生成世代10改訂）](https://maki11-la.github.io/particle-world/?scene=adventure&terrain=wild) — 深度に応じた地層と洞窟生態系、微細材質境界、自然の酸・油・広い溶岩湖。従来wildの旧保存は保持し、新地形の保存領域を使用。

- [巨大溶岩湖（高負荷試作・生成世代11）](https://maki11-la.github.io/particle-world/?scene=adventure&terrain=mega&seed=42) — 深く画面より広い実液体湖。PC向け試作、スマホ性能目標未達。自然気体4種類は現象ラボでも試せる。

各地形は本編とは別保存です。従来の生成済み世界の差分を変更しません。

A dependency-free Canvas 2D destruction/action loot game. The world is generated from a seed and uses a continuous surface, caves, slopes, balcony branches, enemy posts and a return point rather than the old fixed rooms.

- Expedition controls: A/D or arrows to move, Space/W/up for double jump, Shift/K for a timed frontal parry (hold for partial guard), F/J for immediate melee combos, G for a weapon-specific ranged/special attack. Gunblade firing uses aim, discharge, recoil and recovery poses, with muzzle flash attached to the barrel. Charged melee attacks stay physical rather than releasing flying blades. Fast bullets use instant hitscan and square impact marks; slow rockets retain a visible moving projectile and explosion. The starter gunblade combines melee and shooting without changing weapons; hold F then release to shoot after the first slash. E interacts, I opens equipment, R resets. Attack direction is automatic in both combat modes; manual angle controls remain only in the separate material/destruction demos. Floor strikes chip exposed concrete locally without cutting deep foundation bonds. Other demos retain the original dodge/dash and weapon selection; the office destruction demo retains Z/X floor changes, C layer switch and its launcher. Touch controls remain available.
Walk over glowing drops. Open the equipment/materials panel to compare, equip or salvage items. Defeat the generated guard posts and travel to the return point to extract.
- **アジト** — Clear a room and stand on a flat, cool surface. Open **装備・所持品** and choose **ここに設置**. A mint flag marks your site. You can move it or return between cleared rooms. New expeditions keep the site, but its room must be cleared again and the landing area safe before travel. At the flag, open **装備・所持品** to store up to 120 unequipped items (**預ける**) or retrieve them (**取り出す**). Storage survives relocation and new expeditions. Recovered building materials are saved separately.
- **増築** — Break furniture and recover materials from the wreckage nearby in **装備・所持品**. At the flag choose a side and wood or metal. Place a floor, wall and post before adding a ceiling. Both sides share the usual collision and fracture simulation. Only whole parts in their original positions persist or return materials on removal or relocation. Loose fragments reset.
- **家具・製作** — At the hideout, choose a furniture shape (bench, crate, workbench, cabinet), side, material and distance. Place or dismantle it using the same support and fracture physics as extensions. An intact placed workbench enables crafting common equipment from wood/metal and upgrading carried gear by one level. Damaged furniture cannot be refunded; crafting stops if the workbench breaks.
- **設備** — Place a tank, pipe, outlet, generator, cable terminal and lamp using metal. Intact nearby relays (within 22 cells per connection) supply water or power. Open the outlet to emit physical liquid particles from a finite 60-unit tank, refill for one shard, and repair damaged devices with metal. Damaged tanks and fed pipes leak; broken cables disconnect lamps. The utility section view shows rear-layer connections and device status. Damage, remaining water and valve state persist; loose water resets on reload. This is a local connection graph, not continuous routed pipes or a fuel/power-capacity model.
- **Outposts** ? In a cleared different generated terrain segment, place another base instead of relocating. Each base has independent storage, physical parts and utilities.
- **永続地形** — Physical terrain survives room changes, reloads and new expeditions. Fixed-ground differences and rigid bodies use compact run-length encoded cells, with supports, fixture identity, damage and adjacent bond scars. Intact hideout components use their existing save records; detached rubble remains. Physics restarts from saved grid positions, not saved velocities or subpixel poses. Heat, liquid particles and run-specific rear-wall passage flags reset for a new expedition.
- **Structural repair** ? Physical construction and repair use the same support and fracture physics as terrain.
- **World clock** ? Counts actual expedition simulation steps, with a day/time HUD.
- Three equipment slots, three rarities, scaled bases and random affixes. Armor, health, critical damage, hit healing and terrain heating support different builds. Salvage unequipped gear for shards; spend six shards to heal.
- **キャラクリ** (`?scene=character`) combines illustrated portraits and transparent parts in the browser. Select a base, expression, hair, clothing, and accessories, then customize colors and positioning. The expedition actor uses the saved cosmetic settings. Appearance never changes stats. See [character asset production](tools/character-art/README.md) for the ComfyUI workflows.
- Items, equipment, level, shards, victories, appearance and terrain are saved locally in a version-2 slot per world seed. The old version-1 campaign is not migrated.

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
