# Particle World v1.29

Play: https://maki11-la.github.io/particle-world/?scene=adventure

A dependency-free Canvas 2D destruction/action loot slice. Explore the transit hall and service workshop, defeat constructs, collect equipment and replay. Separate combat and launcher-only office destruction demos remain in the navigation. Office destruction retains **2x detail by default**. Arcade response tuning increases rocket travel speed (5→8 cells per tick at 1x), reduces cooldown (42→30 ticks), shows a bounded immediate shock front, and prioritizes moving fragments for 36 ticks after a blast (4.5ms soft maintenance budget vs. 3ms normally). Fracture and debris still use the existing material/bond solver; these changes do **not** eliminate the known long-frame failures under extreme loads.

- Expedition controls: A/D or arrows to move, Space/W/up for double jump, Shift/K for a timed frontal parry (hold for partial guard), F/J for immediate melee combos, G for a weapon-specific ranged/special attack. Gunblade firing uses aim, discharge, recoil and recovery poses, with muzzle flash attached to the barrel. Charged melee attacks stay physical rather than releasing flying blades. Fast bullets use instant hitscan and square impact marks; slow rockets retain a visible moving projectile and explosion. The starter gunblade combines melee and shooting without changing weapons; hold F then release to shoot after the first slash. E interacts, I opens equipment, R resets. Attack direction is automatic in both combat modes; manual angle controls remain only in the separate material/destruction demos. Floor strikes chip exposed concrete locally without cutting deep foundation bonds. Other demos retain the original dodge/dash and weapon selection; the office destruction demo retains Z/X floor changes, C layer switch and its launcher. Touch controls remain available.
- Walk over glowing drops. Use **装備・所持品** to compare/equip/salvage. Move right to the exit and press **周囲を調べる**. Clear both rooms for shards; start another expedition.
- Optional archive: strike the gold crack in the hall twice, then use **周囲を調べる** to enter. The central case grants six shards once per run. The discovery and claim persist through checkpoints. Use the west door to return.
- Break the blue vent in the workshop and interact to reach the east end of the hall. Both rooms still need to be cleared to extract.
- Workshop sprinkler: interact near the central workbench, or let a local fire activate it. Water puts out nearby fires and briefly stuns grounded constructs. One tank per expedition.
- **アジト** — Clear a room and stand on a flat, cool surface. Open **装備・所持品** and choose **ここに設置**. A mint flag marks your site. You can move it or return between cleared rooms. New expeditions keep the site, but its room must be cleared again and the landing area safe before travel. At the flag, open **装備・所持品** to store up to 120 unequipped items (**預ける**) or retrieve them (**取り出す**). Storage survives relocation and new expeditions. Recovered building materials are saved separately.
- **増築** — Break furniture and recover materials from the wreckage nearby in **装備・所持品**. At the flag choose a side and wood or metal. Place a floor, wall and post before adding a ceiling. Both sides share the usual collision and fracture simulation. Only whole parts in their original positions persist or return materials on removal or relocation. Loose fragments reset.
- **家具・製作** — At the hideout, choose a furniture shape (bench, crate, workbench, cabinet), side, material and distance. Place or dismantle it using the same support and fracture physics as extensions. An intact placed workbench enables crafting common equipment from wood/metal and upgrading carried gear by one level. Damaged furniture cannot be refunded; crafting stops if the workbench breaks.
- **設備** — Place a tank, pipe, outlet, generator, cable terminal and lamp using metal. Intact nearby relays (within 22 cells per connection) supply water or power. Open the outlet to emit physical liquid particles from a finite 60-unit tank, refill for one shard, and repair damaged devices with metal. Damaged tanks and fed pipes leak; broken cables disconnect lamps. The utility section view shows rear-layer connections and device status. Damage, remaining water and valve state persist; loose water resets on reload. This is a local connection graph, not continuous routed pipes or a fuel/power-capacity model.
- **複数拠点・防衛** — In a cleared different room, choose **別のアジトを設置** instead of relocating. Each of the three rooms may hold one base, with independent storage, physical parts and utilities. Switch to an owned base via **移動・切替** after clearing its room and checking the landing site. Foreign-owned bases cannot be claimed or managed. A powered turret uses the existing generator/cable network and attacks hostile security actors within 64 cells and clear line of sight. Fixed 9 damage per 44 ticks; no player gear bonuses. Off-screen actors do not fight. Old single-base saves migrate to player ownership.
- **永続地形** — Physical terrain survives room changes, reloads and new expeditions. Fixed-ground differences and rigid bodies use compact run-length encoded cells, with supports, fixture identity, damage and adjacent bond scars. Intact hideout components use their existing save records; detached rubble remains. Physics restarts from saved grid positions, not saved velocities or subpixel poses. Heat, liquid particles and run-specific rear-wall passage flags reset for a new expedition.
- **駅舎の改装** — In a cleared room with a player-owned base, repair the existing left or right frame columns and beams from their original blueprint, or add steel reinforcement columns and beam strips at predefined positions. Missing cells and cracks consume recovered building materials (metal is used for stone repairs). Obstructions and hot cells block the work. Stationary in-place frame pieces are reconnected using the existing support/fracture solver. Renovations survive reloads and subsequent expeditions through terrain persistence.
- **地域の変化履歴** — The inventory panel reports facility availability per region and the six most recent events. Stable object IDs track original structures, furniture, reinforcement and construction slots. Confirmed changes to functional cells produce one event per observation, including cause, actor when known, region, amount and before/after values. The save retains the last 128 events with monotonic sequence numbers; unchanged observations and reloads do not create duplicates. Availability is a physical proxy, not a full economic model. Unattributed secondary damage is marked unknown.
- Three equipment slots, three rarities, scaled bases and random affixes. Armor, health, critical damage, hit healing and terrain heating support different builds. Salvage unequipped gear for shards; spend six shards to heal.
- **キャラクリ** (`?scene=character`) combines illustrated portraits and transparent parts in the browser. Select a base, expression, hair, clothing, and accessories, then customize colors and positioning. The expedition actor uses the saved cosmetic settings. Appearance never changes stats. See [character asset production](tools/character-art/README.md) for the ComfyUI workflows.
- Items, equipment, level, shards, victories and appearance save locally. Reloading resumes at the current room entrance with saved HP, enemy progress and uncollected drops. Rear-wall cracks and broken panels persist until the run ends. Physical terrain, uncollected furniture, combat effects and positions reset. Stand near broken furniture and open **装備・所持品** to remove its remaining fragments for wood and metal. Recovered materials and furniture removals persist across expeditions. A new expedition or R resets the run. Open **装備・所持品 → 中断セーブ・バックアップ** to save, export JSON, or import a backup. The previous valid local save is kept for automatic recovery. At capacity, common drops become shards. Rare and epic drops pause play for a swap, salvage or defer decision. Press E nearby to reconsider a deferred drop before leaving. Storage failures display a warning. No account or cloud save.

Serve this folder with any static HTTP server; no build required. Existing `combine.html` and facility assets are preserved. `scene=building`, `combat`, `facility`, `cinematic`, `thermal`, and `world` still select separate demos.

### Source layout

- [particle-physics.js](particle-physics.js) maps rigid poses to the grid, tracks local bonds and creates separated fragments.
- [expedition-view.js](expedition-view.js) draws the room backdrop, doors, furnishings and drops.
- [expedition-combat.js](expedition-combat.js) advances enemy states and movement using collision callbacks from `index.html`.
- [expedition.js](expedition.js) holds map definitions, progression and save validation. [expedition-ui.js](expedition-ui.js) contains equipment, backup and appearance controls.
- [index.html](index.html) loads these scripts and coordinates the simulation, rendering and input. Serve the directory together.

Development checks (Node 22+):

```sh
npm ci
npx playwright install chromium
npm test
npm run test:perf
```

Playwright is development-only. Tests cover real keyboard attack/kill/pickup, equipment UI and pause, appearance/save/reload, two-room rewards/replay, phone-sized viewport, legacy demos, runtime errors and material conservation. Test hooks are injected by the test server, absent from the shipped game.

See `TASKS.md` and `PERFORMANCE.md` for measured performance and limits. Desktop Chromium and a phone-sized viewport are **not actual phone verification**. Audible continuity and mobile GPU/thermal behavior require a connected real device.


- Expedition loot has eight weapon types (gunblade plus seven special weapons), with ordinary weapons retired from expedition drops. The first defeated enemy guarantees a weapon; subsequent drops are 80% weapons, prioritizing unowned specials. Existing retired gear converts into its normal salvage value on load; prior special gear stays. The visual equipment panel uses gameplay weapon sprites, separate slot tabs, an equipped-item summary and one selected-item comparison. No free starter grants beyond the default gunblade.

- Flamethrower: hold F or G to emit bounded moving fire packets. They stop at terrain/enemies, transfer heat into the existing combustion solver, and build up burning damage on constructs. Release or parry stops emission; existing environmental fires remain. Available through the same loot pool and visual equipment panel.

- Flame aiming: manual ±90° slider, Z/X adjustment, Q auto, and direct touch drag on the playfield to aim and spray. Shorter nozzle retracts at obstacles; contact flashes remain visible at blocked surfaces.

- Close-range flame contact uses exposed neighboring faces and seeds the shared flame field; ignition is evaluated at the contact before thermal diffusion. Loose debris no longer blocks the stream.

- Combat retains ordinary melee motion and full recovery; hit links, aerial launch/juggle/slam and air recoil boosts are removed. Timed parry automatically performs a short counter pose, damage and knockback, with visible shock rings and impact flashes. Enemy collision damage from v1.28 remains.

- Flame pressure uses five bounded directional rays against the same occupied grid, pushes enemies and loose or detached fragments, and deflects nearby existing dust, embers and smoke. Walls stop the pressure; no global wind or additional simulated particles are added.
