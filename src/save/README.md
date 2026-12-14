# src/save

`SaveManager` stores the game in IndexedDB. It falls back to localStorage, or to memory for the session, if IndexedDB is not available.

- **Writes:** one at a time. The previous save is kept as a backup.
- **Schema:** versioned in `schema.ts`, with migrations so that old saves always load. A save from a newer version is never overwritten.
- **Contents:** play time, player position, inventory, gathering state, the farm (plots, crops, the can's water), the chosen seed and the fish journal. Schema version 3; older saves migrate (version 1 gains the farming kit, version 2 a fishing rod). Each gameplay module provides its own `*.save.ts` serializer.
- **Autosave:** `Game` saves shortly after progress, every 20 s while there is unsaved progress, and when the app is hidden or closed.

Later: save slots and JSON export and import.
