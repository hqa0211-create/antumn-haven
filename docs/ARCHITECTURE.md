# AUTUMN HAVEN — Architecture

Target: **iPad Pro M1 11" (8 GB), mobile Safari, landscape**, installed as a PWA.
Stack: TypeScript (strict) · Vite · Three.js (WebGL2) · Preact + Signals (UI) · IndexedDB (saves) ·
Workbox (PWA).

## Game vision and feature scope (all of it stays)

The phased roadmap only changes the **order of implementation**. It does not replace or reduce
the original vision. No feature below is removed or simplified without the owner's approval.

- **World:** a beautiful, cozy, stylized 3D autumn farm world with warm golden lighting, orange
  and yellow trees, forests, lakes, cottages and small villages.
- **Resource gathering:** chopping trees, mining rocks, collecting resources.
- **Farming:** planting, watering, growing and harvesting crops.
- **Fishing:** several fish species, varying by location, time and weather.
- **Building and crafting:** houses, fences, paths, furniture and storage.
- **Farm animals** and their products.
- **Exploration:** forest, lake, village and hidden areas.
- **Systems:** day/night cycle, weather, quests, inventory, economy, persistent save data.

## Principles

1. **Game state is kept apart from rendering.** All game state is plain, serializable data.
   Three.js views read it and draw it. Saving is trivial, logic is unit-testable, and a lost
   WebGL context can be recovered by rebuilding the views.
2. **Content is data-driven.** Items, crops, buildings, animals, fish and recipes are typed
   definition tables in `src/data/`.
3. **Modules communicate through a typed EventBus (notifications) and commands (requests).**
   Only the module that owns a piece of state changes it. Dependencies come from a ServiceRegistry.
4. **Fixed-timestep simulation, variable-rate rendering.** Gameplay runs on game time, never on
   frame time.
5. **UI (Preact DOM) and the 3D world (Three.js) stay separate.** The UI reads signals and sends
   commands.

## Layers (top depends on bottom, never the reverse)

```
UI (Preact)               src/ui
Gameplay modules          src/gameplay/*, src/data
World & actors            src/world, src/actors, src/camera, src/interaction
Game orchestration        src/game (owns the renderer, loop and world; talks to the UI via signals)
Engine services           src/core, src/input, src/render, src/assets, src/audio, src/save, src/platform
```

Every gameplay module has four parts: `*.state.ts` (data), `*.system.ts` (rules, no Three.js),
`*.view.ts` (rendering) and `*.save.ts` (versioned serializer with migrations).

## Approved decisions

- **Art:** procedural/code-generated low-poly placeholders behind the AssetManager API, replaced later
  by a consistent stylized asset pack.
- **World:** one handcrafted autumn valley (farm, forest, lake, cottage, village), later expanded
  into connected regions.
- **Seasons:** autumn is permanent for the first release. Seasons are data in the time module, so
  more can be added later.
- **Performance:** a stable **30 FPS minimum**, 60 FPS when the device allows. Adaptive resolution,
  instancing, frustum culling and LOD. Quality presets: **Performance / Balanced / Beautiful**.
  Profile on the real iPad before tightening targets.
- **Debugging without a Mac:** the on-screen error overlay, a device-info panel (tap the build label,
  or add `?debug` to the URL) and, from Phase 1, an FPS and memory overlay.

## Roadmap

0. Foundation (tooling, PWA, Vercel, landing screen) ← **done**
1. 3D world foundation: a beautiful, playable 3D valley that runs smoothly and stably on the real
   iPad (renderer, quality presets, terrain, camera, joystick). Visual quality and stability on
   the device come first; tree counts and 60 FPS are not fixed acceptance gates. ← **in review**
2. Core architecture & save system
   - **2A. Resource gathering** (requested ahead of the rest of Phases 2–3): the IndexedDB save
     system, inventory, target picking and the action button, and gathering (axe, pickaxe,
     branches, berries). ← **in review**
   - **2B. Farming system** (requested ahead of Phase 4): plots, seeds, watering, growth
     stages, harvest, six crops. ← **in review**
   - Still to come: the day/night cycle and time module.
3. Interaction, inventory, gathering: the parts not covered by 2A (more interactables, item use).
4. Farming: the parts not covered by 2B (more crops, fertiliser, sprinklers, selling produce)
5. Building & crafting (houses, fences, paths, furniture, storage)
6. Animals & animal products
7. Fishing (multiple species)
8. World & exploration (forest, lake, village, hidden areas, NPCs, quests, economy)
9. Art, audio & atmosphere pass (weather, polish)
10. Hardening & release

The day/night cycle (Phase 2) and the economy (first used in Phase 4) are built where they are
first needed. Every phase is delivered as a pull request and merged into `main` before the next
phase starts.

## Phase 1: the 3D world foundation

**The valley (150 m × 150 m).** One connected, handcrafted map. All layout data is in
`src/world/layout/valley.ts`.

| Area                                                         | Location                                    |
| ------------------------------------------------------------ | ------------------------------------------- |
| Haven Farm: cottage, fenced fields, pumpkin patch, scarecrow | centre                                      |
| Mirror Lake: dock and rowboat                                | north-east                                  |
| Autumn Forest, with the river and its bridge                 | west and south                              |
| Maplewood Village: three houses and a well                   | west                                        |
| Hidden Glade: standing stones, a pond, glowing mushrooms     | reached by a hidden trail to the south-east |

Dirt paths connect every area. Rim hills close the map, so there are no invisible walls.

**Determinism.** The terrain (`heightfield.ts`) and the scatter of trees, rocks and plants
(`scatter.ts`) are pure functions of the layout and a seed, so no Three.js is involved. Tests flood-fill the
collision world to prove that every area can be reached on foot from the spawn point.

**Collision (`collision.ts`).**

- Colliders are circles and oriented boxes stored in a spatial hash.
- The bridge and dock are walk surfaces.
- Water and steep rim hills are not walkable.
- The player is pushed out first, then slides along walls.

**Rendering.**

- Everything is vertex-coloured, flat-shaded low-poly geometry built in code by `part()` and
  `mergeParts()`.
- Static props are merged into a few meshes.
- Trees, rocks, grass and flowers are `InstancedMesh`es. Trees are grouped in 25 m cells with
  near and far LODs, and grass in 20 m cells. Each cell is culled by distance and by the camera
  frustum.
- Wind sways foliage and grass on the GPU (`onBeforeCompile`).
- Water, the sky dome and the falling leaves are small custom shaders.
- The sun's shadow map follows the player.

**Quality presets (`render/quality.ts`).** Performance, Balanced and Beautiful each set:

- the pixel-ratio range,
- antialiasing,
- shadow size and softness,
- grass density and grass radius,
- the tree LOD distance,
- the draw distance,
- the fog distance,
- the number of falling leaves.

"Auto" picks Beautiful on iPad and desktop, and Balanced or Performance on phones.
`AdaptiveResolution` then lowers the pixel ratio within the preset's range when frames run
slower than about 48 FPS. It raises it again slowly when there is headroom.

**Controls.**

- **Floating joystick:** in the left 42 % of the screen.
- **Look and zoom:** drag on the right side to rotate the camera; pinch to zoom.
- **Tap to walk:** tap the ground to walk there.
- **Keyboard (desktop development):** WASD or the arrow keys walk, Shift runs, Q and E rotate, and
  the mouse wheel zooms.
- **Running:** the analog stick walks below 85 % deflection and runs above it.

**The player.**

- An original chibi villager, built procedurally from 8 merged meshes, one per animated part.
- Idle, walk and run animations are procedural.
- A soft silhouette shows the player through roofs and tree canopies.
- `PlayerModel` can later be swapped for a rigged asset without changing `PlayerController`.

**Debugging on the iPad.** Add `?debug` to the URL. It shows FPS, frame time, draw calls,
triangles and the pixel ratio, and exposes `window.__autumnHaven`.

## Phase 2A: resource gathering

**Content.**

| Kind            | Count     | Tool    | Hits | Yield                                    | Comes back?                                              |
| --------------- | --------- | ------- | ---- | ---------------------------------------- | -------------------------------------------------------- |
| Trees           | about 790 | axe     | 4–6  | 3–5 wood and 0–2 branches when felled    | No: leaves a stump (regrowth comes with the time module) |
| Rocks           | 73        | pickaxe | 3–5  | 1 stone per strike, 1–2 more when broken | After 10 min of play                                     |
| Fallen branches | 67        | hands   | 1    | branches                                 | After 5 min of play                                      |
| Berry bushes    | 38        | hands   | 1    | 2–4 wild berries                         | After 4 min of play                                      |

Rim-hill trees, the glade's golden tree and the gate boulders cannot be gathered. The player
starts with an axe and a pickaxe.

**Layers.**

| Layer                     | Files                                                                                                   | Job                                                                                                                                                                                                 |
| ------------------------- | ------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Data                      | `data/items.ts`, `data/gathering.ts`                                                                    | Items, stack sizes, node types, tools, hit points, drops, respawn times                                                                                                                             |
| Rules (pure, unit-tested) | `gameplay/inventory/*`, `gameplay/gathering/{nodes,gathering.state,gathering.system,gathering.save}.ts` | Nodes come from the scatter; ids are built from positions, so saves stay valid if the scatter order changes                                                                                         |
| Controller                | `gathering/GatheringController.ts`                                                                      | Picks the target (`interaction/targeting.ts`), times each action (wind-up, impact, recovery), applies the hit, fills the inventory, switches colliders (stumps get a smaller one) and runs respawns |
| View                      | `gathering/gathering.view.ts`                                                                           | Trees shake on each chop and fall away from the player with a bounce; rocks shrink as they are mined; berries and branches pop out; respawns grow back in; a ring marks the target                  |
| Effects                   | `world/effects/Particles.ts`, `audio/AudioManager.ts`                                                   | Chips, leaves, grit, dust and sparkles drawn in one draw call; synthesized sounds (chop, creak, crash, stone, pickup, berry, deny); camera shake                                                    |
| Wiring                    | `game/features/GatheringFeature.ts`                                                                     | Connects all of the above to `Game` and to the HUD signals                                                                                                                                          |
| HUD                       | `ui/hud/*`                                                                                              | Contextual action button (icon, verb, hit pips; tap or hold), resource strip, satchel with 24 slots, "+3 Wood" pickup labels, notices such as "You need an axe"                                     |

**Controls.**

- **Action button:** tap it for one action, or hold it to keep going.
- **Keyboard:** Space or F does the same.
- **Tapping a tree, rock, bush or branch** walks the player there and keeps working it until it is
  done.
- **Moving** cancels a swing that hasn't landed yet.

**Saving (`save/`).** The game saves to IndexedDB, falling back to localStorage or memory.

| Topic    | Behavior                                                                                             |
| -------- | ---------------------------------------------------------------------------------------------------- |
| Schema   | Versioned, with migrations and a backup copy. A save from a newer game version is never overwritten. |
| Contents | Play time, player position, inventory and every touched node                                         |
| When     | 1.5 s after progress, every 20 s, and when the app is hidden or closed                               |
| Reset    | Settings → "Start a new game"                                                                        |

## Phase 2B: farming

**The field.** The fenced field east of the cottage is farmland: a grid of 14 × 11 one-metre
plots (`gameplay/farming/farmland.ts`). The scarecrow's spot can't be farmed. The decorative
crop rows from Phase 1 were removed, so every crop in the field is a real one. A new game (or a
save from before farming) starts with a row of ripe wheat and a row of half-grown carrots by the
gate. The kit adds a hoe, a watering can and seeds for every crop.

**The loop.** Till → plant → water → grow → harvest.

- One watering keeps a plot moist for 5 minutes of play. Crops grow **only while the soil is
  moist**, so a dry crop pauses (it never dies).
- The watering can holds 12 waterings. Refill it at the new rain barrel by the farm gate, the
  village well, the lake or the river.
- Harvests give produce and usually seeds back, so the farm sustains itself.
- Strawberries regrow after picking.
- Growth runs on play time, which is saved, so crops don't grow while the game is closed. Real
  time and the calendar come with the time module.

| Crop       | Grows in | Yield | Seeds back | Notes            |
| ---------- | -------- | ----- | ---------- | ---------------- |
| Carrot     | 3 min    | 1–2   | 1–2        |                  |
| Wheat      | 4 min    | 2–3   | 1–2        |                  |
| Potato     | 5 min    | 2–4   | 1          |                  |
| Strawberry | 5 min    | 2–3   | 0–1        | regrows in 100 s |
| Corn       | 7 min    | 1–2   | 1–2        |                  |
| Pumpkin    | 9 min    | 1     | 1–2        |                  |

Each crop has 4 growth stages (seedling, sprouting, growing, ready), each a low-poly model in
`farming.models.ts`.

**Layers.**

| Layer      | Files                                                                      | Job                                                                                                                                                 |
| ---------- | -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Data       | `data/crops.ts`, `data/items.ts`                                           | Crops, grow times, yields, seed return, the can's capacity; seeds and produce as items                                                              |
| Rules      | `gameplay/farming/{farmland,farming.state,farming.system,farming.save}.ts` | Tilling, planting, watering, growth over moist time, stages, harvest; pure and unit-tested                                                          |
| Controller | `gameplay/farming/FarmingController.ts`                                    | Finds the plot ahead, picks the contextual action, times it, applies it; holding repeats it, so walking along a row works the whole row             |
| View       | `gameplay/farming/farming.view.ts`                                         | Soil plots (darker when wet), one InstancedMesh per crop and stage (empty ones aren't drawn), pop animations, the square plot marker                |
| Wiring     | `game/features/FarmingFeature.ts`                                          | Particles (soil, water, seeds, sparkle), sounds, player animations (hoe, watering can), HUD signals, refill spots                                   |
| HUD        | `ui/hud/FarmToolbar.tsx`, `ui/hud/ActionButton.tsx`                        | Seed bag (tap → picker of 6 seeds with counts), watering-can button with a water gauge, a plot card (crop, growth %, time left, watered or thirsty) |

**Controls.**

- The **action button** does whatever the plot ahead needs: Till, Plant (the chosen seed),
  Water or Harvest. Next to water it shows Refill.
- **Holding** the button while walking slows the player and works every plot along the way.
- **Tapping a plot** walks there and works it once.
- The **water button** waters the plot ahead, even when the action button would plant.
- `Game` gives the action button to farming when a plot is ahead (or a tapped plot is pending),
  otherwise to gathering.

**Saving.** Save version 2 adds the farm (every tilled plot: moisture, crop, growth, harvests,
plus the can's water) and the chosen seed. Version 1 saves migrate: they keep everything and
receive the farming kit.
