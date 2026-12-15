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
   - **2C. Fishing system** (requested ahead of Phase 7): rod, casting, bites, a timing-based
     catch, nine species with rarities, a fish journal. ← **in review**
   - Still to come: the day/night cycle and time module.
   - **3. Building system** (requested ahead of the rest of Phases 3–5): build mode, placement
     preview, grid snapping, rotation, building plots, costs, houses, coops, chests, fences,
     lamps, furniture. ← **in review**
   - **4. Game polish & final systems**: hotbar and tool selection, item categories; animals
     (chickens, cows, sheep, ducks) and their products; the day/night cycle (sun, sunset, night
     sky, stars, lantern light) and sleeping; starter quests, daily jobs, coins and the market;
     music and nature sounds; save version 5; graphics step-down and context recovery.
     ← **in review**
3. Interaction, inventory, gathering: the parts not covered by 2A (more interactables, item use).
4. Farming: the parts not covered by 2B (more crops, fertiliser, sprinklers, selling produce)
5. Building & crafting: the parts not covered by the Phase 3 building system (paths, crafting,
   upgrades, house interiors)
6. Animals & animal products
7. Fishing: the parts not covered by 2C (bait and tackle, more waters, cooking and selling fish)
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

## Phase 2C: fishing

**Where.** Anywhere on the lake (from the shore or the end of the dock), and on the river at
three fishing spots (`RIVER_FISHING_SPOTS` in `world/layout/valley.ts`). Each spot has a plank
landing on the east bank, a post with a fish sign, and soft ripples in the water. The rest of the
river (and the glade pond) has no fish; the game says so and points to the spots. Lake water
deeper than 1.2 m (the middle of the lake, off the dock end) counts as deep.

**The loop.** A single button does everything.

1. **Equip and cast.** The rod comes out by fishable water (held upright over the shoulder).
   Press Cast: the rod whips forward and the bobber lobs 3–8 m out. Tapping the water casts
   there, walking to the shore first if needed.
2. **Wait.** After 2.5–8 s of waiting, with a few teasing nibbles (small dips), the bobber is
   pulled under with a splash: **tap within about a second** to hook the fish. Too slow, and it
   lets go and the line stays out for another bite. Tapping on a nibble, or walking away, reels
   the line in.
3. **Fight: the timing catch.** A marker sweeps across a meter. Tap anywhere while it is in the
   green zone (the gold centre is a perfect pull). Each good pull reels the fish closer. Three
   misses snap the line, and so do 8 s without a good pull. Rarer fish need more pulls, have a
   narrower zone and a faster marker, and their zone wanders and darts.
4. **Land.** The fish swings out of the water on the line. A card shows its name, rarity and
   size, plus "New species!" or "Personal best!". The fish goes into the satchel; with a full
   bag it is released, but it still counts in the journal.

**Species.**

| Fish              | Where           | Rarity    | Size (cm) |
| ----------------- | --------------- | --------- | --------- |
| Perch             | Lake            | Common    | 15–32     |
| Bluegill          | Lake            | Common    | 12–24     |
| Whiskered Catfish | Lake            | Uncommon  | 35–85     |
| Northern Pike     | Lake            | Rare      | 50–115    |
| Golden Koi        | Deep lake water | Legendary | 40–75     |
| Brook Trout       | River spots     | Common    | 18–38     |
| River Chub        | River spots     | Common    | 20–42     |
| Rainbow Trout     | River spots     | Uncommon  | 25–62     |
| Autumn Salmon     | River spots     | Rare      | 50–95     |

| Rarity    | Bite chance (weight) | Pulls | Zone width | Marker speed | Zone wanders |
| --------- | -------------------- | ----- | ---------- | ------------ | ------------ |
| Common    | 60                   | 3     | 30 %       | 0.75 /s      | no           |
| Uncommon  | 26                   | 4     | 24 %       | 0.95 /s      | a little     |
| Rare      | 11                   | 5     | 19 %       | 1.15 /s      | yes          |
| Legendary | 3                    | 6     | 15 %       | 1.35 /s      | a lot        |

Deep water makes rare and legendary bites 1.6× likelier. Sizes lean small, so big ones are a
treat.

**Layers.**

| Layer      | Files                                                                    | Job                                                                                                                                                     |
| ---------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Data       | `data/fish.ts`, `data/items.ts`                                          | Species, habitats, sizes, rarity weights, fight tuning, looks; the rod and fish as items                                                                |
| Rules      | `gameplay/fishing/{waters,fishing.state,fishing.system,fishing.save}.ts` | Where the water is fishable, where a cast lands, which fish bites, size, the catch meter, the journal; pure and unit-tested                             |
| Controller | `gameplay/fishing/FishingController.ts`                                  | The phases (idle → casting → waiting → bite → reeling → landing, or reel in or escape), one button, tap-to-cast                                         |
| View       | `gameplay/fishing/{fishing.view,fishing.models}.ts`                      | The line (sagging, then taut), the bobber (bobbing, nibbled, pulled under, darting), ripple rings, spot ripples, the fish swinging out; 9 low-poly fish |
| Wiring     | `game/features/FishingFeature.ts`                                        | Rod poses and animations, splashes, sounds, the camera easing in for the fight, HUD signals                                                             |
| HUD        | `ui/hud/FishingHud.tsx`                                                  | Full-screen tap area during the bite and the fight, bite alert, catch meter, catch card, fish journal (book button, top right)                          |

**Touch.** During the bite and the fight the whole screen is the button (the action button
works too, and flashes "Hook!" or "Reel!"), so nothing needs aiming. A quick tap on the joystick
side of the screen now also counts as a tap (to walk, work something or cast); dragging still
walks.

**Sharing the button and the water.** `Game` gives the action button to fishing while a line
is out, or when the player faces fishable water with nothing else in front. By the water the
farm's water button (shown on its own there) refills the watering can.

**Saving.** Save version 3 adds the fish journal (per species: number caught and best size).
Version 2 saves migrate: they keep everything and receive a fishing rod.

## Phase 3: building

**Build mode.** The hammer (new in the starting kit; older saves receive one) opens build mode
from the hammer button at the top right (or B). A sheet of cards, grouped by tab, lists every
buildable with its cost; costs the satchel can't cover are marked red.

| Tab       | Pieces                                            |
| --------- | ------------------------------------------------- |
| Buildings | Wooden house, chicken coop, storage chest         |
| Fences    | Fence, fence gate                                 |
| Lights    | Lamp post, pumpkin lantern                        |
| Furniture | Garden bench, picnic table, wooden chair, planter |

**Placing.** Choosing a card shows a see-through preview a few steps ahead (pulled into the
nearest building plot), with its footprint, a front arrow and a soft grid around it. Green means
it fits; red says why not (outside a plot, too close to the water, uneven ground, something in
the way, not enough materials). The camera tilts higher and follows the preview. Move it by
dragging it with a finger, steering it with the left stick, or tapping the ground. The bottom
bar has Cancel, turn left and right, the grid button, and Build (with the cost). Fences, lights
and furniture stay selected after building, so a row is quick: each new fence starts where the
last one ended. Houses and coops go back to the menu.

**Grid.** Three settings, cycled by the grid button (or G): 1 m, ½ m, and Free. On a grid,
turns are 45° steps, large pieces line their edges up with the grid lines, and thin ones (fences)
centre on them. Free placement has no snapping and 15° turns. The choice is saved.

**Building plots.** Building is allowed anywhere inside three plots: North Yard, Lakeside Meadow
and Cottage Garden (`BUILD_ZONES` in `world/layout/valley.ts`). They are gentle ground, marked by
corner stakes and a sign, kept clear of trees, rocks and bushes by the world scatter, and shown as
a dashed outline while building.

**Rules.** A piece must lie inside one plot, away from the water, on ground that doesn't vary by
more than its step height, and must not overlap other structures (fence ends may meet at corners
and junctions) or the world's colliders. The cost is checked before building and paid when it is
built. Up to 400 structures.

**Changing.** Tapping a structure in build mode selects it: Move (no cost), Turn (in place, if
there is room), Open (chests), Take down (houses and coops ask to confirm). Taking a piece down
refunds its full cost (whatever fits in the satchel); a chest must be empty first.

**Storage chests.** 18 slots each. Tapping a chest outside build mode walks there and opens it
(the action button also says Open next to one). Tap an item to move it across, or use Take all
and Store all (tools stay in the satchel). Walking away closes it.

**Life.** Pieces rise with a little overshoot while the player hammers, then chime with
sparkles. Gates swing open as the player walks up, chest lids open, lamps and lanterns glow, and
the coop's window is lit (two hens move into every coop; see Phase 4).

**Layers.**

| Layer      | Files                                                                 | Job                                                                                                     |
| ---------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Data       | `data/buildings.ts`                                                   | Buildables, categories, costs, footprints, colliders, step heights, build times, grid settings          |
| Rules      | `gameplay/building/{building.state,building.system,building.save}.ts` | Footprints and overlap, snapping and turning, plots, placement checks, costs, chests; pure, unit-tested |
| Controller | `gameplay/building/BuildingController.ts`                             | Modes (off → browse → placing → selected), confirm, cancel, move, turn, take down                       |
| View       | `gameplay/building/{building.view,building.models}.ts`                | Instanced structures with moving parts, the preview, footprint frame, draped grid, plot outlines        |
| Wiring     | `game/features/BuildingFeature.ts`                                    | Colliders, effects and sounds, the cursor and finger drag, chests, HUD signals                          |
| HUD        | `ui/hud/BuildHud.tsx`, `ui/components/BuildIcon.tsx`                  | Banner, build menu, placement bar, selection bar, chest panel                                           |

**Input.** `InputManager` has a drag handler: a finger that lands on the preview drags it,
ahead of the joystick and the camera. While placing, the left stick moves the preview instead of
the player, and the camera stays still while a finger drags. Keyboard: B build mode, R/T turn,
G grid, Enter build, M move, Delete take down, Esc back.

**Saving.** Save version 4 adds the placed structures (type, position, turn), the contents of
every chest and the grid setting. Version 3 saves migrate: they keep everything and receive a
hammer.

**Decisions to review.** Houses are outside-only for now (no interiors). Furniture goes
outdoors. Taking a piece down refunds everything. Building happens only on the three plots.

## Phase 4: game polish & final systems

**Day and night** (`gameplay/time/time.system.ts`, `world/sky/dayCycle.ts`,
`game/features/DayNightFeature.ts`). The clock runs in game minutes: a daytime hour lasts 50 s
and night (8 PM–6 AM) runs twice as fast, so a full day is about 16 minutes. A new day starts at
dawn. Keyframed sky lighting (sun colour, direction and strength, hemisphere light, fog, sky
gradient) blends through dawn, golden afternoon, sunset and night; the sky shader adds stars and
a moon, and the water darkens with the light. From dusk, a fixed pool of point lights follows the
nearest lanterns, lamp posts, windows and the market lantern (one, three or five by preset, so
nightfall never recompiles shaders), and fireflies drift near the player. From 6 PM the action
button by the cottage door says **Sleep**: the screen fades, the night passes (crops keep
growing) and the next morning begins. The HUD shows the day, the time and a small sun/moon dial.

**Audio** (`audio/`). Everything is synthesised with Web Audio (no files). Three buses: sound
effects, music and ambience, through a compressor, with separate volume sliders and a music
toggle in Settings. The music is generative: slow chord progressions in a few keys with a pad,
bass and a pentatonic melody through an echo, quieter music-box pieces at night, with rests
between pieces. Ambience mixes wind gusts, the river and lake by distance, daytime birds (more in
the forest), and crickets and an owl at night. Footsteps follow the walk cycle and change on
grass, dirt and wood. New effects for animals, coins, the shop and completed quests.

**Animals** (`data/animals.ts`, `gameplay/animals/`, `game/features/AnimalsFeature.ts`). A
fenced pasture east of the farm (a trail leads there from the farm gate) holds two cows, three
sheep and three hens with a starter coop, a water trough and a hay feeder; three ducks live on
Mirror Lake with a nest on the south shore. Animals wander, graze, peck and dabble (idle and
walking animations with leg swing, head bob and tails), keep apart from each other, step out of
the player's way, call now and then (panned to where they are), and settle down at night. Cows
and sheep are solid. Hens and ducks lay eggs by the coop ramp or in the nest; cows give milk and
sheep grow wool (the fleece visibly grows back after shearing). A golden marker shows what's
ready. Walk up (or tap the animal or egg) and the action button collects, pets (once a day) or
feeds a wheat (once a day; halves the wait). Petting and feeding raise friendship hearts; at
three hearts or more, an animal sometimes gives two. Every coop the player builds comes with two
hens; hens bought at the market need coop room (four per coop). All animals are drawn as a dozen
instanced meshes, whatever their number.

| Animal | Product  | Every | Sells for |
| ------ | -------- | ----- | --------- |
| Hen    | Egg      | 4 min | 12        |
| Cow    | Milk     | 7 min | 28        |
| Sheep  | Wool     | 9 min | 34        |
| Duck   | Duck egg | 5 min | 18        |

**Progression** (`data/quests.ts`, `data/market.ts`, `gameplay/progression/`,
`game/features/ProgressionFeature.ts`). Every feature reports what the player does as a
`GameEvent` (gather, plant, water, harvest, catch, build, collect, pet, feed, sell, buy). Ten
starter quests walk a new player through the valley (firewood, stones, sowing, a harvest, meeting
the herd, animal products, fishing, the market, shopping, building), each paying coins and
sometimes items. Each morning brings three daily jobs drawn from a pool (the same jobs for the
same day number, so reloading never rerolls), each paying coins, plus a bonus for finishing all
three. Completions pop up as a card. The quest tracker under the clock shows the active quest and
today's jobs (folded on phones; tap to unfold). Coins (50 to start) show next to the clock.

**Market.** A striped market stall with a merchant stands in Maplewood Village. Walking up (or
tapping the stall) makes the action button say **Trade**. Sell: crops, fish (by rarity), eggs,
milk, wool, berries, wood and stone, one at a time or all at once. Buy: seed packets, wood,
stone, wheat for feed, and animals (hens need coop room; the pasture holds four cows and six
sheep, the pond six ducks).

**Satchel and hotbar.** The satchel's first row is the hotbar along the bottom of the screen
(keys 1–8). Tapping a tool carries it (visible in the player's hand) and makes the action
button prefer its job: the axe and pickaxe gather before anything else, the hoe and can work
the farm, the rod casts, seeds select that crop, wheat feeds animals. Tapping it again goes
back to **Auto** (the action fits whatever is ahead). The hammer opens build mode. The satchel
panel filters by category (tools, materials, crops and seeds, fish, animal goods) and moves
items: tap one, then tap another slot to swap or stack.

**Mobile.** On the Auto preset, a performance monitor watches the frame rate: when adaptive
resolution is already at its lowest and the game still runs under 30 FPS for four seconds, it
steps down one preset and says so. The stats overlay adds the slowest recent frame. If mobile
Safari takes the graphics context away, the game pauses and saves; when Safari gives it back,
Three.js rebuilds its resources and the game carries on without a reload. Only if it stays lost
for four seconds does the "Tap to continue" screen appear (and it goes away if the context comes
back). The new HUD pieces have phone layouts (smaller hotbar, folded quest tracker).

**Saving.** Save version 5 adds the clock (day and time), the animals (kind, name, home,
position, friendship, produce, eggs, last petted and fed day, coops already stocked), progression
(coins, quest and progress, today's jobs, lifetime earnings) and the selected hotbar slot.
Version 4 saves migrate: everything new starts fresh (the starter flock moves in, existing coops
get their hens).

**Decisions to review.** Day length (about 16 minutes) and night speed. Rewards and prices.
Whether animals should also be sellable. Whether a hen or duck should walk to its nest to lay.
Seasons stay out of scope (autumn only), but the clock and sky data allow them later.
