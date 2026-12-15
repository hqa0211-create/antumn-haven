# AUTUMN HAVEN

A cozy 3D autumn farming and exploration game, built for **iPad Pro (M1) in mobile Safari**:
landscape, touch-first, installable as a PWA.

Stack: TypeScript · Vite · Three.js (WebGL2) · Preact · IndexedDB · Workbox PWA.
See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the design and roadmap.

> Status: **Phase 4 (game polish & final systems)**, on top of Phase 3 (building), 2C (fishing),
> 2B (farming), 2A (gathering) and the Phase 1 valley. A full day and night (sunsets, stars,
> lantern light, fireflies) with sleeping in the cottage; generative music and nature sounds;
> cows, sheep, hens and ducks to pet, feed, milk, shear and collect eggs from; starter quests,
> three daily jobs, coins and a village market stall to sell produce and buy seeds, supplies and
> animals; a hotbar for choosing tools; satchel categories; automatic graphics step-down and
> graphics-context recovery for mobile Safari. Gathering, farming (six crops), fishing (nine
> species and a journal) and building (houses, coops, chests, fences, lamps, furniture) from
> earlier phases are all part of the loop. Everything is saved on the device.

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

## Test builds on GitHub Pages

`.github/workflows/pages.yml` builds a test copy of the game on every push to `main` or a
`claude/**` branch (or by hand under Actions → Run workflow) and publishes it to
`https://<owner>.github.io/<repo>/`. Production stays on Vercel.

1. Settings → Pages → Build and deployment → Source: **GitHub Actions**.
2. To deploy from branches other than `main`, allow them under Settings → Environments →
   `github-pages` → Deployment branches and tags (e.g. add the rule `claude/*`).
3. GitHub Pages on a **private** repository needs a paid GitHub plan (Pro, Team or Enterprise).

Pages serves the site under `/<repo>/`, so the workflow builds with `BASE_PATH=/<repo>/`.
Vite, the PWA manifest and the service worker all follow it. Without `BASE_PATH` the build
targets the domain root, as Vercel needs. GitHub Pages cannot set custom cache headers, so a
new build may need one extra reload before the service worker picks it up.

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
