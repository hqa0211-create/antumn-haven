# AUTUMN HAVEN

A cozy 3D autumn farming and exploration game, built for **iPad Pro (M1) in mobile Safari**:
landscape, touch-first, installable as a PWA.

Stack: TypeScript · Vite · Three.js (WebGL2) · Preact · IndexedDB · Workbox PWA.
See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the design and roadmap.

> Status: **Phase 3 (building)**, on top of Phase 2C (fishing), Phase 2B (farming), Phase 2A
> (resource gathering) and the Phase 1 3D valley. Chop trees, mine rocks and collect branches and
> berries. On the farm, till plots, plant six crops, water them, watch them grow and harvest them.
> Fish the lake and the river fishing spots for nine species and fill in the fish journal. With
> the hammer, build wooden houses, chicken coops, storage chests, fences and gates, lamps and
> furniture on three building plots: preview, rotate, snap to a grid (or place freely), then
> build, move or take down. Everything is saved on the device. Animals and the other systems come
> in later phases (see the roadmap).

## Scripts

| Command           | What it does                                         |
| ----------------- | ---------------------------------------------------- |
| `npm run dev`     | Dev server (also exposed on your local network)      |
| `npm run build`   | Typecheck, then production build into `dist/`        |
| `npm run preview` | Serve the production build locally                   |
| `npm test`        | Run unit tests (Vitest)                              |
| `npm run lint`    | ESLint                                               |
| `npm run format`  | Prettier (write)                                     |
| `npm run check`   | Typecheck + lint + format check + tests (same as CI) |

Requires Node 20.19+ (22 recommended, see `.nvmrc`).

## Testing on the iPad (no Mac needed)

The workflow is designed to run entirely from the iPad:

1. Changes are pushed to GitHub. GitHub Actions runs typecheck, lint, tests and build on every push.
2. Vercel builds every branch automatically and posts a **preview URL** over HTTPS.
3. Open the URL in Safari on the iPad. The build label (bottom-right) shows the version, commit
   and environment, so you always know which build you are looking at.
4. Tap the build label, or add `?debug` to the URL, to open the **Device info** panel. In the
   game, `?debug` also shows the performance overlay (it can be turned on in Settings too).
5. Uncaught errors appear in an on-screen panel with a **Copy** button: paste the text into a
   bug report.
6. To test as an installed app: Safari → Share → **Add to Home Screen**. The game launches full
   screen, in landscape, and works offline after the first load.

## Deploying to Vercel

1. Sign in at vercel.com with your GitHub account (this also works from Safari on the iPad).
2. **Add New… → Project** → import the `antumn-haven` GitHub repository.
3. Vercel reads `vercel.json`: framework **Vite**, install `npm ci`, build `npm run build`,
   output `dist`. Keep these defaults; no environment variables are needed.
4. Click **Deploy**. The production URL serves the `main` branch. Every other branch and pull
   request gets its own preview URL.
5. Optional: under Settings → Git, set the Production Branch.

`vercel.json` also sets the caching headers: `sw.js` and the manifest are never cached
(updates arrive promptly), while hashed bundles in `/assets/` are cached for a year.

## Project layout

```
src/
  app/          application shell, config, build info
  core/         engine-agnostic building blocks (boot runner, RNG, …)
  platform/     device capabilities, iOS touch guards, error overlay, storage, service worker
  ui/           Preact screens, components and styles
  game/         Game: owns the renderer, the loop and the world; the UI talks to it through signals
  world/        valley layout, terrain, water, sky, vegetation, props, effects, collision
  actors/       the player (model + controller); NPCs and animals later
  camera/ input/ render/
  assets/ interaction/ gameplay/ data/ save/ audio/ debug/   ← later phases (see each README.md)
tests/          Vitest unit tests (mirrors src/)
public/icons/   PWA + iPad icons (generated from icon.svg by tools/generate-icons.mjs)
tools/          developer scripts
docs/           architecture and roadmap
```
