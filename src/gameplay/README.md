# src/gameplay

One folder per feature module. Each module is split into `*.state.ts` (data), `*.system.ts` (rules, no Three.js), `*.view.ts` (rendering) and `*.save.ts` (versioned serializer).

- `inventory/`: slots, stacking, add and remove (Phase 2A).
- `gathering/`: choppable trees, mineable rocks, branches and berry bushes. Covers hits, drops, respawns, the action controller and its 3D view (Phase 2A).
- `farming/`: farmland plots, tilling, planting, watering, growth stages, harvest. Covers the action controller, the crop models and the 3D view (Phase 2B).
- `fishing/`: fishable waters, casting, bites, the timing-based catch meter, the fish journal, the controller, the fish models and the 3D view (Phase 2C).
- `building/`: buildable placement (grid snapping, rotation, building plots, footprint overlap, costs), placed structures, storage chests, the build-mode controller, the low-poly models and the 3D view with the placement preview (Phase 3).
- Later phases: animals, crafting, economy, and time. The time module owns the calendar. Autumn is the only season for now, but seasons are data, so more can be added later.
