# src/save

`SaveManager` stores the game in IndexedDB. It falls back to localStorage, or to memory for the session, if IndexedDB is not available.

- **Writes:** one at a time. The previous save is kept as a backup.
- **Schema:** versioned in `schema.ts`, with migrations so that old saves always load. A save from a newer version is never overwritten.
- **Contents:** play time, player position, inventory, gathering state, the farm (plots, crops, the can's water), the chosen seed, the fish journal, and placed structures with the contents of every storage chest and the chosen grid. the day and time, the animals, progression (coins, quests, daily jobs) and the selected hotbar slot. Schema version 5; older saves migrate (version 1 gains the farming kit, version 2 a fishing rod, version 3 a hammer, version 4 starts the new systems fresh). Each gameplay module provides its own `*.save.ts` serializer.
- **Autosave:** `Game` saves shortly after progress, every 20 s while there is unsaved progress, and when the app is hidden or closed.

Later: save slots and JSON export and import.
