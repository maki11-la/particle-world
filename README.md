# Particle World v1.08

Play: https://maki11-la.github.io/particle-world/?scene=adventure

A dependency-free Canvas 2D destruction/action loot slice. Explore three office sectors, defeat constructs, collect equipment and replay. Separate combat and launcher-only office destruction demos remain in the navigation. Office destruction retains **2x detail by default**.

- Move: A/D or arrows. Jump: Space. Dodge: Shift. Attack: F (hold to charge). Touch supports simultaneous movement/attack.
- Walk over glowing drops. Use **装備・所持品** to compare/equip/salvage. Move right to the exit and press **周囲を調べる**. Clear three sectors for shards; start another expedition.
- Three equipment slots, three rarities, scaled bases and random affixes. Armor, health, critical damage, hit healing and terrain heating support different builds. Salvage unequipped gear for shards; spend six shards to heal.
- **キャラクリ** (`?scene=character`) combines illustrated portraits and transparent parts in the browser. Select a base, expression, hair, clothing, and accessories, then customize colors and positioning. The expedition actor uses the saved cosmetic settings. Appearance never changes stats. See [character asset production](tools/character-art/README.md) for the ComfyUI workflows.
- Items, equipment, level, shards, victories and appearance save locally. Active encounters restart on reload. Full inventories convert new drops into shards. Storage failures display a warning. No account or cloud save.

Serve this folder with any static HTTP server; no build required. Existing `combine.html` and facility assets are preserved. `scene=building`, `combat`, `facility`, `cinematic`, `thermal`, and `world` still select separate demos.

Development checks (Node 22+):

```sh
npm ci
npx playwright install chromium
npm test
npm run test:perf
```

Playwright is development-only. Tests cover real keyboard attack/kill/pickup, equipment UI and pause, appearance/save/reload, three-sector rewards/replay, phone-sized viewport, legacy demos, runtime errors and material conservation. Test hooks are injected by the test server, absent from the shipped game.

See `TASKS.md` and `PERFORMANCE.md` for measured performance and limits. Desktop Chromium and a phone-sized viewport are **not actual phone verification**. Audible continuity and mobile GPU/thermal behavior require a connected real device.

