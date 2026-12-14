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
3. Interaction, inventory, gathering
4. Farming (plant, water, grow, harvest; crop data)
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
