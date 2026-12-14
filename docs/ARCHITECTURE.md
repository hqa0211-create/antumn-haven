# AUTUMN HAVEN — Architecture

Target: **iPad Pro M1 11" (8 GB), mobile Safari, landscape**, installed as a PWA.
Stack: TypeScript (strict) · Vite · Three.js (WebGL2) · Preact + Signals (UI) · IndexedDB (saves) ·
Workbox (PWA).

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
World & entities          src/world, src/entities, src/player, src/camera, src/interaction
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
1. Rendering & control vertical slice (renderer, quality presets, terrain, camera, joystick)
2. Core architecture & save system
3. Interaction, inventory, gathering
4. Farming
5. Building
6. Animals
7. Fishing
8. World & exploration (valley regions, village, NPCs)
9. Art, audio & atmosphere pass
10. Hardening & release
