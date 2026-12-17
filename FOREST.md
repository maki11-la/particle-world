# Forest first slice (generation 4)

- The existing continuous ridge and tunnel remain. The forest occupies the second storage region without another door.
- Each tree is composed from separate trunk, branch and leaf particle parts. Material 4 (wood) and material 5 (leaf) reuse the existing material table; no extra material solver. Wood parts share a bonded assembly, root feet attach to solid ground, and separate leaf bodies rest on the wooden branches/trunk. Fallen logs are independent wood bodies. No particle overwrites another.
- Versions 1–3 retain their original terrain; no migration of saved geometry. Generation 4 is selected for new worlds by existing initialization.
- No new enemies, loot, controls or simulation subsystem. Browser traversal, destruction, fire, settling and save/reload must be verified separately from model checks.
