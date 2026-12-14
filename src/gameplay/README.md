# src/gameplay

(Phase 3+) One folder per feature module: inventory, farming, gathering, fishing, building, animals, crafting, economy, time. Each module = *.state.ts (data) · *.system.ts (rules) · *.view.ts (Three.js) · *.save.ts (versioned serializer). The time module owns the calendar; autumn is the only season for now, but seasons are data so more can be added later.
